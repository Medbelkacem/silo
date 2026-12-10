import uuid

from fastapi.testclient import TestClient
from sqlalchemy import text

from app.db import SessionLocal
from app.domain.transitions import ORDER, PARCEL, after_failure, can
from app.main import app
from app.models import StockLevel
from app.security import delivery_code


def stock(pid: str) -> tuple[int, int]:
    with SessionLocal() as db:
        lv = db.query(StockLevel).filter_by(product_id=pid).one()
        return lv.stock_qty, lv.reserved_qty


def setup_world(make, stock_qty=50):
    tag = uuid.uuid4().hex[:6]
    seller = make(["seller"], wilaya=5)
    r = seller.post("/api/seller/products", json={
        "sku": f"T-{tag}", "name": f"Huile tournesol {tag}", "categoryId": "alimentation", "minOrderQty": 2,
        "tiers": [{"minQty": 2, "unitPriceDa": 1000}, {"minQty": 10, "unitPriceDa": 900}], "stockQty": stock_qty,
        "locationWilaya": 5, "locationCommune": "Batna", "locationAddress": "Rue 1, Batna"})
    assert r.status_code == 200, r.text
    product = r.json()
    assert product["status"] == "PUBLISHED"
    company = make(["company"], wilaya=16)
    assert company.post("/api/company/tariffs", json={"fromWilaya": 5, "toWilayas": [16, 19], "feeDa": 600, "delayDays": 2}).status_code == 200
    courier = TestClient(app)
    cemail = f"k-{tag}@test.silo"
    r = courier.post("/api/auth/register", json={"email": cemail, "password": "password123", "name": "Courier K", "roles": ["courier"]})
    assert r.status_code == 200 and r.json()["user"]["isCourier"]
    courier_id = r.json()["user"]["id"]
    buyer = make(["buyer"], wilaya=16)
    return seller, company, courier, courier_id, buyer, product, tag


def claim(courier, pid):
    r = courier.post(f"/api/courier/offers/{pid}/claim")
    assert r.status_code == 200, r.text
    return r.json()


def place(buyer, company, product, qty=10, dest="CUSTOMER"):
    body = {"productId": product["id"], "qty": qty, "companyOrgId": company.session["org"]["id"], "destination": dest,
            "recipientName": "Client Final", "recipientPhone": "0661234567", "wilaya": 16, "commune": "Bab Ezzouar",
            "address": "Cité 1000 logements, bloc 4", "landmark": "près de la poste"}
    if dest == "CUSTOMER":
        body["resaleTotalDa"] = 12000
    return buyer.post("/api/buyer/orders", json=body)


def test_transition_maps():
    assert can("order", "PLACED", "CONFIRMED") and not can("order", "PLACED", "COMPLETED")
    assert can("parcel", "ASSIGNED", "CREATED") and not can("parcel", "DELIVERED", "RETURNED")
    assert after_failure(2) == "DELIVERY_FAILED" and after_failure(3) == "RETURN_IN_TRANSIT"
    for m in (ORDER, PARCEL):
        for dsts in m.values():
            assert dsts <= set(m)


def test_order_to_delivery(make):
    seller, company, courier, _courier_id, buyer, product, tag = setup_world(make)

    # Search: typo tolerant, accent-insensitive
    hits = buyer.get("/api/search/products", params={"q": f"huille tournesol {tag}"}).json()
    assert any(h["id"] == product["id"] for h in hits["items"])
    h = next(h for h in hits["items"] if h["id"] == product["id"])
    assert h["exactStock"] is None and h["band"] == "AVAILABLE" and h["deliveryDays"] == 2

    quote = buyer.get("/api/delivery/quote", params={"productId": product["id"], "qty": 10, "wilaya": 16}).json()
    assert quote["unitPriceDa"] == 900 and quote["companies"][0]["feeDa"] == 600

    assert place(buyer, company, product, qty=1).status_code == 422  # below minimum
    r = place(buyer, company, product)
    assert r.status_code == 200, r.text
    order = r.json()
    assert order["goodsTotalDa"] == 9000 and order["deliveryFeeDa"] == 600

    # Privacy: seller never sees the end customer's phone or address
    so = seller.get(f"/api/seller/orders/{order['id']}").json()
    assert so["recipientPhone"] is None and so["address"] is None and so["resaleTotalDa"] is None

    so = seller.post(f"/api/seller/orders/{order['id']}/confirm").json()
    assert so["status"] == "CONFIRMED"
    assert stock(product["id"]) == (50, 10)
    parcel = company.get("/api/company/parcels").json()["items"][0]["parcel"]
    assert parcel["codAmountDa"] == 12600

    # Independent couriers: the job is on the open board, without customer contact details
    board = courier.get("/api/courier/offers", params={"wilaya": 5}).json()["items"]
    offer = next(o for o in board if o["parcelId"] == parcel["id"])
    assert offer["feeDa"] == 600 and "recipientPhone" not in offer and offer["dropoff"]["commune"] == "Bab Ezzouar"
    other = TestClient(app)
    other.post("/api/auth/register", json={"email": f"k2-{tag}@test.silo", "password": "password123", "name": "Other", "roles": ["courier"]})
    claim(courier, parcel["id"])
    assert other.post(f"/api/courier/offers/{parcel['id']}/claim").status_code == 409  # already taken
    assert other.get(f"/api/courier/missions/{parcel['id']}").status_code == 404
    assert all(o["parcelId"] != parcel["id"] for o in courier.get("/api/courier/offers").json()["items"])
    assert courier.get("/api/courier/missions", params={"tab": "take"}).json()["total"] == 1
    m = courier.post("/api/courier/scan", json={"trackingCode": parcel["trackingCode"]}).json()
    assert m["parcel"]["status"] == "PICKED_UP"
    assert stock(product["id"]) == (40, 0)

    courier.post(f"/api/courier/missions/{parcel['id']}/start")
    token = buyer.get(f"/api/buyer/orders/{order['id']}").json()["parcel"]["trackingToken"]
    tr = TestClient(app).get(f"/api/track/{token}").json()
    assert tr["status"] == "OUT_FOR_DELIVERY" and len(tr["code"]) == 4
    # Code is never in any role API
    for c, path in ((buyer, f"/api/buyer/orders/{order['id']}"), (company, f"/api/company/parcels/{parcel['id']}"),
                    (courier, f"/api/courier/missions/{parcel['id']}"), (seller, f"/api/seller/orders/{order['id']}")):
        assert tr["code"] not in c.get(path).text.replace(tr["trackingCode"], "")

    wrong = "0000" if tr["code"] != "0000" else "1111"
    assert courier.post(f"/api/courier/missions/{parcel['id']}/deliver", json={"code": wrong, "collectedDa": 12600}).status_code == 400
    gap = courier.post(f"/api/courier/missions/{parcel['id']}/deliver", json={"code": tr["code"], "collectedDa": 12000})
    assert gap.status_code == 422  # écart needs a reason
    ok = courier.post(f"/api/courier/missions/{parcel['id']}/deliver", json={"code": tr["code"], "collectedDa": 12600})
    assert ok.status_code == 200 and ok.json()["status"] == "COMPLETED"
    assert TestClient(app).get(f"/api/track/{token}").json()["code"] is None

    assert courier.get("/api/courier/cash").json()["sumDa"] == 12600
    d = courier.get("/api/dashboard/courier").json()
    assert d["deliveredToday"] == 1 and d["earningsMonthDa"] == 600 and d["cashToHandDa"] == 12600
    assert company.get("/api/dashboard/company").json()["cashPendingDa"] == 12600
    s = seller.get("/api/dashboard/seller").json()
    assert s["completedMonth"] == 1 and s["revenueMonthDa"] == 9000
    assert buyer.get("/api/dashboard/buyer").json()["marginDa"] == 12000 - 9000
    assert buyer.get("/api/dashboard/seller").status_code == 403
    assert company.post(f"/api/company/parcels/{parcel['id']}/cash-received").status_code == 200
    assert courier.get("/api/courier/cash").json()["sumDa"] == 0


def test_three_failures_return_and_restore(make):
    seller, company, courier, _courier_id, buyer, product, _ = setup_world(make)
    order = place(buyer, company, product, qty=4, dest="ME").json()
    seller.post(f"/api/seller/orders/{order['id']}/confirm")
    pid = company.get("/api/company/parcels").json()["items"][0]["parcel"]["id"]
    claim(courier, pid)
    code = company.get(f"/api/company/parcels/{pid}").json()["parcel"]["trackingCode"]
    courier.post("/api/courier/scan", json={"trackingCode": code})
    assert stock(product["id"]) == (46, 0)
    for i in range(3):
        assert courier.post(f"/api/courier/missions/{pid}/start").status_code == 200
        r = courier.post(f"/api/courier/missions/{pid}/fail", json={"reason": "ABSENT"}).json()
    assert r["parcel"]["status"] == "RETURN_IN_TRANSIT"
    assert courier.post(f"/api/courier/missions/{pid}/start").status_code == 409
    done = seller.post(f"/api/seller/orders/{order['id']}/return-received").json()
    assert done["status"] == "RETURNED" and stock(product["id"]) == (50, 0)


def test_code_locks_after_three_wrong(make):
    seller, company, courier, courier_id, buyer, product, _ = setup_world(make)
    order = place(buyer, company, product, qty=2, dest="ME").json()
    seller.post(f"/api/seller/orders/{order['id']}/confirm")
    p = company.get("/api/company/parcels").json()["items"][0]["parcel"]
    # A company can still dispatch to its own team
    email_ = courier.get("/api/auth/session").json()["user"]["email"]
    assert company.post("/api/company/couriers", json={"email": email_}).status_code == 200
    assert company.post(f"/api/company/parcels/{p['id']}/assign", json={"courierUserId": courier_id}).status_code == 200
    courier.post("/api/courier/scan", json={"trackingCode": p["trackingCode"]})
    courier.post(f"/api/courier/missions/{p['id']}/start")
    real = delivery_code(p["id"], 1)
    wrong = "0000" if real != "0000" else "1111"
    for _ in range(3):
        courier.post(f"/api/courier/missions/{p['id']}/deliver", json={"code": wrong, "collectedDa": 0})
    assert courier.post(f"/api/courier/missions/{p['id']}/deliver", json={"code": real, "collectedDa": 2600}).status_code == 423
    company.post(f"/api/company/parcels/{p['id']}/unlock-code")
    assert courier.post(f"/api/courier/missions/{p['id']}/deliver", json={"code": real, "collectedDa": 2600}).status_code == 200


def test_one_role_per_account():
    c = TestClient(app)
    r = c.post("/api/auth/register", json={"email": f"two-{uuid.uuid4().hex[:6]}@test.silo", "password": "password123", "name": "Two",
                                           "orgName": "X", "wilaya": 16, "roles": ["buyer", "seller"]})
    assert r.status_code == 422


def test_release_puts_job_back(make):
    seller, company, courier, _, buyer, product, _ = setup_world(make)
    order = place(buyer, company, product, qty=2, dest="ME").json()
    seller.post(f"/api/seller/orders/{order['id']}/confirm")
    pid = company.get("/api/company/parcels").json()["items"][0]["parcel"]["id"]
    claim(courier, pid)
    assert courier.post(f"/api/courier/missions/{pid}/release").status_code == 200
    assert any(o["parcelId"] == pid for o in courier.get("/api/courier/offers").json()["items"])
    buyer_only = make(["buyer"])
    assert buyer_only.get("/api/courier/offers").status_code == 403


def test_insufficient_stock_and_unverified(make):
    seller, company, _courier, _courier_id, buyer, product, _ = setup_world(make, stock_qty=5)
    o1 = place(buyer, company, product, qty=4, dest="ME").json()
    o2 = place(buyer, company, product, qty=4, dest="ME")
    assert o2.status_code == 200
    assert seller.post(f"/api/seller/orders/{o1['id']}/confirm").status_code == 200
    assert seller.post(f"/api/seller/orders/{o2.json()['id']}/confirm").status_code == 409
    newbie = make(["seller"], verify=False)
    r = newbie.post("/api/seller/products", json={"sku": "X", "name": "Test", "categoryId": "alimentation",
                                                   "tiers": [{"minQty": 1, "unitPriceDa": 10}], "stockQty": 1,
                                                   "locationWilaya": 16, "locationCommune": "Alger", "locationAddress": "Rue X"})
    assert r.json()["status"] == "DRAFT"


def test_events_append_only():
    import pytest
    from sqlalchemy.exc import DBAPIError

    with SessionLocal() as db, pytest.raises(DBAPIError, match="append-only"):
        db.execute(text("UPDATE events SET action = 'X' WHERE id = (SELECT min(id) FROM events)"))
