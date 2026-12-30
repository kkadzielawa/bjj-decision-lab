# MVP Requirements Traceability Matrix

**Revision audited:** `07f9ce595304d251a76c9fcfc7d2e97ae8e55428`  
**Status meanings:** PASS = independently verified; PARTIAL = present with a material gap; FAIL = required behavior broken or absent; NOT VERIFIED = insufficient evidence; DEFERRED = explicitly outside MVP scope.

| ID | Priority | Requirement | Implementation / verification evidence | Status | Deficiency |
|---|---|---|---|---|---|
| ARCH-01 | MVP | React and TypeScript frontend | `frontend/src`; `npm run build`; browser E2E | PASS | Vite bundle exceeds the 500 kB warning threshold. |
| ARCH-02 | MVP | React Flow graph and Apollo GraphQL client | `frontend/src/features/graph-explorer/GraphExplorer.tsx`; real HTTP and E2E probes | PASS | Graph interaction and layout remain limited. |
| ARCH-03 | MVP | FastAPI, Strawberry, async Neo4j and Cypher | `backend/app/main.py`; real GraphQL queries; clean Compose startup | PASS | Resolver-to-repository coupling and N+1 reads. |
| ARCH-04 | MVP | Version-controlled JSON and structured validation | `knowledge/curriculum.json`; Pydantic models; validator/import tests | PASS | Content has no provenance/source records. |
| ARCH-05 | MVP | Modular monolith with clear domain/API/persistence boundaries | Domain, GraphQL, repository and importer modules exist | PARTIAL | Resolvers map repository rows directly instead of using application query services. |
| ENV-01 | MVP | Reproducible local stack from a clean environment | Isolated `docker compose config/build/up/ps/logs`; Neo4j healthy; API ready | PASS | Codegen cannot run in the frontend-only container because backend schema is not mounted. |
| ENV-02 | MVP | Environment-driven configuration and persistent curated data | `.env` ignored; local ports bound to loopback; Neo4j restart count check | PASS | No backup/restore procedure was tested. |
| DOM-01 | MVP | Position, State, Reaction, Technique, Transition, Prerequisite, Concept, Media, Source model | Pydantic ontology and Neo4j labels/relationships | PASS | Media and Source are modeled but seed has zero of each. |
| DOM-02 | MVP | Transition cardinality, optional reaction, multiple prerequisites, reusable entities | Clean graph query and valid/invalid fixtures | PASS | All 40 seed transitions have reactions; practitioner-initiated case exists only as model capability. |
| DOM-03 | MVP | Distinguish terminal outcome, submission control and unknown ratings | Seed model/data inspection and movement UI probe | PASS | Ratings are all unknown and content remains draft. |
| DB-01 | MVP | Unique identifiers, indexes, valid initial transition cardinality | Neo4j constraints/indexes and read-only diagnostics | PASS | None on clean seed. |
| DB-02 | MVP | Interconnected movement graph | 26 states; components 24, 1, 1; all nodes reachable from roots | PARTIAL | Two isolated result/control states and five nonterminal states have no outgoing options. |
| DB-03 | MVP | Removed/deprecated knowledge does not remain active or corrupt paths | `--deprecate-removed` fixture; `state`, `states`, and `findPaths` HTTP probes | FAIL | Stale relationships remain; deprecated state can be fetched and path response loses transitions. |
| DB-04 | MVP | Reimport is idempotent; export can reconstruct graph | Reimport; normalized export comparison; second disposable Neo4j database | PASS | Relationship-ID array order in export is nondeterministic. |
| DB-05 | MVP | Unrelated user data survives curated import | Synthetic `TrainingNote` and `ABOUT_STATE` survived test import | PASS | Narrow synthetic check only; user data is otherwise deferred. |
| API-01 | MVP | Equivalent position/state/technique/reaction/transition operations | Real HTTP probes; `backend/app/graphql/schema.py` | PARTIAL | `technique(id:)` and `reaction(id:)` do not exist; list roots are not paginated. |
| API-02 | MVP | Search, graph neighborhood, incoming/outgoing and bounded paths | Real HTTP probes; invalid bound/type probes | PARTIAL | GraphNeighborhood drops the repository's `truncated` flag. |
| API-03 | MVP | Query resource behavior and result limits | Monkey-patched repository read counter and code inspection | PARTIAL | Nested state transitions cause N+1 reads; path enrichment is one read per transition; no query execution timeout. |
| APP-01 | MVP | Neo4j changes flow through GraphQL into UI without hardcoded mappings | Imported synthetic option appeared; changed destination appeared after reimport and browser refetch | PASS | Deprecation path is defective (DB-03). |
| MOV-01 | MVP | Multi-step Movement Explorer, alternatives, history, back and reset | Playwright scenarios and `MovementExplorer.tsx` | PASS | Back-control scenario has no seed options. |
| MOV-02 | MVP | Terminal and incomplete states shown correctly; recovery loops work | Playwright chain, loop and incomplete-state probes | PASS | Content semantics remain instructor-unreviewed. |
| MOV-03 | MVP | Back-control attacker supports submissions and defensive reactions | Seed state query and UI | FAIL | `back-control-attacker` has zero outgoing transitions. |
| GRAPH-01 | MVP | Real directed graph renders with transition IDs, filters, pan/zoom | React Flow query, E2E/browser capture | PASS | No entire-database view is required. |
| GRAPH-02 | MVP | Explore/inspect branches and cycles without losing transitions | Depth/direction probes and UI inspection | PARTIAL | No collapse or transition inspector; edge labels overlap; no movement-chain highlighting/navigation. |
| PATH-01 | MVP | Correct bounded traversal, cycle handling, alternative routes and unknown-rating semantics | Independent Python DFS vs deterministic Neo4j fixture | PASS | Core fixture behavior matches reference. |
| PATH-02 | MVP | Every returned path is continuous and constraint-compliant | Deprecated-state reproduction at real GraphQL endpoint | FAIL | Two-state path can contain zero transition records. |
| PATH-03 | MVP | Deterministic ordering and practical work bounds | Cypher inspection at `knowledge.py` path query | PARTIAL | Orders only by path length; no independent explored-state/work budget. |
| CONTENT-01 | MVP | Initial seed size demonstrates interconnected movement systems | Actual clean seed: 10 positions, 26 states, 18 techniques, 17 reactions, 40 transitions | PASS | Counts do not establish technical quality. |
| CONTENT-02 | MVP | Coverage across required BJJ positions and branches | Per-state seed audit | PARTIAL | Missing closed-guard top, knee shield, butterfly; open guard has no outgoing edge; back control attack sparse. |
| CONTENT-03 | MVP | Draft/conditional/unknown content not presented as verified facts | Neo4j `content_status`, nullable ratings, UI incomplete state | PASS | Every seed entity is DRAFT and there are no source references. |
| LIB-01 | MVP | Position and technique libraries use graph content | Route/source inspection and search query | PARTIAL | Technique-by-ID/context API is missing; no media/source records exist. |
| UI-01 | MVP | Desktop, laptop and mobile layout | Playwright at desktop/mobile; movement overflow probe | PARTIAL | Movement mobile view is long; Graph Explorer was not fully verified at mobile/laptop sizes. |
| UI-02 | MVP | Keyboard, labels, focus and screen-reader usability | Source inspection and limited browser interaction | NOT VERIFIED | No comprehensive accessibility audit or axe test was run. |
| QA-01 | MVP | Backend unit and static checks | `pytest -q` (5 passed), Ruff check/format, mypy | PASS | Existing tests cover validation only; no integration/API suite. |
| QA-02 | MVP | Frontend test command succeeds | `npm test` | FAIL | Vitest executes a Playwright spec and fails before running tests. |
| QA-03 | MVP | GraphQL codegen and production build succeed | Codegen from full checkout; `npm run build` | PASS | Codegen fails in frontend-only service because schema file is missing there. |
| QA-04 | MVP | Browser E2E acceptance | `npx playwright test`, 8 passed | PASS | Audit probes were temporary; browser image Node was below declared engine minimum. |
| SEC-01 | MVP | No known dependency vulnerabilities of critical concern | `npm audit`, `pip-audit` over locked dependency export | FAIL | 3 critical/29 high/5 moderate frontend full-tree; 3 high production; 16 backend advisories in two packages. |
| SEC-02 | Local | Trusted-local security foundation | Loopback Compose ports, parameterized Cypher, GraphQL limits, ignored `.env` | PARTIAL | No auth, request/query timeout, request-size limit or rate limit; no public exposure readiness. |
| PERF-01 | MVP | Local p95 query latency within preliminary targets | 30 warmed sequential requests per operation | PASS | Seed-sized graph only; no 500-state stress fixture. |
| DEPLOY-01 | Deferred | Public multi-user deployment | Scope inspection | DEFERRED | Auth, tenancy, TLS/proxy, data isolation, operations and backup controls are outside MVP. |

## Source and artifact index

- Clean graph diagnostics: [artifacts/database-diagnostics.json](artifacts/database-diagnostics.json)
- Import lifecycle: [artifacts/import-lifecycle-results.json](artifacts/import-lifecycle-results.json)
- GraphQL probes: [artifacts/graphql-probe-summary.json](artifacts/graphql-probe-summary.json)
- Independent path fixture: [artifacts/pathfinding-fixture-results.json](artifacts/pathfinding-fixture-results.json)
- Browser checks: [artifacts/browser-e2e-results.json](artifacts/browser-e2e-results.json)
- Latency measurements: [artifacts/performance.json](artifacts/performance.json)
- Dependency scan: [artifacts/dependency-audit-summary.json](artifacts/dependency-audit-summary.json)

