import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import APIRouter, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1 import admin, agent, alerts, auth, dashboard, devices, health, usb, users, ws
from app.api.v1 import intelligence, network
from app.api.v1 import settings as settings_api
from app.core.config import Settings, get_settings
from app.core.errors import register_error_handlers
from app.core.logging import configure_logging
from app.core.middleware import install_middleware
from app.database.session import get_sessionmaker
from app.services.bootstrap import run_bootstrap

log = logging.getLogger("cybershield")


async def _retention_loop(settings: Settings) -> None:
    """Hourly purge of raw telemetry older than TELEMETRY_RETENTION_DAYS."""
    from app.services.telemetry import purge_old

    def run() -> int:
        with get_sessionmaker()() as db:
            return purge_old(db, settings.telemetry_retention_days)

    while True:
        await asyncio.sleep(3600)
        try:
            n = await asyncio.to_thread(run)
            log.info("Telemetry retention purge removed %s rows", n)
        except Exception:
            log.exception("Telemetry purge failed")


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    configure_logging()

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        if settings.auto_seed:
            try:
                with get_sessionmaker()() as db:
                    run_bootstrap(db, settings)
            except Exception:
                log.exception("Bootstrap failed (have migrations been applied? run `alembic upgrade head`)")
        task = asyncio.create_task(_retention_loop(settings))
        yield
        task.cancel()

    app = FastAPI(
        title=settings.app_name, version="0.1.0", lifespan=lifespan,
        docs_url="/docs" if settings.enable_docs else None,
        redoc_url=None,
        openapi_url="/openapi.json" if settings.enable_docs else None,
    )
    register_error_handlers(app)
    install_middleware(app, max_body=settings.max_request_body_bytes, hsts=settings.cookie_secure)
    app.add_middleware(  # added last => outermost: handles preflight before other middleware
        CORSMiddleware, allow_origins=settings.cors_origins, allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
        allow_headers=["Authorization", "Content-Type", "X-Requested-With", "X-Request-ID"],
        expose_headers=["X-Request-ID", "Retry-After"], max_age=600,
    )

    api = APIRouter(prefix="/api/v1")
    api.include_router(auth.router)
    api.include_router(users.router)
    for r in (admin, agent, alerts, dashboard, devices, intelligence, network, settings_api, usb):
        api.include_router(r.router)
    api.include_router(ws.router)
    app.include_router(health.router)
    app.include_router(api)
    return app


app = create_app()
