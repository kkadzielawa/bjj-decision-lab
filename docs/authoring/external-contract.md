# External authoring contract

Use the two generated JSON Schemas as the field-level source of truth. Identifiers match `^[a-z0-9]+(?:-[a-z0-9]+)*$` and are globally unique across entity types. IDs are immutable after creation. Entity category sets and perspective/editorial/lifecycle enum values come from the existing domain models and appear in the canonical schema.

All relation fields are identifiers of the target entity type. A package can refer to records already in the reference catalog or records it adds in the same package. The full candidate is validated after package composition, so cross-package references can resolve regardless of record ordering. Cycles and parallel transitions are supported; they are not rejected as structural problems.

The reference catalog is a snapshot, not a reservation of IDs. Its `base_fingerprint` and `content_version` must match the workspace baseline used by an import. Re-generate it after canonical curriculum changes. Authoring tools should emit full records for additions and updates, preserve explicit nulls for unknown characteristics, and provide source/provenance notes for instructional claims.

Structural errors block candidate writes and export. DRAFT content, active nonterminal states with no outgoing transitions, and similar editorial/curriculum conditions are warnings and remain review tasks.
