"""State machines (brief §9). Mirrors web/src/lib/domain/transitions.ts."""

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
    "PICKED_UP": {"OUT_FOR_DELIVERY"},
    "OUT_FOR_DELIVERY": {"DELIVERED", "DELIVERY_FAILED"},
    "DELIVERY_FAILED": {"OUT_FOR_DELIVERY", "RETURN_IN_TRANSIT"},
    "RETURN_IN_TRANSIT": {"RETURNED"},
    "DELIVERED": set(), "RETURNED": set(), "CANCELLED": set(),
}

MACHINES = {"order": ORDER, "parcel": PARCEL}


class TransitionError(Exception):
    pass


def can(machine: str, src: str, dst: str) -> bool:
    return dst in MACHINES[machine].get(src, set())


def check(machine: str, src: str, dst: str) -> None:
    if not can(machine, src, dst):
        raise TransitionError(f"{machine}: {src} -> {dst} interdit")


def after_failure(failed_attempts: int) -> str:
    return "RETURN_IN_TRANSIT" if failed_attempts >= MAX_DELIVERY_ATTEMPTS else "DELIVERY_FAILED"
