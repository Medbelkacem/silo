from typing import Annotated

from fastapi import APIRouter, Query
from sqlalchemy import select

from ..deps import Db, MaybeAuth, err
from ..models import Category, Parcel, Product, Space, StockLevel, Tariff
from ..ref import km
from ..schemas import product_public, space_public
from ..search import provider
from ..security import delivery_code

router = APIRouter(tags=["public"])


def _levels(db, product_ids: list[str]) -> dict[str, list[StockLevel]]:
    out: dict[str, list[StockLevel]] = {pid: [] for pid in product_ids}
    for lv in db.scalars(select(StockLevel).where(StockLevel.product_id.in_(product_ids))).all():
        out[lv.product_id].append(lv)
    return out


def _delays(db, from_wilayas: set[int], to: int | None) -> dict[int, int]:
    if not to or not from_wilayas:
        return {}
    rows = db.execute(select(Tariff.from_wilaya, Tariff.delay_days).where(Tariff.from_wilaya.in_(from_wilayas), Tariff.to_wilaya == to)).all()
    best: dict[int, int] = {}
    for fw, d in rows:
        best[fw] = min(d, best.get(fw, d))
    return best


def _dest(ctx, to: int | None) -> int | None:
    return to or (ctx.org.wilaya if ctx and ctx.org else None)


@router.get("/categories")
def categories(db: Db):
    return [{"id": c.id, "fr": c.fr, "ar": c.ar} for c in db.scalars(select(Category).order_by(Category.fr))]


@router.get("/search/products")
def search_products(
    db: Db, ctx: MaybeAuth,
    q: str = "", wilaya: int | None = None, category: str | None = None, priceMin: int | None = None,
    priceMax: int | None = None, minOrderMax: int | None = None, band: str | None = None,
    verified: bool | None = None, sort: str | None = None, to: int | None = None,
):
    dest = _dest(ctx, to)
    f = {"q": q, "wilaya": wilaya, "category": category, "priceMin": priceMin, "priceMax": priceMax,
         "minOrderMax": minOrderMax, "band": band, "sort": sort, "to": dest}
    ids, total = provider.product_ids(db, f)
    products = {p.id: p for p in db.scalars(select(Product).where(Product.id.in_(ids)))}
    levels = _levels(db, ids)
    delays = _delays(db, {lv.location.wilaya for ls in levels.values() for lv in ls}, dest)
    items = []
    for pid in ids:
        ls = levels[pid]
        d = [delays[lv.location.wilaya] for lv in ls if lv.location.wilaya in delays]
        hit = product_public(products[pid], ls, min(d) if d else None)
        dists = [x for x in (km(dest, lv.location.wilaya) for lv in ls if lv.stock_qty - lv.reserved_qty > 0) if x is not None]
        hit["distanceKm"] = min(dists) if dists else None
        items.append(hit)
    if sort == "distance" and dest:
        items.sort(key=lambda h: (h["distanceKm"] is None, h["distanceKm"] or 0))
        items = items[:50]
    return {"items": items, "total": total}


@router.get("/search/spaces")
def search_spaces(
    db: Db, ctx: MaybeAuth,
    q: str = "", wilaya: int | None = None, commune: str = "", surfaceMin: int | None = None,
    palletsMin: int | None = None, type: str | None = None, priceMax: int | None = None, services: str = "",
    minTermMax: int | None = None, availableBy: str | None = None, sort: str | None = None, to: int | None = None,
):
    f = {"q": q, "wilaya": wilaya, "commune": commune, "surfaceMin": surfaceMin, "palletsMin": palletsMin, "type": type,
         "priceMax": priceMax, "services": services, "minTermMax": minTermMax, "sort": sort, "to": _dest(ctx, to)}
    ids, total = provider.space_ids(db, f)
    spaces = {s.id: s for s in db.scalars(select(Space).where(Space.id.in_(ids)))}
    dest = f["to"]
    items = [{**space_public(spaces[i]), "distanceKm": km(dest, spaces[i].wilaya)} for i in ids]
    if sort == "distance" and dest:
        items.sort(key=lambda h: (h["distanceKm"] is None, h["distanceKm"] or 0))
        items = items[:50]
    return {"items": items, "total": total}


def _visible_product(db, pid: str) -> Product:
    p = db.get(Product, pid)
    if not p or p.status != "PUBLISHED" or p.seller.verification != "VERIFIED":
        raise err(404, "not_found", "Produit introuvable")
    return p


@router.get("/products/{pid}")
def product(pid: str, db: Db, ctx: MaybeAuth, to: int | None = None):
    p = _visible_product(db, pid)
    ls = _levels(db, [pid])[pid]
    dest = _dest(ctx, to)
    delays = _delays(db, {lv.location.wilaya for lv in ls}, dest)
    from .records import org_rating
    return product_public(p, ls, min(delays.values()) if delays else None, org_rating(db, p.seller_org_id))


def choose_location(levels: list[StockLevel], qty: int, dest: int, fees: dict[int, int]) -> StockLevel | None:
    """Pick the location that ships: enough stock, closest to the destination (same wilaya = 0 km), then the cheapest fee."""
    ok = [lv for lv in levels if lv.stock_qty - lv.reserved_qty >= qty and lv.location.wilaya in fees]
    if not ok:
        return None
    return min(ok, key=lambda lv: (km(lv.location.wilaya, dest) or 0, fees[lv.location.wilaya]))


def quotes(db, p: Product, qty: int, dest: int) -> list[dict]:
    levels = _levels(db, [p.id])[p.id]
    wilayas = {lv.location.wilaya for lv in levels}
    by_company: dict[str, dict[int, Tariff]] = {}
    for t in db.scalars(select(Tariff).where(Tariff.from_wilaya.in_(wilayas), Tariff.to_wilaya == dest)):
        if t.company.verification == "VERIFIED":
            by_company.setdefault(t.company_org_id, {})[t.from_wilaya] = t
    out = []
    for cid, tariffs in by_company.items():
        lv = choose_location(levels, qty, dest, {w: t.fee_da for w, t in tariffs.items()})
        if lv:
            t = tariffs[lv.location.wilaya]
            out.append({"companyId": cid, "companyName": t.company.name, "feeDa": t.fee_da, "delayDays": t.delay_days,
                        "locationId": lv.location.id, "pickup": {"wilaya": lv.location.wilaya, "commune": lv.location.commune},
                        "distanceKm": km(lv.location.wilaya, dest)})
    return sorted(out, key=lambda x: (x["feeDa"], x["delayDays"]))


def unit_price(p: Product, qty: int) -> int | None:
    if qty < p.min_order_qty:
        return None
    eligible = [t for t in p.tiers if t.min_qty <= qty]
    return max(eligible, key=lambda t: t.min_qty).unit_price_da if eligible else None


@router.get("/delivery/quote")
def delivery_quote(db: Db, productId: Annotated[str, Query()], qty: int, wilaya: int):
    p = _visible_product(db, productId)
    up = unit_price(p, qty)
    return {"unitPriceDa": up, "goodsTotalDa": up * qty if up is not None else None, "companies": quotes(db, p, qty, wilaya) if up is not None else []}


@router.get("/spaces/{sid}")
def space(sid: str, db: Db):
    s = db.get(Space, sid)
    if not s or s.status != "PUBLISHED" or s.host.verification != "VERIFIED":
        raise err(404, "not_found", "Espace introuvable")
    from .records import org_rating
    return {**space_public(s), "hostRating": org_rating(db, s.host_org_id)}


@router.get("/track/{token}")
def track(token: str, db: Db):
    p = db.scalar(select(Parcel).where(Parcel.tracking_token == token))
    if not p:
        raise err(404, "not_found", "Suivi introuvable")
    o = p.order
    from ..models import Event
    events = db.scalars(select(Event).where(Event.entity == "parcel", Event.entity_id == p.id).order_by(Event.at)).all()
    return {
        "trackingCode": p.tracking_code, "status": p.status, "failedAttempts": p.failed_attempts,
        "recipientName": o.recipient_name.split(" ")[0], "commune": o.commune, "wilaya": o.wilaya,
        "codDa": p.cod_amount_da, "company": o.company.name,
        "courier": p.courier.name.split(" ")[0] if p.courier and p.status == "OUT_FOR_DELIVERY" else None,
        # Rule 5: the code is shown only while the parcel is out for delivery.
        "code": delivery_code(p.id, p.failed_attempts + 1) if p.status == "OUT_FOR_DELIVERY" and not p.code_locked else None,
        "events": [{"action": e.action, "at": e.at.isoformat()} for e in events],
    }
