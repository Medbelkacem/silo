from fastapi import APIRouter
from sqlalchemy import select

from ..deps import Auth, err
from ..domain.transitions import after_failure
from ..events import record
from ..models import Order, Parcel, StockLocation
from ..notify import notify
from ..schemas import DeliverIn, FailIn, ScanIn, offer_out, order_out
from ..security import code_hash, delivery_code
from ..services import move_order, move_parcel, pick_up
from ..sms import send_sms, tracking_url
from .records import create_order_lines

router = APIRouter(prefix="/courier", tags=["courier"])

def _courier(ctx):
    if not ctx.user.is_courier:
        raise err(403, "not_courier", "Activez le rôle Livreur pour voir les livraisons")


@router.get("/offers")
def offers(ctx: Auth, wilaya: int | None = None, to: int | None = None):
    """Open delivery jobs: confirmed orders whose parcel nobody has taken yet. Any courier can claim one."""
    _courier(ctx)
    stmt = (select(Order).join(Parcel).join(StockLocation, StockLocation.id == Order.location_id)
            .where(Parcel.status == "CREATED", Parcel.courier_user_id.is_(None)))
    if wilaya:
        stmt = stmt.where(StockLocation.wilaya == wilaya)
    if to:
        stmt = stmt.where(Order.wilaya == to)
    rows = ctx.db.scalars(stmt.order_by(Order.created_at)).unique().all()
    return {"items": [offer_out(o) for o in rows], "total": len(rows)}


@router.post("/offers/{pid}/claim")
def claim(pid: str, ctx: Auth):
    _courier(ctx)
    p = ctx.db.scalar(select(Parcel).where(Parcel.id == pid).with_for_update(of=Parcel))
    if not p:
        raise err(404, "not_found", "Livraison introuvable")
    if p.status != "CREATED" or p.courier_user_id:
        raise err(409, "taken", "Cette livraison vient d'être prise par un autre livreur")
    move_parcel(ctx.db, p, "ASSIGNED", ctx.user.id, {"courier": ctx.user.id, "claimed": True})
    p.courier_user_id = ctx.user.id
    ctx.db.commit()
    return mission_out(p)


@router.post("/missions/{pid}/release")
def release_mission(pid: str, ctx: Auth):
    p = _mine(ctx, pid)
    move_parcel(ctx.db, p, "CREATED", ctx.user.id, {"released": True})
    p.courier_user_id = None
    ctx.db.commit()
    return {"ok": True}


TABS = {
    "take": ["ASSIGNED"],
    "deliver": ["PICKED_UP", "OUT_FOR_DELIVERY", "DELIVERY_FAILED"],
    "returns": ["RETURN_IN_TRANSIT"],
}


def _mine(ctx, pid: str) -> Parcel:
    p = ctx.db.get(Parcel, pid)
    if not p or p.courier_user_id != ctx.user.id:
        raise err(404, "not_found", "Mission introuvable")
    return p


def mission_out(p: Parcel) -> dict:
    return order_out(p.order, viewer="courier")


@router.get("/missions")
def missions(ctx: Auth, tab: str = "take"):
    statuses = TABS.get(tab, TABS["take"])
    rows = ctx.db.scalars(select(Parcel).where(Parcel.courier_user_id == ctx.user.id, Parcel.status.in_(statuses)).order_by(Parcel.created_at)).unique().all()
    return {"items": [mission_out(p) for p in rows], "total": len(rows)}


@router.get("/missions/{pid}")
def mission(pid: str, ctx: Auth):
    return mission_out(_mine(ctx, pid))


@router.post("/scan")
def scan(body: ScanIn, ctx: Auth):
    """Scan at the stock location: ASSIGNED -> PICKED_UP, stock decrements and the reservation is released."""
    code = body.tracking_code.strip().upper()
    p = ctx.db.scalar(select(Parcel).where(Parcel.tracking_code == code))
    if not p or p.courier_user_id != ctx.user.id:
        raise err(404, "not_found", "Ce colis ne vous est pas affecté")
    if p.status == "ASSIGNED":
        move_parcel(ctx.db, p, "PICKED_UP", ctx.user.id)
        pick_up(ctx.db, p.order)
        move_order(ctx.db, p.order, "IN_DELIVERY", ctx.user.id)
        ctx.db.commit()
    return mission_out(p)


@router.post("/missions/{pid}/start")
def start(pid: str, ctx: Auth):
    p = _mine(ctx, pid)
    attempt = p.failed_attempts + 1
    move_parcel(ctx.db, p, "OUT_FOR_DELIVERY", ctx.user.id, {"attempt": attempt})
    p.code_hash = code_hash(p.id, delivery_code(p.id, attempt))
    p.code_attempts = 0
    p.code_locked = False
    # Rule 5: the SMS never carries the code; it points to the tracking page, which shows it while out for delivery.
    # Parcels going to a pickup point get their SMS when the counter scans them in.
    if not p.order.pickup_point_id:
        send_sms(ctx.db, p.order.recipient_phone,
                 f"Silo : votre colis {p.tracking_code} arrive aujourd'hui. Votre code de remise : {tracking_url(p.tracking_token)}",
                 "OUT_FOR_DELIVERY", p.id)
    ctx.db.commit()
    return mission_out(p)


@router.post("/missions/{pid}/deliver")
def deliver(pid: str, body: DeliverIn, ctx: Auth):
    p = _mine(ctx, pid)
    db = ctx.db
    if p.status != "OUT_FOR_DELIVERY":
        raise err(409, "bad_state", "Le colis n'est pas en livraison")
    if p.order.pickup_point_id:
        raise err(409, "pickup_point", "Ce colis se dépose au point de retrait : le client le retire là-bas avec son code")
    if p.code_locked:
        raise err(423, "code_locked", "Code bloqué après 3 essais. Demandez à votre société de le débloquer.")
    if code_hash(p.id, body.code) != p.code_hash:
        p.code_attempts += 1
        if p.code_attempts >= 3:
            p.code_locked = True
            record(db, "parcel", p.id, "CODE_LOCKED", ctx.user.id)
        db.commit()
        left = max(0, 3 - p.code_attempts)
        raise err(400, "code_invalid", f"Code incorrect. Essais restants : {left}")
    if body.collected_da != p.cod_amount_da and not body.gap_reason:
        raise err(422, "gap_reason_required", "Montant différent : indiquez la raison de l'écart")
    p.collected_da = body.collected_da
    p.collection_gap_reason = body.gap_reason if body.collected_da != p.cod_amount_da else None
    move_parcel(db, p, "DELIVERED", ctx.user.id, {"collected": body.collected_da, "gap": p.collection_gap_reason})
    move_order(db, p.order, "COMPLETED", ctx.user.id)
    create_order_lines(db, p.order, body.collected_da, p.collection_gap_reason)
    o = p.order
    notify(db, f"Livraison {o.number} remise au client", f"/s/shipments/{o.id}", org_id=o.seller_org_id, kind="order")
    db.commit()
    return mission_out(p)


@router.post("/missions/{pid}/fail")
def fail(pid: str, body: FailIn, ctx: Auth):
    p = _mine(ctx, pid)
    db = ctx.db
    if p.status != "OUT_FOR_DELIVERY":
        raise err(409, "bad_state", "Le colis n'est pas en livraison")
    p.failed_attempts += 1
    move_parcel(db, p, "DELIVERY_FAILED", ctx.user.id, {"reason": body.reason, "attempt": p.failed_attempts})
    if after_failure(p.failed_attempts) == "RETURN_IN_TRANSIT":
        move_parcel(db, p, "RETURN_IN_TRANSIT", ctx.user.id, {"auto": True})
        notify(db, f"Colis {p.tracking_code} : 3 échecs, retour vers votre dépôt", f"/s/shipments/{p.order_id}", org_id=p.order.seller_org_id, kind="return")
    p.code_hash = None
    db.commit()
    return mission_out(p)


@router.get("/cash")
def cash(ctx: Auth):
    rows = ctx.db.scalars(select(Parcel).where(Parcel.courier_user_id == ctx.user.id, Parcel.status == "DELIVERED",
                                               Parcel.collected_by_org_id.is_(None), Parcel.cash_received_at.is_(None))).unique().all()
    items = [{"id": p.id, "trackingCode": p.tracking_code, "collectedDa": p.collected_da, "codDa": p.cod_amount_da,
              "company": p.order.company.name} for p in rows]
    return {"items": items, "total": len(items), "sumDa": sum(i["collectedDa"] or 0 for i in items)}

