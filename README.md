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
| `boutique@demo.silo` | Buyer (Sétif) |
| `grossiste@demo.silo` | Seller (Batna) |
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
7. The company marks the cash as received. Every change is an append-only event.

## Tests

```bash
cd api && uv run pytest              # integration tests (needs the silo_test database)
cd web && npm test                   # unit tests (state machines, formatting)
cd web && npm run test:e2e           # Playwright: full flow on a real API + production build
```

Create the test database once:
`docker exec silo-mvp-db psql -U silo -c "CREATE DATABASE silo_test"`.

See `PLAN.md` and `DECISIONS.md` for scope and choices.
