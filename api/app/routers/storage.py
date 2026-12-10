"""Space bookings, storage agreements, stock transfers into a booked space, and orders the host prepares (flows D, E)."""

import secrets
from datetime import date

from fastapi import APIRouter
from pydantic import Field
from sqlalchemy import select

from ..deps import Auth, err
from ..events import record
from ..models import (
    Booking,
    Order,
    Organization,
    Product,
    SettlementLine,
    Space,
    StockLevel,
    StockLocation,
    StockTransfer,
    TransferItem,
)
from ..notify import notify
from ..schemas import In, order_out
from ..services import move

router = APIRouter(tags=["storage"])


def add_months(d: date, n: int) -> date:
    y, m = divmod(d.month - 1 + n, 12)
    return date(d.year + y, m + 1, min(d.day, 28))


def overlaps(a_start: date, a_months: int, b_start: date, b_months: int) -> bool:
    return a_start < add_months(b_start, b_months) and b_start < add_months(a_start, a_months)


def occupancy(db, space: Space, start: date, months: int, exclude: str | None = None) -> tuple[int, int]:
    """Surface and pallets already committed (ACCEPTED/ACTIVE bookings) over the period."""
    rows = db.scalars(select(Booking).where(Booking.space_id == space.id, Booking.status.in_(["ACCEPTED", "ACTIVE"]))).all()
    used = [b for b in rows if b.id != exclude and overlaps(b.start_date, b.months, start, months)]
    return sum(b.surface_m2 or 0 for b in used), sum(b.pallets or 0 for b in used)


def booking_out(b: Booking, *, viewer: str) -> dict:
    s = b.space
    show_address = b.status in ("ACCEPTED", "ACTIVE", "ENDED")  # rule 7
    return {
        "id": b.id, "status": b.status, "createdAt": b.created_at.isoformat(), "startDate": b.start_date.isoformat(),
        "endDate": add_months(b.start_date, b.months).isoformat(), "months": b.months, "surfaceM2": b.surface_m2, "pallets": b.pallets,
        "priceDa": b.price_da, "totalDa": b.price_da * b.months, "message": b.message, "agreement": b.agreement,
        "locationId": b.location_id,
        "space": {"id": s.id, "title": s.title, "type": s.type, "wilaya": s.wilaya, "commune": s.commune,
                  "address": s.address if show_address else None, "host": s.host.name, "hostId": s.host_org_id},
        "merchant": {"id": b.merchant.id, "name": b.merchant.name},
    }


# ------------------------------------------------------------- merchant (buyer or seller org)

def _merchant(ctx) -> Organization:
    if not ctx.org or not (ctx.org.is_buyer or ctx.org.is_seller):
        raise err(403, "forbidden", "Réservé aux acheteurs et vendeurs")
    return ctx.org


class BookingIn(In):
    space_id: str
    surface_m2: int | None = Field(default=None, gt=0)
    pallets: int | None = Field(default=None, gt=0)
    start_date: date
    months: int = Field(ge=1, le=120)
    message: str = Field(default="", max_length=500)


@router.post("/merchant/bookings")
def request_booking(body: BookingIn, ctx: Auth):
    org = _merchant(ctx)
    db = ctx.db
    s = db.get(Space, body.space_id)
    if not s or s.status != "PUBLISHED" or s.host.verification != "VERIFIED":
        raise err(404, "not_found", "Espace introuvable")
    if not body.surface_m2 and not body.pallets:
        raise err(422, "size_required", "Indiquez une surface ou un nombre de palettes")
    if body.months < s.min_term_months:
        raise err(422, "min_term", f"Engagement minimum : {s.min_term_months} mois")
    if body.start_date < date.today():
        raise err(422, "past_date", "La date de début est passée")
    # Price: pro rata of the listed monthly price on the requested share of the space.
    share = 1.0
    if body.surface_m2 and s.surface_m2:
        share = min(1.0, body.surface_m2 / s.surface_m2)
    elif body.pallets and s.pallet_positions:
        share = min(1.0, body.pallets / s.pallet_positions)
    b = Booking(space_id=s.id, merchant_org_id=org.id, surface_m2=body.surface_m2, pallets=body.pallets, start_date=body.start_date,
                months=body.months, price_da=round(s.price_per_month_da * share), message=body.message)
    db.add(b)
    db.flush()
    record(db, "booking", b.id, "REQUESTED", ctx.user.id)
    notify(db, f"Demande de réservation : {s.title}", "/h/bookings", org_id=s.host_org_id, kind="booking")
    db.commit()
    return booking_out(b, viewer="merchant")


@router.get("/merchant/bookings")
def my_bookings(ctx: Auth):
    org = _merchant(ctx)
    rows = ctx.db.scalars(select(Booking).where(Booking.merchant_org_id == org.id).order_by(Booking.created_at.desc())).all()
    return {"items": [booking_out(b, viewer="merchant") for b in rows], "total": len(rows)}


@router.post("/merchant/bookings/{bid}/cancel")
def cancel_booking(bid: str, ctx: Auth):
    org = _merchant(ctx)
    b = ctx.db.get(Booking, bid)
    if not b or b.merchant_org_id != org.id:
        raise err(404, "not_found", "Réservation introuvable")
    move(ctx.db, "booking", b, "CANCELLED", ctx.user.id)
    notify(ctx.db, f"Réservation annulée par {org.name}", "/h/bookings", org_id=b.space.host_org_id, kind="booking")
    ctx.db.commit()
    return booking_out(b, viewer="merchant")


class TransferItemIn(In):
    product_id: str
    qty: int = Field(gt=0)


class TransferIn(In):
    booking_id: str
    from_location_id: str
    items: list[TransferItemIn] = Field(min_length=1, max_length=50)


def transfer_out(t: StockTransfer) -> dict:
    return {
        "id": t.id, "reference": t.reference, "status": t.status, "createdAt": t.created_at.isoformat(),
        "bookingId": t.booking_id, "space": {"id": t.booking.space.id, "title": t.booking.space.title, "commune": t.booking.space.commune,
                                              "wilaya": t.booking.space.wilaya},
        "merchant": t.booking.merchant.name,
        "from": {"name": t.from_location.name, "wilaya": t.from_location.wilaya, "commune": t.from_location.commune},
        "items": [{"productId": i.product_id, "name": i.product_name, "qtySent": i.qty_sent, "qtyReceived": i.qty_received} for i in t.items],
    }


@router.post("/merchant/transfers")
def create_transfer(body: TransferIn, ctx: Auth):
    org = ctx.require_org("seller")
    db = ctx.db
    b = db.get(Booking, body.booking_id)
    if not b or b.merchant_org_id != org.id or b.status not in ("ACCEPTED", "ACTIVE") or not b.location_id:
        raise err(409, "booking_not_ready", "La réservation doit être acceptée")
    src = db.get(StockLocation, body.from_location_id)
    if not src or src.org_id != org.id or src.id == b.location_id:
        raise err(404, "not_found", "Lieu de départ introuvable")
    items = []
    for it in body.items:
        p = db.get(Product, it.product_id)
        if not p or p.seller_org_id != org.id:
            raise err(404, "not_found", "Produit introuvable")
        items.append(TransferItem(product_id=p.id, product_name=p.name, qty_sent=it.qty))
    t = StockTransfer(merchant_org_id=org.id, booking_id=b.id, from_location_id=src.id, to_location_id=b.location_id,
                      reference=f"TRF-{secrets.randbelow(10**6):06d}", items=items)
    db.add(t)
    db.flush()
    record(db, "stockTransfer", t.id, "CREATED", ctx.user.id)
    db.commit()
    return transfer_out(t)


@router.get("/merchant/transfers")
def my_transfers(ctx: Auth):
    org = ctx.require_org("seller")
    rows = ctx.db.scalars(select(StockTransfer).where(StockTransfer.merchant_org_id == org.id).order_by(StockTransfer.created_at.desc())).all()
    return {"items": [transfer_out(t) for t in rows], "total": len(rows)}


def _lock(db, product_id: str, location_id: str, create: bool = False) -> StockLevel | None:
    lv = db.scalar(select(StockLevel).where(StockLevel.product_id == product_id, StockLevel.location_id == location_id).with_for_update(of=StockLevel))
    if not lv and create:
        lv = StockLevel(product_id=product_id, location_id=location_id, stock_qty=0, reserved_qty=0)
        db.add(lv)
        db.flush()
    return lv


@router.post("/merchant/transfers/{tid}/ship")
def ship(tid: str, ctx: Auth):
    """Goods leave the merchant's location: source stock decrements now (row locks)."""
    org = ctx.require_org("seller")
    db = ctx.db
    t = db.get(StockTransfer, tid)
    if not t or t.merchant_org_id != org.id:
        raise err(404, "not_found", "Transfert introuvable")
    move(db, "stockTransfer", t, "IN_TRANSIT", ctx.user.id)
    for it in t.items:
        lv = _lock(db, it.product_id, t.from_location_id)
        if not lv or lv.stock_qty - lv.reserved_qty < it.qty_sent:
            raise err(409, "insufficient_stock", f"Stock insuffisant pour {it.product_name}")
        lv.stock_qty -= it.qty_sent
    notify(db, f"Arrivage en route : {t.reference} ({org.name})", "/h/transfers", org_id=t.booking.space.host_org_id, kind="transfer")
    db.commit()
    return transfer_out(t)


@router.post("/merchant/transfers/{tid}/cancel")
def cancel_transfer(tid: str, ctx: Auth):
    org = ctx.require_org("seller")
    db = ctx.db
    t = db.get(StockTransfer, tid)
    if not t or t.merchant_org_id != org.id:
        raise err(404, "not_found", "Transfert introuvable")
    was_in_transit = t.status == "IN_TRANSIT"
    move(db, "stockTransfer", t, "CANCELLED", ctx.user.id)
    if was_in_transit:
        for it in t.items:
            _lock(db, it.product_id, t.from_location_id).stock_qty += it.qty_sent
    db.commit()
    return transfer_out(t)


# ------------------------------------------------------------- host

def _host_booking(ctx, bid: str) -> Booking:
    org = ctx.require_org("host")
    b = ctx.db.get(Booking, bid)
    if not b or b.space.host_org_id != org.id:
        raise err(404, "not_found", "Réservation introuvable")
    return b


@router.get("/host/bookings")
def host_bookings(ctx: Auth):
    org = ctx.require_org("host")
    rows = ctx.db.scalars(select(Booking).join(Space).where(Space.host_org_id == org.id).order_by(Booking.created_at.desc())).all()
    return {"items": [booking_out(b, viewer="host") for b in rows], "total": len(rows)}


@router.post("/host/bookings/{bid}/accept")
def accept_booking(bid: str, ctx: Auth):
    b = _host_booking(ctx, bid)
    db = ctx.db
    s = db.scalar(select(Space).where(Space.id == b.space_id).with_for_update(of=Space))
    used_m2, used_pal = occupancy(db, s, b.start_date, b.months, exclude=b.id)
    if b.surface_m2 and s.surface_m2 and used_m2 + b.surface_m2 > s.surface_m2:
        raise err(409, "capacity", f"Capacité dépassée : {s.surface_m2 - used_m2} m² libres sur la période")
    if b.pallets and s.pallet_positions and used_pal + b.pallets > s.pallet_positions:
        raise err(409, "capacity", f"Capacité dépassée : {s.pallet_positions - used_pal} palettes libres sur la période")
    move(db, "booking", b, "ACCEPTED", ctx.user.id)
    size = f"{b.surface_m2} m²" if b.surface_m2 else f"{b.pallets} palettes"
    b.agreement = (
        f"Accord de stockage entre {s.host.name} (hôte) et {b.merchant.name} (marchand). Espace : {s.title}, {s.commune}. "
        f"Volume : {size}. Du {b.start_date.isoformat()} pour {b.months} mois. Loyer : {b.price_da} DA par mois. "
        f"Services : {', '.join(s.services or []) or 'aucun'}. Enregistrement Silo, sans signature légale (v1)."
    )
    loc = StockLocation(org_id=b.merchant_org_id, kind="HOST_SPACE", name=f"{s.title} ({s.host.name})", wilaya=s.wilaya,
                        commune=s.commune, address=s.address or s.commune, space_id=s.id)
    db.add(loc)
    db.flush()
    b.location_id = loc.id
    record(db, "booking", b.id, "AGREEMENT_RECORDED", ctx.user.id)
    notify(db, f"Réservation acceptée : {s.title}", "/b/bookings", org_id=b.merchant_org_id, kind="booking")
    db.commit()
    return booking_out(b, viewer="host")


@router.post("/host/bookings/{bid}/decline")
def decline_booking(bid: str, ctx: Auth):
    b = _host_booking(ctx, bid)
    move(ctx.db, "booking", b, "DECLINED", ctx.user.id)
    notify(ctx.db, f"Réservation refusée : {b.space.title}", "/b/bookings", org_id=b.merchant_org_id, kind="booking")
    ctx.db.commit()
    return booking_out(b, viewer="host")


@router.post("/host/bookings/{bid}/end")
def end_booking(bid: str, ctx: Auth):
    b = _host_booking(ctx, bid)
    move(ctx.db, "booking", b, "ENDED", ctx.user.id)
    ctx.db.commit()
    return booking_out(b, viewer="host")


@router.get("/host/spaces/{sid}/occupancy")
def space_occupancy(sid: str, ctx: Auth):
    org = ctx.require_org("host")
    s = ctx.db.get(Space, sid)
    if not s or s.host_org_id != org.id:
        raise err(404, "not_found", "Espace introuvable")
    rows = ctx.db.scalars(select(Booking).where(Booking.space_id == s.id, Booking.status.in_(["REQUESTED", "ACCEPTED", "ACTIVE"]))
                          .order_by(Booking.start_date)).all()
    used_m2, used_pal = occupancy(ctx.db, s, date.today(), 1)
    return {"surfaceM2": s.surface_m2, "pallets": s.pallet_positions, "usedM2": used_m2, "usedPallets": used_pal,
            "bookings": [booking_out(b, viewer="host") for b in rows]}


@router.get("/host/transfers")
def host_transfers(ctx: Auth):
    org = ctx.require_org("host")
    rows = ctx.db.scalars(select(StockTransfer).join(Booking).join(Space).where(Space.host_org_id == org.id)
                          .order_by(StockTransfer.created_at.desc())).all()
    return {"items": [transfer_out(t) for t in rows], "total": len(rows)}


class ReceiveItemIn(In):
    product_id: str
    qty_received: int = Field(ge=0)


class ReceiveIn(In):
    items: list[ReceiveItemIn]


@router.post("/host/transfers/{tid}/receive")
def receive(tid: str, body: ReceiveIn, ctx: Auth):
    """Host scans the goods in and confirms quantities; differences are recorded; stock appears at the space."""
    org = ctx.require_org("host")
    db = ctx.db
    t = db.get(StockTransfer, tid)
    if not t or t.booking.space.host_org_id != org.id:
        raise err(404, "not_found", "Transfert introuvable")
    move(db, "stockTransfer", t, "RECEIVED", ctx.user.id)
    got = {i.product_id: i.qty_received for i in body.items}
    diffs = []
    for it in t.items:
        it.qty_received = got.get(it.product_id, it.qty_sent)
        if it.qty_received != it.qty_sent:
            diffs.append({"product": it.product_name, "sent": it.qty_sent, "received": it.qty_received})
        lv = _lock(db, it.product_id, t.to_location_id, create=True)
        lv.stock_qty += it.qty_received
    if diffs:
        record(db, "stockTransfer", t.id, "DIFFERENCES", ctx.user.id, {"items": diffs})
    b = t.booking
    if b.status == "ACCEPTED":
        move(db, "booking", b, "ACTIVE", ctx.user.id)
        for i in range(b.months):  # monthly host fees (record only)
            db.add(SettlementLine(booking_id=b.id, party_org_id=org.id, payer_org_id=b.merchant_org_id, kind="HOST_FEE",
                                  amount_da=b.price_da, due_date=add_months(b.start_date, i), note=f"Loyer mois {i + 1}/{b.months}"))
    notify(db, f"Arrivage reçu : {t.reference}" + (" (écarts)" if diffs else ""), "/s/transfers", org_id=t.merchant_org_id, kind="transfer")
    db.commit()
    return transfer_out(t)


@router.get("/host/orders")
def host_orders(ctx: Auth):
    """Orders that ship from stock hosted in my spaces: I prepare them and hand them to couriers."""
    org = ctx.require_org("host")
    rows = ctx.db.scalars(
        select(Order).join(StockLocation, StockLocation.id == Order.location_id).join(Space, Space.id == StockLocation.space_id)
        .where(Space.host_org_id == org.id, Order.status.in_(["CONFIRMED", "IN_DELIVERY", "COMPLETED", "RETURNED"]))
        .order_by(Order.created_at.desc())
    ).unique().all()
    return {"items": [order_out(o, viewer="seller") for o in rows], "total": len(rows)}


