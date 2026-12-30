# MVP Revalidation Matrix

**Baseline revision:** `07f9ce595304d251a76c9fcfc7d2e97ae8e55428`  
**Revalidation date:** 2026-12-22  
**Verdict:** **NOT FULLY VERIFIED**

The original 41 requirements are retained below. `PASS` means the stated requirement is verified by current evidence; `PARTIAL` records a specific remaining gap; `FAIL` means a required behavior remains absent; `NOT VERIFIED` means evidence is insufficient; `DEFERRED` remains outside MVP scope.

## Status totals

| Status | Baseline | Revalidated |
|---|---:|---:|
| PASS | 23 | 28 |
| PARTIAL | 11 | 10 |
| FAIL | 5 | 1 |
| NOT VERIFIED | 1 | 1 |
| DEFERRED | 1 | 1 |
| **Total** | **41** | **41** |

## Requirement results

| ID | Priority | Requirement | Current evidence | Status | Remaining gap |
|---|---|---|---|---|---|
| ARCH-01 | MVP | React and TypeScript frontend | Frontend lint, typecheck and production build; route chunks split below the 500 kB warning threshold | PASS | None material for this requirement. |
| ARCH-02 | MVP | React Flow graph and Apollo GraphQL client | Graph Explorer renders real GraphQL transitions; browser inspection, expansion and mobile checks | PASS | Dense local layouts remain under review in GRAPH-02. |
| ARCH-03 | MVP | FastAPI, Strawberry, async Neo4j and Cypher | Rebuilt Compose API, real Neo4j-backed GraphQL contract suite and readiness check | PASS | Resolver-to-repository coupling remains a maintainability concern. |
| ARCH-04 | MVP | Version-controlled JSON and structured validation | Canonical curriculum, validation/import tests, and separated editorial/lifecycle fields | PASS | No provenance/source records are present in the seed. |
| ARCH-05 | MVP | Modular monolith with clear domain/API/persistence boundaries | Domain, GraphQL, repository, importer and integrity service modules | PARTIAL | Resolvers still map repository rows directly; dedicated application query services are absent. |
| ENV-01 | MVP | Reproducible local stack from a clean environment | Isolated Docker build/start, API readiness, frontend HTTP 200, in-container codegen | PASS | GitHub Actions itself was not run remotely. |
| ENV-02 | MVP | Environment-driven configuration and persistent curated data | Isolated Neo4j volume retained; API and UI use environment configuration | PASS | Backup/restore recovery was not exercised. |
| DOM-01 | MVP | Position, State, Reaction, Technique, Transition, Prerequisite, Concept, Media and Source model | Domain models and Neo4j labels; graph integrity report | PASS | Media and Source have zero seed records. |
| DOM-02 | MVP | Transition cardinality, optional reaction, multiple prerequisites and reusable entities | Real-Neo4j replacement/deprecation tests and 40 valid canonical transitions | PASS | Seed transitions all currently carry reactions. |
| DOM-03 | MVP | Distinguish terminal outcome, submission control and unknown ratings | Canonical seed and Movement Explorer terminal/incomplete checks | PASS | All content remains draft and movement ratings remain unknown. |
| DB-01 | MVP | Unique IDs, indexes and valid transition cardinality | Graph integrity reports zero errors; 123 nodes and 226 relationships | PASS | None found in canonical graph. |
| DB-02 | MVP | Interconnected movement graph | Integrity analysis: 26 active states, three components, all 26 reachable from roots | PARTIAL | Five nonterminal states have no outgoing option; two single-state components remain. |
| DB-03 | MVP | Removed/deprecated knowledge does not remain active or corrupt paths | P0 regression: deprecated lookup returns null, paths are empty, all returned paths are continuity checked | PASS | No known lifecycle leak remains in tested query surfaces. |
| DB-04 | MVP | Reimport is idempotent; export can reconstruct graph | Real-Neo4j idempotency/replacement test and preserved prior reconstruction evidence | PASS | Export relationship-array ordering remains a deterministic-output follow-up. |
| DB-05 | MVP | Unrelated user data survives curated import | Integration test preserves a USER-owned record and relationship through curated reconciliation | PASS | Test scope is a synthetic record and relationship. |
| API-01 | MVP | Equivalent position/state/technique/reaction/transition operations | Added `technique(id:)`, `reaction(id:)`, `Technique.contexts`; GraphQL contract tests | PARTIAL | Root collections still lack cursor/page arguments. |
| API-02 | MVP | Search, graph neighborhood, incoming/outgoing and bounded paths | Real GraphQL tests for filters, `truncated`, neighborhoods, path invariants and self paths | PASS | No continuation cursor is offered after a capped neighborhood. |
| API-03 | MVP | Query resource behavior and result limits | Request-scoped state transition DataLoader; nested list read count fell from 26 to 2 | PARTIAL | Other nested pages, DB query timeout and broader query-cost limits were not verified. |
| APP-01 | MVP | Neo4j changes flow through GraphQL into UI without hardcoded mappings | GraphQL-backed Movement Explorer and Graph Explorer run in isolated Compose | PASS | Browser E2E did not perform a live canonical reimport. |
| MOV-01 | MVP | Multi-step Movement Explorer, alternatives, history, back and reset | Browser chain, reset/back navigation and current eight-test suite | PASS | Back-control scenario has no seeded options. |
| MOV-02 | MVP | Terminal/incomplete states and recovery loops are represented correctly | Browser checks identify terminal outcome and incomplete nonterminal states | PASS | Mechanics still require qualified human review. |
| MOV-03 | MVP | Back-control attacker supports submissions and defensive reactions | Canonical seed still has no outgoing transition for `back-control-attacker` | FAIL | Curriculum/content work is needed; automation must not invent techniques. |
| GRAPH-01 | MVP | Real directed graph renders with transition IDs, filters, pan/zoom | React Flow Graph Explorer, neighborhood filters and captured desktop/mobile screenshots | PASS | Full-database rendering remains out of scope. |
| GRAPH-02 | MVP | Explore/inspect branches and cycles without losing transitions | Edge inspector, movement links, branch expansion/collapse and dedup by transition ID | PARTIAL | Seed-sized depth-two graph still looks crowded; broader laptop/keyboard usability needs review. |
| PATH-01 | MVP | Bounded traversal, cycles, alternate routes and unknown-rating semantics | Path fixture and real-Neo4j GraphQL tests | PASS | No new gap observed in the exercised fixtures. |
| PATH-02 | MVP | Every returned path is continuous and constraint-compliant | Defensive invariant validation and exact P0 regression | PASS | None observed in tested scenarios. |
| PATH-03 | MVP | Deterministic ordering and practical work bounds | Stable path sorting, max depth/results and a 5,000-expansion budget | PASS | Seed-scale performance only; no synthetic 500-state stress run. |
| CONTENT-01 | MVP | Seed demonstrates interconnected movement systems | Final graph retains 10 positions, 26 states, 18 techniques, 17 reactions and 40 transitions | PASS | Counts do not establish technical accuracy. |
| CONTENT-02 | MVP | Coverage across required BJJ positions and branches | Existing seed coverage and integrity report | PARTIAL | Closed-guard top, knee shield, butterfly, richer back-control and open-guard branches remain absent. |
| CONTENT-03 | MVP | Draft, conditional and unknown content is not presented as verified fact | Editorial and lifecycle statuses are separate; seed remains draft | PASS | No instructor/source verification has been recorded. |
| LIB-01 | MVP | Position and technique libraries use graph content | Technique by ID and contexts are in GraphQL; selected technique links are data-driven | PASS | Media/source records remain absent. |
| UI-01 | MVP | Desktop, laptop and mobile layout | Desktop/mobile screenshots and 390px no-horizontal-overflow E2E check | PARTIAL | Density and full laptop layout were not independently assessed. |
| UI-02 | MVP | Keyboard, labels, focus and screen-reader usability | Basic labelled controls are present in source and browser snapshots | NOT VERIFIED | No full accessibility audit or axe/keyboard traversal was run. |
| QA-01 | MVP | Backend unit/integration and static checks | Ruff, format, mypy; **16 passed** using disposable real Neo4j and GraphQL | PASS | One non-failing Starlette/httpx TestClient deprecation warning remains. |
| QA-02 | MVP | Frontend test command succeeds | `npm test`: **2 passed**; unit and component scripts each run their dedicated test | PASS | The suite is intentionally small. |
| QA-03 | MVP | GraphQL codegen and production build succeed | Local and frontend-container codegen pass; production build emits route chunks | PASS | None blocking. |
| QA-04 | MVP | Browser E2E acceptance | Current persistent Playwright suite: **8 passed**, including real graph inspection, branches, terminal/incomplete states and mobile | PARTIAL | The prior eight comprised two persistent tests and six temporary probes. Current tests do not repeat all prior probes for dynamic imported knowledge, triangle-to-armbar, side-control progression and recovery-loop history. See BJJDL-012. |
| SEC-01 | MVP | No known dependency vulnerabilities of critical concern | npm full: 0 critical/0 high/3 moderate; npm production: 0; pip-audit: 0 across 40 packages | PARTIAL | Three moderate development-tool Codegen/graphql-config/minimatch findings remain; documented in the dependency report. |
| SEC-02 | Local | Trusted-local security foundation | Loopback-only service ports, parameterized Cypher and GraphQL operation limits | PARTIAL | No authentication, rate limit, request-size cap or DB query timeout; public deployment is blocked. |
| PERF-01 | MVP | Local p95 query latency within preliminary targets | 30 warmed samples per operation; all errors zero; final p95 values are below 250 ms | PASS | Single-state and path p95 increased; no 500-state benchmark was run. |
| DEPLOY-01 | Deferred | Public multi-user deployment | Authentication and tenant/operations controls remain outside MVP | DEFERRED | Do not expose publicly. |

## Artifacts

- [P0 regression result](artifacts/remediation/p0-regression.json)
- [Graph integrity report](artifacts/remediation/graph-integrity.json)
- [Backend validation output](artifacts/remediation/backend-validation.txt)
- [Frontend validation output](artifacts/remediation/frontend-validation.txt)
- [Browser E2E JSON](artifacts/remediation/browser-e2e-results.json)
- [Desktop graph screenshot](artifacts/remediation/graph-explorer-desktop.png)
- [Mobile graph screenshot](artifacts/remediation/graph-explorer-mobile.png)
- [Dependency comparison](artifacts/remediation/dependency-audit-comparison.json)
- [Query count comparison](artifacts/remediation/query-count-comparison.json)
- [Performance comparison](artifacts/remediation/performance-comparison.json)
