# BJJ Decision Lab

BJJ Decision Lab is a graph-native learning workspace for exploring conditional movement chains: state → opponent reaction → technique → resulting state. Neo4j stores the runtime graph; the curated source is version-controlled JSON under `knowledge/`.

## Start locally

1. Install Docker with the Compose plugin.
2. Copy `.env.example` to `.env` and set matching, private values for `NEO4J_PASSWORD` and `NEO4J_AUTH`.
3. Run `docker compose up --build`.
4. Open <http://localhost:5173>. GraphQL is available at <http://localhost:8000/graphql>; readiness is <http://localhost:8000/readyz>.

The API imports and validates the curriculum on startup. Neo4j data persists in the `neo4j_data` volume. Published ports bind to localhost.

## Import and validate knowledge

With the compose API container running, use `docker compose exec api python -m app.cli validate`, then `docker compose exec api python -m app.cli import`. Imports use `MERGE`, update entity properties, reconcile curated relationships and preserve non-curated user data. Removed records are preserved by default. To mark absent curated entities as deprecated, explicitly run `docker compose exec api python -m app.cli import --deprecate-removed`.

The importer validates the full dataset before opening a write transaction. It reports entity counts and states without incoming or outgoing transitions. Cycles are allowed. The content is draft material and is not an instructional safety assessment.

## GraphQL examples

```graphql
query ExploreClosedGuard {
  state(id: "closed-guard-bottom") {
    id name perspective controlObjective
    transitions {
      reaction { id name }
      technique { id name category }
      destination { id name }
    }
  }
}
```

```graphql
query RoutesToMount {
  findPaths(fromStateId: "closed-guard-bottom", toStateId: "mount-top", maxDepth: 4, maxResults: 10, avoidInversion: true) {
    truncated
    paths { states { id name } transitions { technique { name } reaction { name } } }
  }
}
```

## Development commands

Backend (Python 3.12): from `backend/`, create a venv and install `pip install -e '.[dev]'`; run `pytest`, `ruff check app tests`, and `mypy app`.

Frontend (Node 22.16): from `frontend/`, run `npm ci`, `npm run codegen`, `npm run build`, and `npm test`. `npm run codegen` reads the SDL snapshot in `backend/schema.graphql`; refresh it with `python -m app.export_schema > schema.graphql` from `backend/` after API schema changes. `npm run test:e2e` runs the Playwright movement chain with API and Neo4j available. GraphQL operation types are generated into `src/graphql/generated.ts`. GitHub Actions runs backend checks, frontend code generation/build, and browser acceptance tests on pushes and pull requests.

## Curriculum editing

Edit `knowledge/curriculum.json`. IDs are lowercase kebab-case and stable. A state names its parent position and an explicit TOP/BOTTOM/ATTACKER/DEFENDER/NEUTRAL perspective. Transitions reference exactly one source state, destination state and technique, with an optional reusable reaction, prerequisites and concepts. Keep unassessed mechanical ratings `null`; new content stays `DRAFT`. Use media records and source records only when actual licensed or reviewed references exist; do not invent references.

## Backup and restore

Back up Neo4j with its supported `neo4j-admin database dump` workflow or a stopped volume snapshot. Preserve `knowledge/curriculum.json` in version control as the canonical curated graph. The current CLI export emits curated runtime entity and transition records to stdout; redirect it to a file outside the canonical dataset when capturing runtime state.

## Security and current limits

This is a trusted, single-user local MVP. There is no account system, authorization, rate limiting or user data isolation. Keep it local; a tunnel is not authentication. The graph query surface is bounded, accepts no client Cypher, and applies a small explicit CORS allowlist. Media and sources are not seeded because no verified, licensed references were supplied. Some seed transitions and examples are draft curriculum hypotheses and need instructor review before public instructional use.

The Graph Explorer supports outgoing, incoming and combined neighborhoods, plus filtering by technique category. See [architecture](docs/architecture.md), [ontology](docs/ontology.md), [API](docs/graphql-api.md), [authoring](docs/content-authoring.md), [roadmap](docs/roadmap.md), and [architecture decisions](docs/adr/).
