# Incremental knowledge package format

The external JSON contract is `docs/authoring/schemas/incremental-package.schema.json`; examples are in `docs/authoring/examples/`. The package version is currently `1.0.0`.

Each package supplies `metadata` (stable package ID, name, author, authoring notes, provenance notes), `expected_base` (canonical content version and SHA-256 fingerprint), and optional `additions`, `updates`, `deprecations`, and `reactivations` groups.

Addition and update records use the real domain models in `backend/app/domain/models.py`. Additions are complete records. An omitted editorial status uses the domain default `DRAFT`. Unknown movement characteristics stay `null`; the package layer does not infer values. Updates are full replacement records and must keep the same ID and entity type. References may point to existing catalog records or any additions in the same package.

Omission never means deletion. Deprecation and reactivation require explicit requests with an entity type, stable ID, and reason. Identical additions are unchanged. A differing addition colliding with an existing ID must be expressed as an update. Missing update targets, cross-type ID collisions, duplicate package records, invalid references, and stale baselines are rejected. The complete proposed candidate is validated before a workspace write. An invalid package leaves both its revision and candidate unchanged.

Package application records a fingerprint, author, notes, and timestamp in workspace provenance. It never updates canonical JSON or Neo4j.
