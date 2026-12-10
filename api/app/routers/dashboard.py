"""Per-role dashboard figures. Every number is computed from real rows, never invented."""

from datetime import UTC, datetime, timedelta

from fastapi import APIRouter
from sqlalchemy import func, select

from ..deps import Auth, err
from ..models import (
    Booking,
    Dispute,
    Event,
    Offer,
    Order,
    Organization,
    Parcel,
    Product,
    Request,
    RequestMatch,
    SettlementLine,
    Space,
    StockLevel,
    StockTransfer,
    Tariff,
    User,
)

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


def _today() -> datetime:
    now = datetime.now(UTC) + timedelta(hours=1)  # Africa/Algiers, no DST
    return (now.replace(hour=0, minute=0, second=0, microsecond=0) - timedelta(hours=1))


def _month() -> datetime:
    t = _today() + timedelta(hours=1)
    return t.replace(day=1) - timedelta(hours=1)


def _count(db, stmt) -> int:
    return db.scalar(select(func.count()).select_from(stmt.subquery())) or 0


def _delivered_since(db, since: datetime, *where) -> list[str]:
    """Parcel ids delivered since a time, from the append-only event log (the real delivery moment)."""
    ids = select(Event.entity_id).where(Event.entity == "parcel", Event.action == "DELIVERED", Event.at >= since)
    return list(db.scalars(select(Parcel.id).where(Parcel.id.in_(ids), *where)))


def _sum(db, col, *where) -> int:
    return int(db.scalar(select(func.coalesce(func.sum(col), 0)).where(*where)) or 0)


@router.get("/buyer")
def buyer(ctx: Auth):
    org = ctx.require_org("buyer")
    db = ctx.db
    mine = Order.buyer_org_id == org.id
    done = (Order.status == "COMPLETED", mine)
    return {
        "openOrders": _count(db, select(Order.id).where(mine, Order.status.in_(["PLACED", "CONFIRMED", "IN_DELIVERY"]))),
        "toConfirm": _count(db, select(Order.id).where(mine, Order.status == "PLACED")),
        "completedMonth": _count(db, select(Order.id).where(*done, Order.created_at >= _month())),
        "spentDa": _sum(db, Order.goods_total_da + Order.delivery_fee_da, *done),
        "marginDa": _sum(db, Order.resale_total_da - Order.goods_total_da, *done, Order.destination == "CUSTOMER"),
        "customers": _count(db, select(Order.recipient_phone).where(mine, Order.destination == "CUSTOMER").distinct()),
        "openRequests": _count(db, select(Request.id).where(Request.buyer_org_id == org.id, Request.status.in_(["OPEN", "MATCHED"]))),
        "offersToReview": _count(db, select(Offer.id).join(Request).where(Request.buyer_org_id == org.id, Offer.status == "SENT")),
        "bookings": _count(db, select(Booking.id).where(Booking.merchant_org_id == org.id, Booking.status.in_(["REQUESTED", "ACCEPTED", "ACTIVE"]))),
        "toReceiveDa": _sum(db, SettlementLine.amount_da, SettlementLine.party_org_id == org.id, SettlementLine.status == "DUE"),
    }


@router.get("/seller")
def seller(ctx: Auth):
    org = ctx.require_org("seller")
    db = ctx.db
    mine = Order.seller_org_id == org.id
    levels = db.execute(
        select(Product.id, Product.name, Product.unit, func.sum(StockLevel.stock_qty - StockLevel.reserved_qty).label("avail"),
               func.min(StockLevel.low_stock_at).label("low"))
        .join(StockLevel, StockLevel.product_id == Product.id)
        .where(Product.seller_org_id == org.id, Product.status == "PUBLISHED")
        .group_by(Product.id)
    ).all()
    low = sorted([r for r in levels if r.avail < r.low], key=lambda r: r.avail)
    return {
        "toConfirm": _count(db, select(Order.id).where(mine, Order.status == "PLACED")),
        "inDelivery": _count(db, select(Order.id).where(mine, Order.status.in_(["CONFIRMED", "IN_DELIVERY"]))),
        "completedMonth": _count(db, select(Order.id).where(mine, Order.status == "COMPLETED", Order.created_at >= _month())),
        "revenueMonthDa": _sum(db, Order.goods_total_da, mine, Order.status == "COMPLETED", Order.created_at >= _month()),
        "returnsPending": _count(db, select(Parcel.id).join(Order).where(mine, Parcel.status == "RETURN_IN_TRANSIT")),
        "published": _count(db, select(Product.id).where(Product.seller_org_id == org.id, Product.status == "PUBLISHED")),
        "drafts": _count(db, select(Product.id).where(Product.seller_org_id == org.id, Product.status == "DRAFT")),
        "incomingRequests": _count(db, select(Request.id).join(RequestMatch).where(RequestMatch.org_id == org.id, RequestMatch.muted.is_(False),
                                                                                  Request.status.in_(["OPEN", "MATCHED"]))),
        "offersSent": _count(db, select(Offer.id).where(Offer.seller_org_id == org.id, Offer.status == "SENT")),
        "toReceiveDa": _sum(db, SettlementLine.amount_da, SettlementLine.party_org_id == org.id, SettlementLine.payer_org_id != org.id,
                            SettlementLine.status == "DUE"),
        "lowStock": [{"id": r.id, "name": r.name, "unit": r.unit, "available": int(r.avail)} for r in low[:6]],
    }


@router.get("/host")
def host(ctx: Auth):
    org = ctx.require_org("host")
    db = ctx.db
    mine = Space.host_org_id == org.id
    return {
        "published": _count(db, select(Space.id).where(mine, Space.status == "PUBLISHED")),
        "drafts": _count(db, select(Space.id).where(mine, Space.status == "DRAFT")),
        "surfaceM2": _sum(db, Space.surface_m2, mine, Space.status == "PUBLISHED"),
        "pallets": _sum(db, Space.pallet_positions, mine, Space.status == "PUBLISHED"),
        "listedMonthlyDa": _sum(db, Space.price_per_month_da, mine, Space.status == "PUBLISHED"),
        "bookingsToReview": _count(db, select(Booking.id).join(Space).where(mine, Booking.status == "REQUESTED")),
        "activeBookings": _count(db, select(Booking.id).join(Space).where(mine, Booking.status.in_(["ACCEPTED", "ACTIVE"]))),
        "transfersIncoming": _count(db, select(StockTransfer.id).join(Booking).join(Space).where(mine, StockTransfer.status.in_(["CREATED", "IN_TRANSIT"]))),
        "usedM2": _sum(db, Booking.surface_m2, Booking.space_id.in_(select(Space.id).where(mine)), Booking.status.in_(["ACCEPTED", "ACTIVE"])),
        "feesDueDa": _sum(db, SettlementLine.amount_da, SettlementLine.party_org_id == org.id, SettlementLine.status == "DUE"),
        "incomingRequests": _count(db, select(Request.id).join(RequestMatch).where(RequestMatch.org_id == org.id, RequestMatch.muted.is_(False),
                                                                                  Request.status.in_(["OPEN", "MATCHED"]))),
    }


@router.get("/company")
def company(ctx: Auth):
    org = ctx.require_org("company")
    db = ctx.db
    mine = Parcel.company_org_id == org.id
    return {
        "toAssign": _count(db, select(Parcel.id).where(mine, Parcel.status == "CREATED")),
        "inProgress": _count(db, select(Parcel.id).where(mine, Parcel.status.in_(["ASSIGNED", "PICKED_UP", "OUT_FOR_DELIVERY", "DELIVERY_FAILED"]))),
        "deliveredToday": len(_delivered_since(db, _today(), mine)),
        "returns": _count(db, select(Parcel.id).where(mine, Parcel.status == "RETURN_IN_TRANSIT")),
        "cashPendingDa": _sum(db, Parcel.collected_da, mine, Parcel.status == "DELIVERED", Parcel.cash_received_at.is_(None)),
        "feesMonthDa": _sum(db, Order.delivery_fee_da, Order.company_org_id == org.id, Order.status == "COMPLETED", Order.created_at >= _month()),
        "tariffs": _count(db, select(Tariff.id).where(Tariff.company_org_id == org.id)),
        "lockedCodes": _count(db, select(Parcel.id).where(mine, Parcel.code_locked.is_(True))),
    }


@router.get("/courier")
def courier(ctx: Auth):
    if not ctx.user.is_courier:
        raise err(403, "not_courier", "Rôle Livreur non activé")
    db = ctx.db
    mine = Parcel.courier_user_id == ctx.user.id
    delivered = (mine, Parcel.status == "DELIVERED")
    return {
        "offers": _count(db, select(Parcel.id).where(Parcel.status == "CREATED", Parcel.courier_user_id.is_(None))),
        "toPickUp": _count(db, select(Parcel.id).where(mine, Parcel.status == "ASSIGNED")),
        "toDeliver": _count(db, select(Parcel.id).where(mine, Parcel.status.in_(["PICKED_UP", "OUT_FOR_DELIVERY", "DELIVERY_FAILED"]))),
        "deliveredTotal": _count(db, select(Parcel.id).where(*delivered)),
        "deliveredToday": len(_delivered_since(db, _today(), mine)),
        "earningsMonthDa": _sum(db, Order.delivery_fee_da, Order.id.in_(
            select(Parcel.order_id).where(Parcel.id.in_(_delivered_since(db, _month(), mine))))),
        "cashToHandDa": _sum(db, Parcel.collected_da, *delivered, Parcel.cash_received_at.is_(None)),
    }


@router.get("/admin")
def admin(ctx: Auth):
    if not ctx.user.is_admin:
        raise err(403, "forbidden", "Réservé à l'équipe Silo")
    db = ctx.db
    return {
        "users": _count(db, select(User.id)),
        "orgs": _count(db, select(Organization.id)),
        "pending": _count(db, select(Organization.id).where(Organization.verification == "PENDING")),
        "products": _count(db, select(Product.id).where(Product.status == "PUBLISHED")),
        "spaces": _count(db, select(Space.id).where(Space.status == "PUBLISHED")),
        "ordersMonth": _count(db, select(Order.id).where(Order.created_at >= _month())),
        "deliveredMonth": _count(db, select(Order.id).where(Order.status == "COMPLETED", Order.created_at >= _month())),
        "gmvMonthDa": _sum(db, Order.goods_total_da, Order.status == "COMPLETED", Order.created_at >= _month()),
        "openDisputes": _count(db, select(Dispute.id).where(Dispute.status == "OPEN")),
        "openRequests": _count(db, select(Request.id).where(Request.status.in_(["OPEN", "MATCHED"]))),
        "activeBookings": _count(db, select(Booking.id).where(Booking.status.in_(["ACCEPTED", "ACTIVE"]))),
    }
