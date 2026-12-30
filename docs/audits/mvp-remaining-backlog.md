# MVP Revalidation Remaining Backlog

No P0 graph lifecycle/path correctness blocker remains. `NOT FULLY VERIFIED` is driven by incomplete content, query/API gaps, unresolved moderate development advisories and unverified operational/accessibility requirements.

## P1 — Close before calling the full MVP accepted

### BJJDL-012 — Carry prior temporary browser probes into the persistent E2E suite

- **Status:** Open; current persistent suite passes, but the previous probe set was not fully retained.
- **Evidence:** The original [browser result](artifacts/browser-e2e-results.json) records two persistent tests plus six temporary probes. The current [browser result](artifacts/remediation/browser-e2e-results.json) records eight passing persistent tests, but does not independently repeat every prior probe.
- **Next work:** Add persistent browser coverage for dynamically imported knowledge appearing without frontend changes, the triangle-to-armbar chain, side-control recovery/top progression, and the repeated-state recovery/history loop. Keep destructive graph changes isolated from the user's default database.

### BJJDL-007 — Instructor review and curriculum coverage

- **Status:** Open; human review required.
- **Evidence:** The canonical seed remains DRAFT. `back-control-attacker` has no outgoing transition, and five nonterminal states have no active outgoing options. The graph integrity result lists those states.
- **Next work:** Have a qualified BJJ instructor review the current claims, reaction/technique relationships, prerequisites, terminal outcomes and safety language. Record the reviewer/provenance policy. Only then add back-control, closed-guard top, knee-shield, butterfly and open-guard branches.
- **Why automation cannot close this:** Graph tests check referential integrity and traversal semantics, not whether a grappling mechanic is technically correct.

### BJJDL-003 — Resolve or explicitly track Codegen/minimatch moderate findings

- **Status:** Partially remediated.
- **Evidence:** npm full tree is now 0 critical, 0 high and 3 moderate; production audit has 0 findings. Remaining advisories are [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) and [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4), through `@graphql-codegen/cli@8.0.0 → graphql-config@6.0.0 → minimatch@10.2.6`.
- **Next work:** Recheck the compatible `graphql-config` dependency range after an upstream fixed release. Avoid a forced major override or tool downgrade without compatibility tests. Current use is development codegen on trusted repository patterns; keep npm’s findings visible.

### BJJDL-005 — Extend query-cost and nested-read coverage

- **Status:** Partially remediated.
- **Evidence:** `states { transitions }` dropped from 26 repository reads to 2. Path p95 rose from 18.51 ms to 87.92 ms; single-state with transitions rose from 14.87 ms to 39.07 ms, still below the local 250 ms preliminary target.
- **Next work:** Instrument technique contexts, position pages and multiple nested transition projections. Add a database query timeout or explicit query work cap and retain lifecycle filtering. Keep representative p95 inside the local target as content grows.

### BJJDL-006 — Paginate/bound collection contracts

- **Status:** Partially remediated.
- **Done:** `technique(id:)`, `reaction(id:)`, technique contexts and `GraphNeighborhood.truncated` are exposed.
- **Next work:** Add explicit bounded pagination to position/state/reaction/technique/search collections. Document how clients continue after a capped result. Test limits and ordering through GraphQL.

### BJJDL-004 — Review graph density at broader viewports

- **Status:** Partially remediated.
- **Done:** Layered deterministic layout, compact labels, edge inspector, parallel-edge separation, expansion/collapse and Movement Explorer navigation.
- **Evidence:** [Desktop screenshot](artifacts/remediation/graph-explorer-desktop.png), [mobile screenshot](artifacts/remediation/graph-explorer-mobile.png), eight passing current persistent Playwright tests.
- **Next work:** Evaluate legibility of dense depth-two views at 1280×800 and laptop widths. Consider an explicit label-verbosity toggle or selected-path highlighting if real-user review shows it is needed.

## P2 — Reliability and maintenance

### BJJDL-008 — Make export stable and quiet for absent optional relations

- **Status:** Open.
- **Evidence:** Identical semantic exports can order relationship-ID arrays differently. Neo4j warns for `ILLUSTRATED_BY` and `SUPPORTED_BY` when those optional types are absent in the seed database.
- **Next work:** Sort serialized ID arrays and make optional export clauses conditional on relationship-type availability.

### BJJDL-009 — Render concise CLI validation errors

- **Status:** Open.
- **Evidence:** Existing invalid-input diagnostics can include a Python traceback. Importer validation itself rejects bad input before writes.
- **Next work:** Catch expected validation exceptions at the CLI boundary and print field/path diagnostics; keep traceback output behind debug mode.

### UI-02 — Verify keyboard and assistive-technology use

- **Status:** Not verified.
- **Evidence:** Basic labels and browser interactions exist, but no complete keyboard, focus, contrast or screen-reader audit was run.
- **Next work:** Run keyboard-only traversal and an axe-based accessibility scan; address the findings and add stable regressions for critical paths.

### OPS-01 — Run hosted CI and validate recovery

- **Status:** Not verified.
- **Evidence:** Workflow changes and local equivalents pass. GitHub Actions was not run. A backup/restore round trip was not exercised.
- **Next work:** Run the workflow on GitHub and test backup/restore on a disposable database before relying on operational recovery.

## P2 — Already closed

| Item | Result |
|---|---|
| BJJDL-001 | P0 lifecycle reconciliation and path continuity fixed; real-Neo4j regression passes. |
| BJJDL-002 | Vitest/Playwright separated; backend Neo4j/GraphQL integration suite persists and is wired into CI. |
| BJJDL-010 | Frontend Compose service mounts the backend schema read-only; in-container codegen passes. |
| BJJDL-011 | Lint/type/test scripts are present; route lazy loading split the largest JS chunk to 346.13 kB. |

## Security and public deployment

The local stack is suitable for trusted localhost use. Public deployment remains blocked by missing authentication/authorization, tenant boundaries, TLS/reverse proxy configuration, rate limiting, request-size limits, database query timeout, monitoring and verified backups. These are not solved by the dependency upgrades. Do not bind the app or Neo4j beyond loopback.

## Local MVP access

The isolated remediation Compose stack is running at `http://localhost:15173`; API is on port 18000, Neo4j HTTP on 17474 and Bolt on 17687. This stack uses its own project/volume. The original default-port API/frontend containers were already stopped and were left unchanged; the original Neo4j volume was not reset.
