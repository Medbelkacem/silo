from fastapi import APIRouter
from sqlalchemy import select

from ..deps import Auth, err
from ..events import record
from ..models import Order, OrderItem, Product
from ..notify import notify
from ..schemas import OrderIn, order_out
from ..security import order_number
from ..services import move_order, move_parcel, release
from .public import _visible_product, quotes, unit_price

router = APIRouter(prefix="/buyer", tags=["buyer"])


@router.post("/orders")
def place(body: OrderIn, ctx: Auth):
    org = ctx.require_org("buyer")
    db = ctx.db
    p: Product = _visible_product(db, body.product_id)
    if p.seller_org_id == org.id:
        raise err(409, "own_product", "Vous ne pouvez pas commander votre propre produit")
    up = unit_price(p, body.qty)
    if up is None:
        raise err(422, "below_min", f"Commande minimum : {p.min_order_qty}")
    q = next((x for x in quotes(db, p, body.qty, body.wilaya) if x["companyId"] == body.company_org_id), None)
    if not q:
        raise err(422, "no_delivery", "Cette société ne livre pas cette destination pour ce stock")
    goods = up * body.qty
    if body.destination == "CUSTOMER" and body.resale_total_da is None:
        raise err(422, "resale_required", "Indiquez le prix payé par votre client")
    o = Order(
        number=order_number(), buyer_org_id=org.id, seller_org_id=p.seller_org_id, company_org_id=body.company_org_id,
        location_id=q["locationId"], destination=body.destination, recipient_name=body.recipient_name,
        recipient_phone=body.recipient_phone, wilaya=body.wilaya, commune=body.commune, address=body.address,
        landmark=body.landmark, goods_total_da=goods, delivery_fee_da=q["feeDa"],
        resale_total_da=body.resale_total_da if body.destination == "CUSTOMER" else None,
        items=[OrderItem(product_id=p.id, product_name=p.name, qty=body.qty, unit_price_da=up)],
    )
    db.add(o)
    db.flush()
    record(db, "order", o.id, "PLACED", ctx.user.id, {"goods": goods, "fee": q["feeDa"]})
    notify(db, f"Nouvelle commande {o.number} : {p.name} × {body.qty}", f"/s/orders/{o.id}", org_id=p.seller_org_id, kind="order")
    db.commit()
    db.refresh(o)
    return order_out(o, viewer="buyer")


def _own(ctx, oid: str) -> Order:
    org = ctx.require_org("buyer")
    o = ctx.db.get(Order, oid)
    if not o or o.buyer_org_id != org.id:
        raise err(404, "not_found", "Commande introuvable")
    return o


@router.get("/orders")
def orders(ctx: Auth):
    org = ctx.require_org("buyer")
    os_ = ctx.db.scalars(select(Order).where(Order.buyer_org_id == org.id).order_by(Order.created_at.desc())).unique().all()
    return {"items": [order_out(o, viewer="buyer") for o in os_], "total": len(os_)}


@router.get("/orders/{oid}")
def order(oid: str, ctx: Auth):
    return order_out(_own(ctx, oid), viewer="buyer")


@router.post("/orders/{oid}/cancel")
def cancel(oid: str, ctx: Auth):
    o = _own(ctx, oid)
    db = ctx.db
    was_confirmed = o.status == "CONFIRMED"
    if o.parcel and o.parcel.status not in ("CREATED", "ASSIGNED"):
        raise err(409, "picked_up", "Le colis est déjà pris en charge")
    move_order(db, o, "CANCELLED", ctx.user.id)
    if was_confirmed:
        release(db, o)
        if o.parcel:
            move_parcel(db, o.parcel, "CANCELLED", ctx.user.id)
    db.commit()
    return order_out(o, viewer="buyer")


@router.get("/customers")
def customers(ctx: Auth):
    org = ctx.require_org("buyer")
    rows = ctx.db.scalars(select(Order).where(Order.buyer_org_id == org.id, Order.destination == "CUSTOMER").order_by(Order.created_at.desc())).unique().all()
    seen: dict[str, dict] = {}
    for o in rows:
        c = seen.setdefault(o.recipient_phone, {"id": o.recipient_phone, "name": o.recipient_name, "phone": o.recipient_phone,
                                                "wilaya": o.wilaya, "commune": o.commune, "address": o.address, "orders": 0})
        c["orders"] += 1
    return {"items": list(seen.values()), "total": len(seen)}
