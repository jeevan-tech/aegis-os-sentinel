# 🛡️ AegisOS™ Sentinel

**Vendor-Agnostic 3D Enterprise Reliability, Deep-Layer SQL Debugging, and Meta-AI Governance Platform.**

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
