# BJJ Decision Lab Final MVP Acceptance Audit

**Audit date:** 2026-12-22  
**Source revision:** `07f9ce595304d251a76c9fcfc7d2e97ae8e55428`; final closure changes remain uncommitted.  
**Final verdict:** **ACCEPTED** for trusted local use.

## Executive result

The final local acceptance gates pass. The original graph lifecycle/path defect remains covered by real-Neo4j integration tests. Back-control attacker and defender options are now represented in canonical DRAFT curriculum. The active graph is connected, imports are reproducible, all 18 requested browser scenarios have permanent traceability, and local frontend/backend checks pass.

Final requirement totals are **34 PASS, 6 PARTIAL, 0 FAIL, 0 NOT VERIFIED and 1 DEFERRED** across the unchanged 41 requirement IDs. The six partial requirements are ARCH-05, API-01, API-03, CONTENT-02, UI-02 and SEC-02. DEPLOY-01 remains deferred. The previous failure MOV-03 and the prior unverified UI-02 have been reassessed; the full status ledger is in the [requirements matrix](mvp-final-requirements-matrix.md).

## Separate readiness conclusions

| Dimension | Conclusion | Reason |
|---|---|---|
| Trusted local use | **READY / ACCEPTED** | All original critical MVP gates pass with loopback-only Docker services and the current seed. |
| Significant curriculum expansion | **READY for controlled DRAFT expansion** | Canonical JSON, validation, lifecycle import, connectedness checks and browser propagation are repeatable. A qualified instructor must review technical claims before content is marked reviewed or verified. |
| Public deployment | **NOT READY** | Authentication, authorization, tenancy boundaries and production security/operations controls are absent. |
| Knowledge Authoring Studio phase | **Engineering baseline ready to begin that phase** | The MVP has a validated authoring source/import loop. The Studio itself was not implemented in this acceptance closure. |

## Revalidation and implementation evidence

### Lifecycle and path correctness

Permanent tests use disposable Neo4j and verify deprecated content exclusion, dependent transition filtering, relationship reconciliation and failure integrity. GraphQL path responses are checked so each path contains exactly one more state than transition and each transition connects its adjacent states. Real-Neo4j GraphQL contract and pathfinding reference suites passed.

### Canonical curriculum and graph

Canonical validation passes. Import, dry run and reimport are repeatable; final reimport reported **158 unchanged, 0 created, 0 updated and 0 deprecated**. The dynamic fixture is imported into a separate test database, surfaced through GraphQL/UI, then removed from that fixture database after the browser assertions. The canonical working tree is restored after the fixture test.

Final preview graph counts, including two deprecated state records retained for lifecycle history:

| Label | Count |
|---|---:|
| Position | 10 |
| State | 30 (28 active) |
| Reaction | 25 |
| Technique | 24 |
| Transition | 51 (51 active) |
| Prerequisite | 10 |
| Concept | 8 |
| Media | 0 |
| Source | 0 |
| **Nodes total** | **158** |

Relationship totals: HAS_STATE 30, HAS_TRANSITION 51, LEADS_TO 51, RELATED_CONCEPT 37, REQUIRES 35, TRIGGERED_BY 51 and USES 51; **306 relationships total**. Integrity output reports one active state component, all 28 active states reachable and zero errors. It retains warnings that neutral-reset and open-guard-bottom have no outgoing documented option. Empty media/source records and DRAFT content remain visible limitations, not claims of instructor validation.

Two previously isolated states were marked DEPRECATED to remove disconnected active components. They remain in canonical history and are excluded from ordinary active traversal.

### Backend and frontend verification

| Area | Result |
|---|---|
| Backend Pytest / real Neo4j / GraphQL | **17 passed**; one non-failing Starlette/httpx TestClient deprecation warning |
| Ruff | Passed |
| Ruff format check | Passed; 19 files already formatted |
| mypy | Passed; 17 source files |
| Clean frontend npm install | 562 packages installed; npm reports 3 moderate audit records |
| ESLint and TypeScript | Passed |
| GraphQL codegen and schema diff | Passed; schema diff empty |
| Vitest | **6 passed** (5 unit, 1 component) |
| Production build | Passed; largest JS chunk 346.13 kB |
| Persistent browser suite | **20 passed, 0 skipped, 0 failed, 0 flaky** |
| Isolated dynamic/deprecation browser fixture | **1 passed** |
| Docker Compose config and live preview | Config valid; API readiness and frontend HTTP 200; live positions GraphQL query returns 10 positions |

The 20 core Playwright tests plus the separate fixture test cover all 18 requested acceptance scenarios. The core count comprises 18 movement/graph workflow tests (including two focused back-control recovery checks) and two accessibility tests. The fixture test covers both dynamic knowledge propagation and deprecation. Details are in the [scenario coverage matrix](mvp-browser-scenario-coverage.md). Results and command output are in [final-acceptance artifacts](artifacts/final-acceptance/).

### Accessibility

axe-core scanned Movement Explorer, Graph Explorer, Position Library and Technique Library at 1440×900, 1280×800 and 390×844: **12 scans, zero violations**. Keyboard traversal reached labelled navigation and theme controls with visible focus. Mobile overflow checks passed. Error messages have alert semantics and the persistent API-failure test verifies the accessible error. These are basic MVP checks, not a manual screen-reader review or a full WCAG conformance claim.

### Dependency findings

The full frontend audit reports **0 critical, 0 high and 3 moderate records**. Production-only npm audit reports zero findings. Python audit reports zero vulnerabilities across 40 locked packages. The three npm records are the Codegen CLI, graphql-config and minimatch nodes in one development-only chain: `@graphql-codegen/cli@8.0.0 → graphql-config@6.0.0 → minimatch@10.2.6`.

Two GitHub advisories affect minimatch 10.2.6: [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249), patched from 11.0.1, and [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4), patched from 11.0.8. graphql-config 6.0.0 currently constrains minimatch to the 10.x line, so those fixes are outside its declared range. npm offers Codegen CLI 5.0.2 as a breaking major downgrade. No compatible, low-risk stack change was applied. CI passes the npm audit at high severity; the full audit still exits nonzero on the documented moderate findings. This is acceptable for trusted local use with static repository-owned codegen globs and no production dependency exposure; keep the moderate findings visible and recheck the dependency chain during routine upgrades.

### Performance and query behavior

The nested states-with-transitions query repository reads fell from 26 to 2 in the measured fixture. A warmed benchmark ran 30 samples after 5 warm-ups per operation; all had zero errors. p95 milliseconds:

| Query | p95 ms |
|---|---:|
| Positions | 28.86 |
| State with outgoing transitions | 35.86 |
| Technique search | 18.05 |
| Technique contexts | 37.94 |
| Neighborhood depth 1 | 75.06 |
| Neighborhood depth 2 | 159.44 |
| Neighborhood depth 3 | 216.88 |
| findPaths | 209.00 |
| Search | 26.72 |

All measured p95 values are below the preliminary 250 ms local target. The maximum single findPaths request was 274.97 ms. This seed-sized benchmark does not establish behavior at a much larger graph size.

### Remote CI

The existing CI workflow has backend quality/integration checks, schema export diff, frontend lint/typecheck/unit/component/build, high-severity npm audit, Python audit, persistent Playwright tests and the isolated knowledge fixture. The Python setup was changed from an unavailable exact 3.12.8 request to the supported 3.12 line after GitHub hosted Ubuntu 26.04 reported that 3.12.8 was not in its local cache.

GitHub Actions baseline run [50857916327](https://github.com/kkadzielawa/bjj-decision-lab/actions/runs/50857916327) for workflow CI succeeded on commit `07f9ce595304d251a76c9fcfc7d2e97ae8e55428`: job verify and all 12 listed steps succeeded. That run predates this closure. The current closure remains uncommitted, so it was not dispatched remotely. Local equivalents passed; this is a release-process limitation and does not fail ENV-01 trusted-local reproducibility.

## Commands used for validation

The checked-in CI workflow and local artifact runs use these project commands:

- Backend: `uv run ruff check app tests`; `uv run ruff format --check app tests`; `uv run mypy app`; `uv run pytest -q tests`; `uv run python -m app.cli check --json`.
- GraphQL: `uv run --project backend python -m app.export_schema > /tmp/bjjdl-schema.graphql`; `diff -u backend/schema.graphql /tmp/bjjdl-schema.graphql`; `npm run codegen`.
- Frontend: `npm ci`; `npm run lint`; `npm run typecheck`; `npm run test:unit`; `npm run test:component`; `npm test`; `npm run build`; `npm run test:e2e`.
- Knowledge fixture: `bash scripts/run-e2e-knowledge-fixture.sh`.
- Dependency checks: `npm audit --json`; `npm audit --omit=dev --json`; `npm --prefix frontend audit --audit-level=high`; `pip-audit -r /tmp/bjjdl-requirements.txt --no-deps --disable-pip`.
- Performance: `GRAPHQL_URL=http://api:8000/graphql node scripts/audit_graphql_latency.mjs` (30 samples and 5 warm-ups per operation).
- Infrastructure smoke: `docker compose -p bjjdl-remed config -q`; API readiness at `http://localhost:18000/readyz`; frontend HTTP at `http://localhost:15173`.

Exact outputs, JSON results and screenshots are saved under [artifacts/final-acceptance](artifacts/final-acceptance/).

## Running preview and data protection

The current isolated preview is live at **http://localhost:15173**. API readiness is at port 18000; its isolated Neo4j HTTP and Bolt ports are 17474 and 17687. CORS preflight from the frontend origin and the live GraphQL positions smoke query both passed. The original Neo4j container remains healthy on 7474/7687; its volume was not removed or reset. The preview uses a separate Compose project and Neo4j volume.

## Remaining limitations

The six partial requirements are itemized with concrete follow-up criteria in [mvp-final-remaining-backlog.md](mvp-final-remaining-backlog.md). In brief: application-service separation, collection pagination, broader query budget/timeouts, incomplete breadth of the BJJ curriculum, manual assistive-technology review and local security controls remain. None of these blocks trusted-local MVP acceptance under the original scope. Public deployment is not approved by this verdict.

## Evidence index

Key artifacts include `backend-tests.txt`, `frontend-npm-ci.txt`, frontend lint/typecheck/unit/component/build/codegen outputs, `browser-e2e-results.json`, `browser-fixture-results.txt`, `accessibility-axe-report.json`, `graph-integrity-final.txt`, import/reimport/dry-run JSON, `performance.json`, full and production npm audit JSON, pip audit JSON, `remote-ci-baseline.json`, preview readiness/GraphQL/CORS outputs and the viewport screenshots under [artifacts/final-acceptance](artifacts/final-acceptance/).
