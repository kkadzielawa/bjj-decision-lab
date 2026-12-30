# ADR 0007: Separate editorial review from runtime lifecycle

- **Status:** Accepted
- **Date:** 2026-12-22

## Context

The original model used one `content_status` value for both editorial review and runtime availability. A removed curated state could remain connected through old transition relationships, and path enrichment could silently omit the corresponding transitions. This made deprecated content visible on some query paths and allowed malformed movement paths.

## Decision

Store two independent statuses on knowledge entities and transitions:

- `editorial_status`: `DRAFT`, `REVIEWED`, or `VERIFIED`.
- `lifecycle_status`: `ACTIVE` or `DEPRECATED`.

Editorial status describes review evidence. Lifecycle status controls normal runtime visibility. A draft record may be active and explorable; review status does not activate or deactivate it.

Canonical records are owned by `CURATED`. Imports validate the complete dataset, then reconcile curated entities and curated relationships in one Neo4j write transaction. Curated records removed from the source are soft-deprecated. Curated relationship records are reconciled without deleting relationships owned by users. Reuse of an identifier owned by a non-curated record is rejected.

Availability is evaluated at read time. A transition is eligible only when it and its source, destination, technique, optional reaction, prerequisites, and owning position are active and resolvable. Ineligible edges are excluded from normal state, neighborhood, search, and path results. The integrity command reports any active curated transition that is not eligible.

Explicit `ACTIVE` values in canonical input reactivate records. Omitted lifecycle values preserve an existing manual deprecation during import; import never reactivates a manually deprecated record by default.

Every path is checked before GraphQL returns it: state/transition cardinality, requested endpoints, and exact transition continuity must all hold. An invalid candidate raises a controlled GraphQL integrity error and is logged; it is never returned partially.

## Compatibility and migration

The canonical JSON property `content_status` was renamed to `editorial_status`. The importer migrates stored legacy status properties as it processes curated records. Legacy `DEPRECATED` maps to editorial `DRAFT` and lifecycle `DEPRECATED`; the other legacy values map to editorial status with lifecycle `ACTIVE` unless a stored lifecycle value already exists.

GraphQL exposes `editorialStatus` and `lifecycleStatus`. The old `contentStatus` field remains temporarily as a deprecated alias for editorial status so existing clients can migrate without an immediate schema break.

The migration is additive and does not delete graph nodes or training records. Before deploying to a non-disposable Community Edition database, take an offline dump and verify a restore path. The first import can reconcile the canonical graph and deprecate missing curated records; review the import summary before proceeding in environments where this is not expected.

Example for the original Compose project (run from the repository root). This stops only the original API and Neo4j services, leaves the named volume intact, and writes the dump outside the repository:

```sh
mkdir -p ../bjjdl-backups
docker compose --env-file .env -p bjj-decision-lab stop api neo4j
docker compose --env-file .env -p bjj-decision-lab run --rm --no-deps \
  -v "$PWD/../bjjdl-backups:/backups" neo4j \
  neo4j-admin database dump neo4j --to-path=/backups
docker compose --env-file .env -p bjj-decision-lab start neo4j api
```

If rollback is required, stop the API/DB again, load the dump while Neo4j is offline, then start the services:

```sh
docker compose --env-file .env -p bjj-decision-lab stop api neo4j
docker compose --env-file .env -p bjj-decision-lab run --rm --no-deps \
  -v "$PWD/../bjjdl-backups:/backups" neo4j \
  neo4j-admin database load --from-path=/backups neo4j --overwrite-destination=true
docker compose --env-file .env -p bjj-decision-lab start neo4j api
```

These commands follow Neo4j's [offline dump](https://neo4j.com/docs/operations-manual/current/backup-restore/offline-backup/) and [dump restore](https://neo4j.com/docs/operations-manual/current/backup-restore/restore-dump/) instructions. They are documented but were not run against the original user database. Test a restore against a disposable copy before relying on it.

## Consequences

- Canonical reimports are idempotent and provide created, updated, unchanged, deprecated, reactivated, and relationship reconciliation counts.
- Import dry-run reports the planned changes without writing.
- User-owned records and relationships remain outside curated reconciliation.
- Normal API queries use centralized eligibility predicates.
- Historical references can continue to point to deprecated records, but normal exploration cannot traverse them.
- The integrity CLI distinguishes blocking integrity errors from warnings such as incomplete nonterminal states or disconnected components.
- The canonical seed remains draft until a qualified human review records evidence; automated checks do not certify BJJ mechanics.

## Verification

The decision is exercised by the disposable Neo4j integration suite in `backend/tests/integration/test_lifecycle_graphql.py`. It covers legacy migration, removal and explicit deprecation, explicit reactivation, dependency filtering, relationship replacement, dry-run, validation/write rollback, user-owned record preservation, malformed-path regression, GraphQL filtering, and graph integrity CLI exit status.
