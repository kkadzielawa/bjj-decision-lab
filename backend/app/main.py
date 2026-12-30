from contextlib import asynccontextmanager
from pathlib import Path
from typing import Callable

from fastapi import FastAPI, Response
from fastapi.middleware.cors import CORSMiddleware
from neo4j import AsyncDriver

from app.authoring.security import GraphQLRequestSizeLimit, validate_authoring_settings
from app.authoring.service import AuthoringService
from app.authoring.store import WorkspaceStore
from app.config import Settings, settings
from app.graphql.schema import graphql_router
from app.infrastructure.neo4j.driver import create_driver
from app.repositories.knowledge import KnowledgeRepository


def create_app(
    app_settings: Settings = settings,
    initialize_runtime: bool = True,
    driver_factory: Callable[[Settings], AsyncDriver] = create_driver,
) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        validate_authoring_settings(app_settings)
        if initialize_runtime:
            driver = driver_factory(app_settings)
            await driver.verify_connectivity()
            app.state.driver = driver
            app.state.repository = KnowledgeRepository(driver)
        if app_settings.authoring_enabled:
            workspace_store = WorkspaceStore(app_settings.authoring_workspace_dir)
            canonical_path = Path(app_settings.knowledge_dir) / "curriculum.json"
            app.state.authoring_service = AuthoringService(canonical_path, workspace_store)
        yield
        if initialize_runtime:
            await app.state.driver.close()

    application = FastAPI(title="BJJ Decision Lab API", version="0.1.0", lifespan=lifespan)
    application.state.settings = app_settings
    application.add_middleware(
        GraphQLRequestSizeLimit,
        max_bytes=app_settings.authoring_max_request_bytes,
    )
    application.add_middleware(
        CORSMiddleware,
        allow_origins=app_settings.allowed_origins,
        allow_credentials=False,
        allow_methods=["GET", "POST"],
        allow_headers=["Content-Type", "Authorization"],
    )
    application.include_router(graphql_router, prefix="/graphql")

    @application.get("/healthz", include_in_schema=False)
    async def healthz() -> dict[str, str]:
        return {"status": "ok"}

    @application.get("/readyz", include_in_schema=False)
    async def readyz(response: Response) -> dict[str, str]:
        driver = getattr(application.state, "driver", None)
        if driver is None:
            response.status_code = 503
            return {"status": "unavailable"}
        try:
            await driver.verify_connectivity()
            return {"status": "ready"}
        except Exception:
            response.status_code = 503
            return {"status": "unavailable"}

    return application


app = create_app()
