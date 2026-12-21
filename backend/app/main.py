from contextlib import asynccontextmanager

from fastapi import FastAPI, Response
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.graphql.schema import graphql_router
from app.infrastructure.neo4j.driver import create_driver
from app.repositories.knowledge import KnowledgeRepository


@asynccontextmanager
async def lifespan(app: FastAPI):
    driver = create_driver()
    await driver.verify_connectivity()
    app.state.driver = driver
    app.state.repository = KnowledgeRepository(driver)
    yield
    await driver.close()


app = FastAPI(title="BJJ Decision Lab API", version="0.1.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type", "Authorization"],
)
app.include_router(graphql_router, prefix="/graphql")


@app.get("/healthz", include_in_schema=False)
async def healthz() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/readyz", include_in_schema=False)
async def readyz(response: Response) -> dict[str, str]:
    try:
        await app.state.driver.verify_connectivity()
        return {"status": "ready"}
    except Exception:
        response.status_code = 503
        return {"status": "unavailable"}
