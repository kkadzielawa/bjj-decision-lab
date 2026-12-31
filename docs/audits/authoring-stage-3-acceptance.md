# Knowledge Authoring Studio Stage 3 Acceptance

**Run date:** 2026-12-30  
**Verdict:** PASS for the local Stage 3 MVP acceptance scope. The implementation remains a private local authoring tool; this is not a public deployment or publication approval.

## Scope and implementation

Stage 3 adds an interactive Draft Graph over each workspace's stored JSON baseline and saved candidate. The graph service builds indexed in-memory adjacency for each request, applies shared runtime lifecycle eligibility rules, checks the requested workspace revision, and returns deterministic typed projections. It does not cache workspace projections or read draft records from Neo4j.

The Authoring Studio now provides baseline, candidate, and comparison views; incoming, outgoing, and bidirectional traversal; filters; branch expansion and collapse; change annotations; structured state and transition inspection; validation findings; and navigation into the existing entity editors. Graph-assisted transition creation opens the existing validated form with the selected endpoint prefilled. The transition editor shows an ephemeral form summary and a separate saved-revision graph preview.

Comparison projections preserve separate historical and proposed transition instances when endpoints change. Historical and unavailable relationships are visibly distinguished and do not appear as eligible candidate paths. Stale baseline metadata uses the workspace's stored snapshot and fingerprint.

The typed GraphQL schema adds `workspaceGraphNeighborhood` and its mode, direction, filters, state, transition, and projection types. Frontend operation types are generated from the SDL. Apollo cache policies keep comparison instances with the same stable transition ID as separate projection records.

No runtime or development dependencies were added. The frontend package changes add the Stage 3 Playwright command and configuration only.

## Traversal limits

| Limit | Default | Maximum |
| --- | ---: | ---: |
| Movement depth | 2 | 4 |
| Visible states | 50 | 150 |
| Visible transitions | 100 | 300 |
| Expanded states in one request | 1 initially | 10 |
| Examined adjacency rows | — | 5,000 |
| Authoring GraphQL request size | — | 1 MiB |
| Authoring operation timeout | — | 10 seconds |

Projections report truncation and its limiting reason. Each returned transition has both endpoints in the projection. Ordering is deterministic. Workspace graph requests are revision checked; the interface discards a graph result whose revision does not match the displayed workspace revision.

## Validation results

| Check | Result |
| --- | --- |
| Backend unit and real-Neo4j integration suite | **50 passed, 0 skipped** |
| Backend Ruff lint | **Passed** |
| Backend Ruff format check | **29 files already formatted** |
| Backend mypy | **25 source files, no issues** |
| GraphQL SDL export comparison | **Passed; generated SDL matches `backend/schema.graphql`** |
| GraphQL client code generation | **Passed** |
| Frontend ESLint | **Passed** |
| Frontend TypeScript check | **Passed** |
| Vitest | **29 passed across 8 files** |
| Production Vite build | **Passed; 365 modules transformed** |
| Combined Stage 2 and Stage 3 Playwright suite | **9 passed** |
| Isolated knowledge import/deprecation browser fixture | **1 passed** |
| Graph integrity check after fixture cleanup | **`ok: true`, 0 errors** |

The backend run emitted one existing Starlette deprecation warning about `httpx` in `starlette.testclient`. After the CI environment issue was fixed, the full suite passed with authoring enabled and token variables still present, matching CI. Tests now use the explicit `BJJDL_AUTHORING_ENABLED` and `BJJDL_AUTHORING_TOKEN` aliases when constructing isolated settings, and the integration TestClient points its temporary workspace at pytest's writable `tmp_path` instead of `/var/lib/bjjdl`.

The browser suite includes four Stage 3 scenarios: baseline/candidate comparison and graph-assisted creation; changed transition endpoints and lifecycle; cycles, self-loops, parallel transitions and shared descendants; and two-session revision conflicts. It also includes the five existing Studio regression cases. The isolated knowledge fixture imports temporary content into the Stage 3 runtime, verifies propagation and deprecation in the browser, then restores canonical data and removes fixture records.

## Accessibility and responsive checks

The Stage 3 browser scenario ran axe and horizontal-overflow checks on six graph views: baseline, candidate, and comparison at desktop and mobile sizes. The existing Studio accessibility scenario ran the same checks on seven representative screens at desktop and mobile sizes. **All 20 automated axe scans had zero violations, and all 20 overflow checks passed.**

The graph has a structured state and transition table, named controls, visible change labels and symbols, and focus styling. The spatial canvas is not a complete screen-reader representation. Manual assistive-technology testing was not part of this run, so no full WCAG conformance claim is made.

## Runtime and canonical isolation

The graph-assisted browser scenario recorded runtime GraphQL results and the canonical JSON fingerprint before editing, then verified both were unchanged after workspace edits and graph comparisons. The fixture test ran only in the dedicated `bjjdl-stage3-acceptance` project and restored canonical content in that project.

The final read-only integrity check reported **158 total nodes and 306 relationships**, with **0 graph-integrity errors**. It reported **28 active states and 51 eligible active transitions**. The only integrity warnings were the existing nonterminal states `neutral-reset` and `open-guard-bottom`, which have no documented outgoing transitions. A representative runtime query returned five outgoing transitions from `closed-guard-bottom` after cleanup.

## Performance measurements

Each projection scenario used 20 samples. The benchmark used the current canonical dataset and an in-memory synthetic dataset of 500 states and 3,000 transitions; the synthetic records were not imported into Neo4j.

| Dataset | Scenario | Median | p95 | Returned states / transitions | Truncated |
| --- | --- | ---: | ---: | ---: | --- |
| Canonical | Depth 1 | 13.240 ms | 15.545 ms | 3 / 2 | No |
| Canonical | Depth 2 with expansion | 17.559 ms | 20.908 ms | 3 / 2 | No |
| Canonical | Maximum depth with expansion | 15.559 ms | 20.781 ms | 3 / 2 | No |
| Canonical | Comparison | 12.078 ms | 21.072 ms | 3 / 2 | No |
| Canonical | Filtered | 13.262 ms | 19.293 ms | 1 / 0 | No |
| Canonical | Revision refresh | 12.859 ms | 17.003 ms | 3 / 2 | No |
| 500 states / 3,000 transitions | Depth 1 | 391.251 ms | 531.939 ms | 150 / 154 | Yes, node limit |
| 500 states / 3,000 transitions | Depth 2 with expansion | 429.892 ms | 689.734 ms | 150 / 154 | Yes, node limit |
| 500 states / 3,000 transitions | Maximum depth with expansion | 500.717 ms | 617.715 ms | 150 / 154 | Yes, node limit |
| 500 states / 3,000 transitions | Comparison | 492.964 ms | 683.771 ms | 150 / 154 | Yes, node limit |
| 500 states / 3,000 transitions | Filtered | 433.090 ms | 587.001 ms | 150 / 154 | Yes, node limit |
| 500 states / 3,000 transitions | Revision refresh | 481.970 ms | 593.491 ms | 150 / 154 | Yes, node limit |

The maximum measured `tracemalloc` peak in the synthetic maximum-depth scenario was 2,746,607 bytes. This is Python allocation tracking for one projection, not process RSS. Representative local runtime GraphQL reads also used 20 samples each: outgoing transitions returned five records at 11.910 ms median / 15.492 ms p95; depth-two runtime neighborhood returned 26 transitions at 54.470 ms median / 81.947 ms p95. All benchmark requests had zero errors. These are local observations, not production service targets.

## Known limits and next work

- The graph is a bounded neighborhood explorer, not a full-curriculum visualization.
- Baseline and candidate datasets are validated during projection; the service currently has no projection cache.
- Synthetic performance results cover service projection and a small set of existing runtime GraphQL reads, not full browser rendering at 500 states.
- Validation findings are structural authoring signals, not instructor verification.
- Manual screen-reader and assistive-technology review remains outstanding.
- Stage 4 should define and implement draft curriculum coverage analytics with explicit, reviewable measures. Publication, canonical promotion, and rollback should remain separate operator workflows.

## Artifacts and working tree

- [Draft Graph Explorer guide](../authoring/draft-graph-explorer.md)
- [Stage 3 implementation notes](../authoring/stage-3-implementation.md)
- [Stage 3 user guide](../authoring/stage-3-user-guide.md)
- [Benchmark JSON](artifacts/authoring-stage-3/benchmark.json)
- [Baseline screenshot](../authoring/screenshots/stage-3-graph-baseline.png)
- [Candidate screenshot](../authoring/screenshots/stage-3-graph-candidate.png)
- [Comparison screenshot](../authoring/screenshots/stage-3-graph-comparison.png)

The Stage 3 Compose stack remains available at `http://127.0.0.1:5183`, with GraphQL at `http://127.0.0.1:28080/graphql`. All Stage 2 and Stage 3 work is still uncommitted. No commit, push, publication, canonical promotion, or changes to the original application volumes were made.
