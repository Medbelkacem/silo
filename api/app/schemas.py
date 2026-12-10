"""Input models (validated) and output serializers (camelCase dicts)."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field
from pydantic.alias_generators import to_camel

from .models import Order, Organization, Parcel, Product, Space, StockLevel, User
from .ref import point


class In(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, extra="forbid", str_strip_whitespace=True)


Role = Literal["buyer", "seller", "host", "company", "courier"]
Wilaya = Field(ge=1, le=58)
Phone = Field(pattern=r"^0[567]\d{8}$")


class Register(In):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    name: str = Field(min_length=2, max_length=80)
    org_name: str | None = Field(default=None, max_length=120)
    wilaya: int | None = Field(default=None, ge=1, le=58)
    roles: list[Role] = Field(min_length=1, max_length=1)  # one account = one role


class Login(In):
    email: EmailStr
    password: str = Field(max_length=128)


class TierIn(In):
    min_qty: int = Field(gt=0)
    unit_price_da: int = Field(ge=0, le=10**9)


class ProductIn(In):
    sku: str = Field(min_length=1, max_length=60)
    name: str = Field(min_length=2, max_length=160)
    description: str = Field(default="", max_length=4000)
    brand: str = Field(default="", max_length=80)
    category_id: str
    photo_url: str | None = Field(default=None, max_length=500, pattern=r"^https://")
    weight_g: int = Field(default=0, ge=0)
    contents: str = Field(default="", max_length=200)
    unit: str = Field(default="piece", max_length=20)
    min_order_qty: int = Field(default=1, gt=0)
    show_exact_stock: bool = False
    tiers: list[TierIn] = Field(min_length=1, max_length=6)
    stock_qty: int = Field(ge=0)
    location_id: str | None = None
    location_name: str | None = Field(default=None, max_length=120)
    location_wilaya: int | None = Field(default=None, ge=1, le=58)
    location_commune: str | None = Field(default=None, max_length=80)
    location_address: str | None = Field(default=None, max_length=240)
    publish: bool = True


class StockIn(In):
    location_id: str
    stock_qty: int = Field(ge=0)


class OrderIn(In):
    product_id: str
    qty: int = Field(gt=0, le=100000)
    company_org_id: str
    destination: Literal["ME", "CUSTOMER"]
    recipient_name: str = Field(min_length=2, max_length=120)
    recipient_phone: str = Phone
    wilaya: int = Wilaya
    commune: str = Field(min_length=2, max_length=80)
    address: str = Field(min_length=4, max_length=240)
    landmark: str = Field(default="", max_length=160)
    resale_total_da: int | None = Field(default=None, ge=0, le=10**9)


class TariffIn(In):
    from_wilaya: int = Wilaya
    to_wilaya: int = Wilaya
    fee_da: int = Field(ge=0, le=10**7)
    delay_days: int = Field(default=2, ge=0, le=30)


class CourierIn(In):
    email: EmailStr


class AssignIn(In):
    courier_user_id: str


class DeliverIn(In):
    code: str = Field(pattern=r"^\d{4}$")
    collected_da: int = Field(ge=0, le=10**9)
    gap_reason: str | None = Field(default=None, max_length=40)


class FailIn(In):
    reason: str = Field(max_length=40)


class ScanIn(In):
    tracking_code: str = Field(max_length=20)


# ---------- serializers ----------

def org_out(o: Organization | None) -> dict | None:
    if not o:
        return None
    return {
        "id": o.id, "name": o.name, "wilaya": o.wilaya, "isSeller": o.is_seller, "isBuyer": o.is_buyer,
        "isHost": o.is_host, "isCompany": o.is_company, "verification": o.verification, "createdAt": o.created_at.isoformat(),
    }


def user_out(u: User) -> dict:
    return {"id": u.id, "email": u.email, "name": u.name, "isAdmin": u.is_admin, "isCourier": u.is_courier}


def band(available: int, low: int) -> str:
    return "OUT" if available <= 0 else "LIMITED" if available < low else "AVAILABLE"


def product_public(p: Product, levels: list[StockLevel], delivery_days: int | None = None, rating: dict | None = None) -> dict:
    available = sum(max(0, l.stock_qty - l.reserved_qty) for l in levels)
    low = min((l.low_stock_at for l in levels), default=20)
    wilayas = sorted({l.location.wilaya for l in levels if l.stock_qty - l.reserved_qty > 0}) or sorted({l.location.wilaya for l in levels})
    return {
        "id": p.id, "name": p.name, "description": p.description, "brand": p.brand, "sku": p.sku, "photo": p.photo_url,
        "categoryId": p.category_id, "unit": p.unit, "weightG": p.weight_g, "contents": p.contents,
        "seller": {"id": p.seller.id, "name": p.seller.name, "verified": p.seller.verification == "VERIFIED", "rating": rating},
        "tiers": [{"minQty": t.min_qty, "unitPriceDa": t.unit_price_da} for t in p.tiers],
        "minOrderQty": p.min_order_qty, "band": band(available, low),
        "exactStock": available if p.show_exact_stock else None,
        "wilaya": wilayas[0] if wilayas else p.seller.wilaya, "wilayas": wilayas,
        "locations": [{"id": l.location.id, "wilaya": l.location.wilaya, "commune": l.location.commune} for l in levels],
        "deliveryDays": delivery_days, "isDemo": p.is_demo,
    }


def space_public(s: Space) -> dict:
    return {
        "id": s.id, "title": s.title, "description": s.description, "photo": s.photo_url,
        "host": {"id": s.host.id, "name": s.host.name, "verified": s.host.verification == "VERIFIED"},
        "type": s.type, "surfaceM2": s.surface_m2, "palletPositions": s.pallet_positions,
        "pricePerMonthDa": s.price_per_month_da, "services": list(s.services or []), "wilaya": s.wilaya,
        "commune": s.commune, "minTermMonths": s.min_term_months, "distanceKm": None, "geo": point(s.wilaya, s.id), "isDemo": s.is_demo,
    }


PARCEL_TIMELINE = ["CREATED", "ASSIGNED", "PICKED_UP", "OUT_FOR_DELIVERY", "DELIVERED"]


def parcel_out(p: Parcel | None, *, show_contact: bool) -> dict | None:
    if not p:
        return None
    return {
        "id": p.id, "trackingCode": p.tracking_code, "trackingToken": p.tracking_token if show_contact else None,
        "status": p.status, "failedAttempts": p.failed_attempts, "codeLocked": p.code_locked,
        "codAmountDa": p.cod_amount_da, "collectedDa": p.collected_da, "collectionGapReason": p.collection_gap_reason,
        "cashReceivedAt": p.cash_received_at.isoformat() if p.cash_received_at else None,
        "courier": {"id": p.courier.id, "name": p.courier.name} if p.courier else None,
    }


def offer_out(o: Order) -> dict:
    """A delivery job as seen on the open board: no names, phones or exact addresses until claimed."""
    return {
        "parcelId": o.parcel.id, "createdAt": o.created_at.isoformat(), "company": o.company.name,
        "pickup": {"wilaya": o.location.wilaya, "commune": o.location.commune},
        "dropoff": {"wilaya": o.wilaya, "commune": o.commune},
        "items": [{"name": i.product_name, "qty": i.qty} for i in o.items],
        "feeDa": o.delivery_fee_da, "codDa": o.parcel.cod_amount_da,
    }


def order_out(o: Order, *, viewer: Literal["buyer", "seller", "company", "courier"]) -> dict:
    """Rule 6: in drop-shipping the end customer's phone and address are hidden from the seller.
    Rule 7: the pickup address is revealed once the order is confirmed."""
    hide_customer = viewer == "seller" and o.destination == "CUSTOMER"
    show_pickup = viewer in ("seller", "company", "courier") or o.status not in ("PLACED", "REJECTED", "CANCELLED")
    return {
        "id": o.id, "number": o.number, "status": o.status, "createdAt": o.created_at.isoformat(),
        "destination": o.destination,
        "recipientName": None if hide_customer else o.recipient_name,
        "recipientPhone": None if hide_customer else o.recipient_phone,
        "address": None if hide_customer else o.address,
        "landmark": None if hide_customer else o.landmark,
        "wilaya": o.wilaya, "commune": o.commune,
        "goodsTotalDa": o.goods_total_da, "deliveryFeeDa": o.delivery_fee_da,
        "resaleTotalDa": None if viewer == "seller" else o.resale_total_da,
        "codDa": (o.parcel.cod_amount_da if o.parcel else None) if viewer != "seller" else None,
        "rejectReason": o.reject_reason,
        "items": [{"productId": i.product_id, "name": i.product_name, "qty": i.qty, "unitPriceDa": i.unit_price_da} for i in o.items],
        "buyer": {"id": o.buyer.id, "name": o.buyer.name},
        "seller": {"id": o.seller.id, "name": o.seller.name},
        "company": {"id": o.company.id, "name": o.company.name},
        "pickup": {
            "wilaya": o.location.wilaya, "commune": o.location.commune, "name": o.location.name,
            "address": o.location.address if show_pickup else None,
        },
        "parcel": parcel_out(o.parcel, show_contact=viewer != "seller"),
    }
