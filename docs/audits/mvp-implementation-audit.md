# BJJ Decision Lab — MVP Implementation Audit

**Audit date:** 2026-12-21  
**Tested revision:** `07f9ce595304d251a76c9fcfc7d2e97ae8e55428` (`main`)  
**Overall verdict:** **REJECTED**

## 1. Executive summary

The repository contains a real graph-backed MVP. A clean, isolated Docker Compose stack built and started; Neo4j imported the version-controlled curriculum; real GraphQL requests returned the seeded data; the React movement and graph views queried Neo4j; and the application survived a database restart. The domain can represent reusable techniques, reactions, optional reactions, multiple prerequisites, cycles, separate submission-control and completed-submission states, and unknown movement ratings.

Acceptance is blocked by a data-lifecycle defect. When removed content is deprecated, the importer can leave stale curated relationships attached to deprecated nodes. A reproduced request then returned a path to a deprecated state with two states but zero transition details. That violates import lifecycle integrity and the requirement that every returned path be continuous. The default frontend test command also fails because Vitest collects Playwright tests, and dependency audits report current advisories, including three critical frontend development-tree findings.

No production implementation was refactored during this audit. Temporary fixtures and browser probes were used against disposable databases. The audit artifacts include clean-database diagnostics, lifecycle and path-fixture results, latency samples, dependency audit JSON, and screenshots.

## 2. Acceptance gates

| Gate | Result | Evidence |
|---|---|---|
| 1 — Reproducibility | **PASS** | Clean isolated Compose config/build/up, healthy Neo4j, API readiness, seed import, and real GraphQL query. |
| 2 — Graph integrity | **PARTIAL** | Clean seed has no duplicate IDs or invalid transition cardinality; deprecation later leaves stale graph edges. |
| 3 — Knowledge lifecycle | **FAIL** | Idempotency, update reconciliation, validation, and export reconstruction pass; deprecation handling does not. |
| 4 — Dynamic application behavior | **PASS** | Synthetic imported transition appeared and navigated in the browser without frontend changes; destination update was reflected after reimport. |
| 5 — Movement Explorer | **PASS** | Core chains, alternative responses, recovery loop, history, backtrack, reset, terminal outcome, and incomplete-state behavior were exercised. Back control has no attack path to explore. |
| 6 — Graph Explorer | **PARTIAL** | Real GraphQL-backed directed graph renders with direction/depth/category controls and node selection. Labels overlap in the captured view; no branch collapse or transition inspector is implemented. |
| 7 — Pathfinding | **FAIL** | Independent fixture search passes, but deprecation reproduction returned a discontinuous GraphQL path. |
| 8 — Automated quality checks | **FAIL** | Backend tests/static checks, build, and browser E2E pass; `npm test` fails and persistent GraphQL/Neo4j integration tests are absent. |
| 9 — Local security | **PARTIAL** | Localhost binding, parameterized Cypher, and GraphQL depth/alias/token limits exist. Dependency scans report known vulnerabilities. |
| 10 — Content honesty | **PASS** | All seeded content is marked `DRAFT`; movement ratings remain unknown; empty nonterminal states are labelled incomplete. |

The failed Gates 3 and 7 prevent unconditional acceptance. Gate 8 also needs repair before the normal CI/test workflow can serve as an acceptance signal.

## 3. Audit scope, environment, and limitations

The audit inspected the repository at the revision above and ran a separate Compose project named `bjjdl-audit` with its own Neo4j volume and alternate localhost ports. The already-running `bjj-decision-lab` project and its volume were not used for destructive tests. The disposable project was reset to a clean volume for the final seed and latency checks. The second Neo4j instance used for export reconstruction was also disposable.

Environment observed: Docker Compose 5.8.1, Python 3.12.8, Node 22.16.0 in the application image, npm 10.9.2, Neo4j 5.26.5 Community, Vite 6.0.5, and Playwright 1.49.1. The temporary browser acceptance run used a Playwright image with Node 22.12, below the declared package engine minimum; it completed successfully, but the engine mismatch is recorded in the browser artifact.

The GitHub Actions workflow was inspected but was not run on GitHub. Browser and keyboard checks do not constitute a full accessibility audit. No external BJJ instructor review was performed. Dependency audit results are a point-in-time snapshot from 2026-12-21.

## 4. Implemented architecture

The app uses React/TypeScript, Apollo Client, React Flow, FastAPI, Strawberry GraphQL, an async Neo4j driver, Pydantic domain models, canonical JSON, and Docker Compose. The API checks Neo4j connectivity during application startup and closes the driver in its lifespan. The Docker build installs locked backend and frontend dependencies and copies the canonical knowledge dataset into the API image.

The modular-monolith boundary is partial: the repository owns Cypher access and the importer is a service, but GraphQL resolvers call the repository directly and construct API objects there. This is workable for the seed but increases resolver and persistence coupling as query behavior grows. See [schema.py](../../backend/app/graphql/schema.py#L228) and [knowledge.py](../../backend/app/repositories/knowledge.py#L6).

## 5. Database and domain integrity

The clean imported graph contains **123 nodes** and **226 relationships**:

| Node label | Count | Relationship type | Count |
|---|---:|---|---:|
| Position | 10 | HAS_STATE | 26 |
| State | 26 | HAS_TRANSITION | 40 |
| Reaction | 17 | USES | 40 |
| Technique | 18 | LEADS_TO | 40 |
| Prerequisite | 4 | TRIGGERED_BY | 40 |
| Concept | 8 | REQUIRES | 16 |
| Transition | 40 | RELATED_CONCEPT | 24 |

All nine unique-ID constraints and the relevant name indexes were present. The clean seed had zero duplicate IDs, zero duplicate relationships, and zero transition-cardinality violations. Every transition had exactly one source, technique, and destination, and no more than one reaction. All 40 seeded transitions have a reaction; no practitioner-initiated transition is represented in this seed.

The State movement graph has three weak components: one component of 24 states and two single-state components (`hip-bump-sweep-result` and `kimura-control-top`). Directed reachability from zero-incoming roots reaches all seeded states, including those isolated states. Five nonterminal states have no outgoing transition: back-control attacker, hip-bump sweep result, top kimura control, neutral reset, and open guard bottom. Five unrelated entities are orphaned: three concepts, the stable-base prerequisite, and turtle-recovery technique. Orphans and disconnected states are coverage gaps, not automatically malformed graph data.

The ontology represents the required primary entities and separates control states from terminal submission outcomes. Reusable techniques and reactions can link to many transitions, optional reactions and multiple prerequisites are supported, and unknown ratings remain null. The clean seed contains 10 positions, 26 states, 17 reactions, 18 techniques, and 40 transitions. It contains no media or source entities.

The read-only baseline diagnostics are in [database-diagnostics.json](artifacts/database-diagnostics.json). They describe the clean baseline, not the later deprecated test fixture.

## 6. Knowledge import and lifecycle

The canonical dataset is validated before import. The importer uses a Neo4j write transaction, merges entity IDs, and reconciles relationships whose endpoints occur in the current input. This handles ordinary destination/prerequisite edits correctly.

Repeated import of the same dataset retained 123 nodes and 226 relationships. Exported JSON differed only because one `collect(DISTINCT ...)` prerequisite-ID array changed ordering; sorting relationship-ID arrays made the exported semantic data equal. The update fixture changed an existing transition's destination and prerequisites, removed its obsolete edges, and left an unrelated transition unchanged. Ten malformed fixtures were rejected before writes, and the graph count did not change. The exported dataset passed the CLI validator and reconstructed **123 nodes / 226 relationships** in a second disposable Neo4j database. A synthetic `TrainingNote` and `ABOUT_STATE` relation survived curated reimport. A Neo4j restart preserved the audit database counts.

Deprecation is defective. With `--deprecate-removed`, deleting a transition from the fixture marked the transition `DEPRECATED` but left its `LEADS_TO`, `TRIGGERED_BY`, and `USES` edges. Removing a state and its transitions marked the state deprecated; `state(id:)` still returned it while `states(positionId:)` filtered it. `findPaths` could traverse stale edges to that state. The resolver then could not enrich the stale transitions and returned two path states with an empty transitions list. The mismatch is visible between relationship reconciliation/deprecation in [knowledge_importer.py](../../backend/app/services/knowledge_importer.py#L245) and path enrichment in [schema.py](../../backend/app/graphql/schema.py#L382).

This is the primary acceptance blocker. A deprecated node must not remain reachable through curated movement relationships, and path responses must be rejected if a transition cannot be resolved or no longer connects adjacent states.

## 7. GraphQL API validation

Real HTTP requests against the isolated API passed for positions, position, states, state with nested movement data, reactions, technique search, transition, incoming/outgoing transitions, search, graph neighborhood, and bounded paths. Unknown IDs returned null without a GraphQL error. Invalid depth, path depth, and scalar types returned GraphQL errors even though the HTTP response status was 200.

The API has no `reaction(id:)` or `technique(id:)` query. Root positions, states, and reactions lists have no pagination arguments; technique and search queries are capped at 100. GraphNeighborhood caps edges at 60 and the repository returns `truncated`, but the GraphQL result type drops that field. The API's maxDepth/maxResults arguments are bounded, but neighborhood traversal and path enrichment issue multiple serial repository reads.

Instrumentation found **26 database reads for 25 active states** when requesting `states { id transitions { id } }`: one root read plus one read per state. Path output also performs one transition lookup per step. The repository contains parameterized Cypher for user-provided values, while schema labels are selected from fixed allowlists. Resolver/repository evidence is in [schema.py](../../backend/app/graphql/schema.py#L342) and [knowledge.py](../../backend/app/repositories/knowledge.py#L147).

## 8. Movement Explorer and dynamic behavior

The Movement Explorer obtains position/state/transition choices from GraphQL. Its state cards expose descriptions, recognition cues, objectives, conditions, prerequisites, destinations, and terminal/incomplete states. History supports backtracking and reset; chain copy is present. A temporary imported reaction/transition appeared automatically, and changing its destination through reimport changed the available destination without a frontend code change. The browser run exercised triangle-to-armbar, defensive recovery, top progression, loops, incomplete states, and mobile overflow. See [MovementExplorer.tsx](../../frontend/src/features/movement-explorer/MovementExplorer.tsx#L14).

Back-control attacker has zero outgoing transitions, so the requested back-control submission and hook-clearing branch cannot be demonstrated by the seed. The content is draft and its technical accuracy has not been instructor-reviewed.

## 9. Graph Explorer

React Flow receives states and transition IDs from the GraphQL neighborhood query. Direction, depth, category, start state, pan, zoom, fit-to-view, and node selection are implemented. The seeded graph renders real directed transitions. The captured 12-node/17-edge view has overlapping edge labels and crowded layout; there is no branch collapse, transition detail inspector, or direct navigation from the graph into Movement Explorer. The controls and edge mapping are in [GraphExplorer.tsx](../../frontend/src/features/graph-explorer/GraphExplorer.tsx#L11). See [graph-desktop.png](artifacts/graph-desktop.png); screenshot captures include temporary audit data where noted in the E2E artifact.

## 10. Pathfinding

An independent Python reference DFS was compared with Neo4j results on a deterministic fixture containing a chain, alternate route, parallel transitions, directed cycle, self-loop, disconnected state, terminal state, and unknown/false/true inversion ratings. Five depth-two paths matched the reference; paths were continuous; depth and result caps, truncation, disconnected targets, cycle handling, self-loop exclusion, and conservative handling of unknown inversion ratings behaved as expected.

The production Cypher counts a State→Transition→State pair as one movement step and prevents repeated States. It orders only by path length, so ties do not have a declared deterministic ordering. No independent work budget limits how many candidates Neo4j may inspect before applying the result limit. More importantly, deprecation produces a path with missing transition details, so the API currently violates the required continuity check under this lifecycle scenario. Fixture results: [pathfinding-fixture-results.json](artifacts/pathfinding-fixture-results.json).

## 11. Curriculum quality

Seed counts meet the approximate quantity targets. Coverage is uneven: there is no closed-guard-top state, no knee shield, no butterfly guard, and open guard bottom is a single state with no outgoing transition. Back-control attacker has no submission option. Several control and outcome states are isolated or have no outgoing branch. The graph has no references or media.

The audit flagged draft transition semantics for instructor review, including the back-exposure to back-control attacker transition, a “clears a hook” reaction from mount-top, naming/meaning consistency around “advance to side control,” and the arm-isolation context for triangle-to-armbar. Automated graph checks cannot establish real-world technical correctness or safety. Every curated entity is `DRAFT`; all movement ratings are unknown/null, which is honest representation rather than an inferred zero.

## 12. Libraries and frontend usability

Position and technique library routes exist and use the graph-backed dataset. Technique search works, but a direct technique-by-ID API query and a full transition-context view were not verified as a single API operation. No media links are present, so there are no broken instructional image URLs in the seed.

The movement view had no horizontal overflow at the tested 390px viewport and was usable at the desktop viewport. Its narrow-screen content is long and scroll-heavy. The Graph Explorer layout is the main usability issue. Keyboard, focus, screen-reader and color-contrast accessibility were not comprehensively verified.

## 13. Frontend and backend quality checks

Backend checks run in a fresh temporary virtual environment from the locked dependencies:

- `pytest -q`: **5 passed**.
- `ruff check .`: passed.
- `ruff format --check .`: **17 files already formatted**.
- `mypy app`: passed, no issues in 16 source files.

The five backend tests cover seed/model validation. No persistent Neo4j integration suite, GraphQL HTTP test suite, or frontend component test suite exists.

Frontend results:

- Docker image build / `npm ci`: passed.
- `npm run build`: passed; TypeScript compiled and Vite transformed 343 modules. The minified JS bundle is 555.54 kB and triggers Vite's 500 kB warning.
- `npm run codegen`: passed from a container mounting the full repository. Running it inside the frontend-only Compose service fails because `../backend/schema.graphql` is absent there.
- `npm test`: **failed**. Vitest collected `tests/movement.spec.ts`, which imports `@playwright/test`; Playwright then throws “Playwright Test did not expect test() to be called here.”
- `npm run lint` and `npm run typecheck`: no scripts are defined. Build provides TypeScript compilation, but lint is not configured.
- `npx playwright test`: **8 passed in 12.1s** (two existing and six temporary audit probes). This does not repair the failing Vitest command.

Browser results and screenshots are in [browser-e2e-results.json](artifacts/browser-e2e-results.json).

## 14. Security review

No committed `.env` or repository-tracked credential was found in the audited working tree. The `.env` file is ignored; Compose binds app and Neo4j ports to localhost in the local configuration. Cypher values are parameterized, and GraphQL limits depth to 10, aliases to 15, and tokens to 2,000. There is no authentication or authorization; this is a trusted-local application.

`npm audit` reported **37 findings** in the full frontend dependency tree: 3 critical, 29 high, and 5 moderate. Production dependencies alone had 3 high findings, in `react-router-dom`, `react-router`, and `@remix-run/router`. Critical full-tree findings include Vite, Vitest, and tinypool. `pip-audit` reported 16 advisories affecting installed Starlette 0.41.3 and development pytest 8.3.4. The raw frontend reports and summary are in [artifacts](artifacts/dependency-audit-summary.json). Fix versions were reported by the package auditors; the lockfiles were not changed.

No request body-size limit, API-level query timeout, or database query timeout was found. Connection timeout and transaction retry settings exist, but they do not bound query execution. This is not suitable for unrestricted public exposure.

Public deployment blockers: authentication/authorization, TLS and reverse-proxy policy, request and query-cost limits, rate limiting, privacy/tenant boundaries, dependency upgrades, backups and restore validation, and production monitoring. Authentication and multi-tenancy were expressly deferred from MVP scope.

## 15. Performance

Thirty sequential warmed requests per operation were measured with `GRAPHQL_URL=http://api:8000/graphql node scripts/audit_graphql_latency.mjs` over the isolated Docker network. All samples returned without GraphQL errors. P95 latencies were: positions **18 ms**, state with outgoing transitions **15 ms**, technique search **8 ms**, neighborhoods at depth 1/2/3 **31/92/233 ms**, paths **19 ms**, and search **14 ms**. All meet the specification's preliminary local thresholds. Full min/median/p95/max values are in [performance.json](artifacts/performance.json).

The tests used only the 26-state seed and did not measure a synthetic 500-state graph. Performance is a local warm-container measurement, not a production SLA.

## 16. Environment and data preservation

The clean isolated Compose project passed the following commands (the saved ports override is [audit-compose-ports.yml](artifacts/audit-compose-ports.yml)):

```sh
docker compose --env-file .env -f docker-compose.yml -f docs/audits/artifacts/audit-compose-ports.yml -p bjjdl-audit config -q
docker compose --env-file .env -f docker-compose.yml -f docs/audits/artifacts/audit-compose-ports.yml -p bjjdl-audit build
docker compose --env-file .env -f docker-compose.yml -f docs/audits/artifacts/audit-compose-ports.yml -p bjjdl-audit up -d
docker compose --env-file .env -f docker-compose.yml -f docs/audits/artifacts/audit-compose-ports.yml -p bjjdl-audit ps
docker compose --env-file .env -f docker-compose.yml -f docs/audits/artifacts/audit-compose-ports.yml -p bjjdl-audit logs --tail=100
```

Neo4j reached healthy state, the API completed startup and imported the seed, and a real GraphQL request returned all 10 positions. Restarting only the isolated Neo4j retained node and relationship counts. Export/reconstruction was verified on a second disposable database.

The live `bjj-decision-lab` Compose project and its Neo4j volume were left untouched. After removing the disposable project, the original frontend returned HTTP 200 at `http://127.0.0.1:5173/` and the original API returned `{"status":"ready"}` at `/readyz`. Audit-only fixtures were confined to disposable Neo4j instances. The repository changes from this task are the three audit documents, evidence files, and the repeatable latency script; temporary browser probe tests and generated test folders were removed.

## 17. Remediation priorities

1. Fix curated deprecation reconciliation and ensure all reads/path responses exclude deprecated entities while preserving path continuity (P0).
2. Repair frontend test-runner configuration and add persistent importer/Neo4j/GraphQL integration tests (P1).
3. Upgrade vulnerable dependency pins and lockfiles; rerun both audits (P1).
4. Improve Graph Explorer layout, transition inspection, branch navigation and movement linking; batch resolver reads and add explicit work limits (P1).
5. Add missing single-entity API operations, pagination and GraphNeighborhood truncation; make export ordering stable (P1/P2).
6. Conduct instructor review and fill positional gaps before describing the dataset as instructional curriculum (P1/P2).

Detailed remediation criteria are in [mvp-remediation-backlog.md](mvp-remediation-backlog.md).

## 18. Deferred functionality

Authentication/multi-tenancy, billing, full encyclopedia coverage, AI coaching, GraphRAG, probabilistic modeling, persistent personal overlays, training journal/analytics, advanced reaction simulator, and a comprehensive media library remain deferred. They are not treated as MVP defects here. Lack of public authentication remains a deployment blocker.

## 19. Recommended next phase

Repair deprecation and path continuity first, then make those failure cases persistent integration tests. Repair the frontend test command and dependency vulnerabilities before relying on CI as a release gate. After that, curriculum work can continue in canonical JSON with instructor review. The current architecture can accommodate substantial content growth; the current importer lifecycle needs a correctness fix before routine content replacement/deprecation is safe.

