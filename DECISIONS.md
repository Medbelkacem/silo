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

9. **Scope:** search (products and spaces) → order → delivery, end to end on a real backend
   (FastAPI + PostgreSQL). Requests/offers, space bookings, stock transfers and settlements are
   deferred. Space search and listing work; booking shows "bientôt".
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
