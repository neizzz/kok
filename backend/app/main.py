from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_config
from app.db import db_manager
from app.routers import blueprints, jobs, settings, webhooks


@asynccontextmanager
async def lifespan(_app: FastAPI):
    await db_manager.connect()
    try:
        yield
    finally:
        await db_manager.close()


def create_app(use_lifespan: bool = True) -> FastAPI:
    cfg = get_config()
    app = FastAPI(
        title="Kok Content Studio API",
        version="0.1.0",
        description="n8n-centric content automation & Human-in-the-Loop review API",
        lifespan=lifespan if use_lifespan else None,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=cfg.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.get("/health", tags=["health"])
    async def health():
        return {"status": "ok"}

    app.include_router(blueprints.router, prefix="/api")
    app.include_router(jobs.router, prefix="/api")
    app.include_router(webhooks.router, prefix="/api")
    app.include_router(settings.router, prefix="/api")

    return app


app = create_app()
