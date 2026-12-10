from datetime import UTC, datetime

from fastapi import APIRouter
from sqlalchemy import delete, func, select

from ..deps import Auth, err
from ..events import record
from ..models import Membership, Order, Parcel, Tariff, User
from ..schemas import AssignIn, CourierIn, In, TariffIn, order_out
from ..services import move_parcel

router = APIRouter(prefix="/company", tags=["company"])


def _parcel(ctx, pid: str) -> Parcel:
    org = ctx.require_org("company")
    p = ctx.db.get(Parcel, pid)
    if not p or p.company_org_id != org.id:
        raise err(404, "not_found", "Colis introuvable")
    return p


@router.get("/parcels")
def parcels(ctx: Auth, status: str | None = None):
    org = ctx.require_org("company")
    stmt = select(Order).join(Parcel).where(Parcel.company_org_id == org.id)
    if status == "open":
        stmt = stmt.where(Parcel.status.in_(["CREATED", "ASSIGNED", "PICKED_UP", "OUT_FOR_DELIVERY", "DELIVERY_FAILED", "RETURN_IN_TRANSIT"]))
    os_ = ctx.db.scalars(stmt.order_by(Order.created_at.desc())).unique().all()
    return {"items": [order_out(o, viewer="company") for o in os_], "total": len(os_)}


@router.get("/parcels/{pid}")
def parcel(pid: str, ctx: Auth):
    from ..models import Event
    p = _parcel(ctx, pid)
    events = ctx.db.scalars(select(Event).where(Event.entity == "parcel", Event.entity_id == p.id).order_by(Event.at)).all()
    return {**order_out(p.order, viewer="company"), "events": [{"action": e.action, "at": e.at.isoformat(), "data": e.data} for e in events]}


@router.post("/parcels/{pid}/assign")
def assign(pid: str, body: AssignIn, ctx: Auth):
    p = _parcel(ctx, pid)
    m = ctx.db.get(Membership, (body.courier_user_id, ctx.org.id))
    if not m or m.role != "COURIER":
        raise err(404, "not_found", "Livreur introuvable")
    if p.status == "ASSIGNED" and p.courier_user_id and p.courier_user_id != body.courier_user_id:
        raise err(409, "taken", "Un livreur a déjà pris ce colis")
    if p.status == "ASSIGNED":
        move_parcel(ctx.db, p, "CREATED", ctx.user.id, {"reassign": True})
    move_parcel(ctx.db, p, "ASSIGNED", ctx.user.id, {"courier": body.courier_user_id})
    p.courier_user_id = body.courier_user_id
    ctx.db.commit()
    return order_out(p.order, viewer="company")


@router.post("/parcels/{pid}/unlock-code")
def unlock(pid: str, ctx: Auth):
    p = _parcel(ctx, pid)
    p.code_locked = False
    p.code_attempts = 0
    record(ctx.db, "parcel", p.id, "CODE_UNLOCKED", ctx.user.id)
    ctx.db.commit()
    return order_out(p.order, viewer="company")


@router.post("/parcels/{pid}/cash-received")
def cash_received(pid: str, ctx: Auth):
    p = _parcel(ctx, pid)
    if p.status != "DELIVERED" or p.cash_received_at or p.collected_by_org_id:
        raise err(409, "bad_state", "Rien à recevoir pour ce colis")
    p.cash_received_at = datetime.now(UTC)
    record(ctx.db, "parcel", p.id, "CASH_RECEIVED", ctx.user.id, {"amount": p.collected_da})
    from ..models import SettlementLine
    for line in ctx.db.scalars(select(SettlementLine).where(SettlementLine.order_id == p.order_id, SettlementLine.kind == "COMPANY",
                                                            SettlementLine.status == "DUE")):
        line.status, line.paid_at = "PAID", p.cash_received_at
    ctx.db.commit()
    return order_out(p.order, viewer="company")


@router.get("/couriers")
def couriers(ctx: Auth):
    org = ctx.require_org("company")
    rows = ctx.db.execute(select(User, Membership).join(Membership, Membership.user_id == User.id)
                          .where(Membership.org_id == org.id, Membership.role == "COURIER")).all()
    items = []
    for u, _ in rows:
        active = ctx.db.scalar(select(func.count()).select_from(Parcel).where(
            Parcel.courier_user_id == u.id, Parcel.company_org_id == org.id,
            Parcel.status.in_(["ASSIGNED", "PICKED_UP", "OUT_FOR_DELIVERY", "DELIVERY_FAILED", "RETURN_IN_TRANSIT"])))
        items.append({"id": u.id, "name": u.name, "email": u.email, "activeParcels": active})
    return {"items": items, "total": len(items)}


@router.post("/couriers")
def add_courier(body: CourierIn, ctx: Auth):
    org = ctx.require_org("company")
    u = ctx.db.scalar(select(User).where(func.lower(User.email) == body.email.lower()))
    if not u:
        raise err(404, "no_user", "Aucun compte avec cet email. Le livreur doit d'abord créer son compte (rôle Livreur).")
    if not u.is_courier:
        raise err(409, "not_courier", "Ce compte n'a pas le rôle Livreur")
    if ctx.db.get(Membership, (u.id, org.id)):
        raise err(409, "exists", "Cette personne est déjà dans votre organisation")
    ctx.db.add(Membership(user_id=u.id, org_id=org.id, role="COURIER"))
    record(ctx.db, "organization", org.id, "COURIER_ADDED", ctx.user.id, {"user": u.id})
    ctx.db.commit()
    return couriers(ctx)


@router.delete("/couriers/{uid}")
def remove_courier(uid: str, ctx: Auth):
    org = ctx.require_org("company")
    m = ctx.db.get(Membership, (uid, org.id))
    if not m or m.role != "COURIER":
        raise err(404, "not_found", "Livreur introuvable")
    ctx.db.delete(m)
    record(ctx.db, "organization", org.id, "COURIER_REMOVED", ctx.user.id, {"user": uid})
    ctx.db.commit()
    return couriers(ctx)


def tariffs_out(ctx) -> dict:
    rows = ctx.db.scalars(select(Tariff).where(Tariff.company_org_id == ctx.org.id).order_by(Tariff.from_wilaya, Tariff.to_wilaya)).all()
    items = [{"id": str(t.id), "fromWilaya": t.from_wilaya, "toWilaya": t.to_wilaya, "feeDa": t.fee_da, "delayDays": t.delay_days} for t in rows]
    return {"items": items, "total": len(items)}


@router.get("/tariffs")
def tariffs(ctx: Auth):
    ctx.require_org("company")
    return tariffs_out(ctx)


class BulkTariffIn(In):
    from_wilaya: int
    to_wilayas: list[int]
    fee_da: int
    delay_days: int = 2


@router.post("/tariffs")
def upsert_tariffs(body: BulkTariffIn, ctx: Auth):
    org = ctx.require_org("company")
    for to in sorted(set(body.to_wilayas)):
        TariffIn(from_wilaya=body.from_wilaya, to_wilaya=to, fee_da=body.fee_da, delay_days=body.delay_days)  # validates
        t = ctx.db.scalar(select(Tariff).where(Tariff.company_org_id == org.id, Tariff.from_wilaya == body.from_wilaya, Tariff.to_wilaya == to))
        if t:
            t.fee_da, t.delay_days = body.fee_da, body.delay_days
        else:
            ctx.db.add(Tariff(company_org_id=org.id, from_wilaya=body.from_wilaya, to_wilaya=to, fee_da=body.fee_da, delay_days=body.delay_days))
    record(ctx.db, "tariff", org.id, "UPSERTED", ctx.user.id, {"from": body.from_wilaya, "to": body.to_wilayas, "fee": body.fee_da})
    ctx.db.commit()
    return tariffs_out(ctx)


@router.delete("/tariffs/{tid}")
def delete_tariff(tid: int, ctx: Auth):
    org = ctx.require_org("company")
    ctx.db.execute(delete(Tariff).where(Tariff.id == tid, Tariff.company_org_id == org.id))
    record(ctx.db, "tariff", org.id, "DELETED", ctx.user.id, {"id": tid})
    ctx.db.commit()
    return tariffs_out(ctx)


@router.get("/cash")
def cash(ctx: Auth):
    org = ctx.require_org("company")
    rows = ctx.db.scalars(select(Parcel).where(Parcel.company_org_id == org.id, Parcel.status == "DELIVERED").order_by(Parcel.created_at.desc())).unique().all()
    by: dict[str, dict] = {}
    for p in rows:
        if p.collected_by_org_id:  # collected at a pickup point: settled through settlement lines, not handed over by a courier
            continue
        key = p.courier_user_id or "-"
        c = by.setdefault(key, {"id": key, "courier": p.courier.name if p.courier else "", "pendingDa": 0, "receivedDa": 0, "parcels": []})
        amt = p.collected_da or 0
        if p.cash_received_at:
            c["receivedDa"] += amt
        else:
            c["pendingDa"] += amt
        c["parcels"].append({"id": p.id, "trackingCode": p.tracking_code, "collectedDa": p.collected_da, "codDa": p.cod_amount_da,
                             "gapReason": p.collection_gap_reason, "received": bool(p.cash_received_at)})
    return {"items": list(by.values()), "total": len(by)}
