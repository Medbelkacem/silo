"""Storage requests: a seller posts "I'm looking for space", up to 20 matching warehouse owners are notified and reply
with offers; accepting an offer creates a booking request for the host to confirm."""

from datetime import date

from fastapi import APIRouter
from pydantic import Field
from sqlalchemy import func, select

from ..deps import Auth, err
from ..events import record
from ..models import Booking, Offer, Organization, Request, RequestMatch, Space
from ..notify import notify
from ..schemas import In
from ..services import move

router = APIRouter(tags=["market"])

MAX_MATCHES = 20


class RequestIn(In):
    title: str = Field(min_length=3, max_length=160)
    description: str = Field(default="", max_length=2000)
    wilaya: int = Field(ge=1, le=58)
    needed_by: date | None = None
    surface_m2: int | None = Field(default=None, gt=0)
    space_type: str | None = None
    budget_da: int | None = Field(default=None, ge=0)


class OfferIn(In):
    space_id: str
    unit_price_da: int = Field(ge=0, le=10**9)  # per month
    message: str = Field(default="", max_length=500)


class AcceptIn(In):
    start_date: date
    months: int = Field(ge=1, le=120)


def _expire(db, r: Request) -> None:
    if r.status in ("OPEN", "MATCHED") and r.needed_by and r.needed_by < date.today():
        move(db, "request", r, "EXPIRED", None)


def match(db, r: Request) -> list[str]:
    """Verified hosts with a published space of the requested type; same wilaya first, then the others. At most 20."""
    stmt = (select(Space.host_org_id, Space.wilaya, Space.surface_m2).join(Organization, Organization.id == Space.host_org_id)
            .where(Space.status == "PUBLISHED", Organization.verification == "VERIFIED", Organization.id != r.buyer_org_id))
    if r.space_type:
        stmt = stmt.where(Space.type == r.space_type)
    rows = db.execute(stmt).all()
    fits = [x for x in rows if not r.surface_m2 or not x.surface_m2 or x.surface_m2 >= r.surface_m2]
    ordered = sorted(fits, key=lambda x: x.wilaya != r.wilaya)
    return list(dict.fromkeys(x.host_org_id for x in ordered))[:MAX_MATCHES]


def offer_out(o: Offer) -> dict:
    return {
        "id": o.id, "requestId": o.request_id, "status": o.status, "unitPriceDa": o.unit_price_da, "message": o.message,
        "createdAt": o.created_at.isoformat(), "seller": {"id": o.seller.id, "name": o.seller.name, "wilaya": o.seller.wilaya},
        "space": {"id": o.space.id, "title": o.space.title, "wilaya": o.space.wilaya, "commune": o.space.commune,
                  "surfaceM2": o.space.surface_m2, "type": o.space.type} if o.space else None,
    }


def request_out(db, r: Request, *, with_offers: bool, viewer_org: str | None = None) -> dict:
    out = {
        "id": r.id, "title": r.title, "description": r.description, "wilaya": r.wilaya,
        "neededBy": r.needed_by.isoformat() if r.needed_by else None, "surfaceM2": r.surface_m2, "spaceType": r.space_type,
        "budgetDa": r.budget_da, "status": r.status, "createdAt": r.created_at.isoformat(), "buyer": {"id": r.buyer.id, "name": r.buyer.name},
        "offerCount": db.scalar(select(func.count()).select_from(Offer).where(Offer.request_id == r.id)) or 0,
        "matchedCount": db.scalar(select(func.count()).select_from(RequestMatch).where(RequestMatch.request_id == r.id)) or 0,
    }
    if with_offers:
        stmt = select(Offer).where(Offer.request_id == r.id)
        if viewer_org:
            stmt = stmt.where(Offer.seller_org_id == viewer_org)
        out["offers"] = [offer_out(o) for o in db.scalars(stmt.order_by(Offer.unit_price_da))]
    return out


# ---------------- seller (merchant) side

@router.post("/merchant/requests")
def create_request(body: RequestIn, ctx: Auth):
    org = ctx.require_org("seller")
    db = ctx.db
    r = Request(kind="SPACE", buyer_org_id=org.id, **body.model_dump())
    db.add(r)
    db.flush()
    record(db, "request", r.id, "OPEN", ctx.user.id)
    for oid in match(db, r):
        db.add(RequestMatch(request_id=r.id, org_id=oid))
        notify(db, f"Nouvelle demande d'espace : {r.title}", f"/h/requests/{r.id}", org_id=oid, kind="request")
    db.commit()
    return request_out(db, r, with_offers=True)


@router.get("/merchant/requests")
def my_requests(ctx: Auth):
    org = ctx.require_org("seller")
    rows = ctx.db.scalars(select(Request).where(Request.buyer_org_id == org.id).order_by(Request.created_at.desc())).all()
    for r in rows:
        _expire(ctx.db, r)
    ctx.db.commit()
    return {"items": [request_out(ctx.db, r, with_offers=False) for r in rows], "total": len(rows)}


def _my_request(ctx, rid: str) -> Request:
    org = ctx.require_org("seller")
    r = ctx.db.get(Request, rid)
    if not r or r.buyer_org_id != org.id:
        raise err(404, "not_found", "Demande introuvable")
    return r


@router.get("/merchant/requests/{rid}")
def my_request(rid: str, ctx: Auth):
    r = _my_request(ctx, rid)
    _expire(ctx.db, r)
    ctx.db.commit()
    return request_out(ctx.db, r, with_offers=True)


@router.post("/merchant/requests/{rid}/close")
def close_request(rid: str, ctx: Auth):
    r = _my_request(ctx, rid)
    move(ctx.db, "request", r, "CLOSED", ctx.user.id)
    for o in ctx.db.scalars(select(Offer).where(Offer.request_id == r.id, Offer.status == "SENT")):
        move(ctx.db, "offer", o, "EXPIRED", ctx.user.id)
    ctx.db.commit()
    return request_out(ctx.db, r, with_offers=True)


def _offer_for_me(ctx, oid: str) -> tuple[Offer, Request]:
    org = ctx.require_org("seller")
    o = ctx.db.get(Offer, oid)
    r = ctx.db.get(Request, o.request_id) if o else None
    if not o or not r or r.buyer_org_id != org.id:
        raise err(404, "not_found", "Offre introuvable")
    if r.status not in ("OPEN", "MATCHED"):
        raise err(409, "closed", "Cette demande est close")
    return o, r


@router.post("/merchant/offers/{oid}/decline")
def decline_offer(oid: str, ctx: Auth):
    o, r = _offer_for_me(ctx, oid)
    move(ctx.db, "offer", o, "DECLINED", ctx.user.id)
    notify(ctx.db, f"Offre refusée : {r.title}", "/h/offers", org_id=o.seller_org_id, kind="offer")
    ctx.db.commit()
    return request_out(ctx.db, r, with_offers=True)


@router.post("/merchant/offers/{oid}/accept")
def accept_offer(oid: str, body: AcceptIn, ctx: Auth):
    """Creates a booking request at the offered monthly price; the host still confirms it (capacity check)."""
    o, r = _offer_for_me(ctx, oid)
    b = Booking(space_id=o.space_id, merchant_org_id=r.buyer_org_id, surface_m2=r.surface_m2, start_date=body.start_date,
                months=body.months, price_da=o.unit_price_da, message=f"Suite à l'offre sur « {r.title} »")
    ctx.db.add(b)
    ctx.db.flush()
    record(ctx.db, "booking", b.id, "REQUESTED", ctx.user.id, {"fromOffer": o.id})
    move(ctx.db, "offer", o, "ACCEPTED", ctx.user.id, {"booking": b.id})
    if r.status == "OPEN":
        move(ctx.db, "request", r, "MATCHED", ctx.user.id)
    notify(ctx.db, f"Offre acceptée : réservation à confirmer pour « {o.space.title} »", "/h/bookings", org_id=o.seller_org_id, kind="booking")
    ctx.db.commit()
    return {"bookingId": b.id}


# ---------------- warehouse owner side

@router.get("/provider/requests")
def incoming(ctx: Auth):
    org = ctx.require_org("host")
    rows = ctx.db.scalars(
        select(Request).join(RequestMatch, RequestMatch.request_id == Request.id)
        .where(RequestMatch.org_id == org.id, RequestMatch.muted.is_(False)).order_by(Request.created_at.desc())
    ).all()
    for r in rows:
        _expire(ctx.db, r)
    ctx.db.commit()
    return {"items": [request_out(ctx.db, r, with_offers=True, viewer_org=org.id) for r in rows], "total": len(rows)}


def _matched(ctx, rid: str) -> tuple[Organization, Request]:
    org = ctx.require_org("host")
    r = ctx.db.get(Request, rid)
    if not r or not ctx.db.get(RequestMatch, (rid, org.id)):
        raise err(404, "not_found", "Demande introuvable")
    return org, r


@router.get("/provider/requests/{rid}")
def incoming_one(rid: str, ctx: Auth):
    org, r = _matched(ctx, rid)
    return request_out(ctx.db, r, with_offers=True, viewer_org=org.id)


@router.post("/provider/requests/{rid}/mute")
def mute(rid: str, ctx: Auth):
    org, _ = _matched(ctx, rid)
    ctx.db.get(RequestMatch, (rid, org.id)).muted = True
    ctx.db.commit()
    return {"ok": True}


@router.post("/provider/requests/{rid}/offers")
def make_offer(rid: str, body: OfferIn, ctx: Auth):
    org, r = _matched(ctx, rid)
    db = ctx.db
    if r.status not in ("OPEN", "MATCHED"):
        raise err(409, "closed", "Cette demande n'accepte plus d'offres")
    s = db.get(Space, body.space_id)
    if not s or s.host_org_id != org.id or s.status != "PUBLISHED":
        raise err(422, "bad_space", "Choisissez un de vos espaces publiés")
    o = Offer(request_id=r.id, seller_org_id=org.id, space_id=s.id, unit_price_da=body.unit_price_da, message=body.message)
    db.add(o)
    db.flush()
    record(db, "offer", o.id, "SENT", ctx.user.id, {"request": r.id})
    notify(db, f"Nouvelle offre de {org.name} pour « {r.title} »", f"/s/requests/{r.id}", org_id=r.buyer_org_id, kind="offer")
    db.commit()
    return offer_out(o)


@router.get("/provider/offers")
def my_offers(ctx: Auth):
    org = ctx.require_org("host")
    rows = ctx.db.scalars(select(Offer).where(Offer.seller_org_id == org.id).order_by(Offer.created_at.desc())).all()
    items = []
    for o in rows:
        r = ctx.db.get(Request, o.request_id)
        items.append({**offer_out(o), "request": {"id": r.id, "title": r.title, "buyer": r.buyer.name, "status": r.status}})
    return {"items": items, "total": len(items)}


@router.post("/provider/offers/{oid}/withdraw")
def withdraw(oid: str, ctx: Auth):
    org = ctx.require_org("host")
    o = ctx.db.get(Offer, oid)
    if not o or o.seller_org_id != org.id:
        raise err(404, "not_found", "Offre introuvable")
    move(ctx.db, "offer", o, "WITHDRAWN", ctx.user.id)
    ctx.db.commit()
    return offer_out(o)
