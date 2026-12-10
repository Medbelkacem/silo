"""Requests ("wanted" posts), matching and offers (brief §3 'Not found? Post a request', flow C)."""

from datetime import date
from typing import Literal

from fastapi import APIRouter
from pydantic import Field
from sqlalchemy import func, or_, select

from ..deps import Auth, err
from ..events import record
from ..models import Booking, Offer, Order, OrderItem, Organization, Product, Request, RequestMatch, Space
from ..notify import notify
from ..schemas import In, OrderIn, order_out
from ..security import order_number
from ..services import move
from .public import _visible_product, quotes

router = APIRouter(tags=["market"])

MAX_MATCHES = 20


class RequestIn(In):
    kind: Literal["PRODUCT", "SPACE"]
    title: str = Field(min_length=3, max_length=160)
    description: str = Field(default="", max_length=2000)
    category_id: str | None = None
    qty: int | None = Field(default=None, gt=0)
    target_price_da: int | None = Field(default=None, ge=0)
    wilaya: int = Field(ge=1, le=58)
    needed_by: date | None = None
    surface_m2: int | None = Field(default=None, gt=0)
    space_type: str | None = None
    budget_da: int | None = Field(default=None, ge=0)


class OfferIn(In):
    product_id: str | None = None
    space_id: str | None = None
    qty: int | None = Field(default=None, gt=0)
    unit_price_da: int = Field(ge=0, le=10**9)
    message: str = Field(default="", max_length=500)


class AcceptProductIn(OrderIn):
    product_id: str = ""  # taken from the offer
    qty: int = 1  # taken from the offer


class AcceptSpaceIn(In):
    start_date: date
    months: int = Field(ge=1, le=120)


def _expire(db, r: Request) -> None:
    if r.status in ("OPEN", "MATCHED") and r.needed_by and r.needed_by < date.today():
        move(db, "request", r, "EXPIRED", None)


def match(db, r: Request) -> list[str]:
    """Up to 20 verified providers by category, keywords and wilaya. Stock in the wilaya ranks first."""
    words = [w for w in r.title.lower().split() if len(w) >= 3][:5]
    if r.kind == "PRODUCT":
        conds = []
        if r.category_id:
            conds.append(Product.category_id == r.category_id)
        conds += [func.lower(Product.name).contains(w) for w in words]
        if not conds:
            return []
        rows = db.execute(
            select(Product.seller_org_id, Product.name, Product.category_id, Organization.wilaya)
            .join(Organization, Organization.id == Product.seller_org_id)
            .where(Product.status == "PUBLISHED", Organization.verification == "VERIFIED", Organization.id != r.buyer_org_id, or_(*conds))
        ).all()
        # Relevance per seller: title words found in a product name, then category, then same wilaya.
        best: dict[str, tuple[int, int, int]] = {}
        for x in rows:
            name = x.name.lower()
            score = (sum(w in name for w in words), int(x.category_id == r.category_id), int(x.wilaya == r.wilaya))
            best[x.seller_org_id] = max(score, best.get(x.seller_org_id, (0, 0, 0)))
        ids = sorted(best, key=lambda k: best[k], reverse=True)
    else:
        stmt = (select(Space.host_org_id, Space.wilaya).join(Organization, Organization.id == Space.host_org_id)
                .where(Space.status == "PUBLISHED", Organization.verification == "VERIFIED", Organization.id != r.buyer_org_id))
        if r.space_type:
            stmt = stmt.where(Space.type == r.space_type)
        rows = db.execute(stmt).all()
        ordered = sorted(rows, key=lambda x: x.wilaya != r.wilaya)
        ids = list(dict.fromkeys(x.host_org_id for x in ordered))
    return list(dict.fromkeys(ids))[:MAX_MATCHES]


def request_out(db, r: Request, *, with_offers: bool, viewer_org: str | None = None) -> dict:
    out = {
        "id": r.id, "kind": r.kind, "title": r.title, "description": r.description, "categoryId": r.category_id, "qty": r.qty,
        "targetPriceDa": r.target_price_da, "wilaya": r.wilaya, "neededBy": r.needed_by.isoformat() if r.needed_by else None,
        "surfaceM2": r.surface_m2, "spaceType": r.space_type, "budgetDa": r.budget_da, "status": r.status,
        "createdAt": r.created_at.isoformat(), "buyer": {"id": r.buyer.id, "name": r.buyer.name},
        "offerCount": db.scalar(select(func.count()).select_from(Offer).where(Offer.request_id == r.id)) or 0,
        "matchedCount": db.scalar(select(func.count()).select_from(RequestMatch).where(RequestMatch.request_id == r.id)) or 0,
    }
    if with_offers:
        stmt = select(Offer).where(Offer.request_id == r.id)
        if viewer_org:
            stmt = stmt.where(Offer.seller_org_id == viewer_org)
        out["offers"] = [offer_out(o) for o in db.scalars(stmt.order_by(Offer.unit_price_da))]
    return out


def offer_out(o: Offer) -> dict:
    return {
        "id": o.id, "requestId": o.request_id, "status": o.status, "unitPriceDa": o.unit_price_da, "qty": o.qty,
        "totalDa": o.unit_price_da * (o.qty or 1), "message": o.message, "createdAt": o.created_at.isoformat(),
        "seller": {"id": o.seller.id, "name": o.seller.name, "wilaya": o.seller.wilaya},
        "product": {"id": o.product.id, "name": o.product.name, "unit": o.product.unit} if o.product else None,
        "space": {"id": o.space.id, "title": o.space.title, "wilaya": o.space.wilaya, "commune": o.space.commune} if o.space else None,
    }


# ---------------- buyer side

@router.post("/buyer/requests")
def create_request(body: RequestIn, ctx: Auth):
    org = ctx.require_org("buyer")
    db = ctx.db
    r = Request(buyer_org_id=org.id, **body.model_dump())
    db.add(r)
    db.flush()
    record(db, "request", r.id, "OPEN", ctx.user.id)
    for oid in match(db, r):
        db.add(RequestMatch(request_id=r.id, org_id=oid))
        notify(db, f"Nouvelle demande : {r.title}", f"/{'s' if r.kind == 'PRODUCT' else 'h'}/requests/{r.id}", org_id=oid, kind="request")
    db.commit()
    return request_out(db, r, with_offers=True)


@router.get("/buyer/requests")
def my_requests(ctx: Auth):
    org = ctx.require_org("buyer")
    rows = ctx.db.scalars(select(Request).where(Request.buyer_org_id == org.id).order_by(Request.created_at.desc())).all()
    for r in rows:
        _expire(ctx.db, r)
    ctx.db.commit()
    return {"items": [request_out(ctx.db, r, with_offers=False) for r in rows], "total": len(rows)}


def _my_request(ctx, rid: str) -> Request:
    org = ctx.require_org("buyer")
    r = ctx.db.get(Request, rid)
    if not r or r.buyer_org_id != org.id:
        raise err(404, "not_found", "Demande introuvable")
    return r


@router.get("/buyer/requests/{rid}")
def my_request(rid: str, ctx: Auth):
    r = _my_request(ctx, rid)
    _expire(ctx.db, r)
    ctx.db.commit()
    return request_out(ctx.db, r, with_offers=True)


@router.post("/buyer/requests/{rid}/close")
def close_request(rid: str, ctx: Auth):
    r = _my_request(ctx, rid)
    move(ctx.db, "request", r, "CLOSED", ctx.user.id)
    for o in ctx.db.scalars(select(Offer).where(Offer.request_id == r.id, Offer.status == "SENT")):
        move(ctx.db, "offer", o, "EXPIRED", ctx.user.id)
    ctx.db.commit()
    return request_out(ctx.db, r, with_offers=True)


def _offer_for_buyer(ctx, oid: str) -> tuple[Offer, Request]:
    org = ctx.require_org("buyer")
    o = ctx.db.get(Offer, oid)
    r = ctx.db.get(Request, o.request_id) if o else None
    if not o or not r or r.buyer_org_id != org.id:
        raise err(404, "not_found", "Offre introuvable")
    if r.status not in ("OPEN", "MATCHED"):
        raise err(409, "closed", "Cette demande est close")
    return o, r


@router.post("/buyer/offers/{oid}/decline")
def decline_offer(oid: str, ctx: Auth):
    o, r = _offer_for_buyer(ctx, oid)
    move(ctx.db, "offer", o, "DECLINED", ctx.user.id)
    notify(ctx.db, f"Offre refusée : {r.title}", "/s/offers", org_id=o.seller_org_id, kind="offer")
    ctx.db.commit()
    return request_out(ctx.db, r, with_offers=True)


@router.post("/buyer/offers/{oid}/accept-product")
def accept_product(oid: str, body: AcceptProductIn, ctx: Auth):
    """Accepting a product offer places an order at the offered price (flow C)."""
    o, r = _offer_for_buyer(ctx, oid)
    db = ctx.db
    if not o.product_id:
        raise err(422, "not_product", "Ce n'est pas une offre produit")
    p = _visible_product(db, o.product_id)
    qty = o.qty or r.qty or p.min_order_qty
    q = next((x for x in quotes(db, p, qty, body.wilaya) if x["companyId"] == body.company_org_id), None)
    if not q:
        raise err(422, "no_delivery", "Cette société ne livre pas cette destination pour ce stock")
    if body.destination == "CUSTOMER" and body.resale_total_da is None:
        raise err(422, "resale_required", "Indiquez le prix payé par votre client")
    order = Order(
        number=order_number(), buyer_org_id=r.buyer_org_id, seller_org_id=o.seller_org_id, company_org_id=body.company_org_id,
        location_id=q["locationId"], destination=body.destination, recipient_name=body.recipient_name,
        recipient_phone=body.recipient_phone, wilaya=body.wilaya, commune=body.commune, address=body.address, landmark=body.landmark,
        goods_total_da=o.unit_price_da * qty, delivery_fee_da=q["feeDa"],
        resale_total_da=body.resale_total_da if body.destination == "CUSTOMER" else None,
        items=[OrderItem(product_id=p.id, product_name=p.name, qty=qty, unit_price_da=o.unit_price_da)],
    )
    db.add(order)
    db.flush()
    record(db, "order", order.id, "PLACED", ctx.user.id, {"fromOffer": o.id})
    move(db, "offer", o, "ACCEPTED", ctx.user.id, {"order": order.id})
    if r.status == "OPEN":
        move(db, "request", r, "MATCHED", ctx.user.id)
    notify(db, f"Offre acceptée, commande {order.number}", f"/s/orders/{order.id}", org_id=o.seller_org_id, kind="order")
    db.commit()
    db.refresh(order)
    return order_out(order, viewer="buyer")


@router.post("/buyer/offers/{oid}/accept-space")
def accept_space(oid: str, body: AcceptSpaceIn, ctx: Auth):
    """Accepting a host's offer creates a booking request at the offered monthly price, for the host to confirm."""
    o, r = _offer_for_buyer(ctx, oid)
    if not o.space_id:
        raise err(422, "not_space", "Ce n'est pas une offre d'espace")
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


# ---------------- provider side (sellers and hosts)

def _provider(ctx) -> Organization:
    if not ctx.org or not (ctx.org.is_seller or ctx.org.is_host):
        raise err(403, "forbidden", "Réservé aux vendeurs et hôtes")
    return ctx.org


@router.get("/provider/requests")
def incoming(ctx: Auth):
    org = _provider(ctx)
    rows = ctx.db.scalars(
        select(Request).join(RequestMatch, RequestMatch.request_id == Request.id)
        .where(RequestMatch.org_id == org.id, RequestMatch.muted.is_(False)).order_by(Request.created_at.desc())
    ).all()
    for r in rows:
        _expire(ctx.db, r)
    ctx.db.commit()
    return {"items": [request_out(ctx.db, r, with_offers=True, viewer_org=org.id) for r in rows], "total": len(rows)}


def _matched(ctx, rid: str) -> tuple[Organization, Request]:
    org = _provider(ctx)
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
    org, _r = _matched(ctx, rid)
    ctx.db.get(RequestMatch, (rid, org.id)).muted = True
    ctx.db.commit()
    return {"ok": True}


@router.post("/provider/requests/{rid}/offers")
def make_offer(rid: str, body: OfferIn, ctx: Auth):
    org, r = _matched(ctx, rid)
    db = ctx.db
    if r.status not in ("OPEN", "MATCHED"):
        raise err(409, "closed", "Cette demande n'accepte plus d'offres")
    if r.kind == "PRODUCT":
        p = db.get(Product, body.product_id or "")
        if not p or p.seller_org_id != org.id or p.status != "PUBLISHED":
            raise err(422, "bad_product", "Choisissez un de vos produits publiés")
        o = Offer(request_id=r.id, seller_org_id=org.id, product_id=p.id, qty=body.qty or r.qty, unit_price_da=body.unit_price_da, message=body.message)
    else:
        s = db.get(Space, body.space_id or "")
        if not s or s.host_org_id != org.id or s.status != "PUBLISHED":
            raise err(422, "bad_space", "Choisissez un de vos espaces publiés")
        o = Offer(request_id=r.id, seller_org_id=org.id, space_id=s.id, unit_price_da=body.unit_price_da, message=body.message)
    db.add(o)
    db.flush()
    record(db, "offer", o.id, "SENT", ctx.user.id, {"request": r.id})
    notify(db, f"Nouvelle offre de {org.name} pour « {r.title} »", f"/b/requests/{r.id}", org_id=r.buyer_org_id, kind="offer")
    db.commit()
    return offer_out(o)


@router.get("/provider/offers")
def my_offers(ctx: Auth):
    org = _provider(ctx)
    rows = ctx.db.scalars(select(Offer).where(Offer.seller_org_id == org.id).order_by(Offer.created_at.desc())).all()
    items = []
    for o in rows:
        r = ctx.db.get(Request, o.request_id)
        items.append({**offer_out(o), "request": {"id": r.id, "title": r.title, "buyer": r.buyer.name, "status": r.status}})
    return {"items": items, "total": len(items)}


@router.post("/provider/offers/{oid}/withdraw")
def withdraw(oid: str, ctx: Auth):
    org = _provider(ctx)
    o = ctx.db.get(Offer, oid)
    if not o or o.seller_org_id != org.id:
        raise err(404, "not_found", "Offre introuvable")
    move(ctx.db, "offer", o, "WITHDRAWN", ctx.user.id)
    ctx.db.commit()
    return offer_out(o)
