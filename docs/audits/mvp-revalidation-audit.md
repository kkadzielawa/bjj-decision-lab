# BJJ Decision Lab MVP Revalidation Audit

**Baseline revision:** `07f9ce595304d251a76c9fcfc7d2e97ae8e55428`  
**Revalidation date:** 2026-12-22  
**Verdict:** **NOT FULLY VERIFIED**

## 1. Executive result

The original P0 lifecycle/path defect was reproduced in the original audit, fixed in the importer/repository/GraphQL path, and is now covered by real-Neo4j tests. Backend and frontend local validation passed; the disposable Docker app is running and the eight Playwright acceptance tests pass.

The acceptance verdict is NOT FULLY VERIFIED because one required seeded movement branch remains absent (`MOV-03`), the persistent browser suite does not yet carry forward every scenario from the prior temporary probes, accessibility has not received a full audit, GitHub Actions was not run remotely, and the original app API/frontend containers were stopped at the start of this phase. The original Neo4j container/volume was not modified. The separate remediation stack has the validated code and data.

## 2. Baseline and updated requirement counts

| Status | Original audit | Revalidation |
|---|---:|---:|
| PASS | 23 | 28 |
| PARTIAL | 11 | 10 |
| FAIL | 5 | 1 |
| NOT VERIFIED | 1 | 1 |
| DEFERRED | 1 | 1 |
| **Total** | **41** | **41** |

The remaining `FAIL` is `MOV-03`, because `back-control-attacker` still has no outgoing seeded option. The `NOT VERIFIED` requirement is `UI-02`, full keyboard/screen-reader accessibility. `DEPLOY-01` remains explicitly deferred. See the full [traceability matrix](mvp-revalidation-matrix.md).

## 3. Environment and data safety

The original audit commit is the current `HEAD`; the working tree contained in-progress remediation changes at the start. Audit artifacts from the original phase were preserved. The lifecycle tests use `bjjdl-remed` and restore its canonical graph in `finally` blocks.

The validated stack uses Neo4j 5.26.5 Community, API service port 18000, frontend port 15173, Neo4j HTTP port 17474 and Bolt port 17687. Container checks reported frontend HTTP 200 and API readiness HTTP 200. The frontend container’s `npm run codegen` also passed after mounting the checked-in GraphQL schema read-only.

At the initial Docker inspection, `bjj-decision-lab-neo4j-1` was healthy but the original API and frontend containers were stopped (exit 137/143). They were left unchanged. Only the separate `bjjdl-remed` stack was built/restarted, and no volume was removed.

## 4. P0 reproduction and root cause

The preserved original evidence is [import-lifecycle-results.json](artifacts/import-lifecycle-results.json). It showed that removing `front-headlock-attacker` left curated edges to the deprecated state. The path query traversed those stale edges, then response enrichment could not resolve active transition details and returned two state records with zero transitions.

The persistent regression in [test_lifecycle_graphql.py](../backend/tests/integration/test_lifecycle_graphql.py) imports the canonical graph, removes that state and its transitions from a temporary dataset, then performs actual GraphQL HTTP queries. With the fix, `state(id:)` is `null`, `findPaths` returns an empty path list, and any returned path must have one more state than transition plus exact endpoint continuity. The [P0 result artifact](artifacts/remediation/p0-regression.json) records this result.

The importer now reconciles only curated-owned relationships in a Neo4j transaction, soft-deprecates absent curated records and rejects curated/user identifier collisions. Shared repository predicates require every traversal dependency to be active and resolvable. Path validation happens before GraphQL returns results; malformed candidates are logged and produce a controlled error instead of a partial response.

## 5. Lifecycle and schema migration

Editorial status is now separate from runtime lifecycle:

| Property | Values | Meaning |
|---|---|---|
| `editorial_status` | DRAFT, REVIEWED, VERIFIED | Human review state |
| `lifecycle_status` | ACTIVE, DEPRECATED | Normal exploration availability |

`owner: CURATED` identifies records managed by canonical import. Missing curated records are soft-deprecated, preserving historical references. Relationships owned by users are not reconciled by the curated importer. Reimports are idempotent; source, destination, technique, reaction and prerequisite replacements remove stale curated edges. Dry-run reports planned changes. Validation and write failures are tested without leaving partial active state.

The migration is performed during canonical import: the canonical JSON now uses `editorial_status`; legacy `content_status=DEPRECATED` maps to editorial DRAFT and lifecycle DEPRECATED; other legacy statuses map to editorial status while an existing lifecycle value is preserved. GraphQL exposes `editorialStatus` and `lifecycleStatus` and keeps `contentStatus` as a deprecated alias. No physical node/data deletion is part of migration. [ADR 0007](../adr/0007-content-lifecycle-and-curated-imports.md) records the decision and backup/recovery caution.

## 6. Graph integrity and graph shape

The saved `python -m app.cli check --json` output reports:

| Measure | Result |
|---|---:|
| Nodes | 123 |
| Relationships | 226 |
| Positions | 10 |
| States | 26 |
| Reactions | 17 |
| Techniques | 18 |
| Transitions | 40 |
| Eligible active transitions | 40 |
| Integrity errors | 0 |
| Weak state components | 3 |
| Active states reachable from zero-incoming roots | 26 of 26 |

Warnings identify five nonterminal states without outgoing transitions (`back-control-attacker`, `hip-bump-sweep-result`, `kimura-control-top`, `neutral-reset`, `open-guard-bottom`) and three weak components. The check exits 0 for this graph; integration coverage also deletes a transition edge and verifies a nonzero error result. Evidence: [graph-integrity.json](artifacts/remediation/graph-integrity.json).

The optional `ILLUSTRATED_BY` and `SUPPORTED_BY` types do not exist in the seed DB, so the current export query produces Neo4j unknown-relationship warnings. These are not integrity errors; quiet/deterministic export is retained as follow-up work.

## 7. GraphQL contract, pathfinding and read counts

The disposable GraphQL HTTP integration tests cover positions, states, techniques, reactions, transitions, nested relationships, search, incoming/outgoing transitions, neighborhoods, lifecycle filters, terminal/incomplete states, path self-cases and the original P0. A separate independent DFS fixture covers linear/alternative paths, parallel transitions, cycles, self-loops, a disconnected state, inversion constraints, depth and result caps, truncation, path continuity and deterministic ordering.

The state transition DataLoader reduced repository reads for `states { id transitions { id technique { name } destination { id } } }` from **26 reads for 25 states** to **2 reads**. This is a measured 92.3% reduction. It does not mean every nested page is batched: technique contexts and other page projections need more query-count coverage, and no database query timeout was added. See [query-count-comparison.json](artifacts/remediation/query-count-comparison.json).

The GraphQL contract now supports `technique(id:)`, `reaction(id:)`, and technique contexts. `GraphNeighborhood.truncated` is exposed. Root collection pagination remains absent, so API-01 is partial.

## 8. Test and build results

| Check | Result |
|---|---|
| Ruff check | Passed |
| Ruff format check | Passed, 19 files already formatted |
| mypy | Passed, 17 source files |
| Backend real-Neo4j/GraphQL suite | **16 passed**, 1 non-failing Starlette/httpx TestClient deprecation warning |
| Frontend lint | Passed |
| Frontend typecheck | Passed |
| Unit tests | 1 passed |
| Component tests | 1 passed |
| Default `npm test` | 2 passed |
| GraphQL codegen | Passed in checkout and frontend Compose container |
| Production build | Passed; largest emitted chunk 346.13 kB (previous monolithic build was 564.13 kB) |
| Browser E2E | **8 passed, 0 failed** in the current persistent suite |

Saved command output is in [backend-validation.txt](artifacts/remediation/backend-validation.txt), [frontend-validation.txt](artifacts/remediation/frontend-validation.txt) and [browser-e2e-results.json](artifacts/remediation/browser-e2e-results.json). Browser screenshots: [desktop](artifacts/remediation/graph-explorer-desktop.png), [mobile](artifacts/remediation/graph-explorer-mobile.png).

The earlier audit result [browser-e2e-results.json](artifacts/browser-e2e-results.json) describes its eight tests as two persistent tests plus six temporary probes. The current eight persistent tests pass, but do not reproduce all six probes: dynamic imported knowledge appearing in the UI, the triangle-to-armbar chain, side-control recovery/top progression, and the repeated-state recovery loop are not all independently exercised by the current suite. QA-04 is therefore PARTIAL despite the passing current run; the missing scenarios are tracked in the [remaining backlog](mvp-remaining-backlog.md).

## 9. Dependency audit comparison

Current locked versions include FastAPI 0.168.4, Starlette 1.11.2, pytest 9.2.0, React Router DOM 7.18.8, Vite 6.4.6, Vitest 5.1.2, Playwright 1.66.1 and GraphQL Codegen CLI 8.0.0.

| Audit | Baseline | Revalidation |
|---|---:|---:|
| Full npm graph | 3 critical, 29 high, 5 moderate (37 total) | 0 critical, 0 high, 3 moderate (3 total) |
| npm production graph | 3 high | 0 findings |
| pip-audit | 16 advisories affecting Starlette 0.41.3 and pytest 8.3.4 | 0 advisories across 40 locked packages |

The residual npm findings are the development path `@graphql-codegen/cli@8.0.0 → graphql-config@6.0.0 → minimatch@10.2.6`:

| Advisory | Affected package/range | Severity | Relevance |
|---|---|---|---|
| [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) | `minimatch >=7.0.0 <11.0.1` | Moderate | Config pattern expansion; development tooling |
| [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4) | `minimatch >=7.4.0 <=11.0.7` | Moderate | `minimatch.escape()` matching behavior; development tooling |

`graphql-config@6.0.0` requires `minimatch ^10.0.0`; its compatible dependency range has no fixed release in the locked chain. npm proposes downgrading Codegen CLI to 5.0.2, which is a major toolchain downgrade. The vulnerable code runs during trusted local/CI codegen and is not part of the production bundle; nevertheless the findings remain visible and are not waived as zero. Production npm audit exits 0; full npm audit exits 1 because of these three moderate package findings. `npm audit --audit-level=high` in CI continues to print them and fails on high/critical findings.

Full evidence: [dependency-audit-comparison.json](artifacts/remediation/dependency-audit-comparison.json), [full npm report](artifacts/remediation/frontend-npm-audit-all.json), [production npm report](artifacts/remediation/frontend-npm-audit-production.json) and [pip-audit report](artifacts/remediation/backend-pip-audit.json).

## 10. Graph Explorer and frontend usability

Graph Explorer now uses deterministic layered positions, compact technique labels, curves for parallel transitions, transition IDs as edge IDs, bounded branch expansion, deduplicated shared states, fit-to-view and a detail inspector. The inspector presents reaction, technique, destination, prerequisites, recognition cues, execution and failure notes, movement ratings and review/lifecycle status, with links into technique/state/Movement Explorer routes.

Playwright verifies transition selection and navigation, child branch expansion/collapse, re-opening after collapsing a root, terminal/incomplete Movement Explorer states and a 390 px viewport with no horizontal overflow. Screenshots are captured. The depth-two seed view still looks dense, and keyboard/screen-reader behavior was not comprehensively evaluated. This is why GRAPH-02/UI-01 remain partial and UI-02 remains not verified.

## 11. Performance comparison

The existing benchmark now includes technique contexts. Each operation used five warmups plus 30 sequential requests, with zero GraphQL errors. Results are local, warm-container seed measurements, not production SLAs.

| Operation | Baseline p95 ms | Revalidated p95 ms | Change |
|---|---:|---:|---:|
| Positions | 17.57 | 16.42 | -6.5% |
| State with outgoing transitions | 14.87 | 39.07 | +162.8% |
| Technique search | 7.86 | 13.10 | +66.7% |
| Technique contexts | n/a | 21.26 | New measure |
| Neighborhood depth 1 | 30.89 | 26.14 | -15.4% |
| Neighborhood depth 2 | 92.32 | 57.67 | -37.5% |
| Neighborhood depth 3 | 233.36 | 109.35 | -53.1% |
| Find paths | 18.51 | 87.92 | +374.9% |
| Search | 14.29 | 12.91 | -9.7% |

Every final p95 is below the preliminary 250 ms local target. The new shared lifecycle predicates and full path hydration add work to single-state/path operations. Recheck these operations as the graph grows; the 500-state stress graph was not run. See [performance.json](artifacts/remediation/performance.json) and [performance comparison](artifacts/remediation/performance-comparison.json).

## 12. CI and deployment readiness

The workflow now requests Python `3.12`, installs/audits locked dependencies, starts its own Compose stack, runs graph integrity and backend tests, compares exported schema, runs codegen, executes frontend checks/build and Playwright, then cleans only the CI project volume. The earlier failure was caused by pinning setup-python to `3.12.8` on an Ubuntu 26.04 runner where that exact build was unavailable. This workflow was reviewed and mirrored locally but not run by GitHub Actions.

The validated MVP is suitable for trusted local use in the isolated stack. It is not suitable for public deployment because there is no authentication/authorization, tenant boundary, rate limiter, request-size bound, DB query timeout, TLS/reverse-proxy policy or verified operations/backups. The original default-port stack remains stopped; the working remediation stack is on ports listed in section 3.

## 13. Remaining findings

- **MVP content:** `back-control-attacker` has zero outgoing transitions; broader seed gaps remain. Instructor review is still required, and all seeded content remains DRAFT.
- **GraphQL:** collection pagination and database query timeout are absent. Broader nested-query count coverage is needed.
- **Graph UI:** graph is functional but dense at depth two; accessibility is not certified.
- **Security:** three moderate Codegen/minimatch development findings remain; none are production dependency findings.
- **Maintenance:** exports can warn for absent optional relationship types and relationship arrays may not serialize byte-stably. CLI validation errors can still include tracebacks.
- **Operations:** backup/restore and GitHub-hosted CI execution remain unverified.
- **Original project:** original API/frontend containers were already stopped. The original Neo4j volume remains untouched; only `bjjdl-remed` was brought up for the validated MVP.

Deferred auth/multitenancy and other product features remain deferred; this audit does not require them for trusted-local MVP use. Follow-up priority is listed in [mvp-remaining-backlog.md](mvp-remaining-backlog.md).
