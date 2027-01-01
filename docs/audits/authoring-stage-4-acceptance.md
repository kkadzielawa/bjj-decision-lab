# Stage 4 Curriculum Coverage acceptance

**Run date:** 2027-01-01  
**Result:** Passed

## Canonical baseline

The generated [controlled no-gi baseline report](controlled-no-gi-coverage-baseline.json) analyzes canonical content version `2026.12.22`, fingerprint `sha256:fdf7c7eaa40db34e2e482637828cf738c95b680221fa5b12955079dbb573b72e`. Analysis completed within the configured limits.

| Measure | Result |
| --- | ---: |
| Profile families | 9 present / 18 expected |
| Active profile-applicable states | 28 |
| Eligible transitions | 51 |
| Structural integrity errors | 0 |
| Findings | 290 total, 27 high, 1 medium, 262 low |
| Recovery sources | 8, with 1 lacking a profile-approved route within depth 4 |
| Connectivity | 1 weak component, 21 strong components, 2 nonterminal dead ends |

Nine declared families have no exact active position mapping: knee shield, butterfly, half butterfly, headquarters passing, knee cut passing, body lock passing, north-south, technical mount, and basic leg entanglement defense. The profile reports those as missing without creating or guessing identifiers. The full per-perspective measurements and findings are in the JSON and [Markdown report](controlled-no-gi-coverage-baseline.md).

## Verification

| Check | Result |
| --- | --- |
| Backend pytest suite | 48 passed, 9 skipped; skips require an explicitly disposable Neo4j integration-test configuration |
| Ruff on changed backend modules | Passed |
| Frontend TypeScript check | Passed |
| Frontend ESLint | Passed |
| Frontend unit and component tests | 30 passed across 9 files |
| Frontend production build | Passed; 366 modules transformed |
| Authoring browser acceptance | 10 passed, including the Stage 4 dashboard and existing Stage 3 graph workflows |
| Desktop and mobile axe checks | Passed in the Stage 4 browser test |
| Synthetic coverage benchmark | 500 states / 3,000 transitions; complete analysis in 4.4 seconds with `tracemalloc` enabled; 25,657,278 peak traced bytes |
| Runtime isolation | Coverage GraphQL test observed zero runtime repository calls; authoring E2E verified draft changes leave runtime transitions unchanged |

The synthetic measurement is a local benchmark, not a production service-level guarantee. The tracer contributes runtime and memory overhead.

## Browser artifacts and local stack

- [Desktop Coverage dashboard screenshot](../authoring/screenshots/stage-4-coverage-desktop.png)
- [Mobile Coverage dashboard screenshot](../authoring/screenshots/stage-4-coverage-mobile.png)
- The isolated Docker app is running at [http://localhost:5185](http://localhost:5185); GraphQL is at `http://localhost:28081/graphql`.
- The local Studio token is `bjjdl-stage4-local-acceptance-token-2027`.

The Stage 4 Compose project uses its own ports and volumes. Its normal startup imported the canonical dataset into the newly created `bjjdl-stage4-local` Neo4j volume. Coverage operations themselves read JSON snapshots and profile JSON and made no Neo4j calls. The existing Stage 2, Stage 3, and other local containers were left running.

## Scope result

No canonical curriculum file was modified. No candidate was published or applied. The dashboard, comparison, and report export operate on the selected canonical or workspace snapshot and return findings for review. Automated coverage metrics check recorded structure and profile-declared expectations; they do not establish instructional quality, instructor verification, or safety.
