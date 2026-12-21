# ADR 0004: Version-controlled canonical knowledge

Status: Accepted

Curated content is versioned JSON validated by Pydantic and imported idempotently. Neo4j is the queryable runtime copy. Stable IDs, schema/content versions, status, source references and explicit deprecation keep imports reproducible.
