# BJJ Decision Lab Final MVP Remaining Backlog

The trusted-local MVP is **ACCEPTED**. No requirement remains FAIL or NOT VERIFIED. This backlog retains the six PARTIAL requirements and the single explicitly deferred public deployment requirement; it does not reopen the resolved P0 graph lifecycle defect or MOV-03 back-control gap.

## Partial requirements

| ID | Current status | Remaining issue | Why local MVP still passes | Next completion evidence |
|---|---|---|---|---|
| ARCH-05 | PARTIAL | GraphQL resolvers still map repository rows directly; dedicated application query services are absent. | Current modular boundaries and backend contracts work; this is a maintainability boundary gap, not a broken local use case. | Add services only as needed for a concrete evolving use case; keep resolver and repository tests passing. |
| API-01 | PARTIAL | Root collections have no cursor/page arguments. | Current seed and bounded search/neighborhood/path operations serve the local MVP scenarios. | Introduce stable bounded pagination when collection size or client needs require it; test limits/order in GraphQL. |
| API-03 | PARTIAL | Beyond the state-transition DataLoader and path bounds, broader nested batching, database timeouts and query-cost budgets are not verified. | 26-to-2 read reduction is preserved and all representative local p95 values meet the preliminary target. | Measure technique/position nested projections and add explicit DB timeout/query work limits before larger/shared use. |
| CONTENT-02 | PARTIAL | Coverage remains narrower than the original target curriculum. Butterfly, knee-shield, seated/open guard depth, standing systems, turtle and several submissions are incomplete. | Core connected guard, half-guard, mount, back-control and defensive systems meet the local seed acceptance gate. | Expand canonical JSON in small reviewed increments; use meaningful states/prerequisites; keep unreviewed additions DRAFT. |
| UI-02 | PARTIAL | Automated axe and keyboard checks pass, but no manual screen-reader or complete WCAG review was performed. | Labels, visible focus, alerts and zero automated violations establish a basic local accessibility floor. | Conduct manual assistive-technology review and evaluate any findings against the intended audience. |
| SEC-02 | PARTIAL | Local app has no authentication, rate limiting, request-size cap or DB query timeout. | Services bind to loopback and the application is restricted to trusted local use. | Before any shared or public exposure, add authorization, request/resource controls, deployment hardening and security review. |

## Deferred requirement

| ID | Status | Reason | Reopen when |
|---|---|---|---|
| DEPLOY-01 | DEFERRED | Public multi-user deployment is outside the original trusted-local MVP scope. Current authentication, tenancy, operations and security controls are insufficient. | A public or multi-user release is explicitly planned and its threat model, authorization model, operations and backup/recovery controls are defined. |

## Closed in final acceptance

- DB-02: active graph now has one component and all 28 active states are reachable; incomplete sinks remain warnings.
- MOV-03: back-control attacker and defender options are now represented and persistently browser-tested as DRAFT content.
- GRAPH-02: expansion/collapse, selected state/transition detail, shared nodes and distinct parallel edges are verified.
- UI-01: the four core routes pass viewport/overflow checks at all three target sizes.
- QA-04: all 18 specified acceptance scenarios map to persistent browser coverage; 20 core tests and the isolated fixture test pass.
- SEC-01: no critical/high npm findings, no production npm findings and no Python findings. Two moderate minimatch advisories remain in the development-only Codegen dependency chain and are documented in the final audit.
- UI-02 moved from NOT VERIFIED to PARTIAL after 12 zero-violation axe scans and keyboard/focus checks. Manual review is still needed for a full accessibility conclusion.

## Engineering baseline and Knowledge Authoring Studio

The validated canonical JSON → import → Neo4j → GraphQL → frontend loop is ready to support the next phase. A Knowledge Authoring Studio can proceed as a subsequent product phase, with instructor review and DRAFT status retained for unverified curriculum. The Studio itself is not part of the delivered MVP and was not implemented here.
