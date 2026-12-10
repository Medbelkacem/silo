# Silo — plan

Search engine for stock (products and storage space) in Algeria, with delivery.
Monorepo:

```
web/    Next.js (App Router, TS), Tailwind v4 tokens, TanStack Query, next-intl (FR/AR+RTL), MSW mock API
api/    FastAPI + SQLAlchemy 2 + Alembic + PostGIS (milestone 8)
infra/  docker-compose, .env.example, CI (milestones 8-9)
```

## Principles

- No demo data. The mock API and the database start empty. Only reference data
  (58 wilayas, categories, units, space types, services, status/reason lists).
- Frontend talks to `/api/*` through one typed client (`web/src/lib/api`). In dev the
  MSW worker answers those calls from an in-browser store; in milestone 8 the
  same paths are served by FastAPI and MSW is switched off.
- One transition map per entity (`web/src/lib/domain/transitions.ts`, mirrored in
  `api/app/domain/transitions.py`) with tests.
- Every list: one-sentence empty state with a button, skeleton, inline error with retry.

## Milestones

1. **Frontend shell** — tokens, logo, layout (bottom nav on phone, sidebar from 960 px),
   role navigation for all 6 role spaces, FR/AR with RTL, MSW empty API, OTP login and
   signup against the mock, search bar with Produits/Espaces tabs and empty results,
   every page from §11 reachable.
2. Seller and product search — onboarding, products, tiers, QR, product search with
   filters, saved searches.
3. Buyer ordering — product page, cart, checkout (destination, company + fee preview).
4. Requests and offers.
5. Spaces — listings, space search + map, bookings, transfers + scan-in, multi-location stock.
6. Delivery layer — dispatch, tariffs, courier app, code + cash, tracking, offline queue.
7. Settlements, ratings, disputes, admin.
8. Backend — real API replacing the mock, migrations, auth, storage, search, notifications.
9. Hardening — tests, security, performance, PWA audit, README.

Each milestone ends with a report of what works.
