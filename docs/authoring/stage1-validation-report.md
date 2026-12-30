# Stage 1 validation report

**Verdict:** Stage 1 backend acceptance passed. The full backend suite, including Neo4j lifecycle integration cases, ran against a newly created disposable database. Its test container, network, and volume were removed afterward.

## Results

- Backend pytest: **30 passed**, **0 failed**, **0 skipped**, in 35.59 seconds.
- Ruff check: passed.
- Ruff format check: passed; 26 backend app and test files were already formatted after the formatter run.
- Mypy: passed; 23 source files checked.
- Frontend tests: **4 files, 6 tests passed**.
- Frontend TypeScript typecheck: passed.
- GraphQL schema export and checked-in SDL comparison: passed.
- GraphQL client codegen: passed.
- Read-only graph integrity check against the disposable test database: `ok: true`, no errors. It reported the existing curriculum warnings for two active nonterminal states without outgoing transitions.
- One warning appeared during pytest: the pinned Starlette TestClient import warns that `httpx2` is preferred. Test results were unaffected.

## Authoring checks

The tests cover persistence/restart, optimistic revisions, simultaneous updates, failed atomic replacement, workspace listing/discard, DRAFT defaults, immutable IDs, references and identifier conflicts, package additions and cross-package references, existing entity reuse, failed imports, lifecycle actions, cycles and parallel transitions, deterministic export, stale baselines, filesystem traversal, disabled/unauthorized access, request limits, and isolation from the runtime repository.

The generated valid package was previewed and applied against the real canonical JSON in an isolated container. The intentionally invalid example was rejected. The API container had read-only source and canonical mounts, and authoring operations did not access Neo4j.

Generated artifacts:

- `docs/authoring/schemas/canonical-knowledge.schema.json`
- `docs/authoring/schemas/incremental-package.schema.json`
- `docs/authoring/reference-catalog.json`
- `docs/authoring/examples/valid-incremental-package.json`
- `docs/authoring/examples/invalid-incremental-package.json`

The original and preview Neo4j volumes were not used or changed. No Stage 1 commit or push was made.
