"""Pickup points, customer reliability, photo uploads."""

import uuid

from fastapi.testclient import TestClient
from sqlalchemy import select

from app.db import SessionLocal
from app.main import app
from app.models import SmsMessage
from app.security import delivery_code
from tests.test_flow import claim, register, setup_world, stock

JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 200


def pickup_point(make, wilaya=16):
    host = make(["host"], wilaya=wilaya)
    pt = host.post("/api/host/pickup-points", json={"name": f"Relais Kouba {uuid.uuid4().hex[:4]}", "wilaya": wilaya, "commune": "Kouba",
                                                    "address": "12 rue des Frères, Kouba", "hours": "9h-19h, sauf vendredi"}).json()
    return host, pt


def ship_to_point(seller, company, product, pt, qty=2, price=3000):
    r = seller.post("/api/seller/shipments", json={"productId": product["id"], "qty": qty, "companyOrgId": company.session["org"]["id"],
                                                   "recipientName": "Samia K.", "recipientPhone": "0551234567", "wilaya": pt["wilaya"],
                                                   "pickupPointId": pt["id"], "priceDa": price})
    assert r.status_code == 200, r.text
    return r.json()


def test_delivery_to_a_pickup_point(make):
    seller, company, courier, product, _ = setup_world(make)
    host, pt = pickup_point(make)
    assert any(x["id"] == pt["id"] for x in TestClient(app).get("/api/pickup-points", params={"wilaya": 16}).json()["items"])
    o = ship_to_point(seller, company, product, pt)
    assert o["pickupPoint"]["name"] == pt["name"] and o["address"] == pt["address"]
    p = o["parcel"]
    claim(courier, p["id"])
    courier.post("/api/courier/scan", json={"trackingCode": p["trackingCode"]})
    courier.post(f"/api/courier/missions/{p['id']}/start")
    assert courier.post(f"/api/courier/missions/{p['id']}/deliver", json={"code": "1234", "collectedDa": 3600}).status_code == 409
    token = seller.get(f"/api/seller/shipments/{o['id']}").json()["parcel"]["trackingToken"]
    assert TestClient(app).get(f"/api/track/{token}").json()["code"] is None  # not yet at the counter

    r = host.post("/api/host/pickup/receive", json={"trackingCode": p["trackingCode"]}).json()
    assert r["parcel"]["status"] == "AT_PICKUP_POINT" and r["recipientName"] == "Samia K." and r["recipientPhone"] is None
    tr = TestClient(app).get(f"/api/track/{token}").json()
    assert tr["pickupPoint"]["address"] == pt["address"] and len(tr["code"]) == 4
    with SessionLocal() as db:
        kinds = [m.kind for m in db.scalars(select(SmsMessage).where(SmsMessage.parcel_id == p["id"]).order_by(SmsMessage.id))]
    assert kinds == ["TRACKING_LINK", "READY_FOR_PICKUP"]

    assert host.post(f"/api/host/pickup/{p['id']}/handover", json={"code": "0000" if tr["code"] != "0000" else "1111", "collectedDa": 3600}).status_code == 400
    done = host.post(f"/api/host/pickup/{p['id']}/handover", json={"code": tr["code"], "collectedDa": 3600}).json()
    assert done["status"] == "COMPLETED"
    # The counter holds the cash: it owes the seller the price and the company its fee; the courier has nothing to hand over
    lines = [x for x in host.get("/api/settlements").json()["items"] if x["orderId"] == o["id"]]
    assert {(x["kind"], x["amountDa"], x["payer"]["id"]) for x in lines} == {
        ("BUYER_MARGIN", 3000, host.session["org"]["id"]), ("COMPANY", 600, host.session["org"]["id"])}
    assert courier.get("/api/courier/cash").json()["sumDa"] == 0
    assert host.get("/api/dashboard/host").json()["pickupReady"] == 0


def test_not_collected_goes_back(make):
    seller, company, courier, product, _ = setup_world(make)
    host, pt = pickup_point(make)
    o = ship_to_point(seller, company, product, pt, qty=3)
    p = o["parcel"]
    claim(courier, p["id"])
    courier.post("/api/courier/scan", json={"trackingCode": p["trackingCode"]})
    host.post("/api/host/pickup/receive", json={"trackingCode": p["trackingCode"]})
    assert host.get("/api/host/pickup/parcels", params={"tab": "ready"}).json()["total"] == 1
    assert host.post(f"/api/host/pickup/{p['id']}/return").json()["parcel"]["status"] == "RETURN_IN_TRANSIT"
    seller.post(f"/api/seller/shipments/{o['id']}/return-received")
    assert stock(product["id"]) == [(50, 0)]
    other_host = make(["host"])
    assert other_host.post("/api/host/pickup/receive", json={"trackingCode": p["trackingCode"]}).status_code == 404


def test_customer_reliability(make):
    seller, company, courier, product, _ = setup_world(make)
    phone = f"07{uuid.uuid4().int % 10**8:08d}"
    assert seller.get("/api/seller/customers/reliability", params={"phone": phone}).json()["level"] == "NEW"

    def ship_and(fail: bool):
        o = seller.post("/api/seller/shipments", json={"productId": product["id"], "qty": 1, "companyOrgId": company.session["org"]["id"],
                                                       "recipientName": "Client", "recipientPhone": phone, "wilaya": 16, "commune": "Alger",
                                                       "address": "Rue 1", "priceDa": 1000}).json()
        pid = o["parcel"]["id"]
        claim(courier, pid)
        courier.post("/api/courier/scan", json={"trackingCode": o["parcel"]["trackingCode"]})
        if fail:
            for _ in range(3):
                courier.post(f"/api/courier/missions/{pid}/start")
                courier.post(f"/api/courier/missions/{pid}/fail", json={"reason": "REFUSED"})
        else:
            courier.post(f"/api/courier/missions/{pid}/start")
            courier.post(f"/api/courier/missions/{pid}/deliver", json={"code": delivery_code(pid, 1), "collectedDa": 1600})

    ship_and(fail=False)
    assert seller.get("/api/seller/customers/reliability", params={"phone": phone}).json()["level"] == "RELIABLE"
    ship_and(fail=True)
    ship_and(fail=True)
    r = seller.get("/api/seller/customers/reliability", params={"phone": phone}).json()
    assert r == {"delivered": 1, "returned": 2, "failedAttempts": 6, "level": "RISKY"}
    # Another seller sees the same counts for that phone, never who shipped
    other = make(["seller"])
    assert other.get("/api/seller/customers/reliability", params={"phone": phone}).json()["level"] == "RISKY"
    assert make(["host"]).get("/api/seller/customers/reliability", params={"phone": phone}).status_code == 403


def test_photo_upload_checks_and_attach(make):
    host = make(["host"], wilaya=19)
    up = host.post("/api/media", files={"file": ("a.jpg", JPEG, "image/jpeg")})
    assert up.status_code == 200, up.text
    url = up.json()["url"]
    got = TestClient(app).get(url)
    assert got.status_code == 200 and got.content == JPEG and "immutable" in got.headers["cache-control"]
    assert host.post("/api/media", files={"file": ("a.gif", b"GIF89a", "image/gif")}).status_code == 415
    assert host.post("/api/media", files={"file": ("a.jpg", b"not an image", "image/jpeg")}).status_code == 415
    assert host.post("/api/media", files={"file": ("big.jpg", b"\xff\xd8\xff" + b"0" * 2_000_001, "image/jpeg")}).status_code == 413
    assert TestClient(app).post("/api/media", files={"file": ("a.jpg", JPEG, "image/jpeg")}).status_code == 401

    sp = host.post("/api/host/spaces", json={"title": "Dépôt photo", "wilaya": 19, "commune": "Sétif", "type": "AMBIENT",
                                             "surfaceM2": 50, "pricePerMonthDa": 20000, "photos": [url]}).json()
    assert sp["photos"] == [url] and sp["photo"] == url
    intruder = register(["host"], orgName="Autre", wilaya=16)
    assert intruder.post(f"/api/host/spaces/{sp['id']}/photos", json={"photos": [url]}).status_code == 404
    other_space = intruder.post("/api/host/spaces", json={"title": "Volé", "wilaya": 16, "commune": "Alger", "type": "AMBIENT",
                                                          "surfaceM2": 10, "pricePerMonthDa": 1000, "photos": [url]})
    assert other_space.status_code == 422  # cannot reuse someone else's image
