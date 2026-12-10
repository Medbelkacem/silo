# Silo

Find a warehouse in Algeria, put your stock in it, and have it delivered to your customers: a QR on
every parcel, a 4-digit delivery code, cash on delivery collected by independent couriers.

Three kinds of account: **Vendeur** (seller), **Propriétaire de stock** (warehouse owner),
**Livraison** (delivery company + independent couriers), plus the internal admin.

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

## Sample data

`uv run python -m app.demo` loads fictional companies, stock and warehouses so the platform has content
(`--reset` removes and reloads them). Nothing is labelled as sample data in the interface. Password for
every account: `silo2026`.

| Account | Role |
|---|---|
| `yacine@elbaraka.silo` | Seller (Batna), rents 120 m² at El Eulma with 40 bidons stored there |
| `amel@oranimport.silo` | Seller (Oran) |
| `nour@boutiquenour.silo` | Seller (Sétif), open space request "150 m² au frais près de Sétif" |
| `sofiane@hautsplateaux.silo` | Warehouse owner (4 spaces) |
| `karima@express58.silo`, `hichem@rapideest.silo` | Delivery companies (with tariffs) |
| `rachid@livreur.silo`, `walid@livreur.silo` | Independent couriers |
| `admin@equipe.silo` | Silo admin |

Set `NEXT_PUBLIC_DEMO_ACCOUNTS=enabled` in `web/.env.local` to show one-click logins on `/login`
(development only; off in production).

## The flow

1. **Stock:** a seller adds its products and quantities (private inventory) in its own depot.
2. **Warehouse:** the seller searches spaces (wilaya, surface, type, price, map) or posts a space request
   that up to 20 warehouse owners receive; it books a space (capacity checked), the owner accepts
   (storage agreement, address revealed), the seller sends a stock transfer and the owner counts and
   confirms it. Monthly rent lines are recorded.
3. **Delivery:** "Nouvelle livraison": product, quantity, customer, price the customer pays. Silo picks the
   location closest to the customer, reserves the stock, prints the QR label and texts the tracking link.
   The warehouse owner prepares parcels that leave from its space without seeing the customer's details.
4. **Courier:** any courier takes the job from the open board, scans the QR at pickup (stock drops),
   starts the delivery; the customer reads the 4-digit code on the tracking page; the courier enters it
   and the cash (works offline, synced later). Three failed attempts send the parcel back and the stock
   is restored when the seller confirms the return.
5. **Money (record only):** the company marks the cash received; it owes the seller the price collected
   and keeps its fee; disputes freeze lines until an admin resolves; ratings after completion.

Also: French, Arabic (RTL) and English, synonyms and distance in search, map view, SMS outbox (`/a/sms`), notifications,
saved searches with alerts, admin moderation. Every change is an append-only event (`/a/audit`).

## Tests

```bash
cd api && uv run pytest              # integration tests (needs the silo_test database)
cd web && npm test                   # unit tests (state machines, formatting)
cd web && npm run test:e2e           # Playwright: full flow on a real API + production build
```

Create the test database once:
`docker exec silo-mvp-db psql -U silo -c "CREATE DATABASE silo_test"`.

See `PLAN.md` and `DECISIONS.md` for scope and choices.
