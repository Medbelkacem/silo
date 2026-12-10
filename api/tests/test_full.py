"""Full MVP flows: requests/offers, bookings, transfers, multi-location stock, settlements, disputes, ratings, alerts."""

import uuid
from datetime import date, timedelta

from fastapi.testclient import TestClient

from app.main import app
from tests.test_flow import claim, place, setup_world

TOMORROW = (date.today() + timedelta(days=1)).isoformat()


def deliver(courier, pid: str, collected: int | None = None):
    from app.security import delivery_code

    courier.post(f"/api/courier/missions/{pid}/start")
    p = courier.get(f"/api/courier/missions/{pid}").json()["parcel"]
    code = delivery_code(pid, p["failedAttempts"] + 1)
    r = courier.post(f"/api/courier/missions/{pid}/deliver", json={"code": code, "collectedDa": collected if collected is not None else p["codAmountDa"],
                                                                     **({"gapReason": "PARTIAL"} if collected is not None and collected != p["codAmountDa"] else {})})
    assert r.status_code == 200, r.text


def full_delivery(seller, company, courier, order):
    seller.post(f"/api/seller/orders/{order['id']}/confirm")
    p = next(o for o in company.get("/api/company/parcels").json()["items"] if o["id"] == order["id"])["parcel"]
    claim(courier, p["id"])
    courier.post("/api/courier/scan", json={"trackingCode": p["trackingCode"]})
    return p


def test_request_offer_accept_creates_order(make):
    seller, company, _courier, _, buyer, product, tag = setup_world(make)
    r = buyer.post("/api/buyer/requests", json={"kind": "PRODUCT", "title": f"Huile tournesol {tag} en gros", "categoryId": "alimentation",
                                                "qty": 20, "targetPriceDa": 850, "wilaya": 16})
    assert r.status_code == 200, r.text
    req = r.json()
    assert req["matchedCount"] >= 1
    incoming = seller.get("/api/provider/requests").json()["items"]
    assert any(x["id"] == req["id"] for x in incoming)
    assert any("Nouvelle demande" in n["title"] for n in seller.get("/api/notifications").json()["items"])
    o = seller.post(f"/api/provider/requests/{req['id']}/offers", json={"productId": product["id"], "qty": 20, "unitPriceDa": 860}).json()
    detail = buyer.get(f"/api/buyer/requests/{req['id']}").json()
    assert detail["offers"][0]["totalDa"] == 17200
    order = buyer.post(f"/api/buyer/offers/{o['id']}/accept-product", json={
        "companyOrgId": company.session["org"]["id"], "destination": "ME", "recipientName": "Moi Même", "recipientPhone": "0550000000",
        "wilaya": 16, "commune": "Alger", "address": "Rue Didouche 1"}).json()
    assert order["goodsTotalDa"] == 17200 and order["items"][0]["unitPriceDa"] == 860
    assert buyer.get(f"/api/buyer/requests/{req['id']}").json()["status"] == "MATCHED"
    assert seller.post(f"/api/provider/offers/{o['id']}/withdraw").status_code == 409  # already accepted


def test_booking_capacity_transfer_and_ship_from_space(make):
    seller, company, _courier, _, buyer, product, tag = setup_world(make, stock_qty=50)
    host = make(["host"], wilaya=19)
    sp = host.post("/api/host/spaces", json={"title": f"Dépôt {tag}", "wilaya": 19, "commune": "El Eulma", "address": "Zone d'activité, lot 7",
                                             "type": "AMBIENT", "surfaceM2": 100, "pricePerMonthDa": 50000}).json()
    assert sp["status"] == "PUBLISHED"
    # Address hidden publicly before booking
    assert "address" not in TestClient(app).get(f"/api/spaces/{sp['id']}").json()
    b1 = seller.post("/api/merchant/bookings", json={"spaceId": sp["id"], "surfaceM2": 60, "startDate": TOMORROW, "months": 2}).json()
    other = make(["seller"], wilaya=19)
    b2 = other.post("/api/merchant/bookings", json={"spaceId": sp["id"], "surfaceM2": 50, "startDate": TOMORROW, "months": 1}).json()
    assert b1["priceDa"] == 30000 and b1["space"]["address"] is None
    assert host.post(f"/api/host/bookings/{b1['id']}/accept").status_code == 200
    r = host.post(f"/api/host/bookings/{b2['id']}/accept")
    assert r.status_code == 409 and "Capacité" in r.json()["message"]  # 60 + 50 > 100
    b1 = next(b for b in seller.get("/api/merchant/bookings").json()["items"] if b["id"] == b1["id"])
    assert b1["space"]["address"] == "Zone d'activité, lot 7" and "Accord de stockage" in b1["agreement"]

    src = seller.get("/api/seller/locations").json()["items"][0]["id"]
    t = seller.post("/api/merchant/transfers", json={"bookingId": b1["id"], "fromLocationId": src, "items": [{"productId": product["id"], "qty": 20}]}).json()
    seller.post(f"/api/merchant/transfers/{t['id']}/ship")
    rec = host.post(f"/api/host/transfers/{t['id']}/receive", json={"items": [{"productId": product["id"], "qtyReceived": 19}]}).json()
    assert rec["items"][0]["qtyReceived"] == 19
    stocks = {s["wilaya"]: s["stockQty"] for s in seller.get(f"/api/seller/products/{product['id']}").json()["stock"]}
    assert stocks == {5: 30, 19: 19}
    assert next(b for b in seller.get("/api/merchant/bookings").json()["items"] if b["id"] == b1["id"])["status"] == "ACTIVE"
    fees = [l for l in seller.get("/api/settlements").json()["items"] if l["kind"] == "HOST_FEE"]
    assert len(fees) == 2 and fees[0]["amountDa"] == 30000

    # Next order to Sétif ships from the space (same wilaya), the host prepares it, without seeing the customer
    company.post("/api/company/tariffs", json={"fromWilaya": 19, "toWilayas": [19], "feeDa": 300, "delayDays": 1})
    q = buyer.get("/api/delivery/quote", params={"productId": product["id"], "qty": 4, "wilaya": 19}).json()
    assert q["companies"][0]["pickup"]["wilaya"] == 19
    body = {"productId": product["id"], "qty": 4, "companyOrgId": company.session["org"]["id"], "destination": "CUSTOMER",
            "recipientName": "Client Sétif", "recipientPhone": "0770000000", "wilaya": 19, "commune": "Sétif", "address": "Cité 8 mai",
            "resaleTotalDa": 5000}
    order = buyer.post("/api/buyer/orders", json=body).json()
    assert order["pickup"]["wilaya"] == 19
    seller.post(f"/api/seller/orders/{order['id']}/confirm")
    hosted = host.get("/api/host/orders").json()["items"]
    assert hosted[0]["id"] == order["id"] and hosted[0]["recipientPhone"] is None


def test_settlements_dispute_rating(make):
    seller, company, courier, _, buyer, product, _ = setup_world(make)
    order = place(buyer, company, product, qty=10).json()  # resale 12000, goods 9000, fee 600
    p = full_delivery(seller, company, courier, order)
    assert buyer.post("/api/ratings", json={"orderId": order["id"], "toOrgId": seller.session["org"]["id"], "stars": 5}).status_code == 409
    deliver(courier, p["id"], collected=12000)  # 600 short
    lines = {l["kind"]: l for l in company.get("/api/settlements").json()["items"]}
    assert lines["SELLER"]["amountDa"] == 9000 and lines["COMPANY"]["amountDa"] == 600
    assert lines["BUYER_MARGIN"]["amountDa"] == 12000 - 9000 - 600 and "écart" in lines["BUYER_MARGIN"]["note"]
    assert seller.get("/api/settlements").json()["toReceiveDa"] == 9000

    d = buyer.post("/api/disputes", json={"orderId": order["id"], "reason": "Deux bidons abîmés"}).json()
    assert all(l["status"] == "FROZEN" for l in seller.get("/api/settlements").json()["items"])
    assert company.post(f"/api/settlements/{lines['SELLER']['id']}/paid").status_code == 409
    admin = TestClient(app)
    admin_email = f"adm-{uuid.uuid4().hex[:6]}@test.silo"
    from app.db import SessionLocal
    from app.models import User
    admin.post("/api/auth/register", json={"email": admin_email, "password": "password123", "name": "Adm", "orgName": "HQ", "wilaya": 16, "roles": ["buyer"]})
    with SessionLocal() as db:
        db.query(User).filter_by(email=admin_email).update({"is_admin": True})
        db.commit()
    assert admin.post(f"/api/admin/disputes/{d['id']}/resolve", json={"resolution": "Remise de 600 DA"}).status_code == 200
    assert company.post(f"/api/settlements/{lines['SELLER']['id']}/paid").json()["status"] == "PAID"

    r = buyer.post("/api/ratings", json={"orderId": order["id"], "toOrgId": seller.session["org"]["id"], "stars": 4}).json()
    assert r["count"] == 1 and r["average"] is None  # averages shown from 3 ratings
    assert buyer.post("/api/ratings", json={"orderId": order["id"], "toOrgId": seller.session["org"]["id"], "stars": 4}).status_code == 409


def test_saved_search_alert(make):
    seller, _, _, _, buyer, _, tag = setup_world(make)
    buyer.post("/api/saved-searches", json={"kind": "products", "query": f"miel {tag}", "alert": True})
    seller.post("/api/seller/products", json={"sku": f"M-{tag}", "name": f"Miel de jujubier {tag}", "categoryId": "alimentation",
                                               "tiers": [{"minQty": 1, "unitPriceDa": 4000}], "stockQty": 5, "locationWilaya": 5,
                                               "locationCommune": "Batna", "locationAddress": "Rue 2"})
    notes = buyer.get("/api/notifications").json()
    assert any(f"miel {tag}" in n["title"] for n in notes["items"]) and notes["unread"] >= 1
    buyer.post("/api/notifications/read")
    assert buyer.get("/api/notifications").json()["unread"] == 0


def test_synonyms_and_distance(make):
    from app.ref import km
    from app.synonyms import expand

    assert "huile" in expand("zit") and "زيت" in expand("huile")
    _seller, _, _, _, buyer, product, tag = setup_world(make)
    hits = buyer.get("/api/search/products", params={"q": f"zit {tag}"}).json()["items"]
    assert any(h["id"] == product["id"] for h in hits)  # darija word finds "Huile tournesol"
    h = next(h for h in hits if h["id"] == product["id"])
    assert h["distanceKm"] == km(16, 5) and 300 < h["distanceKm"] < 500  # Alger buyer, stock in Batna


def test_sms_outbox_never_contains_the_code(make):
    from sqlalchemy import select

    from app.db import SessionLocal
    from app.models import SmsMessage
    from app.security import delivery_code

    seller, company, courier, _, buyer, product, _ = setup_world(make)
    order = place(buyer, company, product, qty=2).json()
    p = full_delivery(seller, company, courier, order)
    courier.post(f"/api/courier/missions/{p['id']}/start")
    with SessionLocal() as db:
        msgs = db.scalars(select(SmsMessage).where(SmsMessage.parcel_id == p["id"]).order_by(SmsMessage.id)).all()
    assert [m.kind for m in msgs] == ["TRACKING_LINK", "OUT_FOR_DELIVERY"]
    assert all(m.to_phone == "0661234567" and "/track/" in m.body for m in msgs)
    assert all(delivery_code(p["id"], 1) not in m.body.replace(p["trackingCode"], "") for m in msgs)
