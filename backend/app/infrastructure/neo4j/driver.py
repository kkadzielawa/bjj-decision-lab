from neo4j import AsyncDriver, AsyncGraphDatabase

from app.config import settings


def create_driver() -> AsyncDriver:
    return AsyncGraphDatabase.driver(
        settings.neo4j_uri,
        auth=(settings.neo4j_user, settings.neo4j_password),
        connection_timeout=5,
        max_transaction_retry_time=10,
    )
