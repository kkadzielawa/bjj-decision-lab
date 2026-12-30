# MVP Remediation Backlog

Items are ordered by severity and acceptance impact. P0 means correctness/data-integrity blocker; P1 means required MVP capability or serious reliability/security deficiency; P2 means important usability/maintainability improvement; P3 means future enhancement.

## P0 — Acceptance blocker

### BJJDL-001 — Reconcile deprecated graph content and reject broken paths

- **Affected component:** `backend/app/services/knowledge_importer.py`, `backend/app/repositories/knowledge.py`, `backend/app/graphql/schema.py`
- **Evidence:** [import-lifecycle-results.json](artifacts/import-lifecycle-results.json). A removed transition was marked deprecated while retaining `LEADS_TO`, `TRIGGERED_BY`, and `USES`. Removing a state and its transitions allowed `state(id:)` to return a deprecated state. A `findPaths` response contained two states and zero transition details.
- **Reproduction:** On an isolated seeded DB, remove a transition and its source state from a temporary dataset, run import with `--deprecate-removed`, then query `state(id:)`, `states(positionId:)`, and `findPaths` to the deprecated state.
- **Root cause:** Import reconciliation deletes relationship types only when an endpoint ID appears in the current input rows. Removed IDs are absent from those sets; entities are then marked deprecated without removing or consistently filtering stale graph edges. Path enrichment silently skips transition records it cannot resolve.
- **Recommended remediation:** Reconcile all importer-owned relationships for removed curated IDs in the same transaction (or otherwise explicitly purge their edges), apply a single active-content policy to every API path, and return a path only after validating each transition against adjacent states. Treat failed enrichment as a query error or omit the whole invalid path.
- **Acceptance criteria:** Reimport/deprecation tests show zero stale curated edges and valid transition cardinality; deprecated content is absent from singular/list/neighborhood/path queries; every returned path has `states.length === transitions.length + 1` and exact source/destination continuity. Add regression tests for removed transition, removed state, and replacement entity.
- **Estimated complexity:** Large.
- **Dependencies:** None.

## P1 — Required before relying on MVP acceptance

### BJJDL-002 — Repair test-runner wiring and add persistent integration coverage

- **Affected component:** `frontend/package.json`, Vitest/Playwright configuration, backend and API tests.
- **Evidence:** `npm test` fails with “Playwright Test did not expect test() to be called here”; five backend tests pass but test only schema/data validation. No persistent Neo4j lifecycle, GraphQL HTTP, or component suite exists.
- **Reproduction:** Run `npm test` from the frontend package.
- **Root cause:** The Vitest test discovery pattern includes `frontend/tests/movement.spec.ts`, which imports Playwright's `test` API.
- **Recommended remediation:** Separate Vitest and Playwright directories/configs or restrict Vitest include patterns. Add persistent disposable-Neo4j tests for import/update/deprecation, GraphQL operations and path continuity; keep E2E tests in the Playwright suite.
- **Acceptance criteria:** `npm test` exits zero and reports real unit/component tests; `npm run test:e2e` runs Playwright only; backend/API lifecycle tests cover BJJDL-001 and execute in CI using an isolated Neo4j service.
- **Estimated complexity:** Medium.
- **Dependencies:** BJJDL-001 for lifecycle regression assertions.

### BJJDL-003 — Upgrade dependency versions with reported advisories

- **Affected component:** `frontend/package-lock.json`, `backend/pyproject.toml`, `backend/uv.lock`.
- **Evidence:** npm reports 3 critical, 29 high and 5 moderate issues across the frontend tree; production-only has 3 high findings. pip-audit reports 16 advisories across `starlette==0.41.3` and `pytest==8.3.4`.
- **Reproduction:** `npm audit --json`; export the locked backend requirements and run `pip-audit`.
- **Root cause:** Pinned versions predate the fix versions reported by the current advisory databases.
- **Recommended remediation:** Upgrade affected runtime and development packages to supported fixed releases, regenerate both lockfiles, run build/E2E/backend checks and inspect major-version migration notes for GraphQL Codegen.
- **Acceptance criteria:** Both dependency audits have zero unresolved fixable critical/high findings, or each remaining advisory has a written, reviewed and time-bounded exception. CI uses the same lockfiles.
- **Estimated complexity:** Medium to large (Codegen may require major-version migration).
- **Dependencies:** BJJDL-002 validation suite.

### BJJDL-004 — Make Graph Explorer branches readable and inspectable

- **Affected component:** `frontend/src/features/graph-explorer/GraphExplorer.tsx` and graph layout styles.
- **Evidence:** `graph-desktop.png` shows overlapping edge labels on a 12-node/17-edge graph. The current view has no transition inspector, branch collapse, or Movement Explorer navigation.
- **Reproduction:** Open Graph Explorer at desktop size, choose a depth-two/three neighborhood and inspect parallel/nearby transitions.
- **Root cause:** Nodes are placed on a fixed grid and full reaction/technique labels are drawn directly on every edge.
- **Recommended remediation:** Use a directed layout with spacing for parallel edges, show compact edge labels, expose full transition details on selection, and provide explicit branch expansion/collapse and navigation to the selected state's movement chain.
- **Acceptance criteria:** Parallel transitions retain unique IDs and remain individually inspectable; graph labels do not overlap at 1440×900 or 1280×800; expansion remains bounded; a mobile-sized view is usable.
- **Estimated complexity:** Large.
- **Dependencies:** BJJDL-006 API pagination/truncation contract should be settled before deeper expansion.

### BJJDL-005 — Batch nested reads and add a query work budget

- **Affected component:** `backend/app/repositories/knowledge.py`, `backend/app/graphql/schema.py`.
- **Evidence:** Instrumented `states { id transitions { id } }` made 26 database reads for 25 active states. Path enrichment performs an additional read for each transition and can reach 400 at 50 paths × 8 steps. Neighborhood expands one state and direction at a time.
- **Reproduction:** Instrument repository `_read` around GraphQL execution; request nested state transitions and maximum path results/depth.
- **Root cause:** Nested fields and path enrichment issue serial per-entity repository calls; only result depth/count is bounded, not query work or execution time.
- **Recommended remediation:** Batch transition/state hydration in Cypher or use request-scoped DataLoaders, add a query-cost/work cap and database query timeout, and preserve deterministic result behavior.
- **Acceptance criteria:** Query count for nested states is constant or proportional to bounded batches, not number of states; max path requests stay within an explicit work budget; representative p95 remains inside local targets.
- **Estimated complexity:** Large.
- **Dependencies:** BJJDL-001 response continuity checks; BJJDL-006 API result limits.

### BJJDL-006 — Complete and bound entity/list API contracts

- **Affected component:** GraphQL schema and repository.
- **Evidence:** No `technique(id:)` or `reaction(id:)` query; positions/states/reactions roots have no pagination; `GraphNeighborhood.truncated` is discarded although the repository returns it.
- **Reproduction:** Query `technique(id: ...)` and `reaction(id: ...)` (schema errors); inspect GraphNeighborhood type and request a result that reaches its 60-edge cap.
- **Root cause:** The API exposes collection-oriented operations and does not surface an internal truncation field.
- **Recommended remediation:** Add singular entity operations and stable cursor/page limits for collection queries; expose truncation (and any continuation mechanism) consistently. Document query limits.
- **Acceptance criteria:** Required entities can be retrieved by ID; list limits/pagination are explicit and tested; clients can detect a truncated neighborhood and request the next bounded unit if supported.
- **Estimated complexity:** Medium.
- **Dependencies:** BJJDL-005 for consistent cost limits.

### BJJDL-007 — Review seed semantics with a qualified BJJ instructor

- **Affected component:** `knowledge/curriculum.json` and curriculum review workflow.
- **Evidence:** All 40 transitions are draft and have unknown ratings; no source records exist. Audit found questionable context/label combinations and missing back-control branches.
- **Reproduction:** Inspect the flagged transition pairs and state degrees in the clean graph diagnostics; compare with instructor judgment.
- **Root cause:** The seed demonstrates the ontology but has no recorded instructor/source review gate.
- **Recommended remediation:** Review each movement chain, distinguish opponent observations from practitioner actions, verify prerequisites and outcomes, record provenance/review status, and add coverage only with instructor review.
- **Acceptance criteria:** Each instructional claim has an explicit review state and accountable reviewer/source policy; questionable transitions are corrected or remain visibly draft; back-control and major positional gaps have planned scope.
- **Estimated complexity:** Large/content-dependent.
- **Dependencies:** BJJDL-001 is technical and can proceed independently; no automated code can replace this review.

## P2 — Reliability and maintainability improvements

### BJJDL-008 — Make exports deterministic and quiet on an empty optional relationship type

- **Affected component:** `backend/app/repositories/knowledge.py` export query.
- **Evidence:** Identical reimport exports differed in one prerequisite array's order. Neo4j emitted warnings for optional `ILLUSTRATED_BY`/`SUPPORTED_BY` relationship types absent from the database.
- **Reproduction:** Export twice from the same seed and compare bytes; inspect clean DB export logs.
- **Root cause:** `collect(DISTINCT ...)` has no ordering, and export statically mentions optional relationship types that may not yet exist.
- **Recommended remediation:** Sort all relationship ID arrays before serializing and avoid or explicitly account for absent optional types.
- **Acceptance criteria:** Byte-stable export from an unchanged database; no avoidable unknown-relationship warnings on an empty optional relation type.
- **Estimated complexity:** Small.
- **Dependencies:** None.

### BJJDL-009 — Return concise CLI validation errors

- **Affected component:** `backend/app/cli.py`.
- **Evidence:** Invalid fixture validation correctly exited nonzero but included Python tracebacks in user-facing CLI output.
- **Reproduction:** Run `python -m app.cli --file <invalid fixture> validate`.
- **Root cause:** Validation exceptions are not rendered through a concise CLI error boundary.
- **Recommended remediation:** Catch expected validation exceptions, print structured field/path messages, reserve tracebacks for an explicit debug mode.
- **Acceptance criteria:** All ten invalid input cases still fail with useful field-specific messages and no default traceback.
- **Estimated complexity:** Small.
- **Dependencies:** None.

### BJJDL-010 — Make frontend codegen work in the documented container workflow

- **Affected component:** `frontend/codegen.ts`, Compose frontend service configuration.
- **Evidence:** Codegen passes from a full-repository Node container, but fails in the frontend-only service because `../backend/schema.graphql` is absent.
- **Reproduction:** `docker compose exec frontend npm run codegen`.
- **Root cause:** Schema path is relative to a backend checkout not present in the frontend service filesystem.
- **Recommended remediation:** Mount the backend schema read-only into the frontend service or provide a generated schema artifact in the frontend workspace; keep CI's full checkout behavior aligned.
- **Acceptance criteria:** One documented codegen command works in both the repository and the supported container workflow and detects schema drift.
- **Estimated complexity:** Small.
- **Dependencies:** None.

### BJJDL-011 — Add missing lint script and split bundle chunks

- **Affected component:** `frontend/package.json`, Vite build config.
- **Evidence:** `lint` and `typecheck` scripts do not exist; build emits 555.54 kB minified JS and a 500 kB chunk warning.
- **Reproduction:** Inspect `package.json` scripts and run `npm run build`.
- **Root cause:** No lint tool/script is configured and the build is emitted as a single large application chunk.
- **Recommended remediation:** Add a lint configuration/script; add dynamic imports or suitable manual chunks for the largest route/features.
- **Acceptance criteria:** CI runs a real lint command; production build no longer warns above the chosen chunk target or records a justified limit with route-level splits.
- **Estimated complexity:** Medium.
- **Dependencies:** BJJDL-002 should first establish the frontend test command.

## P3 — Future enhancements

### BJJDL-012 — Add reviewed media and provenance coverage

- **Affected component:** Canonical curriculum and Media/Source library UI.
- **Evidence:** Clean seed contains zero Media and Source nodes; all entities are draft.
- **Recommended remediation:** Add only reviewed references, honest media placeholders, source ownership, and provenance presentation after the review workflow is agreed.
- **Acceptance criteria:** No fabricated or unverified instructional media is labelled verified; source records connect to the claims they support.
- **Estimated complexity:** Large/content-dependent.
- **Dependencies:** BJJDL-007 review policy.

