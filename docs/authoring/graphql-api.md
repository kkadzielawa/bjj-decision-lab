# GraphQL authoring operations

All authoring operations require the local bearer-token and source-address checks in [security.md](security.md). The GraphQL schema defines an `AuthoringEntityKind` enum. `AuthoringEntityInput` carries that enum and a JSON record validated against the corresponding existing domain model.

## Queries

- `authoringWorkspaces(limit, offset)` — list up to 100 workspaces.
- `authoringWorkspace(workspaceId)` — retrieve metadata, revision, candidate and package provenance.
- `authoringEntity(workspaceId, entityType, entityId)` — retrieve a candidate record.
- `searchAuthoringEntities(workspaceId, query, entityType, limit, offset)` — bounded candidate search.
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
- `previewKnowledgePackage(workspaceId, package)`
- `applyKnowledgePackage(workspaceId, expectedRevision, package)`

Mutations that change workspace state require the caller's current revision. Access errors use GraphQL extensions codes such as `AUTHORING_DISABLED`, `UNAUTHENTICATED`, and `FORBIDDEN`. Revision conflicts and validation failures return machine-readable codes and messages. Package preview does not mutate a workspace.
