# BJJ Decision Lab Final MVP Requirements Matrix

**Closure date:** 2026-12-22  
**Source revision:** `07f9ce595304d251a76c9fcfc7d2e97ae8e55428`; closure changes are in the working tree and are not committed.  
**Verdict:** **ACCEPTED** for trusted local MVP use.

The 41 original requirement identifiers and acceptance intent are retained. `PASS` means the stated MVP requirement has sufficient repeatable evidence. `PARTIAL` means a named limitation remains. `DEFERRED` remains outside MVP scope.

## Status totals

| Status | Before final closure | Final |
|---|---:|---:|
| PASS | 28 | 34 |
| PARTIAL | 10 | 6 |
| FAIL | 1 | 0 |
| NOT VERIFIED | 1 | 0 |
| DEFERRED | 1 | 1 |
| **Total** | **41** | **41** |

## Status changes

| Requirement | Previous | Final | Evidence |
|---|---|---|---|
| DB-02 | PARTIAL | PASS | 28 active states form one connected component; all 28 are reachable; zero integrity errors. Two incomplete nonterminal sinks remain and are explicitly reported. |
| MOV-03 | FAIL | PASS | Back-control attacker and defender have DRAFT options for retention, choke control and finish, hook-cleared responses, mount transition, defensive neck protection and recovery. Persistent browser tests exercise both perspectives. |
| GRAPH-02 | PARTIAL | PASS | Permanent tests verify expansion/collapse, state and transition inspectors, branch navigation, shared nodes and separate parallel edges. Dense depth-two views remain a usability follow-up, not a lost-transition defect. |
| UI-01 | PARTIAL | PASS | Four core routes were checked at 1440×900, 1280×800 and 390×844; mobile overflow and keyboard control checks pass. |
| QA-04 | PARTIAL | PASS | All 18 original acceptance scenarios are mapped in the companion matrix. 20 core Playwright tests and one isolated dynamic/deprecation fixture test pass. |
| SEC-01 | PARTIAL | PASS | No critical or high npm findings, zero production npm findings and zero Python findings. Three moderate development-tree npm records remain documented below. |
| UI-02 | NOT VERIFIED | PARTIAL | Axe found zero violations in 12 route/viewport scans; keyboard navigation and visible focus checks pass. Manual assistive-technology and full WCAG review remain unverified. |

## Requirement results

| ID | Priority | Original requirement | Final evidence | Status | Remaining gap |
|---|---|---|---|---|---|
| ARCH-01 | MVP | React and TypeScript frontend | Strict TypeScript check, ESLint and production Vite build pass; largest emitted JS chunk is 346.13 kB. | PASS | None material to MVP. |
| ARCH-02 | MVP | React Flow graph and Apollo GraphQL client | Graph Explorer uses GraphQL data; persistent tests cover inspection, expansion, collapse, mobile and parallel transitions. | PASS | Broad full-database visualization is outside scope. |
| ARCH-03 | MVP | FastAPI, Strawberry, async Neo4j and Cypher | Docker API, async Neo4j repositories and GraphQL HTTP contract tests pass; API readiness succeeds. | PASS | Resolver mapping still couples some API fields to repository row shapes (ARCH-05). |
| ARCH-04 | MVP | Version-controlled JSON and structured validation | Canonical curriculum validates, imports and reimports idempotently; lifecycle and editorial status remain separate. | PASS | Seed contains no source or media records. |
| ARCH-05 | MVP | Modular monolith with clear domain/API/persistence boundaries | Domain, GraphQL, repository, importer and integrity modules are distinct and validated. | PARTIAL | Resolvers still map repository rows directly; dedicated application query services are absent. |
| ENV-01 | MVP | Reproducible local stack from a clean environment | Isolated Compose stack starts; readiness, frontend HTTP, CORS and live GraphQL smoke checks pass. Compose config validates. | PASS | Current closure was not dispatched to remote GitHub Actions; see audit. |
| ENV-02 | MVP | Environment-driven configuration and persistent curated data | Isolated preview has its own persistent Neo4j service/volume. The original database container and volume remain present and were not reset. | PASS | Backup/restore recovery was not exercised. |
| DOM-01 | MVP | Position, State, Reaction, Technique, Transition, Prerequisite, Concept, Media and Source model | Integrity check reports all modeled labels. Final graph has 10 positions, 30 states, 25 reactions, 24 techniques, 51 transitions, 10 prerequisites, 8 concepts, 0 media and 0 sources. | PASS | Empty Media and Source labels are intentional at this seed stage. |
| DOM-02 | MVP | Transition cardinality, optional reaction, multiple prerequisites and reusable entities | Importer validation and real-Neo4j integration tests cover cardinality, prerequisite and replacement semantics. | PASS | No material remaining gap. |
| DOM-03 | MVP | Distinguish terminal outcome, submission control and unknown ratings | Browser tests distinguish nonterminal choke control, completed submission and incomplete nonterminal state; unknown ratings stay unknown. | PASS | All curriculum remains DRAFT and needs human review. |
| DB-01 | MVP | Unique IDs, indexes and valid transition cardinality | Final integrity check: 158 nodes, 306 relationships, zero errors. | PASS | None found in the active curated graph. |
| DB-02 | MVP | Interconnected movement graph | 28 active states, 51 active transitions, one active component, all 28 reachable, zero integrity errors. | PASS | Neutral reset and open-guard bottom remain documented nonterminal sinks; coverage work remains in CONTENT-02. |
| DB-03 | MVP | Removed/deprecated knowledge does not remain active or corrupt paths | Lifecycle regression verifies deprecated lookup/path exclusion and transition dependency filtering; all returned paths are continuity-checked. | PASS | No known leak in tested query surfaces. |
| DB-04 | MVP | Reimport is idempotent; export can reconstruct graph | Canonical validation, import, dry run and reimport pass; reimport reports 158 unchanged and zero creates/updates/deprecations. | PASS | Byte-stable ordering of export relationship arrays remains a maintenance follow-up. |
| DB-05 | MVP | Unrelated user data survives curated import | Real-Neo4j integration test preserves synthetic USER-owned nodes and relationships through curated reconciliation. | PASS | Verified with a synthetic integration fixture. |
| API-01 | MVP | Equivalent position/state/technique/reaction/transition operations | Singular technique/reaction operations, contexts and core CRUD-like read projections pass GraphQL contract tests. | PARTIAL | Root collections do not yet expose cursor/page arguments. |
| API-02 | MVP | Search, graph neighborhood, incoming/outgoing and bounded paths | GraphQL tests cover search, incoming/outgoing transitions, neighborhood truncation and path continuity/caps. | PASS | No continuation cursor after a capped neighborhood. |
| API-03 | MVP | Query resource behavior and result limits | Request-scoped DataLoader reduced nested state transition repository reads from 26 to 2; representative query p95 is below 250 ms. | PARTIAL | Broader nested-page batching, database timeout and query-cost budget are not verified. |
| APP-01 | MVP | Neo4j changes flow through GraphQL into UI without hardcoded mappings | Isolated fixture import becomes visible in Movement Explorer; deprecated fixture option disappears after reimport. | PASS | No hardcoded back-control logic was introduced in the frontend. |
| MOV-01 | MVP | Multi-step Movement Explorer, alternatives, history, back and reset | Permanent browser tests cover closed-guard options, history truncation, alternative response, and reset. | PASS | No material gap. |
| MOV-02 | MVP | Terminal/incomplete states and recovery loops are represented correctly | Terminal, nonterminal submission control, incomplete state and recovery-chain browser tests pass. | PASS | Technical correctness of draft curriculum needs instructor review. |
| MOV-03 | MVP | Back-control attacker supports submissions and defensive reactions | Attacker retention, RNC control/finish, hook-cleared mount, control-loss/reset and defender neck protection/hook-clear recovery are present and browser-tested. | PASS | Content remains DRAFT, with no fabricated sources or instructor verification. |
| GRAPH-01 | MVP | Real directed graph renders with transition IDs, filters, pan/zoom | React Flow shows GraphQL-backed directed states/transitions with direction controls, inspectable IDs and mobile browser checks. | PASS | Whole-database rendering is outside MVP scope. |
| GRAPH-02 | MVP | Explore/inspect branches and cycles without losing transitions | Persistent browser and unit tests verify expansion/collapse, details, shared nodes and preservation of parallel transition IDs. | PASS | Dense depth-two views may need further visual tuning after broader user review. |
| PATH-01 | MVP | Bounded traversal, cycles, alternate routes and unknown-rating semantics | Reference DFS and GraphQL integration coverage includes cycles, alternate routes, caps and unknown ratings. | PASS | No new gap observed in exercised fixtures. |
| PATH-02 | MVP | Every returned path is continuous and constraint-compliant | Lifecycle and path regressions enforce one more state than transition and exact consecutive source/destination continuity. | PASS | None observed. |
| PATH-03 | MVP | Deterministic ordering and practical work bounds | Stable ordering, maximum depth/results and 5,000-expansion work budget are covered by path tests. | PASS | Benchmark scale is the local seed, not a synthetic 500-state graph. |
| CONTENT-01 | MVP | Seed demonstrates interconnected movement systems | Final graph contains 10 positions, 28 active states and 51 active transitions across one connected component. | PASS | Counts do not certify instructional accuracy. |
| CONTENT-02 | MVP | Coverage across required BJJ positions and branches | Connected seed now includes attacker/defender back-control branches and core guard, half-guard, mount and defensive paths. | PARTIAL | Curriculum remains narrower than the original target list; butterfly, knee-shield, standing and other systems are not complete. |
| CONTENT-03 | MVP | Draft, conditional and unknown content is not presented as verified fact | Editorial DRAFT status is distinct from runtime ACTIVE/DEPRECATED lifecycle; no fabricated sources or verification were added. | PASS | No instructor/source review has been recorded. |
| LIB-01 | MVP | Position and technique libraries use graph content | Position and technique pages use GraphQL; technique contexts and links are data-driven. | PASS | Source/media library has no records yet. |
| UI-01 | MVP | Desktop, laptop and mobile layout | Four core routes were exercised at 1440×900, 1280×800 and 390×844; keyboard/mobile overflow checks pass. | PASS | Detailed large-screen graph density feedback remains useful. |
| UI-02 | MVP | Keyboard, labels, focus and screen-reader usability | 12 axe scans returned zero violations; keyboard navigation to labelled navigation/theme controls and visible focus pass. | PARTIAL | No manual screen-reader run or full WCAG conformance review. |
| QA-01 | MVP | Backend unit/integration and static checks | Pytest: 17 passed, one non-failing Starlette/httpx TestClient deprecation warning. Ruff, format check and mypy pass. | PASS | Deprecation warning is non-blocking maintenance work. |
| QA-02 | MVP | Frontend test command succeeds | Vitest: 6 passed across unit and component suites; npm test passes. | PASS | Small focused suite is intentional. |
| QA-03 | MVP | GraphQL codegen and production build succeed | Code generation, generated-schema diff, typecheck and production build pass. | PASS | None. |
| QA-04 | MVP | Browser E2E acceptance | 20 core Playwright tests pass, plus one isolated fixture test for dynamic import and deprecation. All 18 specified scenarios map in the companion report. | PASS | None for the listed scenario set. |
| SEC-01 | MVP | No known dependency vulnerabilities of critical concern | Full npm audit: 0 critical, 0 high, 3 moderate dev-tree records; production npm audit: 0; pip-audit: 0 across 40 locked packages. | PASS | Two minimatch advisories remain through Codegen tooling; see audit risk record. |
| SEC-02 | Local | Trusted-local security foundation | Loopback-only ports, parameterized Cypher and GraphQL operation limits remain in place. | PARTIAL | No auth, rate limit, request-size cap or DB query timeout; never expose publicly. |
| PERF-01 | MVP | Local p95 query latency within preliminary targets | 30 warmed samples per operation, 5 warm-ups, zero errors; all measured p95 values are below 250 ms. | PASS | Seed-scale local measurement; one max path sample was 274.97 ms. |
| DEPLOY-01 | Deferred | Public multi-user deployment | Public deployment controls remain outside MVP scope. | DEFERRED | Requires authentication/authorization, tenant boundaries and production operations/security work. |

## Supporting artifacts

The final acceptance evidence is stored in [artifacts/final-acceptance](artifacts/final-acceptance/). The main report is [mvp-final-acceptance-audit.md](mvp-final-acceptance-audit.md); outstanding work is tracked in [mvp-final-remaining-backlog.md](mvp-final-remaining-backlog.md); browser traceability is in [mvp-browser-scenario-coverage.md](mvp-browser-scenario-coverage.md).
