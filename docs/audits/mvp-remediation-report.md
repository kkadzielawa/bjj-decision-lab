# BJJ Decision Lab MVP Remediation Report

**Date:** 2026-12-22  
**Baseline commit:** `07f9ce595304d251a76c9fcfc7d2e97ae8e55428`  
**Verdict:** **NOT FULLY VERIFIED**

The lifecycle/path correctness blocker is fixed and protected by disposable Neo4j integration tests. The local remediation stack is running at `http://localhost:15173`. The original MVP audit and its artifacts remain unchanged.

The verdict stays NOT FULLY VERIFIED because the back-control attacker still has no seeded actions, the persistent E2E suite does not repeat every prior temporary browser probe, a full accessibility audit and remote GitHub Actions run were not performed, and the original `bjj-decision-lab` API/frontend containers were already stopped when this phase began. The original Neo4j volume was left untouched; the isolated `bjjdl-remed` stack is the validated app users can inspect.

## Baseline and preservation

The baseline commit was `07f9ce595304d251a76c9fcfc7d2e97ae8e55428`. The working tree already contained in-progress remediation changes when this validation phase began. No unrelated changes or original audit files were removed.

All destructive lifecycle fixtures ran against the separate `bjjdl-remed` Neo4j project. Its canonical data was restored after each test. The original project’s Neo4j container and volume were not reset or removed. At inspection time its Neo4j container was healthy, while its API and frontend containers were stopped; the new stack runs on alternate loopback ports.

## P0 finding and fix

The original audit reproduced a path from `turtle-defender` to a removed `front-headlock-attacker` with two states and no transition records. The root cause was split lifecycle handling: deprecation did not reconcile all importer-owned edges for IDs absent from the new input, traversal could still see stale relationships, and response enrichment filtered transitions after traversal without rejecting the whole path.

The importer now owns and reconciles curated records and their relationships transactionally. Removed curated content is soft-deprecated. Shared repository eligibility rules require the transition and all required endpoints/dependencies, including the owning position, to be active. Path results are checked for cardinality, requested endpoints and exact continuity; invalid paths raise a logged GraphQL integrity error instead of being partially returned.

The persistent regression imports a dataset without the affected state, then verifies that singular lookup returns `null` and pathfinding returns no path. The separate path oracle test compares production results against independent DFS for parallel transitions, an alternate route, a cycle, a self-loop, a disconnected state, depth and result limits, deterministic ordering and inversion constraints. Evidence: [P0 regression](artifacts/remediation/p0-regression.json) and [backend validation](artifacts/remediation/backend-validation.txt).

## Lifecycle model and migration

Editorial review and runtime availability are separate:

- `editorial_status`: `DRAFT`, `REVIEWED` or `VERIFIED`.
- `lifecycle_status`: `ACTIVE` or `DEPRECATED`.

Curated records carry `owner: CURATED`. Canonical import validates before writing, uses a transaction, preserves user-owned relationships, reports changes, and supports dry run. An explicit `ACTIVE` reactivates an item; omitted lifecycle status preserves a manual deprecation. GraphQL exposes both new fields and retains `contentStatus` as a deprecated editorial-status alias.

The stored migration occurs on the next canonical import. Legacy `DEPRECATED` becomes editorial `DRAFT` plus lifecycle `DEPRECATED`; other legacy statuses map to editorial status while existing lifecycle values are preserved. No nodes or historical records are deleted. The rationale and non-disposable deployment precautions are in [ADR 0007](../adr/0007-content-lifecycle-and-curated-imports.md).

## Implementation summary

- **Importer and graph:** atomic curated reconciliation, soft deprecation, dependency eligibility, lifecycle filtering across queries, active-only path traversal and bounded expansion work.
- **GraphQL:** added `technique(id:)`, `reaction(id:)`, `Technique.contexts`, transition recognition cues, neighborhood truncation, editorial/lifecycle fields, and request-scoped batching for nested state transitions.
- **Graph integrity:** `python -m app.cli check --json` reports counts, references, cardinality, lifecycle, eligible edges, terminal outgoing edges, incomplete sinks, reachability and components; exits nonzero on errors.
- **Frontend tests:** Vitest only discovers unit/component cases; Playwright has its own suite. Commands exist for tests, lint, types, build and codegen.
- **Graph Explorer:** deterministic layered positions, distinct transition IDs for parallel edges, compact labels, bounded branch expansion/collapse, edge inspector, technique/state links and a route into Movement Explorer. Route chunks now split and the production build no longer warns about a chunk over 500 kB.
- **Local workflow:** frontend container mounts the backend GraphQL schema read-only, so codegen passes inside the supported Compose service.
- **CI:** Python setup now requests `3.12` instead of an unavailable exact `3.12.8` on the reported Ubuntu 26.04 runner. The workflow runs backend, graph, frontend, audit and browser checks. It has not been run on GitHub.

## Validation results

Backend validation ran Ruff check/format, mypy and the real-Neo4j/GraphQL suite: **16 passed**. The only warning is Starlette’s test-only deprecation notice for using `httpx` with `TestClient`.

Frontend results: lint and typecheck passed; unit **1 passed**; component **1 passed**; default `npm test` **2 passed**; production build passed; codegen passed in both the full checkout and frontend container. The current persistent browser suite has **8 passed**. The earlier audit's eight-test result included six temporary probes, and not all of those scenarios were ported into the persistent suite; see QA-04 in the [revalidation matrix](mvp-revalidation-matrix.md) and BJJDL-012 in the [remaining backlog](mvp-remaining-backlog.md). The Graph Explorer desktop and mobile screenshots are saved at [desktop](artifacts/remediation/graph-explorer-desktop.png) and [mobile](artifacts/remediation/graph-explorer-mobile.png).

Dependency scan results:

| Scope | Baseline | Revalidated |
|---|---:|---:|
| npm full graph | 3 critical, 29 high, 5 moderate | 0 critical, 0 high, 3 moderate |
| npm production graph | 3 high | 0 findings |
| pip-audit | 16 advisories in Starlette/pytest | 0 across 40 locked packages |

The remaining npm items are moderate and development-only in GraphQL Codegen/graphql-config/minimatch. npm suggests a major downgrade to Codegen CLI 5.0.2; this phase kept the working CLI 8 toolchain and documents the remaining risk rather than forcing that change. React Router moved to the audited fixed 7.18.8 release. See [dependency evidence](artifacts/remediation/dependency-audit-comparison.json).

The real Neo4j graph integrity command reports **123 nodes, 226 relationships, 10 positions, 26 states, 17 reactions, 18 techniques, 40 transitions, zero integrity errors**. It reports five intentionally incomplete nonterminal states and three weak components as warnings. See [integrity JSON](artifacts/remediation/graph-integrity.json).

Nested `states { transitions }` repository reads dropped from **26 to 2**, a 92.3% reduction, verified by a read-count regression. Current benchmark samples are 30 warmed requests per operation with zero GraphQL errors. Depth-three neighborhood p95 improved from 233.36 ms to 109.35 ms; path p95 increased from 18.51 ms to 87.92 ms and state-with-transitions from 14.87 ms to 39.07 ms. All final p95 values remain below 250 ms on this seed-sized local stack. The 500-state synthetic benchmark was not run. See [query counts](artifacts/remediation/query-count-comparison.json) and [performance comparison](artifacts/remediation/performance-comparison.json).

## Local and public readiness

The isolated API, Neo4j and frontend are running in Compose project `bjjdl-remed`. The frontend responds on `http://localhost:15173`; API is mapped to `http://localhost:18000`; Neo4j HTTP and Bolt use `17474` and `17687`. The app can support controlled local development and reviewed curriculum additions.

It is not suitable for public deployment. It has no authentication/authorization, tenant boundaries, rate limiting, request-size cap, DB query timeout, deployment proxy/TLS policy or tested production backup/restore process. Do not expose it beyond loopback. The dataset also needs instructor review before it is presented as verified instruction.

## Remaining work

1. Have a qualified BJJ instructor review draft semantics, transitions, prerequisites and provenance. Add back-control actions only after review.
2. Add pagination to unbounded GraphQL collection roots and measure query cost for other nested pages; consider DB query timeout/cost controls.
3. Revisit the remaining moderate dev-tool minimatch findings when a compatible Codegen/graphql-config release is available.
4. Review graph density and keyboard/screen-reader behavior at desktop, laptop and mobile sizes.
5. Make export output byte-stable and avoid Neo4j warnings for optional relationship types not yet present.
6. Run GitHub Actions and validate backup/restore before relying on release or recovery workflows.

Detailed statuses and backlog: [revalidation audit](mvp-revalidation-audit.md), [requirements matrix](mvp-revalidation-matrix.md) and [remaining backlog](mvp-remaining-backlog.md).
