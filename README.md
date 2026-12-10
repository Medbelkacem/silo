# Silo

Search engine for stock in Algeria: find who has a product (or storage space), order it, and have
it delivered with a QR on the parcel, a 4-digit delivery code and cash on delivery.

```
api/   FastAPI + SQLAlchemy 2 + Alembic + PostgreSQL   (port 8010)
web/   Next.js 16 PWA, Tailwind, TanStack Query, FR/AR (RTL)   (port 3001 in dev)
```

## Run locally

```bash
docker-compose up -d db                       # PostgreSQL on 127.0.0.1:5477

cd api
cp .env.example .env
uv sync
uv run alembic upgrade head
uv run python -m app.demo                     # optional demo data (see below)
uv run uvicorn app.main:app --port 8010 --reload

cd ../web
cp .env.example .env.local                    # API_ORIGIN=http://localhost:8010
npm install
npm run dev -- -p 3001                        # http://localhost:3001
```

Everything in containers: `docker-compose up --build` (web on http://localhost:3001).

## Demo data

`uv run python -m app.demo` creates fictional, clearly flagged accounts and listings
(`--reset` removes and recreates them). Password for all: `silo2026`.

| Account | Role |
|---|---|
| `boutique@demo.silo` | Buyer (Sétif), has an open request "Sucre cristallisé 50 kg" |
| `grossiste@demo.silo` | Seller (Batna), rents 120 m² at El Eulma with 40 bidons stored there |
| `import@demo.silo` | Seller (Oran) |
| `hote@demo.silo` | Space host |
| `express@demo.silo`, `rapide@demo.silo` | Delivery companies (with tariffs) |
| `livreur@demo.silo`, `livreur2@demo.silo` | Independent couriers |
| `admin@demo.silo` | Silo admin |

Set `NEXT_PUBLIC_DEMO_ACCOUNTS=enabled` in `web/.env.local` to show one-click demo logins on `/login`.

## The flow

1. Seller signs up, requests verification, admin verifies, seller adds a product (tiers, stock, pickup).
2. Company sets tariffs (from wilaya → to wilayas).
3. Buyer searches, opens the product, orders **to me** or **to my customer** (with the resale price),
   picks a delivery company (fee from its tariff).
4. Seller confirms → stock is reserved, a parcel with a QR label is created.
5. Any courier sees the job on the **Offres** board, claims it, scans the QR at pickup (stock drops),
   starts the delivery.
6. The end customer opens the tracking link and reads the 4-digit code; the courier enters it and
   records the cash. Three failed attempts send the parcel back; the seller confirms the return and
   stock is restored.
7. The company marks the cash as received; settlement lines appear for seller, company and buyer.
8. **Requests:** a search with no result → "Publier une demande" → up to 20 matching sellers or hosts
   are notified → they send offers → the buyer compares and accepts (creates an order or a booking).
9. **Storage:** a seller books a host's space (capacity checked) → host accepts (storage agreement,
   address revealed) → seller sends a stock transfer → host counts and confirms (differences recorded)
   → the stock is now at the space and the next order to that wilaya ships from it; the host prepares it.
10. **After the fact:** settlements (mark paid), disputes (freeze lines until an admin resolves),
    ratings (after completion, average shown from 3), notifications, saved searches with alerts,
    admin moderation and categories.

Also: French/Arabic/darija synonyms in search (`zit` finds "Huile"), distance sort and km, a map view
for spaces, an SMS outbox (`/a/sms`, console provider), the courier offline queue (works without
network, syncs later), and opt-in device notifications.

Every change is an append-only event (`/a/audit`).

## Tests

```bash
cd api && uv run pytest              # integration tests (needs the silo_test database)
cd web && npm test                   # unit tests (state machines, formatting)
cd web && npm run test:e2e           # Playwright: full flow on a real API + production build
```

Create the test database once:
`docker exec silo-mvp-db psql -U silo -c "CREATE DATABASE silo_test"`.

See `PLAN.md` and `DECISIONS.md` for scope and choices.
