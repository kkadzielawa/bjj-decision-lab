# ADR 0005: Modular monolith

Status: Accepted

Keep API, domain services and repositories in one FastAPI application. Compose provides the database and frontend runtime. This keeps deployment small while preserving domain/infrastructure boundaries.
