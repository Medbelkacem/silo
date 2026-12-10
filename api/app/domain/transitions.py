"""Allowed status changes. Keep in sync with web/src/lib/domain/transitions.ts."""

MAX_DELIVERY_ATTEMPTS = 3

ORDER = {
    "PLACED": {"CONFIRMED", "REJECTED", "CANCELLED"},
    "CONFIRMED": {"IN_DELIVERY", "CANCELLED"},
    "IN_DELIVERY": {"COMPLETED", "RETURNED"},
    "REJECTED": set(), "CANCELLED": set(), "COMPLETED": set(), "RETURNED": set(),
}

PARCEL = {
    "CREATED": {"ASSIGNED", "CANCELLED"},
    "ASSIGNED": {"PICKED_UP", "CREATED", "CANCELLED"},
    "PICKED_UP": {"OUT_FOR_DELIVERY", "AT_PICKUP_POINT"},
    "OUT_FOR_DELIVERY": {"DELIVERED", "DELIVERY_FAILED", "AT_PICKUP_POINT"},
    # Pickup point: the counter scans the parcel in; the customer collects it with the code, or it goes back.
    "AT_PICKUP_POINT": {"DELIVERED", "RETURN_IN_TRANSIT"},
    "DELIVERY_FAILED": {"OUT_FOR_DELIVERY", "RETURN_IN_TRANSIT"},
    "RETURN_IN_TRANSIT": {"RETURNED"},
    "DELIVERED": set(), "RETURNED": set(), "CANCELLED": set(),
}

REQUEST = {
    "OPEN": {"MATCHED", "EXPIRED", "CLOSED"},
    "MATCHED": {"CLOSED", "EXPIRED"},
    "EXPIRED": set(), "CLOSED": set(),
}

OFFER = {
    "SENT": {"ACCEPTED", "DECLINED", "WITHDRAWN", "EXPIRED"},
    "ACCEPTED": set(), "DECLINED": set(), "WITHDRAWN": set(), "EXPIRED": set(),
}

BOOKING = {
    "REQUESTED": {"ACCEPTED", "DECLINED", "CANCELLED"},
    "ACCEPTED": {"ACTIVE", "CANCELLED"},
    "ACTIVE": {"ENDED", "CANCELLED"},
    "DECLINED": set(), "CANCELLED": set(), "ENDED": set(),
}

STOCK_TRANSFER = {
    "CREATED": {"IN_TRANSIT", "CANCELLED"},
    "IN_TRANSIT": {"RECEIVED", "CANCELLED"},
    "RECEIVED": set(), "CANCELLED": set(),
}

MACHINES = {"order": ORDER, "parcel": PARCEL, "request": REQUEST, "offer": OFFER, "booking": BOOKING, "stockTransfer": STOCK_TRANSFER}


class TransitionError(Exception):
    pass


def can(machine: str, src: str, dst: str) -> bool:
    return dst in MACHINES[machine].get(src, set())


def check(machine: str, src: str, dst: str) -> None:
    if not can(machine, src, dst):
        raise TransitionError(f"{machine}: {src} -> {dst} interdit")


def after_failure(failed_attempts: int) -> str:
    return "RETURN_IN_TRANSIT" if failed_attempts >= MAX_DELIVERY_ATTEMPTS else "DELIVERY_FAILED"
