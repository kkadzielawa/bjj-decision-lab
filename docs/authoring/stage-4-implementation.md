# Stage 4 implementation: Curriculum Coverage

## Service boundary

`CurriculumCoverageAnalyzer` takes a parsed `KnowledgeDataset` and a validated versioned profile. The service selects exactly one canonical, stored workspace baseline, or current workspace candidate snapshot and checks workspace revision before analysis. It does not depend on Neo4j or the Stage 3 bounded neighborhood projection. Domain eligibility is shared with the importer and graph authoring projection.

The analysis is deterministic and read-only. It builds active profile-applicable states and transitions, per-state option and reaction groups, position-perspective metrics, recovery reachability, weak/strong components, entry/goal reachability, hub samples, reuse observations, and structured findings. Validation errors remain in the integrity category. Profile metrics and editorial presence are separate results.

## Bounds and revision behavior

The default limits are 5,000 states, 30,000 eligible transitions, profile recovery depth up to 8 (4 for the supplied profile), 100,000 recovery edge visits, and 100 rows per page. State and edge selection uses stable identifier ordering. Exceeding a bound marks the report incomplete and includes a truncation reason; findings do not describe unsearched recovery paths as absent when the search was incomplete. Hub depth-four family reachability is computed for at most the ten displayed hubs.

Every workspace report carries its revision, baseline fingerprint, and staleness flag. Dashboard filters and paging operate over one checked report snapshot. The comparison resolver checks the expected revision before analyzing stored baseline and candidate at the same revision. Export JSON sorts object keys and emits deterministic arrays; markdown uses the same summary and position/finding order.

## GraphQL and UI

Coverage is exposed through typed GraphQL enums and output types for summary, position/perspective metrics, state details, reaction groups, findings, connectivity, comparison, and exports. Resolvers authorize through the existing local authoring guard and run service work off the event loop. The Coverage dashboard is a separate Studio section with dataset selection, family and perspective review, connectivity/hubs, finding filters and paging, comparison, and JSON/Markdown downloads. State and entity links use the existing editors.

## Isolation

The analyzer only reads the supplied parsed snapshot and profile JSON. The service reads canonical JSON and the workspace store. Runtime repository methods, canonical writes, workspace writes, import publication, and Neo4j operations are not involved in a coverage query. The request requires the existing authoring token guard, including the `authoringEnabled` check.

## Generated contracts

`backend/schema.graphql` and frontend operation types are generated from the typed schema and declared operations. `backend/scripts/generate_authoring_artifacts.py` refreshes canonical/package/profile JSON schemas and the reference catalog. `backend/scripts/generate_coverage_report.py` writes the actual current canonical baseline report under `docs/audits/`. `backend/scripts/benchmark_curriculum_coverage.py` creates an in-memory 500-state/3,000-transition fixture without touching canonical or workspace data.
