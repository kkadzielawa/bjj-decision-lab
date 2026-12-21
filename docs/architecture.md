# Architecture

The application is a modular monolith. FastAPI owns lifecycle, health checks and the Strawberry GraphQL endpoint. GraphQL resolvers adapt typed requests and delegate to application services/repositories. The official async Neo4j driver is the runtime store; all movement relationships are read from Neo4j.

`knowledge/curriculum.json` is the canonical curated dataset. Pydantic validates shape, identifiers, relationship cardinality and references before an idempotent import. Neo4j has uniqueness constraints and indexes. Import transactions reconcile importer-owned curated relationships and do not delete user data. Content status and versions remain explicit.

React, TypeScript, Apollo and React Router provide the UI. Movement Explorer queries a selected state and offers its graph-backed transitions. Graph Explorer requests bounded neighborhoods and displays them with React Flow. No frontend relationship tree is hardcoded. The current local MVP has no user-history persistence or authentication.

Compose runs Neo4j Community, API and Vite frontend. Neo4j and application ports bind to localhost. The database uses a persistent named volume.
