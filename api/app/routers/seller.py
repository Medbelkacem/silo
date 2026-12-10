"""Seller: private inventory (products and stock by location), deliveries from stock to customers, returns."""

import re

from fastapi import APIRouter
from pydantic import Field
from sqlalchemy import select

from ..delivery import quotes
from ..deps import Auth, err
from ..events import record
from ..models import Category, Order, OrderItem, Parcel, PickupPoint, Product, StockLevel, StockLocation
from ..schemas import In, ProductIn, StockIn, order_out
from ..security import order_number, tracking_code, tracking_token
from ..services import move_order, move_parcel, release, reserve, restore
from ..sms import send_sms, tracking_url

router = APIRouter(prefix="/seller", tags=["seller"])


def product_out(db, p: Product) -> dict:
    levels = db.scalars(select(StockLevel).where(StockLevel.product_id == p.id)).all()
    return {
        "id": p.id, "sku": p.sku, "name": p.name, "description": p.description, "brand": p.brand,
        "categoryId": p.category_id, "photo": p.photo_url, "weightG": p.weight_g, "contents": p.contents, "unit": p.unit,
        "status": p.status,
        "stock": [{"locationId": l.location_id, "name": l.location.name, "kind": l.location.kind, "wilaya": l.location.wilaya,
                   "commune": l.location.commune, "stockQty": l.stock_qty, "reservedQty": l.reserved_qty, "lowStockAt": l.low_stock_at}
                  for l in levels],
    }


def _own_product(ctx, pid: str) -> Product:
    org = ctx.require_org("seller")
    p = ctx.db.get(Product, pid)
    if not p or p.seller_org_id != org.id:
        raise err(404, "not_found", "Produit introuvable")
    return p


@router.get("/locations")
def locations(ctx: Auth):
    org = ctx.require_org("seller")
    rows = ctx.db.scalars(select(StockLocation).where(StockLocation.org_id == org.id).order_by(StockLocation.created_at))
    return {"items": [{"id": l.id, "name": l.name, "kind": l.kind, "wilaya": l.wilaya, "commune": l.commune, "address": l.address} for l in rows]}


@router.get("/products")
def products(ctx: Auth):
    org = ctx.require_org("seller")
    ps = ctx.db.scalars(select(Product).where(Product.seller_org_id == org.id, Product.status != "ARCHIVED")
                        .order_by(Product.created_at.desc())).all()
    items = [product_out(ctx.db, p) for p in ps]
    return {"items": items, "total": len(items)}


@router.get("/products/{pid}")
def product(pid: str, ctx: Auth):
    return product_out(ctx.db, _own_product(ctx, pid))


@router.post("/products")
def create_product(body: ProductIn, ctx: Auth):
    org = ctx.require_org("seller")
    db = ctx.db
    if not db.get(Category, body.category_id):
        raise err(422, "bad_category", "Catégorie inconnue")
    if db.scalar(select(Product).where(Product.seller_org_id == org.id, Product.sku == body.sku)):
        raise err(409, "sku_taken", "Cette référence existe déjà")
    if body.location_id:
        loc = db.get(StockLocation, body.location_id)
        if not loc or loc.org_id != org.id:
            raise err(404, "not_found", "Lieu introuvable")
    else:
        if not (body.location_wilaya and body.location_commune and body.location_address):
            raise err(422, "location_required", "Lieu de stockage requis")
        loc = StockLocation(org_id=org.id, name=body.location_name or "Dépôt", wilaya=body.location_wilaya,
                            commune=body.location_commune, address=body.location_address)
        db.add(loc)
        db.flush()
    p = Product(seller_org_id=org.id, sku=body.sku, name=body.name, description=body.description, brand=body.brand,
                category_id=body.category_id, photo_url=body.photo_url, weight_g=body.weight_g, contents=body.contents,
                unit=body.unit, status="ACTIVE")
    db.add(p)
    db.flush()
    db.add(StockLevel(product_id=p.id, location_id=loc.id, stock_qty=body.stock_qty))
    record(db, "product", p.id, "CREATED", ctx.user.id, {"stock": body.stock_qty, "location": loc.id})
    db.commit()
    return product_out(db, p)


@router.post("/products/{pid}/archive")
def archive(pid: str, ctx: Auth):
    p = _own_product(ctx, pid)
    if any(l.stock_qty or l.reserved_qty for l in ctx.db.scalars(select(StockLevel).where(StockLevel.product_id == p.id))):
        raise err(409, "has_stock", "Videz le stock avant d'archiver ce produit")
    p.status = "ARCHIVED"
    record(ctx.db, "product", p.id, "ARCHIVED", ctx.user.id)
    ctx.db.commit()
    return {"ok": True}


@router.post("/products/{pid}/stock")
def set_stock(pid: str, body: StockIn, ctx: Auth):
    p = _own_product(ctx, pid)
    db = ctx.db
    lv = db.scalar(select(StockLevel).where(StockLevel.product_id == p.id, StockLevel.location_id == body.location_id)
                   .with_for_update(of=StockLevel))
    if not lv:
        loc = db.get(StockLocation, body.location_id)
        if not loc or loc.org_id != ctx.org.id:
            raise err(404, "not_found", "Lieu introuvable")
        lv = StockLevel(product_id=p.id, location_id=loc.id, stock_qty=0)
        db.add(lv)
    if body.stock_qty < lv.reserved_qty:
        raise err(409, "below_reserved", f"Impossible : {lv.reserved_qty} unités sont réservées pour des livraisons")
    record(db, "stock", p.id, "ADJUSTED", ctx.user.id, {"location": body.location_id, "from": lv.stock_qty, "to": body.stock_qty})
    lv.stock_qty = body.stock_qty
    db.commit()
    return product_out(db, p)


# ------------------------------------------------------------------ deliveries from stock

class ShipmentIn(In):
    product_id: str
    qty: int = Field(gt=0, le=100000)
    company_org_id: str
    recipient_name: str = Field(min_length=2, max_length=120)
    recipient_phone: str = Field(pattern=r"^0[567]\d{8}$")
    wilaya: int = Field(ge=1, le=58)
    landmark: str = Field(default="", max_length=160)
    price_da: int = Field(ge=0, le=10**9)  # what the customer pays for the goods, in cash on delivery
    pickup_point_id: str | None = None  # deliver to a pickup point instead of the customer's address
    address: str = Field(default="", max_length=240)
    commune: str = Field(default="", max_length=80)


def _own_shipment(ctx, sid: str) -> Order:
    org = ctx.require_org("seller")
    o = ctx.db.get(Order, sid)
    if not o or o.seller_org_id != org.id:
        raise err(404, "not_found", "Livraison introuvable")
    return o


@router.get("/shipments/quote")
def shipment_quote(ctx: Auth, productId: str, qty: int, wilaya: int):
    return {"companies": quotes(ctx.db, _own_product(ctx, productId), qty, wilaya)}


@router.post("/shipments")
def create_shipment(body: ShipmentIn, ctx: Auth):
    """Reserve the stock at the closest location, create the parcel (QR) and text the customer the tracking link."""
    org = ctx.require_org("seller")
    db = ctx.db
    p = _own_product(ctx, body.product_id)
    point = None
    if body.pickup_point_id:
        point = db.get(PickupPoint, body.pickup_point_id)
        if not point or not point.active or point.host.verification != "VERIFIED" or point.wilaya != body.wilaya:
            raise err(422, "bad_point", "Point de retrait indisponible dans cette wilaya")
        commune, address, landmark = point.commune, point.address, f"Point de retrait : {point.name}"
    else:
        if len(body.commune.strip()) < 2 or len(body.address.strip()) < 4:
            raise err(422, "address_required", "Adresse du client requise")
        commune, address, landmark = body.commune, body.address, body.landmark
    q = next((x for x in quotes(db, p, body.qty, body.wilaya) if x["companyId"] == body.company_org_id), None)
    if not q:
        raise err(422, "no_delivery", "Cette société ne livre pas cette destination depuis votre stock, ou le stock est insuffisant")
    o = Order(
        number=order_number(), buyer_org_id=org.id, seller_org_id=org.id, company_org_id=body.company_org_id,
        location_id=q["locationId"], destination="CUSTOMER", recipient_name=body.recipient_name, recipient_phone=body.recipient_phone,
        wilaya=body.wilaya, commune=commune, address=address, landmark=landmark, pickup_point_id=point.id if point else None,
        goods_total_da=0, delivery_fee_da=q["feeDa"], resale_total_da=body.price_da,
        items=[OrderItem(product_id=p.id, product_name=p.name, qty=body.qty, unit_price_da=round(body.price_da / body.qty))],
    )
    db.add(o)
    db.flush()
    record(db, "order", o.id, "PLACED", ctx.user.id)
    move_order(db, o, "CONFIRMED", ctx.user.id)
    reserve(db, o)
    parcel = Parcel(order_id=o.id, tracking_code=tracking_code(), tracking_token=tracking_token(),
                    company_org_id=o.company_org_id, cod_amount_da=body.price_da + o.delivery_fee_da)
    db.add(parcel)
    db.flush()
    record(db, "parcel", parcel.id, "CREATED", ctx.user.id, {"order": o.id})
    send_sms(db, o.recipient_phone, f"Silo : votre colis {parcel.tracking_code} est en préparation. Suivi : {tracking_url(parcel.tracking_token)}",
             "TRACKING_LINK", parcel.id)
    db.commit()
    db.refresh(o)
    return order_out(o, viewer="buyer")


@router.get("/shipments")
def shipments(ctx: Auth, status: str | None = None):
    org = ctx.require_org("seller")
    stmt = select(Order).where(Order.seller_org_id == org.id)
    if status == "open":
        stmt = stmt.where(Order.status.in_(["CONFIRMED", "IN_DELIVERY"]))
    rows = ctx.db.scalars(stmt.order_by(Order.created_at.desc())).unique().all()
    return {"items": [order_out(o, viewer="buyer") for o in rows], "total": len(rows)}


@router.get("/shipments/{sid}")
def shipment(sid: str, ctx: Auth):
    return order_out(_own_shipment(ctx, sid), viewer="buyer")


@router.post("/shipments/{sid}/cancel")
def cancel(sid: str, ctx: Auth):
    o = _own_shipment(ctx, sid)
    if o.parcel and o.parcel.status not in ("CREATED", "ASSIGNED"):
        raise err(409, "picked_up", "Le colis est déjà pris en charge")
    move_order(ctx.db, o, "CANCELLED", ctx.user.id)
    release(ctx.db, o)
    if o.parcel:
        move_parcel(ctx.db, o.parcel, "CANCELLED", ctx.user.id)
    ctx.db.commit()
    return order_out(o, viewer="buyer")


@router.post("/shipments/{sid}/return-received")
def return_received(sid: str, ctx: Auth):
    o = _own_shipment(ctx, sid)
    if not o.parcel:
        raise err(409, "no_parcel", "Aucun colis")
    move_parcel(ctx.db, o.parcel, "RETURNED", ctx.user.id)
    move_order(ctx.db, o, "RETURNED", ctx.user.id)
    restore(ctx.db, o)
    ctx.db.commit()
    return order_out(o, viewer="buyer")


@router.get("/customers")
def customers(ctx: Auth):
    org = ctx.require_org("seller")
    rows = ctx.db.scalars(select(Order).where(Order.seller_org_id == org.id).order_by(Order.created_at.desc())).unique().all()
    seen: dict[str, dict] = {}
    for o in rows:
        c = seen.setdefault(o.recipient_phone, {"id": o.recipient_phone, "name": o.recipient_name, "phone": o.recipient_phone,
                                                "wilaya": o.wilaya, "commune": o.commune, "address": o.address, "orders": 0})
        c["orders"] += 1
    for c in seen.values():
        c["reliability"] = reliability_of(ctx.db, c["phone"])
    return {"items": list(seen.values()), "total": len(seen)}


class PhotoIn(In):
    photo_url: str | None = None


@router.post("/products/{pid}/photo")
def set_photo(pid: str, body: PhotoIn, ctx: Auth):
    from .media import check_urls

    p = _own_product(ctx, pid)
    p.photo_url = check_urls(ctx, [body.photo_url])[0] if body.photo_url else None
    ctx.db.commit()
    return product_out(ctx.db, p)


def reliability_of(db, phone: str) -> dict:
    """Delivery history of a phone number across the whole platform (counts only, never who sent what)."""
    rows = db.execute(select(Parcel.status, Parcel.failed_attempts).join(Order).where(Order.recipient_phone == phone)).all()
    delivered = sum(1 for r in rows if r.status == "DELIVERED")
    returned = sum(1 for r in rows if r.status in ("RETURN_IN_TRANSIT", "RETURNED"))
    failed = sum(r.failed_attempts for r in rows)
    done = delivered + returned
    if done == 0:
        level = "NEW"
    elif returned >= 2 or (done >= 2 and returned / done >= 0.5):
        level = "RISKY"
    elif returned == 0 and delivered >= 1:
        level = "RELIABLE"
    else:
        level = "MIXED"
    return {"delivered": delivered, "returned": returned, "failedAttempts": failed, "level": level}


@router.get("/customers/reliability")
def reliability(ctx: Auth, phone: str):
    ctx.require_org("seller")
    if not re.fullmatch(r"0[567]\d{8}", phone):
        raise err(422, "bad_phone", "Numéro invalide")
    return reliability_of(ctx.db, phone)
