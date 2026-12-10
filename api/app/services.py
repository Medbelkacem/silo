"""Order and parcel transitions. Every change writes an append-only event."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from .deps import err
from .domain.transitions import TransitionError, check
from .events import record
from .models import Order, Parcel, StockLevel


def move_order(db: Session, o: Order, dst: str, actor: str, data: dict | None = None) -> None:
    try:
        check("order", o.status, dst)
    except TransitionError as e:
        raise err(409, "bad_transition", str(e))
    record(db, "order", o.id, dst, actor, {"from": o.status, **(data or {})})
    o.status = dst


def move_parcel(db: Session, p: Parcel, dst: str, actor: str, data: dict | None = None) -> None:
    try:
        check("parcel", p.status, dst)
    except TransitionError as e:
        raise err(409, "bad_transition", str(e))
    record(db, "parcel", p.id, dst, actor, {"from": p.status, **(data or {})})
    p.status = dst


def locked_levels(db: Session, o: Order) -> list[tuple[StockLevel, int]]:
    """Row-lock the stock rows of an order (prevents negative stock under concurrency)."""
    out = []
    for it in sorted(o.items, key=lambda i: i.product_id):
        lv = db.scalar(
            select(StockLevel)
            .where(StockLevel.product_id == it.product_id, StockLevel.location_id == o.location_id)
            .with_for_update(of=StockLevel)
        )
        if not lv:
            raise err(409, "no_stock_row", "Stock introuvable à ce lieu")
        out.append((lv, it.qty))
    return out


def reserve(db: Session, o: Order) -> None:
    for lv, qty in locked_levels(db, o):
        if lv.stock_qty - lv.reserved_qty < qty:
            raise err(409, "insufficient_stock", "Stock insuffisant pour confirmer")
        lv.reserved_qty += qty


def release(db: Session, o: Order) -> None:
    for lv, qty in locked_levels(db, o):
        lv.reserved_qty = max(0, lv.reserved_qty - qty)


def pick_up(db: Session, o: Order) -> None:
    for lv, qty in locked_levels(db, o):
        lv.stock_qty -= qty
        lv.reserved_qty = max(0, lv.reserved_qty - qty)


def restore(db: Session, o: Order) -> None:
    for lv, qty in locked_levels(db, o):
        lv.stock_qty += qty


def move(db: Session, machine: str, obj, dst: str, actor: str | None, data: dict | None = None, entity: str | None = None) -> None:
    """Generic guarded transition for any entity with a `status` column."""
    try:
        check(machine, obj.status, dst)
    except TransitionError as e:
        raise err(409, "bad_transition", str(e))
    record(db, entity or machine, obj.id, dst, actor, {"from": obj.status, **(data or {})})
    obj.status = dst
