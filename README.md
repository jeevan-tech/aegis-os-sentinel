# Aegis Treasury

**Live treasury, lockbox, reconciliation and fraud controls for community-association management companies and their partner banks. Every cent explained.**

## The web app (`apps/web`)

Seven views over one live model of an association banking portfolio:

| View | What it answers |
| --- | --- |
| Command | Where is every dollar right now? 3D Treasury World: bank vaults, associations and real in-flight payments flowing to the ledger core |
| Cash & insurance | How much sits above the $250K insurance limit, and one-click reciprocal sweeps (3D Exposure City) |
| Payments & lockbox | Homeowner payments from arrival → captured → matched → posted |
| Reconciliation | The zero-leak invariant per association, exception queue with recommended fixes, deep trace for unexplained variance |
| Bank partners | API/BAI2 health, latency, file SLAs, circuit-breaker failover |
| Fraud & controls | Vendor bank changes, positive pay, dual approval, velocity anomalies |
| Audit vault | SHA-256 hash-chained record, verified in the browser, with a tamper demo |

**The invariant.** For every association, in integer cents:
`bank balance − GL cash − captured-not-posted − held in open exceptions = 0`.
Any non-zero value is surfaced instantly as an unexplained variance.

**Never blank.** The treasury engine (`src/engine`) runs in the browser, so the UI never shows "reconnecting" — it does not depend on the API being up. Press ⌘K for the command palette.

All banks, communities and figures are fictional and simulated.

---

### Legacy: AegisOS Sentinel API & original console

## Architecture
- **Frontend (`apps/web`)**: Next.js 15, React 19, Tailwind CSS, Zustand, Three.js / React Three Fiber (`SpatialTopology3D`) with an Obsidian Glassmorphic 5-tab Command Center and real-time Server-Sent Events (SSE).
- **Backend (`services/api`)**: Python + FastAPI, SQLAlchemy 2 Async (`asyncpg` for PostgreSQL 16 / `aiosqlite` local fallback), Alembic migrations, Redis-backed idempotency shield, SHA-256 hash-chained Meta-AI audit vault, and deterministic Neuro-Symbolic SQL verifier.
- **Infrastructure (`infra/` & `docker-compose.yml`)**: Full local Docker Compose stack (PostgreSQL 16, Redis 7, API, Web) plus GCP Cloud Run CI/CD (`infra/cloudbuild.yaml`) and Terraform (`infra/terraform/main.tf`).

## Local Quickstart

### Option 1: Docker Compose (PostgreSQL 16 + Redis 7 + API + Web)
```bash
cp .env.example .env
docker compose up --build
```

### Option 2: Native Local Dev (No Docker Required)
1. **Backend API (`:8000`)**
   ```bash
   cd services/api
   uv venv .venv
   uv pip install --python .venv/bin/python -e ".[dev]"
   .venv/bin/pytest -v
   .venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000
   ```
2. **Frontend Web (`:3000`)**
   ```bash
   cd apps/web
   npm install
   npm run build
   npm run dev
   ```

Open `http://localhost:3000` (UI) and `http://127.0.0.1:8000/docs` (OpenAPI).
