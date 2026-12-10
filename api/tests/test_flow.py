"""Silo flows: stock → warehouse → delivery from stock to the end customer."""

import uuid
from datetime import date, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, text
from sqlalchemy.exc import DBAPIError

from app.db import SessionLocal
from app.domain.transitions import MACHINES, after_failure, can
from app.main import app
from app.models import SmsMessage, StockLevel, User
from app.security import delivery_code

TOMORROW = (date.today() + timedelta(days=1)).isoformat()


def stock(pid: str) -> list[tuple[int, int]]:
    with SessionLocal() as db:
        return sorted((lv.stock_qty, lv.reserved_qty) for lv in db.query(StockLevel).filter_by(product_id=pid))


def register(roles: list[str], **extra) -> TestClient:
    c = TestClient(app)
    r = c.post("/api/auth/register", json={"email": f"{roles[0]}-{uuid.uuid4().hex[:8]}@test.silo", "password": "password123",
                                           "name": "Test", "roles": roles, **extra})
    assert r.status_code == 200, r.text
    c.session = r.json()
    return c


def setup_world(make, stock_qty=50, seller_wilaya=5):
    tag = uuid.uuid4().hex[:6]
    seller = make(["seller"], wilaya=seller_wilaya)
    r = seller.post("/api/seller/products", json={
        "sku": f"T-{tag}", "name": f"Huile tournesol {tag}", "categoryId": "alimentation", "unit": "bidon", "stockQty": stock_qty,
        "locationWilaya": seller_wilaya, "locationCommune": "Batna", "locationAddress": "Rue 1, Batna"})
    assert r.status_code == 200, r.text
    company = make(["company"], wilaya=16)
    assert company.post("/api/company/tariffs", json={"fromWilaya": seller_wilaya, "toWilayas": [16, 19], "feeDa": 600, "delayDays": 2}).status_code == 200
    courier = register(["courier"])
    return seller, company, courier, r.json(), tag


def ship(seller, company, product, qty=10, price=12000, wilaya=16):
    return seller.post("/api/seller/shipments", json={
        "productId": product["id"], "qty": qty, "companyOrgId": company.session["org"]["id"], "recipientName": "Client Final",
        "recipientPhone": "0661234567", "wilaya": wilaya, "commune": "Bab Ezzouar", "address": "Cité 1000 logements, bloc 4",
        "landmark": "près de la poste", "priceDa": price})


def claim(courier, pid):
    r = courier.post(f"/api/courier/offers/{pid}/claim")
    assert r.status_code == 200, r.text
    return r.json()


def picked_up(seller, company, courier, product, **kw):
    o = ship(seller, company, product, **kw).json()
    p = o["parcel"]
    claim(courier, p["id"])
    courier.post("/api/courier/scan", json={"trackingCode": p["trackingCode"]})
    return o, p


def admin_client() -> TestClient:
    c = register(["host"], orgName="HQ", wilaya=16)
    with SessionLocal() as db:
        db.query(User).filter_by(id=c.session["user"]["id"]).update({"is_admin": True})
        db.commit()
    return c


# ------------------------------------------------------------------ rules

def test_transition_maps():
    assert can("order", "PLACED", "CONFIRMED") and not can("order", "PLACED", "COMPLETED")
    assert can("parcel", "ASSIGNED", "CREATED") and not can("parcel", "DELIVERED", "RETURNED")
    assert can("booking", "ACCEPTED", "ACTIVE") and not can("booking", "REQUESTED", "ACTIVE")
    assert can("stockTransfer", "IN_TRANSIT", "RECEIVED") and not can("stockTransfer", "CREATED", "RECEIVED")
    assert after_failure(2) == "DELIVERY_FAILED" and after_failure(3) == "RETURN_IN_TRANSIT"
    for m in MACHINES.values():
        for dsts in m.values():
            assert dsts <= set(m)


def test_three_account_kinds_only():
    for roles in (["buyer"], ["seller", "host"]):
        r = TestClient(app).post("/api/auth/register", json={"email": f"x-{uuid.uuid4().hex[:6]}@test.silo", "password": "password123",
                                                             "name": "X", "orgName": "X", "wilaya": 16, "roles": roles})
        assert r.status_code == 422
    # Products are private inventory: no public product search or page
    assert TestClient(app).get("/api/search/products").status_code == 404


def test_events_append_only():
    with SessionLocal() as db, pytest.raises(DBAPIError, match="append-only"):
        db.execute(text("UPDATE events SET action = 'X' WHERE id = (SELECT min(id) FROM events)"))


# ------------------------------------------------------------------ delivery from stock

def test_shipment_from_stock_to_customer(make):
    seller, company, courier, product, _tag = setup_world(make)
    q = seller.get("/api/seller/shipments/quote", params={"productId": product["id"], "qty": 10, "wilaya": 16}).json()
    assert q["companies"][0]["feeDa"] == 600 and q["companies"][0]["pickup"]["wilaya"] == 5
    o = ship(seller, company, product).json()
    assert o["status"] == "CONFIRMED" and o["parcel"]["codAmountDa"] == 12600 and o["recipientPhone"] == "0661234567"
    assert stock(product["id"]) == [(50, 10)]
    p = o["parcel"]

    # Open job board: no customer contact details; first claim wins
    board = courier.get("/api/courier/offers", params={"wilaya": 5}).json()["items"]
    offer = next(x for x in board if x["parcelId"] == p["id"])
    assert offer["feeDa"] == 600 and "recipientPhone" not in offer and offer["dropoff"]["commune"] == "Bab Ezzouar"
    other = register(["courier"])
    claim(courier, p["id"])
    assert other.post(f"/api/courier/offers/{p['id']}/claim").status_code == 409
    assert other.get(f"/api/courier/missions/{p['id']}").status_code == 404

    m = courier.post("/api/courier/scan", json={"trackingCode": p["trackingCode"]}).json()
    assert m["parcel"]["status"] == "PICKED_UP" and stock(product["id"]) == [(40, 0)]
    courier.post(f"/api/courier/missions/{p['id']}/start")
    tr = TestClient(app).get(f"/api/track/{p['trackingToken']}").json()
    assert tr["status"] == "OUT_FOR_DELIVERY" and len(tr["code"]) == 4
    for c, path in ((seller, f"/api/seller/shipments/{o['id']}"), (company, f"/api/company/parcels/{p['id']}"),
                    (courier, f"/api/courier/missions/{p['id']}")):
        assert tr["code"] not in c.get(path).text.replace(p["trackingCode"], "")

    wrong = "0000" if tr["code"] != "0000" else "1111"
    assert courier.post(f"/api/courier/missions/{p['id']}/deliver", json={"code": wrong, "collectedDa": 12600}).status_code == 400
    assert courier.post(f"/api/courier/missions/{p['id']}/deliver", json={"code": tr["code"], "collectedDa": 12000}).status_code == 422
    assert courier.post(f"/api/courier/missions/{p['id']}/deliver", json={"code": tr["code"], "collectedDa": 12600}).json()["status"] == "COMPLETED"
    assert TestClient(app).get(f"/api/track/{p['trackingToken']}").json()["code"] is None

    assert courier.get("/api/courier/cash").json()["sumDa"] == 12600
    assert company.post(f"/api/company/parcels/{p['id']}/cash-received").status_code == 200
    assert courier.get("/api/courier/cash").json()["sumDa"] == 0
    # The company owes the seller the price collected; it keeps its fee
    lines = {line["kind"]: line for line in seller.get("/api/settlements").json()["items"] if line["orderId"] == o["id"]}
    assert lines["BUYER_MARGIN"]["amountDa"] == 12000 and lines["BUYER_MARGIN"]["status"] == "DUE"
    assert "SELLER" not in lines and "COMPANY" not in lines  # the company's own fee line is not the seller's business
    fee = next(x for x in company.get("/api/settlements").json()["items"] if x["orderId"] == o["id"] and x["kind"] == "COMPANY")
    assert fee["amountDa"] == 600 and fee["status"] == "PAID"
    d = seller.get("/api/dashboard/seller").json()
    assert d["deliveredToday"] == 1 and d["toReceiveDa"] == 12000
    assert courier.get("/api/dashboard/courier").json()["earningsMonthDa"] == 600
    assert any(cu["phone"] == "0661234567" for cu in seller.get("/api/seller/customers").json()["items"])


def test_three_failures_return_and_restore(make):
    seller, company, courier, product, _ = setup_world(make)
    o, p = picked_up(seller, company, courier, product, qty=4)
    assert stock(product["id"]) == [(46, 0)]
    for _ in range(3):
        assert courier.post(f"/api/courier/missions/{p['id']}/start").status_code == 200
        r = courier.post(f"/api/courier/missions/{p['id']}/fail", json={"reason": "ABSENT"}).json()
    assert r["parcel"]["status"] == "RETURN_IN_TRANSIT"
    assert courier.post(f"/api/courier/missions/{p['id']}/start").status_code == 409
    done = seller.post(f"/api/seller/shipments/{o['id']}/return-received").json()
    assert done["status"] == "RETURNED" and stock(product["id"]) == [(50, 0)]


def test_code_locks_after_three_wrong_and_company_team(make):
    seller, company, courier, product, _ = setup_world(make)
    o = ship(seller, company, product, qty=2, price=2000).json()
    p = o["parcel"]
    email = courier.get("/api/auth/session").json()["user"]["email"]
    assert company.post("/api/company/couriers", json={"email": email}).status_code == 200
    cid = courier.session["user"]["id"]
    assert company.post(f"/api/company/parcels/{p['id']}/assign", json={"courierUserId": cid}).status_code == 200
    courier.post("/api/courier/scan", json={"trackingCode": p["trackingCode"]})
    courier.post(f"/api/courier/missions/{p['id']}/start")
    real = delivery_code(p["id"], 1)
    wrong = "0000" if real != "0000" else "1111"
    for _ in range(3):
        courier.post(f"/api/courier/missions/{p['id']}/deliver", json={"code": wrong, "collectedDa": 0})
    assert courier.post(f"/api/courier/missions/{p['id']}/deliver", json={"code": real, "collectedDa": 2600}).status_code == 423
    company.post(f"/api/company/parcels/{p['id']}/unlock-code")
    assert courier.post(f"/api/courier/missions/{p['id']}/deliver", json={"code": real, "collectedDa": 2600}).status_code == 200


def test_stock_is_reserved_and_cancel_releases(make):
    seller, company, _courier, product, _ = setup_world(make, stock_qty=5)
    o1 = ship(seller, company, product, qty=4).json()
    assert ship(seller, company, product, qty=4).status_code == 422  # only 1 left available
    assert seller.post(f"/api/seller/shipments/{o1['id']}/cancel").json()["status"] == "CANCELLED"
    assert stock(product["id"]) == [(5, 0)]
    assert ship(seller, company, product, qty=4).status_code == 200


def test_release_puts_job_back(make):
    seller, company, courier, product, _ = setup_world(make)
    p = ship(seller, company, product, qty=2).json()["parcel"]
    claim(courier, p["id"])
    assert courier.post(f"/api/courier/missions/{p['id']}/release").status_code == 200
    assert any(x["parcelId"] == p["id"] for x in courier.get("/api/courier/offers").json()["items"])
    assert make(["host"]).get("/api/courier/offers").status_code == 403


def test_sms_never_contains_the_code(make):
    seller, company, courier, product, _ = setup_world(make)
    _, p = picked_up(seller, company, courier, product, qty=2)
    courier.post(f"/api/courier/missions/{p['id']}/start")
    with SessionLocal() as db:
        msgs = db.scalars(select(SmsMessage).where(SmsMessage.parcel_id == p["id"]).order_by(SmsMessage.id)).all()
    assert [m.kind for m in msgs] == ["TRACKING_LINK", "OUT_FOR_DELIVERY"]
    assert all(m.to_phone == "0661234567" and "/track/" in m.body for m in msgs)
    assert all(delivery_code(p["id"], 1) not in m.body.replace(p["trackingCode"], "") for m in msgs)


# ------------------------------------------------------------------ warehouse

def host_space(make, tag, **kw):
    host = make(["host"], wilaya=19)
    body = {"title": f"Dépôt frigo {tag}", "wilaya": 19, "commune": "El Eulma", "address": "Zone d'activité, lot 7",
            "type": "CHILLED", "surfaceM2": 100, "pricePerMonthDa": 50000, **kw}
    sp = host.post("/api/host/spaces", json=body).json()
    assert sp["status"] == "PUBLISHED"
    return host, sp


def test_book_store_and_ship_from_the_warehouse(make):
    seller, company, _courier, product, tag = setup_world(make)
    host, sp = host_space(make, tag)
    assert "address" not in TestClient(app).get(f"/api/spaces/{sp['id']}").json()  # hidden before booking
    hits = seller.get("/api/search/spaces", params={"q": f"مستودع frigo {tag}", "sort": "distance"}).json()["items"]
    assert hits and hits[0]["id"] == sp["id"] and hits[0]["distanceKm"] is not None  # synonyms + distance from the seller's wilaya

    b1 = seller.post("/api/merchant/bookings", json={"spaceId": sp["id"], "surfaceM2": 60, "startDate": TOMORROW, "months": 2}).json()
    other = make(["seller"], wilaya=19)
    b2 = other.post("/api/merchant/bookings", json={"spaceId": sp["id"], "surfaceM2": 50, "startDate": TOMORROW, "months": 1}).json()
    assert b1["priceDa"] == 30000 and b1["space"]["address"] is None
    assert host.post(f"/api/host/bookings/{b1['id']}/accept").status_code == 200
    r = host.post(f"/api/host/bookings/{b2['id']}/accept")
    assert r.status_code == 409 and "Capacité" in r.json()["message"]
    b1 = next(b for b in seller.get("/api/merchant/bookings").json()["items"] if b["id"] == b1["id"])
    assert b1["space"]["address"] == "Zone d'activité, lot 7" and "Accord de stockage" in b1["agreement"]

    src = next(loc["id"] for loc in seller.get("/api/seller/locations").json()["items"] if loc["kind"] == "OWN")
    t = seller.post("/api/merchant/transfers", json={"bookingId": b1["id"], "fromLocationId": src,
                                                      "items": [{"productId": product["id"], "qty": 20}]}).json()
    seller.post(f"/api/merchant/transfers/{t['id']}/ship")
    rec = host.post(f"/api/host/transfers/{t['id']}/receive", json={"items": [{"productId": product["id"], "qtyReceived": 19}]}).json()
    assert rec["items"][0]["qtyReceived"] == 19
    by_wilaya = {s["wilaya"]: s["stockQty"] for s in seller.get(f"/api/seller/products/{product['id']}").json()["stock"]}
    assert by_wilaya == {5: 30, 19: 19}
    fees = [x for x in seller.get("/api/settlements").json()["items"] if x["kind"] == "HOST_FEE"]
    assert len(fees) == 2 and fees[0]["amountDa"] == 30000

    # A delivery to Sétif now leaves from the warehouse (closest); the host prepares it without seeing the customer
    company.post("/api/company/tariffs", json={"fromWilaya": 19, "toWilayas": [19], "feeDa": 300, "delayDays": 1})
    o = ship(seller, company, product, qty=4, price=5000, wilaya=19).json()
    assert o["pickup"]["wilaya"] == 19
    hosted = host.get("/api/host/orders").json()["items"]
    assert hosted[0]["id"] == o["id"] and hosted[0]["recipientPhone"] is None and hosted[0]["address"] is None
    assert host.get("/api/dashboard/host").json()["toPrepare"] == 1


def test_space_request_offer_accept(make):
    tag = uuid.uuid4().hex[:6]
    host, sp = host_space(make, tag)
    seller = make(["seller"], wilaya=19)
    req = seller.post("/api/merchant/requests", json={"title": f"Cherche froid {tag}", "wilaya": 19, "surfaceM2": 80,
                                                      "spaceType": "CHILLED"}).json()
    assert req["matchedCount"] >= 1
    assert any(x["id"] == req["id"] for x in host.get("/api/provider/requests").json()["items"])
    o = host.post(f"/api/provider/requests/{req['id']}/offers", json={"spaceId": sp["id"], "unitPriceDa": 38000}).json()
    assert seller.get(f"/api/merchant/requests/{req['id']}").json()["offers"][0]["unitPriceDa"] == 38000
    bid = seller.post(f"/api/merchant/offers/{o['id']}/accept", json={"startDate": TOMORROW, "months": 3}).json()["bookingId"]
    b = next(x for x in host.get("/api/host/bookings").json()["items"] if x["id"] == bid)
    assert b["status"] == "REQUESTED" and b["priceDa"] == 38000
    assert seller.get(f"/api/merchant/requests/{req['id']}").json()["status"] == "MATCHED"


def test_settlement_dispute_and_rating(make):
    seller, company, courier, product, _ = setup_world(make)
    o, p = picked_up(seller, company, courier, product, qty=2, price=3000)
    assert seller.post("/api/ratings", json={"orderId": o["id"], "toOrgId": company.session["org"]["id"], "stars": 5}).status_code == 409
    courier.post(f"/api/courier/missions/{p['id']}/start")
    courier.post(f"/api/courier/missions/{p['id']}/deliver", json={"code": delivery_code(p["id"], 1), "collectedDa": 3600})
    line = next(x for x in seller.get("/api/settlements").json()["items"] if x["orderId"] == o["id"] and x["kind"] == "BUYER_MARGIN")
    d = seller.post("/api/disputes", json={"orderId": o["id"], "reason": "Montant non reversé"}).json()
    assert company.post(f"/api/settlements/{line['id']}/paid").status_code == 409  # frozen
    admin = admin_client()
    assert admin.post(f"/api/admin/disputes/{d['id']}/resolve", json={"resolution": "Versement confirmé"}).status_code == 200
    assert company.post(f"/api/settlements/{line['id']}/paid").json()["status"] == "PAID"
    r = seller.post("/api/ratings", json={"orderId": o["id"], "toOrgId": company.session["org"]["id"], "stars": 4}).json()
    assert r["count"] == 1 and r["average"] is None  # shown from 3 ratings
    assert seller.post("/api/ratings", json={"orderId": o["id"], "toOrgId": seller.session["org"]["id"], "stars": 5}).status_code == 403


def test_saved_space_search_alert(make):
    tag = uuid.uuid4().hex[:6]
    seller = make(["seller"], wilaya=19)
    seller.post("/api/saved-searches", json={"kind": "spaces", "query": f"frigo {tag}", "alert": True})
    host_space(make, tag)
    notes = seller.get("/api/notifications").json()
    assert any(f"frigo {tag}" in n["title"] for n in notes["items"]) and notes["unread"] >= 1
