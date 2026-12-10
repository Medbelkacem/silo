"""Sample data, on explicit request only:  uv run python -m app.demo [--reset]

Fictional companies, stock and warehouses so the platform can be shown with content. Nothing is
labelled in the interface; the rows are tagged internally (`is_demo`, the account emails below) so
`--reset` can remove and reload them. Password for every sample account: DEMO_PASSWORD.
"""

import secrets
import sys
from datetime import UTC, date, datetime, timedelta

from sqlalchemy import delete, select, text

from .db import SessionLocal
from .demo_data import (
    COMPANIES_EXTRA,
    HOSTS_EXTRA,
    LOCATIONS_EXTRA,
    PICKUP_POINTS,
    PRODUCTS_EXTRA,
    SELLERS_EXTRA,
    SPACES_EXTRA,
    USERS_EXTRA,
)
from .demo_history import host_location, month_start, seed_history
from .events import record
from .models import (
    Booking,
    Dispute,
    Membership,
    Notification,
    Offer,
    Order,
    Organization,
    Parcel,
    PickupPoint,
    PriceTier,
    Product,
    Rating,
    Request,
    RequestMatch,
    SavedSearch,
    SettlementLine,
    SmsMessage,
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
    **{k: v[0] for k, v in USERS_EXTRA.items()},
}
COURIER_OF = {"livreur": "express", "livreur2": "rapide"}  # the two original couriers work for these companies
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


TARIFF_ORIGINS = {"express": [5, 7, 9, 13, 16, 19, 25, 30, 31], "rapide": [5, 7, 19, 25],
                  "sahel": [5, 7, 9, 13, 16, 19, 25, 30, 31], "ouestliv": [9, 13, 16, 31]}
WEST = {2, 13, 14, 20, 22, 27, 29, 31, 32, 38, 42, 44, 45, 46, 48}


def tariffs_for(company: str, origins: list[int]) -> list[tuple[int, int, int, int]]:
    out = []
    for f in origins:
        for to in range(1, 59):
            if company == "express":
                fee, days = (400, 1) if to == f else (1200, 4) if to in SOUTH else (700, 2)
            elif company == "sahel":  # national, a little cheaper, a little slower
                fee, days = (350, 1) if to == f else (1100, 5) if to in SOUTH else (650, 3)
            elif company == "ouestliv":  # West and centre only
                if to in SOUTH:
                    continue
                fee, days = (300, 1) if to == f else (550, 2) if to in WEST else (750, 3)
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


def _more_storage(db, orgs, users, products, now) -> None:
    """Bookings in every state, hosted stock that ships to customers, arrivals, space requests and offers."""
    space = {sp.title: sp for sp in db.scalars(select(Space).where(Space.host_org_id.in_([o.id for o in orgs.values()])))}
    host_name = {k: o.name for k, o in orgs.items()}

    def book(merchant, title, status, months_ago, months, m2=None, pallets=None, msg="", stock=()):
        sp = space[title]
        start = month_start(months_ago) if months_ago >= 0 else date.today() + timedelta(days=-months_ago)
        price = sp.price_per_month_da if not m2 or not sp.surface_m2 else round(sp.price_per_month_da * m2 / sp.surface_m2 / 100) * 100
        host = next(k for k, o in orgs.items() if o.id == sp.host_org_id)
        b = Booking(space_id=sp.id, merchant_org_id=orgs[merchant].id, surface_m2=m2, pallets=pallets, start_date=start, months=months,
                    price_da=price, status=status, message=msg,
                    created_at=datetime.combine(start, datetime.min.time(), UTC) - timedelta(days=12))
        if status in ("ACCEPTED", "ACTIVE", "ENDED"):
            b.agreement = (f"Accord de stockage entre {host_name[host]} (hôte) et {orgs[merchant].name} (marchand). Espace : {sp.title}. "
                           f"Volume : {f'{m2} m²' if m2 else f'{pallets} palettes'}. {months} mois. Loyer : {price} DA par mois.")
        if status in ("ACTIVE", "ENDED"):
            loc = host_location(db, orgs[merchant], sp, host_name[host])
            b.location_id = loc.id
            items = []
            for sku, qty in stock:
                p, levels = products[(merchant, sku)]
                lv = StockLevel(product_id=p.id, location=loc, stock_qty=qty if status == "ACTIVE" else 0, low_stock_at=max(5, qty // 8))
                db.add(lv)
                if status == "ACTIVE":
                    levels.append(lv)
                items.append(TransferItem(product_id=p.id, product_name=p.name, qty_sent=qty, qty_received=qty))
            db.add(b)
            db.flush()
            if items:
                src = next(lv.location for lv in products[(merchant, stock[0][0])][1] if lv.location.kind == "OWN")
                db.add(StockTransfer(merchant_org_id=orgs[merchant].id, booking_id=b.id, from_location_id=src.id, to_location_id=loc.id,
                                     status="RECEIVED", reference=f"TRF-{secrets.token_hex(3).upper()}", items=items,
                                     created_at=b.created_at + timedelta(days=10)))
            for i in range(months):
                due = month_start(months_ago - i)
                paid = due < date.today().replace(day=1) or status == "ENDED"
                db.add(SettlementLine(booking_id=b.id, party_org_id=sp.host_org_id, payer_org_id=orgs[merchant].id, kind="HOST_FEE",
                                      amount_da=price, due_date=due, note=f"Loyer mois {i + 1}/{months}", status="PAID" if paid else "DUE",
                                      paid_at=datetime.combine(due, datetime.min.time(), UTC) + timedelta(days=3) if paid else None))
        else:
            db.add(b)
            db.flush()
        return b

    b1 = book("atlas", "Local sécurisé 60 m² à Bab Ezzouar", "ACTIVE", 2, 6, m2=60, msg="Stock avancé pour Alger, livraisons en 24 h",
              stock=[("TV-43", 10), ("CLE-32", 200), ("SOU-SF", 80), ("REC-HD", 40)])
    b2 = book("ziban", "Plateforme logistique 600 m² à Boufarik", "ACTIVE", 1, 4, pallets=20, m2=40, msg="Dattes pour le Centre",
              stock=[("DAT-1K", 300), ("DAT-DN5", 60), ("HUI-OL1", 36)])
    book("grossiste", "Hangar 500 m² à Ouargla", "ACTIVE", 1, 6, m2=80, msg="Desservir le Sud plus vite",
              stock=[("HUI-5L", 60), ("SEM-25", 20), ("SUC-1K", 200)])
    b4 = book("petits", "Box 25 m² à Blida centre", "ENDED", 5, 3, m2=25, msg="Rentrée scolaire", stock=[("CAR-96", 400)])
    book("souk", "Entrepôt 300 m² à Rouiba", "ACCEPTED", -6, 3, m2=120, msg="Lancement sur Alger le mois prochain")
    book("tlemcen", "Box 30 m² à Tlemcen", "REQUESTED", -10, 2, m2=30, msg="Collection d'hiver, couvertures et draps")
    book("cirta", "Entrepôt 200 m² à Ghardaïa", "REQUESTED", -15, 3, m2=60, msg="Ustensiles de cuisine pour le Sud")
    book("import", "Chambre froide 40 palettes à Oran", "DECLINED", -3, 2, pallets=10, msg="Essai produits frais")
    book("boutique", "Chambre froide 60 palettes à Rouiba", "CANCELLED", -20, 1, pallets=4)

    # one arrival on the way, one being prepared
    p, levels = products[("ziban", "DAT-DN5")]
    own = next(lv.location for lv in levels if lv.location.kind == "OWN")
    db.add(StockTransfer(merchant_org_id=orgs["ziban"].id, booking_id=b2.id, from_location_id=own.id, to_location_id=b2.location_id,
                         status="IN_TRANSIT", reference=f"TRF-{secrets.token_hex(3).upper()}", created_at=now - timedelta(days=1),
                         items=[TransferItem(product_id=p.id, product_name=p.name, qty_sent=80)]))
    p2, levels2 = products[("atlas", "CHA-ELE")]
    own2 = next(lv.location for lv in levels2 if lv.location.kind == "OWN")
    db.add(StockTransfer(merchant_org_id=orgs["atlas"].id, booking_id=b1.id, from_location_id=own2.id, to_location_id=b1.location_id,
                         status="CREATED", reference=f"TRF-{secrets.token_hex(3).upper()}", created_at=now - timedelta(hours=5),
                         items=[TransferItem(product_id=p2.id, product_name=p2.name, qty_sent=6)]))
    for b, stars, comment in ((b1, 5, "Local propre et sécurisé, préparation rapide."), (b2, 4, "Bon espace, accès poids lourds facile."),
                              (b4, 5, "Parfait pour la rentrée, hôte très arrangeant.")):
        db.add(Rating(booking_id=b.id, from_org_id=b.merchant_org_id, to_org_id=b.space.host_org_id, stars=stars, comment=comment))
    db.add(Dispute(booking_id=b2.id, opened_by_org_id=orgs["ziban"].id, status="OPEN",
                   reason="Deux palettes stockées hors de la zone convenue, près de la porte."))

    # space requests with matches and offers
    reqs = [
        ("tlemcen", "Cherche 100 m² sec à Oran", 31, 100, "AMBIENT", 90000, 25, "Textile en cartons, rotation mensuelle.",
         [("ouest", "Hangar 800 m² à Es Senia", 82000, "SENT", "100 m² disponibles dès la semaine prochaine."),
          ("ouest", "Entrepôt 150 m² à Arzew", 70000, "SENT", "Tout l'entrepôt d'Arzew, proche du port.")], "OPEN"),
        ("atlas", "Box sécurisé à Constantine pour électronique", 25, 40, "SECURE", 50000, 30, "Télévisions et petit électroménager.",
         [], "OPEN"),
        ("cirta", "Entrepôt 200 m² près d'Alger", 16, 200, "AMBIENT", 150000, 40, "Ustensiles et quincaillerie, palettes filmées.",
         [("mitidja", "Entrepôt 300 m² à Rouiba", 135000, "DECLINED", "200 m² sur les 300, quai partagé."),
          ("mitidja", "Plateforme logistique 600 m² à Boufarik", 140000, "SENT", "Préparation de commandes incluse.")], "OPEN"),
        ("souk", "Stockage au Centre pour lancement Alger", 16, 120, "AMBIENT", 80000, 10, "Hygiène et entretien.",
         [("mitidja", "Entrepôt 300 m² à Rouiba", 78000, "ACCEPTED", "120 m² au rez-de-chaussée.")], "CLOSED"),
        ("ziban", "Chambre froide à Ouargla pour l'été", 30, 60, "CHILLED", 120000, 60, "Dattes fraîches, de juin à septembre.",
         [("sud", "Chambre froide 25 palettes à Hassi Messaoud", 115000, "SENT", "Froid garanti, groupe électrogène.")], "MATCHED"),
    ]
    for buyer, title, wil, m2, typ, budget, days, desc, offers, status in reqs:
        r = Request(kind="SPACE", buyer_org_id=orgs[buyer].id, title=title, wilaya=wil, surface_m2=m2, space_type=typ, budget_da=budget,
                    needed_by=date.today() + timedelta(days=days), description=desc, status=status,
                    created_at=now - timedelta(days=days // 3 + 2))
        db.add(r)
        db.flush()
        for host in {o[0] for o in offers} | {k for k, o in orgs.items() if o.is_host and o.wilaya == wil}:
            db.add(RequestMatch(request_id=r.id, org_id=orgs[host].id))
        for host, sp_title, price, ostatus, msg in offers:
            db.add(Offer(request_id=r.id, seller_org_id=orgs[host].id, space_id=space[sp_title].id, unit_price_da=price, message=msg,
                         status=ostatus, created_at=r.created_at + timedelta(days=1)))
            db.add(Notification(org_id=orgs[buyer].id, kind="offer", title=f"Nouvelle offre de {orgs[host].name} pour « {title} »",
                                link=f"/s/requests/{r.id}", created_at=r.created_at + timedelta(days=1)))
        if not offers:
            for host in [k for k, o in orgs.items() if o.is_host]:
                db.add(Notification(org_id=orgs[host].id, kind="request", title=f"Nouvelle demande d'espace : {title}",
                                    link=f"/h/requests/{r.id}", created_at=r.created_at))
    for key, kind, q, alert in (("atlas", "spaces", "sécurisé", True), ("tlemcen", "spaces", "Oran", True),
                                ("ziban", "spaces", "froid", False), ("souk", "spaces", "Alger", True)):
        db.add(SavedSearch(user_id=users[key].id, kind=kind, query=q, filters={}, alert=alert))
    for k in ("mitidja", "ouest", "sud"):
        db.add(Notification(org_id=orgs[k].id, kind="verification", title="Organisation vérifiée : vous pouvez publier",
                            created_at=now - timedelta(days=80), read_at=now - timedelta(days=79)))


def reset(db) -> None:
    sample = User.email.in_(list(EMAILS.values())) | User.email.like(f"%{LEGACY_DOMAIN}")
    demo_users = db.scalars(select(User).where(sample)).all()
    org_ids = {m.org_id for u in demo_users for m in db.scalars(select(Membership).where(Membership.user_id == u.id))}
    if not org_ids and not demo_users:
        return
    order_ids = db.scalars(select(Order.id).where(
        Order.seller_org_id.in_(org_ids) | Order.buyer_org_id.in_(org_ids) | Order.company_org_id.in_(org_ids))).all()
    parcel_ids = db.scalars(select(Parcel.id).where(Parcel.order_id.in_(order_ids))).all()
    booking_ids = db.scalars(select(Booking.id).where(
        Booking.merchant_org_id.in_(org_ids) | Booking.space_id.in_(select(Space.id).where(Space.host_org_id.in_(org_ids))))).all()
    db.execute(delete(SmsMessage).where(SmsMessage.parcel_id.in_(parcel_ids)))
    db.execute(delete(SettlementLine).where(SettlementLine.party_org_id.in_(org_ids) | SettlementLine.payer_org_id.in_(org_ids)))
    db.execute(delete(Dispute).where(Dispute.opened_by_org_id.in_(org_ids) | Dispute.order_id.in_(order_ids) | Dispute.booking_id.in_(booking_ids)))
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
    db.execute(delete(PickupPoint).where(PickupPoint.host_org_id.in_(org_ids)))
    db.execute(delete(Tariff).where(Tariff.company_org_id.in_(org_ids)))
    db.execute(delete(Booking).where(Booking.id.in_(booking_ids)))
    db.execute(delete(StockLevel).where(StockLevel.location_id.in_(select(StockLocation.id).where(StockLocation.org_id.in_(org_ids)))))
    db.execute(delete(Product).where(Product.seller_org_id.in_(org_ids)))
    db.execute(delete(StockLocation).where(StockLocation.org_id.in_(org_ids)))
    db.execute(delete(Space).where(Space.host_org_id.in_(org_ids)))
    for u in demo_users:
        u.active_org_id = None
    db.flush()
    db.execute(delete(Membership).where(Membership.org_id.in_(org_ids)))
    db.execute(delete(Notification).where(Notification.user_id.in_([u.id for u in demo_users])))
    db.execute(delete(SavedSearch).where(SavedSearch.user_id.in_([u.id for u in demo_users])))
    db.execute(delete(User).where(sample))
    db.execute(delete(Organization).where(Organization.id.in_(org_ids)))
    db.commit()


def seed(db) -> None:
    if db.scalar(select(User).where(User.email == EMAILS["admin"])):
        print("Sample data already present (use --reset to recreate).")
        return
    now = datetime.now(UTC)
    all_orgs = {**ORGS, **SELLERS_EXTRA, **HOSTS_EXTRA, **COMPANIES_EXTRA}
    orgs = {k: Organization(verification="VERIFIED", **v, created_at=now - timedelta(days=100)) for k, v in all_orgs.items()}
    for o in orgs.values():
        o.is_buyer = bool(o.is_seller)  # every seller can also buy
    db.add_all(orgs.values())
    db.flush()
    pw = hash_password(DEMO_PASSWORD)
    rows = [(k, EMAILS[k], name, org_key, role, admin) for k, name, org_key, role, admin in USERS]
    rows += [(k, email, name, org_key, role, False) for k, (email, name, org_key, role) in USERS_EXTRA.items()]
    users, roles = {}, {}
    for key, email, name, org_key, role, admin in rows:
        u = User(email=email, password_hash=pw, name=name, is_admin=admin, is_courier=role == "COURIER")
        db.add(u)
        db.flush()
        users[key] = u
        org_key = org_key or COURIER_OF.get(key)
        roles[key] = (org_key, role)
        if org_key:
            db.add(Membership(user_id=u.id, org_id=orgs[org_key].id, role=role))
            if role != "COURIER":
                u.active_org_id = orgs[org_key].id
    locs = {k: StockLocation(org_id=orgs[k].id, **v) for k, v in {**LOCATIONS, **LOCATIONS_EXTRA}.items()}
    db.add_all(locs.values())
    db.flush()
    products = {}
    for org_key, sku, name, brand, cat, unit, w, contents, mo, exact, stock, low, tiers, desc in (
            [(r[0], r[1], r[2], "", *r[3:]) for r in PRODUCTS] + PRODUCTS_EXTRA):
        p = Product(seller_org_id=orgs[org_key].id, sku=sku, name=name, brand=brand, category_id=cat, unit=unit, weight_g=w,
                    contents=contents, description=desc, min_order_qty=mo, show_exact_stock=exact, status="ACTIVE", is_demo=True,
                    tiers=[PriceTier(min_qty=q, unit_price_da=pr) for q, pr in tiers], created_at=now - timedelta(days=95))
        db.add(p)
        db.flush()
        lv = StockLevel(product_id=p.id, location=locs[org_key], stock_qty=stock, low_stock_at=low)
        db.add(lv)
        products[(org_key, sku)] = (p, [lv])
    spaces = [("hote", *s) for s in SPACES] + SPACES_EXTRA
    for host, title, desc, wil, commune, typ, m2, pal, price, services, term in spaces:
        db.add(Space(host_org_id=orgs[host].id, title=title, description=desc, wilaya=wil, commune=commune, type=typ,
                     address=f"{commune}, accès communiqué après accord", surface_m2=m2, pallet_positions=pal, price_per_month_da=price,
                     services=services, min_term_months=term, status="PUBLISHED", is_demo=True, created_at=now - timedelta(days=90)))
    for host, name, wil, commune, address, hours, phone in PICKUP_POINTS:
        db.add(PickupPoint(host_org_id=orgs[host].id, name=name, wilaya=wil, commune=commune, address=address, hours=hours, phone=phone))
    for comp, origins in TARIFF_ORIGINS.items():
        for f, to, fee, days in tariffs_for(comp, origins):
            db.add(Tariff(company_org_id=orgs[comp].id, from_wilaya=f, to_wilaya=to, fee_da=fee, delay_days=days))
    db.flush()
    _storage_and_requests(db, orgs, locs)
    _more_storage(db, orgs, users, products, now)
    db.flush()
    seed_history(db, orgs, users, roles, products, now)
    record(db, "demo", "seed", "DEMO_SEEDED", None)
    db.commit()
    print(f"Sample data created. Password for every account: {DEMO_PASSWORD}")
    for key, email, *_ in rows:
        print(f"  {key:15} {email}")


if __name__ == "__main__":
    with SessionLocal() as db:
        db.execute(text("SELECT 1"))
        if "--reset" in sys.argv:
            reset(db)
            print("Sample data removed.")
        seed(db)
