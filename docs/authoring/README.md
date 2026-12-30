# Knowledge Authoring Studio — Stage 1

Stage 1 adds a draft workspace backend to the existing FastAPI, Strawberry GraphQL, and JSON curriculum application. It does not publish candidate data or write to Neo4j. Runtime knowledge remains the result of the separate existing importer workflow.

## Architecture

The canonical file at `knowledge/curriculum.json` is read to create a workspace and to check whether its baseline is still current. A workspace stores an immutable base snapshot, the candidate snapshot, the canonical version and SHA-256 fingerprint, metadata, a monotonically increasing revision, and applied-package provenance. `AuthoringService` works only with these JSON snapshots and `WorkspaceStore`; it has no Neo4j repository or driver.

In Compose, `knowledge` remains mounted read-only. Workspace JSON lives in the separate `authoring_workspaces` named volume at `/var/lib/bjjdl/workspaces`. No Stage 1 path changes active graph data.

## Machine-readable artifacts

The generator is `backend/scripts/generate_authoring_artifacts.py`. Run it from the repository root in the backend environment. It verifies the canonical dataset before writing:

- `docs/authoring/schemas/canonical-knowledge.schema.json`
- `docs/authoring/schemas/incremental-package.schema.json`
- `docs/authoring/reference-catalog.json`
- `docs/authoring/examples/valid-incremental-package.json`
- `docs/authoring/examples/invalid-incremental-package.json`

The reference catalog includes each current ID, type, name, aliases, relevant relationship fields, content version, and base fingerprint. Re-run the generator after changing canonical content or domain models.

## GraphQL surface

Authoring fields and mutations are documented in [graphql-api.md](graphql-api.md). Every authoring operation is disabled by default and checks the bearer token and trusted source address. Record payloads and incremental packages use a JSON scalar so the persisted external JSON contract remains the Pydantic model schema; entity kind, workspace, revisions, validation findings, and operation results are GraphQL typed.

## Current limits

This stage provides the backend contract and persistent operations. It does not add a visual authoring UI, automated publication, AI generated curriculum, or broad new instructional content. Final publication remains a later, explicit CLI workflow.

Suggested tag for the accepted MVP baseline: `v0.1.0`. Stage 1 is not committed or published automatically.
