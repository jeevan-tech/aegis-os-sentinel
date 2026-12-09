from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.db.seed import seed_database
from app.db.session import get_engine, get_session_factory, init_db
from app.routes import debugger, deflection, meta_ai, partners, telemetry


@asynccontextmanager
async def lifespan(_app: FastAPI):
    await init_db()
    factory = get_session_factory()
    async with factory() as session:
        await seed_database(session)
    yield
    await get_engine().dispose()


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description=(
            "AegisOS™ Sentinel — Vendor-Agnostic 3D Enterprise Reliability, "
            "Deep-Layer SQL Debugging, and Meta-AI Governance Platform"
        ),
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(telemetry.router)
    app.include_router(partners.router)
    app.include_router(debugger.router)
    app.include_router(deflection.router)
    app.include_router(meta_ai.router)

    @app.get("/health", tags=["system"])
    async def health_check() -> dict[str, str]:
        return {"status": "ok", "service": "aegis-os-sentinel-api"}

    return app


app = create_app()
