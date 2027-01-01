# GraphQL authoring operations

Protected workspace and candidate operations require the local bearer-token and source-address checks in [security.md](security.md). `authoringEnabled` is a safe status query and does not return credentials or workspace data. The GraphQL schema defines an `AuthoringEntityKind` enum. `AuthoringEntityInput` carries that enum and a JSON record validated against the corresponding existing domain model.

## Stage 3 draft graph

`workspaceGraphNeighborhood` projects the stored workspace baseline, saved candidate, or their comparison. The typed operation requires `workspaceId`, `expectedRevision`, and `rootStateId`; it accepts `BASELINE`, `CANDIDATE`, or `COMPARISON`, `OUTGOING`, `INCOMING`, or `BOTH`, expanded state IDs, depth and record bounds, and optional traversal filters.

The default request uses depth 2, 50 states, and 100 transitions. Maximums are depth 4, 150 states, and 300 transitions, with up to 10 expanded states and 5,000 adjacency rows examined. A stale revision returns `REVISION_CONFLICT`; out-of-range limits or filters return `INVALID_REQUEST`. The response includes the exact workspace revision, baseline version and fingerprint, truncation metadata, typed state and transition projections, explicit historical/unavailable markers, and structured validation findings.

The query is protected by the same local authoring token and network policy as other authoring operations. It reads JSON workspace snapshots and never writes draft entities to Neo4j.

## Stage 4 curriculum coverage

Coverage accepts `CANONICAL`, `WORKSPACE_BASELINE`, or `WORKSPACE_CANDIDATE` snapshots and a versioned `profileId`. Workspace modes require `workspaceId` and `expectedRevision`; the service checks the current workspace revision before analyzing. Analysis uses the full dataset snapshot, not the bounded Draft Graph projection. `CoverageFindingPriority`, `CoverageFindingCategory`, and `CoverageExportFormat` are typed enums.

- `curriculumCoverageProfiles` — list validated profile metadata and exact family mappings.
- `curriculumCoverageSummary(datasetMode, profileId, workspaceId, expectedRevision)` — report counts and analysis bounds.
- `curriculumPositionCoverage(...)` — position-family and perspective metrics.
- `curriculumCoverageDashboard(...)` — combined summary, family matrix, connectivity and hubs, and filtered/paged findings.
- `workspaceStateCoverage(...)` and `workspaceCoverageFindings(...)` — filtered/paged detailed results.
- `workspaceCoverageState(stateId, ...)` — detailed contextual state and reaction response groups.
- `workspaceConnectivityAnalysis(...)` — components, reachability, dead ends, and degree rows.
- `workspaceCoverageComparison(workspaceId, expectedRevision, profileId)` — deterministic baseline-to-candidate deltas and finding signatures.
- `curriculumCoverageExport(exportFormat, datasetMode, profileId, workspaceId, expectedRevision)` — deterministic `JSON` or `MARKDOWN` string.

Dashboard pagination is capped at 100 rows. Full analysis is bounded to 5,000 states, 30,000 eligible transitions, and 100,000 recovery edge visits; the report marks a result partial and provides truncation reasons when a bound is reached. These queries are protected by the existing authoring token and trusted-network policy and only read canonical/workspace JSON snapshots and profile JSON.

## Queries

- `authoringEnabled` — report whether local authoring is enabled.
- `authoringWorkspaces(limit, offset)` — list up to 100 workspaces.
- `authoringWorkspace(workspaceId)` — retrieve metadata, revision, candidate, package provenance, and whether its canonical baseline is current.
- `authoringEntity(workspaceId, entityType, entityId)` — retrieve a candidate record.
- `searchAuthoringEntities(workspaceId, query, entityType, limit, offset)` — bounded candidate search retained for compatibility.
- `authoringEntityPage(workspaceId, query, entityType, category, editorialStatus, lifecycleStatus, limit, offset)` — server-filtered, stable entity page with a total count.
- `validateAuthoringWorkspace(workspaceId)` — structured validation findings.
- `authoringChangeSet(workspaceId)` — deterministic baseline comparison.
- `inspectAuthoringDependencies(workspaceId, entityType, entityId)` — records referring to the entity.
- `exportAuthoringCandidate(workspaceId)` — deterministic JSON string, only when structurally valid.

## Mutations

- `createAuthoringWorkspace(name, description)`
- `updateAuthoringWorkspace(workspaceId, expectedRevision, name, description)`
- `discardAuthoringWorkspace(workspaceId, expectedRevision)`
- `createAuthoringEntity(workspaceId, expectedRevision, entity)`
- `updateAuthoringEntity(workspaceId, expectedRevision, entityType, entityId, record)`
- `deprecateAuthoringEntity(...)` / `reactivateAuthoringEntity(...)`
- `previewKnowledgePackage(workspaceId, package)` — read-only preview with proposed changes, findings, and the workspace revision used for preview.
- `applyKnowledgePackage(workspaceId, expectedRevision, package)`

All state-changing mutations require the caller's current revision. Entity IDs are immutable after creation. Lifecycle changes use explicit deprecate/reactivate mutations; the UI first displays the dependency report and requires confirmation. Package application is guarded by the expected revision and package preview validity. Access errors use GraphQL extensions codes such as `AUTHORING_DISABLED`, `UNAUTHENTICATED`, and `FORBIDDEN`. Revision conflicts and validation failures return machine-readable codes and messages. Package preview does not mutate a workspace.
