"""Sample data, on explicit request only:  uv run python -m app.demo [--reset]

Fictional companies, stock and warehouses so the platform can be shown with content. Nothing is
labelled in the interface; the rows are tagged internally (`is_demo`, the account emails below) so
`--reset` can remove and reload them. Password for every sample account: DEMO_PASSWORD.
"""

import sys
from datetime import date, timedelta

from sqlalchemy import delete, select, text

from .db import SessionLocal
from .events import record
from .models import (
    Booking,
    Membership,
    Order,
    Organization,
    Parcel,
    Product,
    Request,
    RequestMatch,
    SavedSearch,
    SettlementLine,
    Space,
    StockLevel,
    StockLocation,
    StockTransfer,
    Tariff,
    TransferItem,
    User,
)
from .security import hash_password

DEMO_PASSWORD = "silo2026"
LEGACY_DOMAIN = "@demo.silo"  # earlier sample accounts, removed by --reset
EMAILS = {
    "admin": "admin@equipe.silo", "grossiste": "yacine@elbaraka.silo", "import": "amel@oranimport.silo",
    "boutique": "nour@boutiquenour.silo", "hote": "sofiane@hautsplateaux.silo", "express": "karima@express58.silo",
    "rapide": "hichem@rapideest.silo", "livreur": "rachid@livreur.silo", "livreur2": "walid@livreur.silo",
}
SOUTH = {1, 8, 11, 30, 33, 37, 47, 49, 50, 52, 53, 54, 55, 56, 57, 58}

ORGS = {
    "grossiste": {"name": "Grossiste El Baraka", "wilaya": 5, "is_seller": True},
    "import": {"name": "Oran Import Distribution", "wilaya": 31, "is_seller": True},
    "boutique": {"name": "Boutique Nour", "wilaya": 19, "is_seller": True},
    "hote": {"name": "Entrepôts Hauts Plateaux", "wilaya": 19, "is_host": True},
    "express": {"name": "Express 58", "wilaya": 16, "is_company": True},
    "rapide": {"name": "Rapide Est", "wilaya": 25, "is_company": True},
}

USERS = [
    ("admin", "Admin Silo", None, "OWNER", True),
    ("grossiste", "Yacine Bensalem", "grossiste", "OWNER", False),
    ("import", "Amel Khelifa", "import", "OWNER", False),
    ("boutique", "Nour Hamidi", "boutique", "OWNER", False),
    ("hote", "Sofiane Meziane", "hote", "OWNER", False),
    ("express", "Karima Djebbar", "express", "OWNER", False),
    ("rapide", "Hichem Bouzid", "rapide", "OWNER", False),
    ("livreur", "Rachid Mansouri", None, "COURIER", False),
    ("livreur2", "Walid Ferhat", None, "COURIER", False),
]

LOCATIONS = {
    "grossiste": {"name": "Dépôt Batna", "wilaya": 5, "commune": "Batna", "address": "Zone industrielle, lot 14, Batna"},
    "import": {"name": "Entrepôt Es Senia", "wilaya": 31, "commune": "Es Senia", "address": "Route de l'aéroport, hangar 3, Es Senia"},
}

# (org, sku, name, category, unit, weight_g, contents, min_order, show_exact, stock, low, tiers, description)
PRODUCTS = [
    ("grossiste", "HUI-5L", "Huile de table 5 L", "alimentation", "bidon", 4700, "Bidon PET 5 L", 6, False, 240, 30,
     [(6, 1150), (24, 1090), (96, 1040)], "Huile végétale raffinée, carton de 4 bidons."),
    ("grossiste", "SEM-25", "Semoule extra 25 kg", "alimentation", "sac", 25000, "Sac tissé 25 kg", 4, False, 80, 15,
     [(4, 2650), (20, 2540)], "Semoule de blé dur, mouture extra."),
    ("grossiste", "CAF-250", "Café moulu 250 g", "alimentation", "paquet", 260, "Paquet sous vide 250 g", 24, False, 600, 50,
     [(24, 265), (120, 248)], "Café torréfié moulu, mélange arabica-robusta."),
    ("grossiste", "LAIT-500", "Lait en poudre 500 g", "alimentation", "boîte", 560, "Boîte métal 500 g", 12, False, 14, 24,
     [(12, 690), (48, 655)], "Lait entier en poudre. Stock limité."),
    ("grossiste", "DET-5K", "Détergent poudre 5 kg", "entretien", "seau", 5200, "Seau 5 kg", 4, True, 95, 20,
     [(4, 1480), (16, 1390)], "Lessive poudre machine et main."),
    ("grossiste", "COU-T4", "Couches bébé taille 4 (paquet de 44)", "parapharmacie", "paquet", 1900, "44 couches 9-14 kg", 6, False, 0, 20,
     [(6, 1850)], "Couches ultra-absorbantes, paquet de 44."),
    ("import", "ECO-BT5", "Écouteurs Bluetooth 5.3", "telephonie", "pièce", 120, "Boîtier de charge, câble USB-C", 10, True, 350, 40,
     [(10, 1350), (50, 1220), (200, 1120)], "Autonomie 6 h, boîtier 24 h."),
    ("import", "CHG-25W", "Chargeur rapide USB-C 25 W", "telephonie", "pièce", 90, "Chargeur secteur, sans câble", 20, False, 500, 50,
     [(20, 780), (100, 720)], "Charge rapide PD 25 W."),
    ("import", "VEN-40", "Ventilateur sur pied 40 cm", "electromenager", "pièce", 4300, "3 vitesses, oscillant", 2, False, 12, 20,
     [(2, 5900), (10, 5600)], "Ventilateur 45 W, hauteur réglable."),
    ("import", "FLM-50", "Film étirable 50 cm × 300 m", "emballage", "rouleau", 2300, "Rouleau manuel 23 µm", 6, False, 180, 30,
     [(6, 1450), (36, 1350)], "Film de palettisation transparent."),
    ("import", "CRT-604", "Carton double cannelure 60×40×40", "emballage", "pièce", 900, "Livré à plat", 50, False, 2000, 200,
     [(50, 175), (500, 150)], "Carton de déménagement et d'expédition."),
]

SPACES = [
    ("Entrepôt sec 400 m² à El Eulma", "Hangar fermé, quai de chargement, chariot élévateur disponible.", 19, "El Eulma",
     "AMBIENT", 400, 180, 180000, ["RECEPTION", "PICKING", "CCTV"], 3),
    ("Chambre froide 60 palettes à Rouiba", "Froid positif 2 à 6 °C, accès poids lourds.", 16, "Rouiba",
     "CHILLED", 220, 60, 240000, ["RECEPTION", "CCTV", "ACCESS_24_7"], 6),
    ("Box sécurisé 40 m² à Bir El Djir", "Box individuel fermé, idéal e-commerce.", 31, "Bir El Djir",
     "SECURE", 40, 12, 38000, ["RECEPTION", "PICKING", "DELIVERY"], 1),
    ("Cour extérieure clôturée 1 000 m² à Sétif", "Pour matériaux et palettes filmées.", 19, "Sétif",
     "OUTDOOR", 1000, None, 90000, ["CCTV"], 12),
]


def tariffs_for(company: str, origins: list[int]) -> list[tuple[int, int, int, int]]:
    out = []
    for f in origins:
        for to in range(1, 59):
            if company == "express":
                fee, days = (400, 1) if to == f else (1200, 4) if to in SOUTH else (700, 2)
            else:  # rapide: East only, cheaper but slower
                if to in SOUTH:
                    continue
                fee, days = (350, 1) if to == f else (600, 3)
            out.append((f, to, fee, days))
    return out


def _storage_and_requests(db, orgs, locs) -> None:
    """Grossiste rents part of the El Eulma warehouse; 40 bidons of oil are already stored there (ships to Sétif from the space)."""
    space = db.scalar(select(Space).where(Space.host_org_id == orgs["hote"].id, Space.commune == "El Eulma"))
    space.address = "Zone d'activité, route de Sétif, hangar 2, El Eulma"
    start = date.today().replace(day=1)
    loc = StockLocation(org_id=orgs["grossiste"].id, kind="HOST_SPACE", name=f"{space.title} ({orgs['hote'].name})", wilaya=19,
                        commune="El Eulma", address=space.address, space_id=space.id)
    db.add(loc)
    db.flush()
    b = Booking(space_id=space.id, merchant_org_id=orgs["grossiste"].id, surface_m2=120, start_date=start, months=3, price_da=54000,
                status="ACTIVE", location_id=loc.id, message="Stock avancé pour l'Est",
                agreement=f"Accord de stockage entre {orgs['hote'].name} (hôte) et {orgs['grossiste'].name} (marchand). Espace : {space.title}. Volume : 120 m². 3 mois. Loyer : 54000 DA par mois.")
    db.add(b)
    db.flush()
    oil = db.scalar(select(Product).where(Product.seller_org_id == orgs["grossiste"].id, Product.sku == "HUI-5L"))
    t = StockTransfer(merchant_org_id=orgs["grossiste"].id, booking_id=b.id, from_location_id=locs["grossiste"].id, to_location_id=loc.id,
                      status="RECEIVED", reference="TRF-DEMO01",
                      items=[TransferItem(product_id=oil.id, product_name=oil.name, qty_sent=40, qty_received=40)])
    db.add(t)
    db.add(StockLevel(product_id=oil.id, location_id=loc.id, stock_qty=40, low_stock_at=10))
    for i in range(3):
        m = start.month - 1 + i
        db.add(SettlementLine(booking_id=b.id, party_org_id=orgs["hote"].id, payer_org_id=orgs["grossiste"].id, kind="HOST_FEE",
                              amount_da=54000, due_date=date(start.year + m // 12, m % 12 + 1, 1), note=f"Loyer mois {i + 1}/3"))
    r = Request(kind="SPACE", buyer_org_id=orgs["boutique"].id, title="Cherche 150 m² au frais près de Sétif", wilaya=19, surface_m2=150,
                space_type="CHILLED", budget_da=120000, needed_by=date.today() + timedelta(days=21),
                description="Produits laitiers, entrée de stock dans 3 semaines.")
    db.add(r)
    db.flush()
    db.add(RequestMatch(request_id=r.id, org_id=orgs["hote"].id))
    boutique_user = db.scalar(select(User).where(User.email == EMAILS["boutique"]))
    db.add(SavedSearch(user_id=boutique_user.id, kind="spaces", query="froid", filters={}, alert=True))


def reset(db) -> None:
    sample = User.email.in_(list(EMAILS.values())) | User.email.like(f"%{LEGACY_DOMAIN}")
    demo_users = db.scalars(select(User).where(sample)).all()
    org_ids = {m.org_id for u in demo_users for m in db.scalars(select(Membership).where(Membership.user_id == u.id))}
    if not org_ids and not demo_users:
        return
    order_ids = db.scalars(select(Order.id).where(
        Order.seller_org_id.in_(org_ids) | Order.buyer_org_id.in_(org_ids) | Order.company_org_id.in_(org_ids))).all()
    from .models import Dispute, Notification, Offer, Rating
    db.execute(delete(SettlementLine).where(SettlementLine.party_org_id.in_(org_ids) | SettlementLine.payer_org_id.in_(org_ids)))
    db.execute(delete(Dispute).where(Dispute.opened_by_org_id.in_(org_ids)))
    db.execute(delete(Rating).where(Rating.from_org_id.in_(org_ids) | Rating.to_org_id.in_(org_ids)))
    db.execute(delete(Notification).where(Notification.org_id.in_(org_ids)))
    db.execute(delete(Offer).where(Offer.seller_org_id.in_(org_ids)))
    req_ids = db.scalars(select(Request.id).where(Request.buyer_org_id.in_(org_ids))).all()
    db.execute(delete(Offer).where(Offer.request_id.in_(req_ids)))
    db.execute(delete(RequestMatch).where(RequestMatch.request_id.in_(req_ids) | RequestMatch.org_id.in_(org_ids)))
    db.execute(delete(Request).where(Request.id.in_(req_ids)))
    tr_ids = db.scalars(select(StockTransfer.id).where(StockTransfer.merchant_org_id.in_(org_ids))).all()
    db.execute(delete(TransferItem).where(TransferItem.transfer_id.in_(tr_ids)))
    db.execute(delete(StockTransfer).where(StockTransfer.id.in_(tr_ids)))
    db.execute(delete(Parcel).where(Parcel.order_id.in_(order_ids)))
    db.execute(delete(Order).where(Order.id.in_(order_ids)))
    db.execute(delete(Tariff).where(Tariff.company_org_id.in_(org_ids)))
    db.execute(delete(Booking).where(Booking.merchant_org_id.in_(org_ids)))
    db.execute(delete(StockLevel).where(StockLevel.location_id.in_(select(StockLocation.id).where(StockLocation.org_id.in_(org_ids)))))
    db.execute(delete(Product).where(Product.seller_org_id.in_(org_ids)))
    db.execute(delete(StockLocation).where(StockLocation.org_id.in_(org_ids)))
    db.execute(delete(Booking).where(Booking.space_id.in_(select(Space.id).where(Space.host_org_id.in_(org_ids)))))
    db.execute(delete(Space).where(Space.host_org_id.in_(org_ids)))
    for u in demo_users:
        u.active_org_id = None
    db.flush()
    db.execute(delete(Membership).where(Membership.org_id.in_(org_ids)))
    from .models import SavedSearch as _SS
    db.execute(delete(Notification).where(Notification.user_id.in_([u.id for u in demo_users])))
    db.execute(delete(_SS).where(_SS.user_id.in_([u.id for u in demo_users])))
    db.execute(delete(User).where(sample))
    db.execute(delete(Organization).where(Organization.id.in_(org_ids)))
    db.commit()


def seed(db) -> None:
    if db.scalar(select(User).where(User.email == EMAILS["admin"])):
        print("Sample data already present (use --reset to recreate).")
        return
    orgs = {k: Organization(verification="VERIFIED", **v) for k, v in ORGS.items()}
    for o in orgs.values():
        o.is_buyer = bool(o.is_seller)  # every seller can also buy
    db.add_all(orgs.values())
    db.flush()
    pw = hash_password(DEMO_PASSWORD)
    for key, name, org_key, role, admin in USERS:
        u = User(email=EMAILS[key], password_hash=pw, name=name, is_admin=admin, is_courier=role == "COURIER")
        db.add(u)
        db.flush()
        if org_key:
            db.add(Membership(user_id=u.id, org_id=orgs[org_key].id, role=role))
            if role != "COURIER":
                u.active_org_id = orgs[org_key].id
    locs = {k: StockLocation(org_id=orgs[k].id, **v) for k, v in LOCATIONS.items()}
    db.add_all(locs.values())
    db.flush()
    for org_key, sku, name, cat, unit, w, contents, mo, exact, stock, low, tiers, desc in PRODUCTS:
        p = Product(seller_org_id=orgs[org_key].id, sku=sku, name=name, category_id=cat, unit=unit, weight_g=w,
                    contents=contents, description=desc, status="ACTIVE", is_demo=True)
        db.add(p)
        db.flush()
        db.add(StockLevel(product_id=p.id, location_id=locs[org_key].id, stock_qty=stock, low_stock_at=low))
    for title, desc, wil, commune, typ, m2, pal, price, services, term in SPACES:
        db.add(Space(host_org_id=orgs["hote"].id, title=title, description=desc, wilaya=wil, commune=commune, type=typ,
                     surface_m2=m2, pallet_positions=pal, price_per_month_da=price, services=services,
                     min_term_months=term, status="PUBLISHED", is_demo=True))
    for comp, origins in (("express", [5, 19, 31]), ("rapide", [5])):
        for f, to, fee, days in tariffs_for(comp, origins):
            db.add(Tariff(company_org_id=orgs[comp].id, from_wilaya=f, to_wilaya=to, fee_da=fee, delay_days=days))
    db.flush()
    _storage_and_requests(db, orgs, locs)
    record(db, "demo", "seed", "DEMO_SEEDED", None)
    db.commit()
    print(f"Sample data created. Password for every account: {DEMO_PASSWORD}")
    for key, *_ in USERS:
        print(f"  {key:10} {EMAILS[key]}")


if __name__ == "__main__":
    with SessionLocal() as db:
        db.execute(text("SELECT 1"))
        if "--reset" in sys.argv:
            reset(db)
            print("Sample data removed.")
        seed(db)
