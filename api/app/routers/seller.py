from fastapi import APIRouter
from sqlalchemy import select

from ..deps import Auth, err
from ..events import record
from ..models import Category, Order, Parcel, PriceTier, Product, StockLevel, StockLocation
from ..notify import notify
from ..schemas import In, ProductIn, StockIn, order_out
from ..security import tracking_code, tracking_token
from ..services import move_order, move_parcel, reserve, restore
from ..sms import send_sms, tracking_url
from .records import alert_new_listing

router = APIRouter(prefix="/seller", tags=["seller"])


def product_out(db, p: Product) -> dict:
    levels = db.scalars(select(StockLevel).where(StockLevel.product_id == p.id)).all()
    return {
        "id": p.id, "sku": p.sku, "name": p.name, "description": p.description, "brand": p.brand,
        "categoryId": p.category_id, "photo": p.photo_url, "weightG": p.weight_g, "contents": p.contents, "unit": p.unit,
        "minOrderQty": p.min_order_qty, "showExactStock": p.show_exact_stock, "status": p.status, "isDemo": p.is_demo,
        "tiers": [{"minQty": t.min_qty, "unitPriceDa": t.unit_price_da} for t in p.tiers],
        "stock": [{"locationId": l.location_id, "name": l.location.name, "wilaya": l.location.wilaya, "commune": l.location.commune,
                   "stockQty": l.stock_qty, "reservedQty": l.reserved_qty} for l in levels],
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
    return {"items": [{"id": l.id, "name": l.name, "wilaya": l.wilaya, "commune": l.commune, "address": l.address} for l in rows]}


@router.get("/products")
def products(ctx: Auth):
    org = ctx.require_org("seller")
    ps = ctx.db.scalars(select(Product).where(Product.seller_org_id == org.id).order_by(Product.created_at.desc())).all()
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
    tiers = sorted(body.tiers, key=lambda t: t.min_qty)
    if tiers[0].min_qty > body.min_order_qty:
        raise err(422, "tier_gap", "Le premier palier doit couvrir la commande minimum")
    if len({t.min_qty for t in tiers}) != len(tiers):
        raise err(422, "tier_dup", "Deux paliers ont la même quantité")
    if body.location_id:
        loc = db.get(StockLocation, body.location_id)
        if not loc or loc.org_id != org.id:
            raise err(404, "not_found", "Lieu introuvable")
    else:
        if not (body.location_wilaya and body.location_commune and body.location_address):
            raise err(422, "location_required", "Lieu de retrait requis")
        loc = StockLocation(org_id=org.id, name=body.location_name or "Dépôt", wilaya=body.location_wilaya,
                            commune=body.location_commune, address=body.location_address)
        db.add(loc)
        db.flush()
    publish = body.publish and org.verification == "VERIFIED"
    p = Product(
        seller_org_id=org.id, sku=body.sku, name=body.name, description=body.description, brand=body.brand,
        category_id=body.category_id, photo_url=body.photo_url, weight_g=body.weight_g, contents=body.contents,
        unit=body.unit, min_order_qty=body.min_order_qty, show_exact_stock=body.show_exact_stock,
        status="PUBLISHED" if publish else "DRAFT",
        tiers=[PriceTier(min_qty=t.min_qty, unit_price_da=t.unit_price_da) for t in tiers],
    )
    db.add(p)
    db.flush()
    db.add(StockLevel(product_id=p.id, location_id=loc.id, stock_qty=body.stock_qty))
    record(db, "product", p.id, "CREATED", ctx.user.id, {"status": p.status})
    if p.status == "PUBLISHED":
        alert_new_listing(db, product=p)
    db.commit()
    return product_out(db, p)


class StatusIn(In):
    status: str


@router.post("/products/{pid}/status")
def set_status(pid: str, body: StatusIn, ctx: Auth):
    p = _own_product(ctx, pid)
    if body.status not in ("PUBLISHED", "DRAFT", "ARCHIVED"):
        raise err(422, "bad_status", "Statut invalide")
    if body.status == "PUBLISHED" and ctx.org.verification != "VERIFIED":
        raise err(403, "unverified", "Votre organisation doit être vérifiée pour publier")
    record(ctx.db, "product", p.id, body.status, ctx.user.id)
    if body.status == "PUBLISHED" and p.status != "PUBLISHED":
        alert_new_listing(ctx.db, product=p)
    p.status = body.status
    ctx.db.commit()
    return product_out(ctx.db, p)


@router.post("/products/{pid}/stock")
def set_stock(pid: str, body: StockIn, ctx: Auth):
    p = _own_product(ctx, pid)
    db = ctx.db
    lv = db.scalar(select(StockLevel).where(StockLevel.product_id == p.id, StockLevel.location_id == body.location_id).with_for_update(of=StockLevel))
    if not lv:
        loc = db.get(StockLocation, body.location_id)
        if not loc or loc.org_id != ctx.org.id:
            raise err(404, "not_found", "Lieu introuvable")
        lv = StockLevel(product_id=p.id, location_id=loc.id, stock_qty=0)
        db.add(lv)
    if body.stock_qty < lv.reserved_qty:
        raise err(409, "below_reserved", f"Impossible : {lv.reserved_qty} unités sont réservées")
    record(db, "stock", p.id, "ADJUSTED", ctx.user.id, {"location": body.location_id, "from": lv.stock_qty, "to": body.stock_qty})
    lv.stock_qty = body.stock_qty
    db.commit()
    return product_out(db, p)


def _own_order(ctx, oid: str) -> Order:
    org = ctx.require_org("seller")
    o = ctx.db.get(Order, oid)
    if not o or o.seller_org_id != org.id:
        raise err(404, "not_found", "Commande introuvable")
    return o


@router.get("/orders")
def orders(ctx: Auth, status: str | None = None):
    org = ctx.require_org("seller")
    stmt = select(Order).where(Order.seller_org_id == org.id)
    if status:
        stmt = stmt.where(Order.status == status)
    os_ = ctx.db.scalars(stmt.order_by(Order.created_at.desc())).unique().all()
    return {"items": [order_out(o, viewer="seller") for o in os_], "total": len(os_)}


@router.get("/orders/{oid}")
def order(oid: str, ctx: Auth):
    return order_out(_own_order(ctx, oid), viewer="seller")


@router.post("/orders/{oid}/confirm")
def confirm(oid: str, ctx: Auth):
    o = _own_order(ctx, oid)
    db = ctx.db
    move_order(db, o, "CONFIRMED", ctx.user.id)
    reserve(db, o)
    cod = (o.resale_total_da if o.destination == "CUSTOMER" else o.goods_total_da) + o.delivery_fee_da
    parcel = Parcel(order_id=o.id, tracking_code=tracking_code(), tracking_token=tracking_token(),
                    company_org_id=o.company_org_id, cod_amount_da=cod)
    db.add(parcel)
    db.flush()
    record(db, "parcel", parcel.id, "CREATED", ctx.user.id, {"order": o.id})
    notify(db, f"Commande {o.number} confirmée par le vendeur", f"/b/orders/{o.id}", org_id=o.buyer_org_id, kind="order")
    send_sms(db, o.recipient_phone, f"Silo : votre colis {parcel.tracking_code} est en préparation. Suivi : {tracking_url(parcel.tracking_token)}",
             "TRACKING_LINK", parcel.id)
    db.commit()
    db.refresh(o)
    return order_out(o, viewer="seller")


class RejectIn(In):
    reason: str = ""


@router.post("/orders/{oid}/reject")
def reject(oid: str, body: RejectIn, ctx: Auth):
    o = _own_order(ctx, oid)
    move_order(ctx.db, o, "REJECTED", ctx.user.id, {"reason": body.reason[:200]})
    o.reject_reason = body.reason[:200] or None
    notify(ctx.db, f"Commande {o.number} refusée par le vendeur", f"/b/orders/{o.id}", org_id=o.buyer_org_id, kind="order")
    ctx.db.commit()
    return order_out(o, viewer="seller")


@router.post("/orders/{oid}/return-received")
def return_received(oid: str, ctx: Auth):
    o = _own_order(ctx, oid)
    if not o.parcel:
        raise err(409, "no_parcel", "Aucun colis")
    move_parcel(ctx.db, o.parcel, "RETURNED", ctx.user.id)
    move_order(ctx.db, o, "RETURNED", ctx.user.id)
    restore(ctx.db, o)
    ctx.db.commit()
    return order_out(o, viewer="seller")
