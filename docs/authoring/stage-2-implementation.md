# Stage 2 implementation notes

## Product surface

Stage 2 adds the routed Authoring Studio to the existing React, Apollo and GraphQL application. It provides local authorization, workspace lifecycle actions, baseline and revision status, searchable server-paged lists for all nine curated entity types, record editing, dependency inspection, structured validation, changeset comparison, incremental package handling, and candidate downloads.

Transitions have a purpose-built editor with searchable source state, opponent reaction, technique and conditional destination controls, optional prerequisite/concept/media/source references, an explicit practitioner-initiated path, schema-backed ratings, and a readable conditional outcome summary. Reference choices are loaded from the selected workspace through GraphQL.

## Implementation boundaries

- The API remains authoritative for entity schema and candidate validation.
- Auth tokens stay in browser memory and are cleared after authorization failures. Only the selected workspace ID is persisted locally.
- Entity results are paged and filtered by the API; the Studio does not download the full curriculum for client-side pagination.
- Mutations carry workspace revisions. Conflicts retain the form draft and require an explicit reload or retry action.
- Package preview is read-only. Applying a valid preview requires explicit confirmation and the expected revision. Full canonical replacement remains deferred.
- The workspace service uses JSON snapshots and does not write to Neo4j. Candidate export downloads canonical-shaped JSON and does not publish it.

## Backend API additions

The Stage 2 schema adds `authoringEnabled`, `AuthoringEntityPage`, filtered `authoringEntityPage`, workspace `baseIsCurrent`, and richer changeset data for field before/after values, relationship labels, and named affected dependencies. Existing bounded search remains available. SDL and generated Apollo operations are versioned in the repository.

## Frontend files

- `frontend/src/features/authoring/AuthoringStudio.tsx` — Studio sections and workflows.
- `frontend/src/features/authoring/operations.ts` — typed generated query and mutation documents.
- `frontend/src/features/authoring/types.ts` — UI domain helpers and typed records.
- `frontend/src/features/authoring/session.ts` — ephemeral credential state.
- `frontend/e2e-authoring/studio.spec.ts` — persistent browser acceptance scenarios.
- `frontend/playwright.authoring.config.ts` — dedicated isolated acceptance configuration.

## Local access configuration

Use the API's existing local authoring enablement, bearer-token, and trusted-network settings. Do not put the token in a Vite build variable: enter it in the Studio connection form. For a Compose setup, keep the canonical knowledge mount read-only and the workspace storage volume separate from the Neo4j data volume.

See [Stage 2 user guide](stage-2-user-guide.md), [security](security.md), and the [acceptance report](../audits/authoring-stage-2-acceptance.md) for operation details and verification results.
