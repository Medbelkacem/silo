"""Delivery quotes from a seller's stock: which location ships (closest, then cheapest) and what each company charges."""

from sqlalchemy import select

from .models import Product, StockLevel, Tariff
from .ref import km


def levels_of(db, product_id: str) -> list[StockLevel]:
    return list(db.scalars(select(StockLevel).where(StockLevel.product_id == product_id)))


def choose_location(levels: list[StockLevel], qty: int, dest: int, fees: dict[int, int]) -> StockLevel | None:
    """Enough available stock, closest to the destination (same wilaya = 0 km), then the cheapest fee."""
    ok = [lv for lv in levels if lv.stock_qty - lv.reserved_qty >= qty and lv.location.wilaya in fees]
    if not ok:
        return None
    return min(ok, key=lambda lv: (km(lv.location.wilaya, dest) or 0, fees[lv.location.wilaya]))


def quotes(db, p: Product, qty: int, dest: int) -> list[dict]:
    """One line per verified delivery company that has a tariff from a location holding the stock to the destination."""
    levels = levels_of(db, p.id)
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
                        "locationId": lv.location.id, "pickup": {"wilaya": lv.location.wilaya, "commune": lv.location.commune,
                                                                  "name": lv.location.name},
                        "distanceKm": km(lv.location.wilaya, dest)})
    return sorted(out, key=lambda x: (x["feeDa"], x["delayDays"]))
