# Decisions

Simplest-option choices made where the brief was open. Newest at the bottom.

1. **Locale without URL prefix.** Routes stay exactly as in the brief (`/b/...`, `/s/...`).
   The locale lives in a `silo_locale` cookie (default `fr`), read by next-intl on the server;
   `<html lang dir>` is set from it so Arabic renders RTL on first paint.
2. **58 wilayas.** The brief says 58; Algeria announced additional wilayas in 2025. We ship the
   58-code list as reference data (code + FR + AR name). Adding codes later is a data change only.
3. **Mock API persistence.** The MSW store keeps what you create in `localStorage`
   (`silo-mock-db`) so create flows survive a reload. It starts empty; "Réinitialiser les
   données de démo" is not needed because there is no demo data — a dev-only "Vider le mock"
   link in the account menu clears it.
4. **Mock OTP.** The console SMS provider: the mock logs the code to the browser console and
   the login page shows it under a "Mode développement" note. The real backend will use a
   pluggable provider with a console implementation in dev.
5. **Admin accounts.** Nobody can sign up as admin. In the mock, phone numbers listed in
   `NEXT_PUBLIC_MOCK_ADMIN_PHONES` (comma separated) get the admin flag at first login.
   The backend will use an `ADMIN_PHONES` env var the same way.
6. **One active organization per session.** A user can belong to several organizations; the
   session carries the active one. Role areas (`/b /s /h /c`) require the matching flag on the
   active org; a missing flag shows a page offering to add that role.
7. **Couriers** are users with a membership role `COURIER` in a delivery-company organization,
   not an organization flag. A courier signs up with the "Livreur" choice and is linked by the
   company (invite by phone) in milestone 6.
8. **Icons:** lucide-react at stroke 2.2 to match the canvas line icons. No emoji anywhere.

## Mini MVP pivot (2026-12-10, at the owner's request)

These override parts of the original brief:

9. **Scope (superseded by 31–36):** the whole brief runs on the real backend (FastAPI + PostgreSQL): search, orders,
   delivery, requests/offers, space bookings, stock transfers, settlements, disputes, ratings,
   notifications, saved searches, admin moderation, synonyms, distances, map, SMS outbox, courier
   offline queue, device notifications (see 25–30).
10. **Demo data is allowed**, but only on explicit command (`uv run python -m app.demo`), always
    flagged (`is_demo`, a "Démo" chip in the UI, `(démo)` in names, `@demo.silo` emails) and
    removable with `--reset`. Migrations and tests never seed anything.
11. **Email + password** (argon2) replaces phone OTP. JWT access (30 min) + refresh (30 days) in
    httpOnly cookies. Login attempts are rate-limited in-process (Redis later).
12. **One account = one role.** Signup is a single choice; the API rejects several roles. Each role
    has its own area, dashboard and forms. To use another role, create another account.
13. **Independent couriers.** A courier needs no company: every confirmed order's parcel appears on
    an open job board ("Offres"); any courier can claim it (row lock, first claim wins) or hand it
    back. Customer name/phone/address are hidden on the board and shown only to the courier who
    claimed it. The delivery company still sets tariffs (the fee), can dispatch to its own team, and
    marks cash received.
14. **Delivery code** is derived with HMAC(parcel id, attempt) and stored only as a hash. The public
    tracking page re-derives it only while the parcel is OUT_FOR_DELIVERY. The buyer gets the
    tracking link to forward to their customer (no SMS provider yet).
15. **Which location ships:** the stock location in the destination wilaya first, otherwise the one
    with the cheapest tariff for the chosen company. No PostGIS in the MVP.
16. **Search:** PostgreSQL `unaccent` + full-text + `pg_trgm` word similarity behind `SearchProvider`.
    Only published listings of verified organizations are searchable.
17. **Verification:** sellers, hosts and companies request verification from their profile; an admin
    approves in `/a`. Admins are the emails in `SILO_ADMIN_EMAILS` (plus the demo admin).
18. **Navigation:** bottom tab bar on phones and tablets, sidebar from 1200 px.
19. **PWA:** hand-written manifest + service worker (offline shell, cache-first static assets,
    network-first pages, API never cached) instead of Serwist, which targets webpack while this
    app builds with Turbopack. Courier offline action queue (Dexie) is deferred.
20. **Who books space:** any buyer or seller account can book; only a seller can transfer stock into a
    booked space (it must own the products). The merchant transports the goods (no delivery job for
    transfers in v1); the source stock drops when the transfer is marked shipped, and the host's
    counted quantities are added at the space. Differences are recorded as an event.
21. **Booking price:** pro rata of the listed monthly price on the share requested (m² or pallets).
    Monthly HOST_FEE settlement lines are created when the first goods are received (booking ACTIVE).
22. **Settlement lines** after delivery: the delivery company holds the cash, so it owes the seller the
    wholesale total and (drop-shipping) the buyer's margin; its own fee line is marked paid when it
    marks the cash received. A collection gap lands on the margin line with its reason.
23. **Accepting a product offer** places an order at the offered price straight away (delivery company
    and destination chosen in the same form). Accepting a space offer creates a booking request at the
    offered monthly price, which the host still confirms (capacity check).
24. **Request matching** ranks verified providers by words of the title found in a product name, then
    category, then same wilaya; at most 20. Spaces: same type, same wilaya first.
25. **Distances without PostGIS:** each wilaya has the coordinates of its capital (`api/app/ref.py`).
    Distance = great-circle km between wilaya capitals. Used for the "Distance" sort, the km shown
    in results and quotes, and to pick which stock location ships (closest, then cheapest). Map pins
    sit near the wilaya capital with a small per-listing offset: exact addresses stay private.
26. **Synonyms:** a small FR / AR / Latin-script darija dictionary (`api/app/synonyms.py`, e.g.
    zit = huile = زيت, smid = semoule = سميد). A query is expanded to its variants before the
    full-text + trigram search. Extend the groups as real queries come in.
27. **SMS:** `SILO_SMS_PROVIDER=console` logs messages and stores them in an outbox the admin reads at
    `/a/sms`. Two messages per parcel: the tracking link when the seller confirms, and "arrives today"
    when the courier starts. They never contain the 4-digit code (rule 5), only the link to the
    tracking page, which shows it while the parcel is out for delivery. A real provider implements
    `SmsProvider.send()`.
28. **Map:** MapLibre with OpenStreetMap raster tiles from tile.openstreetmap.org (fine for a demo;
    production must use its own tile server or a provider, per the OSM tile usage policy). The
    MapLibre worker is served from `web/public/maplibre-gl-worker.mjs` (copied from the installed
    `maplibre-gl` package; recopy it when upgrading).
29. **Courier offline queue (Dexie / IndexedDB):** scan at pickup, start, deliver and fail are queued
    when there is no network and replayed in order when it returns (and every 15 s). A server refusal
    (wrong code, already delivered…) stays visible in the sync panel and can be discarded. Claiming
    a job is online only, so two couriers can never take the same one. Missions already viewed are
    cached on the device and shown with an "offline" notice.
30. **Device notifications:** opt-in from the notification panel; new in-app notifications are shown
    through the service worker while Silo is open or in the background tab. True Web Push (VAPID
    keys + push server, delivered when the app is closed) is not set up.

## Pivot: storage and delivery (2026-12-10, at the owner's request)

31. **Three kinds of account** (plus couriers and the internal admin): **Vendeur**, **Propriétaire de
    stock** (warehouse owner, formerly "hôte d'espace") and **Livraison** (company + independent courier).
    The buyer account is gone; registering with `buyer` is rejected. A migration turned existing
    buyer-only organizations into sellers.
32. **No orders between merchants.** Silo is: search for a warehouse → put stock in it → deliver from
    stock to the end customer. Products are the seller's **private inventory** (no public product
    search, no product page, no price tiers, no publishing). Public search covers storage spaces only.
33. **Delivery from stock** (`POST /seller/shipments`): the seller picks a product, quantity, customer and
    the price the customer pays in cash; Silo chooses the location that ships (closest to the customer,
    then cheapest), reserves the stock, creates the parcel and texts the tracking link. The parcel goes
    on the couriers' open board. After delivery the company owes the seller the price collected
    (settlement line "Vente") and keeps its fee.
34. **Requests are for space only**: a seller describes the storage it needs, up to 20 warehouse owners
    (same type, enough surface, same wilaya first) are notified and reply with one of their spaces and a
    monthly price; accepting creates a booking request the owner confirms.
35. **Warehouse owners never see the end customer**: the "À préparer" list shows product, quantity,
    commune and the parcel's QR label, not the customer's name, phone or address.
36. **Verification** is required only to publish spaces (owners) and to be offered as a delivery company.
    Sellers need no verification: their stock is private.
37. **Sample data, not a demo:** the platform presents itself as the real product. Sample companies,
    stock and warehouses carry no visible label (no "Démo" badge, no "(démo)" in names, ordinary
    emails). They are tagged only in the database (`is_demo`, the fixed sample emails) so
    `python -m app.demo --reset` can remove and reload them. The one-click login list is off in production.
38. **English** is the third interface language (`web/messages/en.json`, same keys as FR and AR).
    First visit: the language comes from the browser (Accept-Language: fr, ar or en; French
    otherwise); afterwards the menu choice is kept in the `silo_locale` cookie. Wilaya names keep
    their usual Latin spelling. Messages written by the API (errors, notifications, SMS) stay in
    French for now.
