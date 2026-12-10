"""Sample delivery history for app.demo: ~450 shipments over the last 90 days, each with its full event timeline,
settlement lines, cash hand-overs, SMS and notifications, so dashboards, tracking and customer reliability have content."""

import random
import secrets
from datetime import date, datetime, timedelta

from sqlalchemy import select

from .demo_data import DESTINATIONS, FIRST, LANDMARKS, LAST, REVIEWS, SELLER_ORDERS, STREETS
from .models import (
    Dispute,
    Event,
    Notification,
    Order,
    OrderItem,
    Parcel,
    PickupPoint,
    Rating,
    SettlementLine,
    SmsMessage,
    StockLevel,
    StockLocation,
    Tariff,
    uid,
)
from .security import code_hash, delivery_code

FAIL_REASONS = ["ABSENT", "ABSENT", "UNREACHABLE", "UNREACHABLE", "POSTPONED", "WRONG_ADDRESS", "NO_CASH"]
RETURN_REASONS = ["REFUSED", "UNREACHABLE", "ABSENT"]
ORDER_OF = {"CREATED": "CONFIRMED", "ASSIGNED": "CONFIRMED", "PICKED_UP": "IN_DELIVERY", "OUT_FOR_DELIVERY": "IN_DELIVERY",
            "AT_PICKUP_POINT": "IN_DELIVERY", "DELIVERY_FAILED": "IN_DELIVERY", "RETURN_IN_TRANSIT": "IN_DELIVERY",
            "DELIVERED": "COMPLETED", "RETURNED": "RETURNED", "CANCELLED": "CANCELLED"}


def _h(rng, a: float, b: float) -> timedelta:
    return timedelta(hours=rng.uniform(a, b))


def _customers(rng: random.Random, n: int = 160) -> list[dict]:
    wilayas = list(DESTINATIONS)
    weights = [DESTINATIONS[w][0] for w in wilayas]
    phones: set[str] = set()
    out = []
    while len(out) < n:
        phone = "0" + rng.choice("567") + "".join(rng.choice("0123456789") for _ in range(8))
        if phone in phones:
            continue
        phones.add(phone)
        w = rng.choices(wilayas, weights)[0]
        street = rng.choice(STREETS).format(n=rng.choice([150, 300, 500, 800, 1200]), b=rng.randint(1, 40), p=rng.randint(1, 120),
                                            B=rng.choice("ABCDEFG"))
        r = rng.random()
        out.append({"name": f"{rng.choice(FIRST)} {rng.choice(LAST)}", "phone": phone, "wilaya": w,
                    "commune": rng.choice(DESTINATIONS[w][1]), "address": street, "landmark": rng.choice(LANDMARKS),
                    "risk": 0.03 if r < 0.7 else 0.18 if r < 0.9 else 0.6, "weight": 6 if rng.random() < 0.15 else 1})
    return out


def _timeline(rng, t0: datetime, delay: int, at_point: bool, risk: float) -> list[tuple[datetime, str, str, dict | None]]:
    """The whole planned life of a parcel as (time, who, parcel status, data); who is seller|company|courier|point."""
    ev = [(t0, "seller", "CREATED", None)]
    if rng.random() < 0.04:
        if rng.random() < 0.5:
            ev.append((t0 + _h(rng, 0.5, 3), "company", "ASSIGNED", None))
        ev.append((ev[-1][0] + _h(rng, 0.5, 6), "seller", "CANCELLED", None))
        return ev
    ev.append((t0 + _h(rng, 0.5, 4), "company", "ASSIGNED", None))
    ev.append((t0 + _h(rng, 4.5, 12), "courier", "PICKED_UP", None))
    day = (t0 + timedelta(days=max(delay, 1))).replace(hour=0, minute=0, second=0, microsecond=0)
    returned = rng.random() < risk
    if at_point:
        arrive = day + _h(rng, 7, 11)
        ev.append((arrive, "point", "AT_PICKUP_POINT", None))
        if returned:
            ev.append((arrive + timedelta(days=7, hours=rng.uniform(0, 3)), "point", "RETURN_IN_TRANSIT", None))
        else:
            ev.append((arrive + _h(rng, 2, 96), "point", "DELIVERED", {"atPoint": True}))
    else:
        fails = 3 if returned else rng.choices([0, 1, 2], [80, 15, 5])[0]
        for attempt in range(1, fails + 2):
            out = day + _h(rng, 7, 10)
            ev.append((out, "courier", "OUT_FOR_DELIVERY", {"attempt": attempt}))
            if attempt > fails:
                ev.append((out + _h(rng, 0.5, 6), "courier", "DELIVERED", None))
                break
            reason = rng.choice(RETURN_REASONS if returned else FAIL_REASONS)
            ev.append((out + _h(rng, 0.5, 7), "courier", "DELIVERY_FAILED", {"reason": reason, "attempt": attempt}))
            if attempt == 3:
                ev.append((ev[-1][0], "courier", "RETURN_IN_TRANSIT", {"auto": True}))
                break
            day += timedelta(days=rng.choice([1, 1, 2]))
    if ev[-1][2] == "RETURN_IN_TRANSIT":
        ev.append((ev[-1][0] + _h(rng, 40, 120), "seller", "RETURNED", None))
    return ev


def seed_history(db, orgs: dict, users: dict, roles: dict, products: dict, now: datetime) -> None:
    rng = random.Random(2026)
    customers = _customers(rng)
    cweights = [c["weight"] for c in customers]
    tariffs = {(t.company_org_id, t.from_wilaya, t.to_wilaya): t for t in db.scalars(
        select(Tariff).where(Tariff.company_org_id.in_([o.id for o in orgs.values() if o.is_company])))}
    companies = [k for k, o in orgs.items() if o.is_company]
    couriers = {k: [u for u, (org_key, role) in roles.items() if org_key == k and role == "COURIER"] for k in companies}
    points: dict[int, list[PickupPoint]] = {}
    for p in db.scalars(select(PickupPoint).where(PickupPoint.host_org_id.in_([o.id for o in orgs.values()]))):
        points.setdefault(p.wilaya, []).append(p)
    point_owner = {o.id: k for k, o in orgs.items()}
    numbers = iter(rng.sample(range(100000, 1000000), 2000))
    codes = iter(rng.sample(range(10**7, 10**8), 2000))
    reserved: dict[tuple[str, str], int] = {}
    delivered_rows = []

    for seller_key, n in SELLER_ORDERS.items():
        seller = orgs[seller_key]
        mine = [(p, lvls) for (sk, _), (p, lvls) in products.items() if sk == seller_key]
        pref = {c: rng.uniform(0.3, 1.0) for c in companies}
        for _ in range(n):
            age = rng.random() ** 1.7 * 90
            t0 = now - timedelta(days=age) - _h(rng, 0, 1)
            t0 = t0.replace(hour=rng.randint(7, 17), minute=rng.randint(0, 59)) if age > 1 else t0
            if t0 > now:
                t0 = now - _h(rng, 0.2, 2)
            c = rng.choices(customers, cweights)[0]
            p, levels = rng.choice(mine)
            levels = [lv for lv in levels if lv.stock_qty > 0] or levels
            lv = next((x for x in levels if x.location.wilaya == c["wilaya"]), None) or rng.choices(
                levels, [4 if x.location.kind == "OWN" else 1 for x in levels])[0]
            opts = [k for k in companies if (orgs[k].id, lv.location.wilaya, c["wilaya"]) in tariffs]
            if not opts:
                continue
            comp = rng.choices(opts, [pref[k] for k in opts])[0]
            tariff = tariffs[(orgs[comp].id, lv.location.wilaya, c["wilaya"])]
            base = p.tiers[0].unit_price_da
            qty = 1 if base > 3000 else rng.choice([1, 1, 1, 2, 2, 3, 4])
            price = max(200, round(qty * base * rng.uniform(1.2, 1.6) / 50) * 50)
            point = rng.choice(points[c["wilaya"]]) if c["wilaya"] in points and rng.random() < 0.3 else None
            plan = _timeline(rng, t0, tariff.delay_days, point is not None, c["risk"])
            happened = [e for e in plan if e[0] <= now]
            status = happened[-1][2]
            o = Order(id=uid(), number=f"CMD-{next(numbers):06d}", buyer_org_id=seller.id, seller_org_id=seller.id,
                      company_org_id=orgs[comp].id, location_id=lv.location_id, status=ORDER_OF[status], destination="CUSTOMER",
                      recipient_name=c["name"], recipient_phone=c["phone"], wilaya=c["wilaya"],
                      commune=point.commune if point else c["commune"], address=point.address if point else c["address"],
                      landmark=f"Point de retrait : {point.name}" if point else c["landmark"], pickup_point_id=point.id if point else None,
                      goods_total_da=0, delivery_fee_da=tariff.fee_da, resale_total_da=price, created_at=t0,
                      items=[OrderItem(product_id=p.id, product_name=p.name, qty=qty, unit_price_da=round(price / qty))])
            code = next(codes)
            parcel = Parcel(id=uid(), order_id=o.id, tracking_code=f"SLO-{code // 10000:04d}-{code % 10000:04d}",
                            tracking_token=secrets.token_urlsafe(16)[:22], company_org_id=o.company_org_id, status=status,
                            cod_amount_da=price + tariff.fee_da, created_at=t0)
            parcel.failed_attempts = sum(1 for e in happened if e[2] == "DELIVERY_FAILED")
            if any(e[2] == "ASSIGNED" for e in happened):
                parcel.courier_user_id = users[rng.choice(couriers[comp])].id
            if status in ("OUT_FOR_DELIVERY", "AT_PICKUP_POINT"):
                parcel.code_hash = code_hash(parcel.id, delivery_code(parcel.id, parcel.failed_attempts + 1))
            db.add(o)
            db.flush()
            db.add(parcel)

            actors = {"seller": users[seller_key].id, "company": users[comp].id,
                      "courier": parcel.courier_user_id, "point": users[point_owner[point.host_org_id]].id if point else None}
            db.add(Event(at=t0, entity="order", entity_id=o.id, action="PLACED", actor_user_id=actors["seller"]))
            db.add(Event(at=t0, entity="order", entity_id=o.id, action="CONFIRMED", actor_user_id=actors["seller"]))
            for at, who, action, data in happened:
                if action == "ASSIGNED":
                    data = {"courier": parcel.courier_user_id}
                if action == "CREATED":
                    data = {"order": o.id}
                db.add(Event(at=at, entity="parcel", entity_id=parcel.id, action=action, actor_user_id=actors[who], data=data))
                order_move = {"PICKED_UP": "IN_DELIVERY", "DELIVERED": "COMPLETED", "RETURNED": "RETURNED", "CANCELLED": "CANCELLED"}.get(action)
                if order_move:
                    db.add(Event(at=at, entity="order", entity_id=o.id, action=order_move, actor_user_id=actors[who]))
            if status in ("CREATED", "ASSIGNED"):
                reserved[(p.id, lv.location_id)] = reserved.get((p.id, lv.location_id), 0) + qty
            if now - t0 < timedelta(days=10):
                db.add(SmsMessage(to_phone=c["phone"], kind="TRACKING_LINK", provider="console", parcel_id=parcel.id, created_at=t0,
                                  body=f"Silo : votre colis {parcel.tracking_code} est en préparation. Suivi : /track/{parcel.tracking_token}"))
            if status == "DELIVERED":
                delivered_rows.append((o, parcel, happened[-1][0], point, rng.random()))
            elif status in ("RETURN_IN_TRANSIT", "RETURNED") and now - happened[-1][0] < timedelta(days=6):
                db.add(Notification(org_id=seller.id, kind="return", link=f"/s/shipments/{o.id}", created_at=happened[-1][0],
                                    title=f"Colis {parcel.tracking_code} : 3 échecs, retour vers votre dépôt"
                                    if status == "RETURN_IN_TRANSIT" else f"Colis {parcel.tracking_code} revenu au dépôt"))

    for (pid, loc_id), qty in reserved.items():
        lv = db.get(StockLevel, (pid, loc_id))
        lv.stock_qty = max(lv.stock_qty, lv.reserved_qty + qty + 5)
        lv.reserved_qty += qty
    _settle(db, rng, delivered_rows, now)
    _ratings_and_disputes(db, rng, orgs, now)


def _settle(db, rng, rows, now: datetime) -> None:
    """Mirror of records.create_order_lines, with the hand-overs and payments that happened since."""
    for o, p, at, point, r in rows:
        collected = p.cod_amount_da
        gap = None
        if r < 0.05:
            gap = rng.choice(["DISCOUNT", "PARTIAL", "ITEM_MISSING"])
            collected -= rng.choice([100, 200, 300, 500])
        p.collected_da, p.collection_gap_reason = collected, gap
        holder = point.host_org_id if point else o.company_org_id
        if point:
            p.collected_by_org_id = point.host_org_id
        elif now - at > timedelta(days=2):
            p.cash_received_at = at + _h(rng, 20, 60)
            db.add(Event(at=p.cash_received_at, entity="parcel", entity_id=p.id, action="CASH_RECEIVED", data={"amount": collected}))
        company_paid = p.cash_received_at or (at + timedelta(days=5) if point and now - at > timedelta(days=6) else None)
        db.add(SettlementLine(order_id=o.id, party_org_id=o.company_org_id, payer_org_id=holder, kind="COMPANY", amount_da=o.delivery_fee_da,
                              note="Frais de livraison (encaissé au point de retrait)" if point else "Frais de livraison retenus sur l'encaissement",
                              status="PAID" if company_paid else "DUE", paid_at=company_paid, created_at=at))
        seller_paid = at + timedelta(days=rng.uniform(6, 9)) if now - at > timedelta(days=9) else None
        note = f"Vente, commande {o.number}" + (f" (écart : {gap})" if gap else "")
        db.add(SettlementLine(order_id=o.id, party_org_id=o.buyer_org_id, payer_org_id=holder, kind="BUYER_MARGIN",
                              amount_da=collected - o.delivery_fee_da, note=note, status="PAID" if seller_paid else "DUE",
                              paid_at=seller_paid, created_at=at))
        db.add(Event(at=at, entity="order", entity_id=o.id, action="SETTLEMENT_LINES_CREATED"))
        if now - at < timedelta(days=3):
            db.add(Notification(org_id=o.seller_org_id, kind="order", link=f"/s/shipments/{o.id}", created_at=at,
                                title=f"Livraison {o.number} " + ("retirée par le client" if point else "remise au client"),
                                read_at=at + timedelta(hours=3) if rng.random() < 0.4 else None))


def _ratings_and_disputes(db, rng, orgs: dict, now: datetime) -> None:
    done = db.scalars(select(Order).where(Order.seller_org_id.in_([o.id for o in orgs.values()]), Order.status == "COMPLETED")).unique().all()
    pairs: dict[tuple[str, str], Order] = {}
    for o in done:
        pairs.setdefault((o.seller_org_id, o.company_org_id), o)
    quality = {o.id: rng.choice([5, 5, 4, 4, 3]) for o in orgs.values() if o.is_company}
    for (seller_id, company_id), o in pairs.items():
        stars = max(2, min(5, quality[company_id] + rng.choice([-1, 0, 0, 0, 1])))
        db.add(Rating(order_id=o.id, from_org_id=seller_id, to_org_id=company_id, stars=stars, comment=rng.choice(REVIEWS[stars]),
                      created_at=o.created_at + timedelta(days=4)))
    returned = db.scalars(select(Order).where(Order.seller_org_id.in_([o.id for o in orgs.values()]), Order.status == "RETURNED")
                          .order_by(Order.created_at.desc())).unique().all()
    gaps = [o for o in done if o.parcel and o.parcel.collection_gap_reason]
    cases = [
        (returned[0] if returned else None, "Colis revenu avec l'emballage déchiré, un article abîmé.", "OPEN", None),
        (returned[3] if len(returned) > 3 else None, "Le client affirme ne jamais avoir été appelé avant le retour.", "RESOLVED",
         "Appels du livreur vérifiés dans l'historique : retour justifié, pas de frais supplémentaires."),
        (gaps[0] if gaps else None, "Écart d'encaissement non signalé au moment de la livraison.", "OPEN", None),
    ]
    for o, reason, status, resolution in cases:
        if o:
            db.add(Dispute(order_id=o.id, opened_by_org_id=o.seller_org_id, reason=reason, status=status, resolution=resolution,
                           created_at=min(now, o.created_at + timedelta(days=5))))
            db.add(Notification(org_id=o.company_org_id, kind="dispute", title=f"Litige ouvert par {o.seller.name}", created_at=now - timedelta(days=1)))


def host_location(db, org, space, name_suffix: str) -> StockLocation:
    loc = StockLocation(org_id=org.id, kind="HOST_SPACE", name=f"{space.title} ({name_suffix})", wilaya=space.wilaya,
                        commune=space.commune, address=space.address or f"{space.commune}, {space.title}", space_id=space.id)
    db.add(loc)
    db.flush()
    return loc


def month_start(months_ago: int) -> date:
    d = date.today().replace(day=1)
    m = d.month - 1 - months_ago
    return date(d.year + m // 12, m % 12 + 1, 1)
