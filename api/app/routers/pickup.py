"""Pickup points: a stock owner's counter where customers collect their parcel with the 4-digit code and pay there."""


from fastapi import APIRouter
from pydantic import Field
from sqlalchemy import select

from ..deps import Auth, Db, err
from ..events import record
from ..models import Order, Organization, Parcel, PickupPoint
from ..notify import notify
from ..schemas import DeliverIn, In, ScanIn, order_out
from ..security import code_hash, delivery_code
from ..services import move_order, move_parcel
from ..sms import send_sms, tracking_url
from .records import create_order_lines

router = APIRouter(tags=["pickup"])


class PointIn(In):
    name: str = Field(min_length=2, max_length=120)
    wilaya: int = Field(ge=1, le=58)
    commune: str = Field(min_length=2, max_length=80)
    address: str = Field(min_length=4, max_length=240)
    hours: str = Field(default="", max_length=120)
    phone: str = Field(default="", pattern=r"^(0[567]\d{8})?$")


def point_out(p: PickupPoint) -> dict:
    return {"id": p.id, "name": p.name, "wilaya": p.wilaya, "commune": p.commune, "address": p.address, "hours": p.hours,
            "phone": p.phone or None, "active": p.active, "host": p.host.name}


@router.get("/pickup-points")
def public_points(db: Db, wilaya: int | None = None):
    stmt = (select(PickupPoint).join(Organization, Organization.id == PickupPoint.host_org_id)
            .where(PickupPoint.active.is_(True), Organization.verification == "VERIFIED"))
    if wilaya:
        stmt = stmt.where(PickupPoint.wilaya == wilaya)
    rows = db.scalars(stmt.order_by(PickupPoint.wilaya, PickupPoint.commune)).all()
    return {"items": [point_out(p) for p in rows], "total": len(rows)}


@router.get("/host/pickup-points")
def my_points(ctx: Auth):
    org = ctx.require_org("host")
    rows = ctx.db.scalars(select(PickupPoint).where(PickupPoint.host_org_id == org.id).order_by(PickupPoint.created_at)).all()
    return {"items": [point_out(p) for p in rows], "total": len(rows)}


@router.post("/host/pickup-points")
def create_point(body: PointIn, ctx: Auth):
    org = ctx.require_org("host")
    p = PickupPoint(host_org_id=org.id, **body.model_dump())
    ctx.db.add(p)
    ctx.db.flush()
    record(ctx.db, "pickupPoint", p.id, "CREATED", ctx.user.id)
    ctx.db.commit()
    return point_out(p)


@router.post("/host/pickup-points/{pid}/toggle")
def toggle_point(pid: str, ctx: Auth):
    org = ctx.require_org("host")
    p = ctx.db.get(PickupPoint, pid)
    if not p or p.host_org_id != org.id:
        raise err(404, "not_found", "Point introuvable")
    p.active = not p.active
    record(ctx.db, "pickupPoint", p.id, "OPENED" if p.active else "CLOSED", ctx.user.id)
    ctx.db.commit()
    return point_out(p)


TABS = {"incoming": ["CREATED", "ASSIGNED", "PICKED_UP", "OUT_FOR_DELIVERY"], "ready": ["AT_PICKUP_POINT"],
        "done": ["DELIVERED", "RETURN_IN_TRANSIT", "RETURNED"]}


@router.get("/host/pickup/parcels")
def counter_parcels(ctx: Auth, tab: str = "ready"):
    org = ctx.require_org("host")
    rows = ctx.db.scalars(
        select(Order).join(Parcel).join(PickupPoint, PickupPoint.id == Order.pickup_point_id)
        .where(PickupPoint.host_org_id == org.id, Parcel.status.in_(TABS.get(tab, TABS["ready"])))
        .order_by(Order.created_at.desc())
    ).unique().all()
    return {"items": [order_out(o, viewer="counter") for o in rows], "total": len(rows)}


def _counter_parcel(ctx, parcel: Parcel | None) -> Parcel:
    org = ctx.require_org("host")
    if not parcel or not parcel.order.pickup_point or parcel.order.pickup_point.host_org_id != org.id:
        raise err(404, "not_found", "Ce colis n'est pas destiné à vos points de retrait")
    return parcel


@router.post("/host/pickup/receive")
def receive(body: ScanIn, ctx: Auth):
    """The counter scans the parcel brought by the courier: it is now waiting for the customer, who gets the code link."""
    p = _counter_parcel(ctx, ctx.db.scalar(select(Parcel).where(Parcel.tracking_code == body.tracking_code.strip().upper())))
    db = ctx.db
    if p.status != "AT_PICKUP_POINT":
        move_parcel(db, p, "AT_PICKUP_POINT", ctx.user.id, {"point": p.order.pickup_point_id})
        p.code_hash = code_hash(p.id, delivery_code(p.id, p.failed_attempts + 1))
        p.code_attempts, p.code_locked = 0, False
        pt = p.order.pickup_point
        send_sms(db, p.order.recipient_phone,
                 f"Silo : votre colis {p.tracking_code} vous attend chez {pt.name}, {pt.address}. Code de retrait : {tracking_url(p.tracking_token)}",
                 "READY_FOR_PICKUP", p.id)
        notify(db, f"Colis {p.tracking_code} arrivé au point de retrait {pt.name}", f"/s/shipments/{p.order_id}", org_id=p.order.seller_org_id, kind="order")
        db.commit()
    return order_out(p.order, viewer="counter")


@router.post("/host/pickup/{pid}/handover")
def handover(pid: str, body: DeliverIn, ctx: Auth):
    p = _counter_parcel(ctx, ctx.db.get(Parcel, pid))
    db = ctx.db
    if p.status != "AT_PICKUP_POINT":
        raise err(409, "bad_state", "Le colis n'est pas au point de retrait")
    if p.code_locked:
        raise err(423, "code_locked", "Code bloqué après 3 essais. La société de livraison doit le débloquer.")
    if code_hash(p.id, body.code) != p.code_hash:
        p.code_attempts += 1
        if p.code_attempts >= 3:
            p.code_locked = True
            record(db, "parcel", p.id, "CODE_LOCKED", ctx.user.id)
        db.commit()
        raise err(400, "code_invalid", f"Code incorrect. Essais restants : {max(0, 3 - p.code_attempts)}")
    if body.collected_da != p.cod_amount_da and not body.gap_reason:
        raise err(422, "gap_reason_required", "Montant différent : indiquez la raison de l'écart")
    p.collected_da = body.collected_da
    p.collection_gap_reason = body.gap_reason if body.collected_da != p.cod_amount_da else None
    p.collected_by_org_id = ctx.org.id
    move_parcel(db, p, "DELIVERED", ctx.user.id, {"collected": body.collected_da, "atPoint": p.order.pickup_point_id})
    move_order(db, p.order, "COMPLETED", ctx.user.id)
    create_order_lines(db, p.order, body.collected_da, p.collection_gap_reason, holder_org_id=ctx.org.id)
    notify(db, f"Livraison {p.order.number} retirée par le client", f"/s/shipments/{p.order_id}", org_id=p.order.seller_org_id, kind="order")
    db.commit()
    return order_out(p.order, viewer="counter")


@router.post("/host/pickup/{pid}/return")
def not_collected(pid: str, ctx: Auth):
    p = _counter_parcel(ctx, ctx.db.get(Parcel, pid))
    move_parcel(ctx.db, p, "RETURN_IN_TRANSIT", ctx.user.id, {"reason": "NOT_COLLECTED"})
    p.code_hash = None
    notify(ctx.db, f"Colis {p.tracking_code} non retiré : retour vers votre dépôt", f"/s/shipments/{p.order_id}", org_id=p.order.seller_org_id, kind="return")
    ctx.db.commit()
    return order_out(p.order, viewer="counter")


