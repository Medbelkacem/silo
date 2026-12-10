"""Settlements (record only), disputes, ratings, notifications, saved searches and alerts."""

from datetime import UTC, datetime
from typing import Literal

from fastapi import APIRouter
from pydantic import Field
from sqlalchemy import func, or_, select, update

from ..deps import Auth, err
from ..events import record
from ..models import (
    Booking,
    Dispute,
    Notification,
    Order,
    Product,
    Rating,
    SavedSearch,
    SettlementLine,
    Space,
)
from ..notify import notify
from ..schemas import In

router = APIRouter(tags=["records"])

MIN_RATINGS = 3


# ------------------------------------------------------------------ settlements

def create_order_lines(db, o: Order, collected: int, gap_reason: str | None) -> None:
    """After delivery: the company holds the cash. It owes the seller the wholesale total and, in drop-shipping,
    the buyer's margin; it keeps its delivery fee. A collection gap lands on the buyer margin line, with its reason."""
    company, seller, buyer = o.company_org_id, o.seller_org_id, o.buyer_org_id
    db.add(SettlementLine(order_id=o.id, party_org_id=seller, payer_org_id=company, kind="SELLER", amount_da=o.goods_total_da,
                          note=f"Commande {o.number}"))
    db.add(SettlementLine(order_id=o.id, party_org_id=company, payer_org_id=company, kind="COMPANY", amount_da=o.delivery_fee_da,
                          note="Frais de livraison retenus sur l'encaissement"))
    if o.destination == "CUSTOMER":
        margin = collected - o.goods_total_da - o.delivery_fee_da
        note = f"Marge revendeur, commande {o.number}" + (f" (écart : {gap_reason})" if gap_reason else "")
        db.add(SettlementLine(order_id=o.id, party_org_id=buyer, payer_org_id=company, kind="BUYER_MARGIN", amount_da=margin, note=note))
    elif gap_reason:
        db.add(SettlementLine(order_id=o.id, party_org_id=company, payer_org_id=buyer, kind="SELLER",
                              amount_da=o.goods_total_da + o.delivery_fee_da - collected, note=f"Écart à l'encaissement : {gap_reason}"))
    record(db, "order", o.id, "SETTLEMENT_LINES_CREATED", None)


def line_out(l: SettlementLine) -> dict:
    return {"id": l.id, "kind": l.kind, "amountDa": l.amount_da, "status": l.status, "note": l.note,
            "dueDate": l.due_date.isoformat() if l.due_date else None, "paidAt": l.paid_at.isoformat() if l.paid_at else None,
            "orderId": l.order_id, "bookingId": l.booking_id, "createdAt": l.created_at.isoformat(),
            "party": {"id": l.party.id, "name": l.party.name}, "payer": {"id": l.payer.id, "name": l.payer.name}}


@router.get("/settlements")
def settlements(ctx: Auth):
    if not ctx.org:
        raise err(403, "forbidden", "Aucune organisation")
    rows = ctx.db.scalars(select(SettlementLine).where(or_(SettlementLine.party_org_id == ctx.org.id, SettlementLine.payer_org_id == ctx.org.id))
                          .order_by(SettlementLine.created_at.desc())).all()
    me = ctx.org.id
    due_in = sum(l.amount_da for l in rows if l.party_org_id == me and l.payer_org_id != me and l.status == "DUE")
    due_out = sum(l.amount_da for l in rows if l.payer_org_id == me and l.party_org_id != me and l.status == "DUE")
    return {"items": [line_out(l) for l in rows], "total": len(rows), "toReceiveDa": due_in, "toPayDa": due_out,
            "frozen": sum(1 for l in rows if l.status == "FROZEN")}


@router.post("/settlements/{lid}/paid")
def mark_paid(lid: str, ctx: Auth):
    line = ctx.db.get(SettlementLine, lid)
    if not line or not ctx.org or ctx.org.id not in (line.party_org_id, line.payer_org_id):
        raise err(404, "not_found", "Ligne introuvable")
    if line.status == "FROZEN":
        raise err(409, "frozen", "Ligne gelée par un litige en cours")
    if line.status != "PAID":
        line.status = "PAID"
        line.paid_at = datetime.now(UTC)
        record(ctx.db, "settlement", line.id, "PAID", ctx.user.id, {"amount": line.amount_da})
        ctx.db.commit()
    return line_out(line)


# ------------------------------------------------------------------ disputes

class DisputeIn(In):
    order_id: str | None = None
    booking_id: str | None = None
    reason: str = Field(min_length=5, max_length=500)


def _parties(db, order_id: str | None, booking_id: str | None) -> set[str]:
    if order_id:
        o = db.get(Order, order_id)
        return {o.buyer_org_id, o.seller_org_id, o.company_org_id} if o else set()
    if booking_id:
        b = db.get(Booking, booking_id)
        return {b.merchant_org_id, b.space.host_org_id} if b else set()
    return set()


def _freeze(db, d: Dispute, frozen: bool) -> None:
    cond = SettlementLine.order_id == d.order_id if d.order_id else SettlementLine.booking_id == d.booking_id
    db.execute(update(SettlementLine).where(cond, SettlementLine.status == ("DUE" if frozen else "FROZEN"))
               .values(status="FROZEN" if frozen else "DUE"))


def dispute_out(db, d: Dispute) -> dict:
    label = None
    if d.order_id:
        o = db.get(Order, d.order_id)
        label = f"Commande {o.number}" if o else None
    elif d.booking_id:
        b = db.get(Booking, d.booking_id)
        label = f"Réservation {b.space.title}" if b else None
    return {"id": d.id, "status": d.status, "reason": d.reason, "resolution": d.resolution, "createdAt": d.created_at.isoformat(),
            "orderId": d.order_id, "bookingId": d.booking_id, "subject": label, "openedBy": d.opened_by.name}


@router.post("/disputes")
def open_dispute(body: DisputeIn, ctx: Auth):
    if not ctx.org or ctx.org.id not in _parties(ctx.db, body.order_id, body.booking_id):
        raise err(404, "not_found", "Commande ou réservation introuvable")
    d = Dispute(order_id=body.order_id, booking_id=body.booking_id, opened_by_org_id=ctx.org.id, reason=body.reason)
    ctx.db.add(d)
    ctx.db.flush()
    _freeze(ctx.db, d, True)
    record(ctx.db, "dispute", d.id, "OPEN", ctx.user.id)
    for oid in _parties(ctx.db, body.order_id, body.booking_id) - {ctx.org.id}:
        notify(ctx.db, f"Litige ouvert par {ctx.org.name}", "", org_id=oid, kind="dispute")
    ctx.db.commit()
    return dispute_out(ctx.db, d)


@router.get("/disputes")
def my_disputes(ctx: Auth):
    if not ctx.org:
        return {"items": [], "total": 0}
    rows = ctx.db.scalars(select(Dispute).order_by(Dispute.created_at.desc())).all()
    mine = [d for d in rows if ctx.org.id in _parties(ctx.db, d.order_id, d.booking_id)]
    return {"items": [dispute_out(ctx.db, d) for d in mine], "total": len(mine)}


@router.get("/admin/disputes")
def admin_disputes(ctx: Auth):
    if not ctx.user.is_admin:
        raise err(403, "forbidden", "Réservé à l'équipe Silo")
    rows = ctx.db.scalars(select(Dispute).order_by(Dispute.status.desc(), Dispute.created_at.desc())).all()
    return {"items": [dispute_out(ctx.db, d) for d in rows], "total": len(rows)}


class ResolveIn(In):
    resolution: str = Field(min_length=3, max_length=500)


@router.post("/admin/disputes/{did}/resolve")
def resolve(did: str, body: ResolveIn, ctx: Auth):
    if not ctx.user.is_admin:
        raise err(403, "forbidden", "Réservé à l'équipe Silo")
    d = ctx.db.get(Dispute, did)
    if not d or d.status != "OPEN":
        raise err(404, "not_found", "Litige introuvable")
    d.status, d.resolution = "RESOLVED", body.resolution
    _freeze(ctx.db, d, False)
    record(ctx.db, "dispute", d.id, "RESOLVED", ctx.user.id, {"resolution": body.resolution})
    for oid in _parties(ctx.db, d.order_id, d.booking_id):
        notify(ctx.db, f"Litige résolu : {body.resolution[:120]}", "", org_id=oid, kind="dispute")
    ctx.db.commit()
    return dispute_out(ctx.db, d)


# ------------------------------------------------------------------ ratings

class RatingIn(In):
    order_id: str | None = None
    booking_id: str | None = None
    to_org_id: str
    stars: int = Field(ge=1, le=5)
    comment: str = Field(default="", max_length=500)


def org_rating(db, org_id: str) -> dict:
    n, avg = db.execute(select(func.count(), func.avg(Rating.stars)).where(Rating.to_org_id == org_id)).one()
    return {"count": n, "average": round(float(avg), 1) if n >= MIN_RATINGS and avg is not None else None}


@router.post("/ratings")
def rate(body: RatingIn, ctx: Auth):
    """Only after a completed order or an ended booking, between parties of it (rule 2)."""
    if not ctx.org:
        raise err(403, "forbidden", "Aucune organisation")
    if body.order_id:
        o = ctx.db.get(Order, body.order_id)
        if not o or o.status != "COMPLETED":
            raise err(409, "not_completed", "Notation possible après une commande livrée")
    elif body.booking_id:
        b = ctx.db.get(Booking, body.booking_id)
        if not b or b.status != "ENDED":
            raise err(409, "not_ended", "Notation possible après la fin de la réservation")
    else:
        raise err(422, "subject_required", "Commande ou réservation requise")
    parties = _parties(ctx.db, body.order_id, body.booking_id)
    if ctx.org.id not in parties or body.to_org_id not in parties or body.to_org_id == ctx.org.id:
        raise err(403, "forbidden", "Vous ne pouvez pas noter cette organisation")
    exists = ctx.db.scalar(select(Rating).where(Rating.order_id == body.order_id, Rating.booking_id == body.booking_id,
                                                Rating.from_org_id == ctx.org.id, Rating.to_org_id == body.to_org_id))
    if exists:
        raise err(409, "already_rated", "Déjà noté")
    ctx.db.add(Rating(order_id=body.order_id, booking_id=body.booking_id, from_org_id=ctx.org.id, to_org_id=body.to_org_id,
                      stars=body.stars, comment=body.comment))
    record(ctx.db, "rating", body.to_org_id, "RATED", ctx.user.id, {"stars": body.stars})
    ctx.db.commit()
    return org_rating(ctx.db, body.to_org_id)


@router.get("/ratings/mine")
def my_ratings(ctx: Auth):
    if not ctx.org:
        return {"given": [], "received": org_rating(ctx.db, "")}
    given = ctx.db.scalars(select(Rating).where(Rating.from_org_id == ctx.org.id)).all()
    return {"given": [{"orderId": r.order_id, "bookingId": r.booking_id, "toOrgId": r.to_org_id, "stars": r.stars} for r in given],
            "received": org_rating(ctx.db, ctx.org.id)}


@router.get("/orgs/{oid}/rating")
def public_rating(oid: str, ctx: Auth):
    _ = ctx
    return org_rating(ctx.db, oid)


# ------------------------------------------------------------------ notifications

@router.get("/notifications")
def notifications(ctx: Auth):
    conds = [Notification.user_id == ctx.user.id]
    if ctx.org:
        conds.append(Notification.org_id == ctx.org.id)
    rows = ctx.db.scalars(select(Notification).where(or_(*conds)).order_by(Notification.id.desc()).limit(60)).all()
    return {"items": [{"id": str(n.id), "kind": n.kind, "title": n.title, "link": n.link, "read": n.read_at is not None,
                       "createdAt": n.created_at.isoformat()} for n in rows],
            "unread": sum(1 for n in rows if n.read_at is None)}


@router.post("/notifications/read")
def read_all(ctx: Auth):
    conds = [Notification.user_id == ctx.user.id]
    if ctx.org:
        conds.append(Notification.org_id == ctx.org.id)
    ctx.db.execute(update(Notification).where(or_(*conds), Notification.read_at.is_(None)).values(read_at=datetime.now(UTC)))
    ctx.db.commit()
    return {"ok": True}


# ------------------------------------------------------------------ saved searches + alerts

class SavedSearchIn(In):
    kind: Literal["products", "spaces"]
    query: str = Field(default="", max_length=100)
    filters: dict[str, str] = Field(default_factory=dict)
    alert: bool = True


@router.get("/saved-searches")
def saved(ctx: Auth):
    rows = ctx.db.scalars(select(SavedSearch).where(SavedSearch.user_id == ctx.user.id).order_by(SavedSearch.created_at.desc())).all()
    return {"items": [{"id": s.id, "kind": s.kind, "query": s.query, "filters": s.filters, "alert": s.alert,
                       "createdAt": s.created_at.isoformat()} for s in rows], "total": len(rows)}


@router.post("/saved-searches")
def save_search(body: SavedSearchIn, ctx: Auth):
    s = SavedSearch(user_id=ctx.user.id, kind=body.kind, query=body.query.strip(), filters=body.filters, alert=body.alert)
    ctx.db.add(s)
    ctx.db.commit()
    return saved(ctx)


@router.delete("/saved-searches/{sid}")
def delete_search(sid: str, ctx: Auth):
    s = ctx.db.get(SavedSearch, sid)
    if not s or s.user_id != ctx.user.id:
        raise err(404, "not_found", "Recherche introuvable")
    ctx.db.delete(s)
    ctx.db.commit()
    return saved(ctx)


def _words_match(query: str, text: str) -> bool:
    words = [w for w in query.lower().split() if len(w) >= 3]
    return not words or all(w in text.lower() for w in words)


def alert_new_listing(db, *, product: Product | None = None, space: Space | None = None) -> int:
    """When a listing is published, notify users whose saved search (with alert on) matches it."""
    kind = "products" if product else "spaces"
    sent = 0
    for s in db.scalars(select(SavedSearch).where(SavedSearch.kind == kind, SavedSearch.alert.is_(True))):
        f = s.filters or {}
        if product:
            text = f"{product.name} {product.brand} {product.description}"
            if f.get("category") and f["category"] != product.category_id:
                continue
            link, title = f"/products/{product.id}", product.name
        else:
            text = f"{space.title} {space.commune} {space.description}"
            if f.get("wilaya") and str(space.wilaya) != str(f["wilaya"]):
                continue
            if f.get("type") and f["type"] != space.type:
                continue
            link, title = f"/spaces/{space.id}", space.title
        if _words_match(s.query, text):
            notify(db, f"Nouveau résultat pour « {s.query or 'votre recherche'} » : {title}", link, user_id=s.user_id, kind="alert")
            sent += 1
    return sent


