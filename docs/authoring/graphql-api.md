# GraphQL authoring operations

Protected workspace and candidate operations require the local bearer-token and source-address checks in [security.md](security.md). `authoringEnabled` is a safe status query and does not return credentials or workspace data. The GraphQL schema defines an `AuthoringEntityKind` enum. `AuthoringEntityInput` carries that enum and a JSON record validated against the corresponding existing domain model.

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
