import json
from pathlib import Path
from typing import Any

from neo4j import AsyncDriver

from app.domain.models import KnowledgeDataset


LABELS = {
    "positions": "Position",
    "states": "State",
    "reactions": "Reaction",
    "techniques": "Technique",
    "prerequisites": "Prerequisite",
    "concepts": "Concept",
    "media": "Media",
    "sources": "Source",
}
ALL_LABELS = (*LABELS.values(), "Transition")
RELATIONSHIP_TYPES = (
    ("Position", "HAS_STATE", "State"),
    ("State", "HAS_TRANSITION", "Transition"),
    ("Transition", "USES", "Technique"),
    ("Transition", "LEADS_TO", "State"),
    ("Transition", "TRIGGERED_BY", "Reaction"),
    ("Transition", "REQUIRES", "Prerequisite"),
    ("Transition", "RELATED_CONCEPT", "Concept"),
    ("Technique", "RELATED_CONCEPT", "Concept"),
    ("State", "ILLUSTRATED_BY", "Media"),
    ("Technique", "ILLUSTRATED_BY", "Media"),
    ("Transition", "ILLUSTRATED_BY", "Media"),
    ("Transition", "SUPPORTED_BY", "Source"),
    ("Technique", "SUPPORTED_BY", "Source"),
)


def load_dataset(path: Path) -> KnowledgeDataset:
    raw = json.loads(path.read_text(encoding="utf-8"))
    dataset = KnowledgeDataset.model_validate(raw)
    dataset.validate_references()
    return dataset


def report(dataset: KnowledgeDataset) -> dict[str, Any]:
    positions = {item.id: item for item in dataset.positions}
    states = {item.id: item for item in dataset.states}
    outgoing = {state.id: 0 for state in dataset.states}
    incoming = {state.id: 0 for state in dataset.states}
    for transition in dataset.transitions:
        if transition.lifecycle_status == "DEPRECATED":
            continue
        outgoing[transition.source_state_id] += 1
        incoming[transition.destination_state_id] += 1
    warnings = [
        f"state {sid} has no documented outgoing transitions"
        for sid, count in outgoing.items()
        if not count
        and not states[sid].terminal
        and states[sid].lifecycle_status == "ACTIVE"
        and positions[states[sid].position_id].lifecycle_status == "ACTIVE"
    ]
    warnings += [
        f"state {sid} has no incoming transitions"
        for sid, count in incoming.items()
        if not count and states[sid].lifecycle_status == "ACTIVE"
    ]
    roots = {sid for sid, count in incoming.items() if count == 0}
    reached = set(roots)
    frontier = list(roots)
    while frontier:
        current = frontier.pop()
        for transition in dataset.transitions:
            if (
                transition.lifecycle_status == "ACTIVE"
                and transition.source_state_id == current
                and transition.destination_state_id not in reached
            ):
                reached.add(transition.destination_state_id)
                frontier.append(transition.destination_state_id)
    unreachable = sorted(set(outgoing) - reached)
    if unreachable:
        warnings.append(
            f"{len(unreachable)} states are unreachable from zero-incoming roots (including any isolated cycles)"
        )
    missing_illustrations = sum(not state.media_ids for state in dataset.states)
    if missing_illustrations:
        warnings.append(f"{missing_illustrations} states have no illustrations")
    missing_sources = sum(
        not transition.source_ids
        for transition in dataset.transitions
        if transition.lifecycle_status == "ACTIVE"
    )
    if missing_sources:
        warnings.append(f"{missing_sources} active transitions have no source references")
    semantics: dict[tuple[str, str | None, str, str], int] = {}
    for transition in dataset.transitions:
        if transition.lifecycle_status != "ACTIVE":
            continue
        key = (
            transition.source_state_id,
            transition.reaction_id,
            transition.technique_id,
            transition.destination_state_id,
        )
        semantics[key] = semantics.get(key, 0) + 1
    duplicates = sum(count - 1 for count in semantics.values() if count > 1)
    if duplicates:
        warnings.append(f"{duplicates} duplicate semantic active transitions")
    return {
        "schema_version": dataset.schema_version,
        "content_version": dataset.content_version,
        "counts": {
            "positions": len(dataset.positions),
            "states": len(dataset.states),
            "reactions": len(dataset.reactions),
            "techniques": len(dataset.techniques),
            "prerequisites": len(dataset.prerequisites),
            "concepts": len(dataset.concepts),
            "media": len(dataset.media),
            "sources": len(dataset.sources),
            "transitions": len(dataset.transitions),
        },
        "warnings": sorted(warnings),
    }


async def ensure_constraints(driver: AsyncDriver) -> None:
    queries = [
        f"CREATE CONSTRAINT {label.lower()}_id_unique IF NOT EXISTS FOR (n:{label}) REQUIRE n.id IS UNIQUE"
        for label in ALL_LABELS
    ]
    queries += [
        "CREATE INDEX state_name_idx IF NOT EXISTS FOR (n:State) ON (n.name)",
        "CREATE INDEX technique_name_idx IF NOT EXISTS FOR (n:Technique) ON (n.name)",
        "CREATE INDEX reaction_name_idx IF NOT EXISTS FOR (n:Reaction) ON (n.name)",
    ]
    async with driver.session() as session:
        for query in queries:
            result = await session.run(query)
            await result.consume()


def _node_row(item: Any) -> dict[str, Any]:
    properties = item.model_dump(mode="json")
    lifecycle_explicit = "lifecycle_status" in item.model_fields_set
    if not lifecycle_explicit:
        properties.pop("lifecycle_status", None)
    properties["owner"] = "CURATED"
    properties["curated"] = True
    return {
        "id": item.id,
        "properties": properties,
        "lifecycle_explicit": lifecycle_explicit,
    }


def _entity_rows(dataset: KnowledgeDataset) -> dict[str, list[dict[str, Any]]]:
    rows = {
        LABELS[group]: [_node_row(item) for item in getattr(dataset, group)] for group in LABELS
    }
    rows["Transition"] = [_node_row(item) for item in dataset.transitions]
    return rows


async def _existing_nodes(tx: Any, label: str) -> dict[str, dict[str, Any]]:
    result = await tx.run(
        f"MATCH (n:{label}) WHERE n.owner='CURATED' OR n.curated=true "
        "RETURN n.id AS id, properties(n) AS properties"
    )
    return {record["id"]: record["properties"] async for record in result}


def _row_change_counts(
    rows: dict[str, list[dict[str, Any]]], existing_by_label: dict[str, dict[str, dict[str, Any]]]
) -> tuple[dict[str, int], int]:
    counts = {
        "created": 0,
        "updated": 0,
        "unchanged": 0,
        "reactivated": 0,
        "explicitly_deprecated": 0,
    }
    would_deprecate = 0
    for label, label_rows in rows.items():
        existing = existing_by_label[label]
        current_ids = {row["id"] for row in label_rows}
        for row in label_rows:
            previous = existing.get(row["id"])
            if previous is None:
                counts["created"] += 1
                continue
            properties = row["properties"]
            lifecycle_explicit = row["lifecycle_explicit"]
            changed = any(previous.get(key) != value for key, value in properties.items())
            if not lifecycle_explicit and previous.get("lifecycle_status") == "DEPRECATED":
                changed = changed or False
            if changed:
                counts["updated"] += 1
            else:
                counts["unchanged"] += 1
            if (
                lifecycle_explicit
                and properties.get("lifecycle_status") == "ACTIVE"
                and previous.get("lifecycle_status") == "DEPRECATED"
            ):
                counts["reactivated"] += 1
            if (
                lifecycle_explicit
                and properties.get("lifecycle_status") == "DEPRECATED"
                and previous.get("lifecycle_status") != "DEPRECATED"
            ):
                counts["explicitly_deprecated"] += 1
        would_deprecate += sum(
            1
            for entity_id, properties in existing.items()
            if entity_id not in current_ids and properties.get("lifecycle_status") != "DEPRECATED"
        )
    return counts, would_deprecate


async def _migrate_legacy_properties(tx: Any) -> None:
    for label in ALL_LABELS:
        result = await tx.run(
            f"""
            MATCH (n:{label})
            WHERE n.curated=true OR n.owner='CURATED'
            SET n.curated=true,
                n.owner='CURATED',
                n.editorial_status=coalesce(
                    n.editorial_status,
                    CASE WHEN n.content_status='DEPRECATED' THEN 'DRAFT'
                         ELSE coalesce(n.content_status, 'DRAFT') END
                ),
                n.lifecycle_status=coalesce(
                    n.lifecycle_status,
                    CASE WHEN n.content_status='DEPRECATED' THEN 'DEPRECATED' ELSE 'ACTIVE' END
                )
            REMOVE n.content_status
            """
        )
        await result.consume()
    for source, rel_type, target in RELATIONSHIP_TYPES:
        result = await tx.run(
            f"""
            MATCH (source:{source})-[relationship:{rel_type}]->(target:{target})
            WHERE relationship.owner IS NULL
              AND (source.owner='CURATED' OR source.curated=true)
              AND (target.owner='CURATED' OR target.curated=true)
            SET relationship.owner='CURATED'
            """
        )
        await result.consume()


async def _upsert_nodes(tx: Any, entity_rows: dict[str, list[dict[str, Any]]]) -> None:
    for label, rows in entity_rows.items():
        if not rows:
            continue
        result = await tx.run(
            f"""
            UNWIND $rows AS row
            MERGE (node:{label} {{id:row.id}})
            SET node += row.properties
            SET node.owner='CURATED', node.curated=true,
                node.lifecycle_status=coalesce(row.properties.lifecycle_status,
                                               node.lifecycle_status, 'ACTIVE')
            """,
            rows=rows,
        )
        await result.consume()


async def _assert_no_user_id_collisions(
    tx: Any, entity_rows: dict[str, list[dict[str, Any]]]
) -> None:
    for label, rows in entity_rows.items():
        if not rows:
            continue
        result = await tx.run(
            f"""
            UNWIND $ids AS id
            MATCH (node:{label} {{id:id}})
            WHERE coalesce(node.owner, 'USER') <> 'CURATED'
              AND coalesce(node.curated, false) <> true
            RETURN collect(node.id) AS ids
            """,
            ids=[row["id"] for row in rows],
        )
        record = await result.single()
        collisions = record["ids"] if record else []
        if collisions:
            raise ValueError(
                f"canonical {label} identifiers conflict with user-owned records: "
                + ", ".join(sorted(collisions))
            )


async def _deprecate_removed(tx: Any, entity_rows: dict[str, list[dict[str, Any]]]) -> int:
    total = 0
    for label, rows in entity_rows.items():
        ids = [row["id"] for row in rows]
        result = await tx.run(
            f"""
            MATCH (node:{label})
            WHERE node.owner='CURATED'
              AND NOT node.id IN $ids
              AND coalesce(node.lifecycle_status, 'ACTIVE') <> 'DEPRECATED'
            SET node.lifecycle_status='DEPRECATED'
            RETURN count(node) AS count
            """,
            ids=ids,
        )
        record = await result.single()
        total += int(record["count"]) if record else 0
    return total


def _relationship_batches(
    dataset: KnowledgeDataset, active_transition_ids: set[str]
) -> list[tuple[str, str, str, list[dict[str, str]]]]:
    transitions = [t for t in dataset.transitions if t.id in active_transition_ids]
    batches = [
        (
            "Position",
            "HAS_STATE",
            "State",
            [{"a": state.position_id, "b": state.id} for state in dataset.states],
        ),
        (
            "State",
            "HAS_TRANSITION",
            "Transition",
            [{"a": item.source_state_id, "b": item.id} for item in transitions],
        ),
        (
            "Transition",
            "USES",
            "Technique",
            [{"a": item.id, "b": item.technique_id} for item in transitions],
        ),
        (
            "Transition",
            "LEADS_TO",
            "State",
            [{"a": item.id, "b": item.destination_state_id} for item in transitions],
        ),
        (
            "Transition",
            "TRIGGERED_BY",
            "Reaction",
            [{"a": item.id, "b": item.reaction_id} for item in transitions if item.reaction_id],
        ),
        (
            "Transition",
            "REQUIRES",
            "Prerequisite",
            [
                {"a": item.id, "b": prerequisite_id}
                for item in transitions
                for prerequisite_id in item.prerequisite_ids
            ],
        ),
        (
            "Transition",
            "RELATED_CONCEPT",
            "Concept",
            [
                {"a": item.id, "b": concept_id}
                for item in transitions
                for concept_id in item.concept_ids
            ],
        ),
        (
            "Technique",
            "RELATED_CONCEPT",
            "Concept",
            [
                {"a": item.id, "b": concept_id}
                for item in dataset.techniques
                for concept_id in item.concept_ids
            ],
        ),
        (
            "State",
            "ILLUSTRATED_BY",
            "Media",
            [
                {"a": item.id, "b": media_id}
                for item in dataset.states
                for media_id in item.media_ids
            ],
        ),
        (
            "Technique",
            "ILLUSTRATED_BY",
            "Media",
            [
                {"a": item.id, "b": media_id}
                for item in dataset.techniques
                for media_id in item.media_ids
            ],
        ),
        (
            "Transition",
            "ILLUSTRATED_BY",
            "Media",
            [{"a": item.id, "b": media_id} for item in transitions for media_id in item.media_ids],
        ),
        (
            "Transition",
            "SUPPORTED_BY",
            "Source",
            [
                {"a": item.id, "b": source_id}
                for item in transitions
                for source_id in item.source_ids
            ],
        ),
        (
            "Technique",
            "SUPPORTED_BY",
            "Source",
            [
                {"a": item.id, "b": source_id}
                for item in dataset.techniques
                for source_id in item.source_ids
            ],
        ),
    ]
    return batches


def _eligible_transition_ids(dataset: KnowledgeDataset) -> set[str]:
    positions = {item.id: item for item in dataset.positions}
    states = {item.id: item for item in dataset.states}
    reactions = {item.id: item for item in dataset.reactions}
    techniques = {item.id: item for item in dataset.techniques}
    prerequisites = {item.id: item for item in dataset.prerequisites}
    eligible: set[str] = set()
    for transition in dataset.transitions:
        source = states[transition.source_state_id]
        destination = states[transition.destination_state_id]
        dependencies_active = (
            source.lifecycle_status == "ACTIVE"
            and destination.lifecycle_status == "ACTIVE"
            and positions[source.position_id].lifecycle_status == "ACTIVE"
            and positions[destination.position_id].lifecycle_status == "ACTIVE"
            and techniques[transition.technique_id].lifecycle_status == "ACTIVE"
            and (
                transition.reaction_id is None
                or reactions[transition.reaction_id].lifecycle_status == "ACTIVE"
            )
            and all(
                prerequisites[item_id].lifecycle_status == "ACTIVE"
                for item_id in transition.prerequisite_ids
            )
        )
        if transition.lifecycle_status == "ACTIVE" and dependencies_active:
            eligible.add(transition.id)
    return eligible


async def _reconcile_relationships(
    tx: Any,
    dataset: KnowledgeDataset,
    entity_rows: dict[str, list[dict[str, Any]]],
    active_transition_ids: set[str],
) -> tuple[int, int]:
    existing_ids = {label: set((await _existing_nodes(tx, label)).keys()) for label in ALL_LABELS}
    batches = _relationship_batches(dataset, active_transition_ids)
    reconciled = 0
    deleted = 0
    for source, rel_type, target, rows in batches:
        delete_result = await tx.run(
            f"""
            MATCH (source:{source})-[relationship:{rel_type}]->(target:{target})
            WHERE relationship.owner='CURATED'
              AND (source.id IN $source_ids OR target.id IN $target_ids)
            DELETE relationship
            """,
            source_ids=sorted(existing_ids[source]),
            target_ids=sorted(existing_ids[target]),
        )
        delete_summary = await delete_result.consume()
        deleted += delete_summary.counters.relationships_deleted
        if rows:
            create_result = await tx.run(
                f"""
                UNWIND $rows AS row
                MATCH (source:{source} {{id:row.a, owner:'CURATED'}}),
                      (target:{target} {{id:row.b, owner:'CURATED'}})
                MERGE (source)-[:{rel_type} {{owner:'CURATED'}}]->(target)
                """,
                rows=rows,
            )
            await create_result.consume()
            reconciled += len(rows)
    return reconciled, deleted


async def _plan_summary(tx: Any, entity_rows: dict[str, list[dict[str, Any]]]) -> dict[str, int]:
    existing = {label: await _existing_nodes(tx, label) for label in ALL_LABELS}
    changes, would_deprecate = _row_change_counts(entity_rows, existing)
    return {**changes, "would_deprecate": would_deprecate}


async def import_dataset(
    driver: AsyncDriver,
    dataset: KnowledgeDataset,
    *,
    dry_run: bool = False,
) -> dict[str, Any]:
    """Import canonical knowledge atomically; absent curated entities are soft-deprecated.

    Omitted lifecycle_status preserves an existing deprecation. Explicit ACTIVE is required
    to reactivate an entity. Existing ownerless edges between curated entities of an
    importer-managed type are adopted once as legacy importer edges; user-owned edges
    (owner='USER' or involving non-curated entities) are never reconciled.
    """
    dataset.validate_references()
    summary = report(dataset)
    entity_rows = _entity_rows(dataset)
    async with driver.session() as session:
        if dry_run:
            plan = await session.execute_read(_plan_summary, entity_rows)
            return {
                **summary,
                **plan,
                "relationships_reconciled": 0,
                "relationships_deleted": 0,
                "dry_run": True,
            }

        await ensure_constraints(driver)

        async def write(tx: Any) -> dict[str, int]:
            await _migrate_legacy_properties(tx)
            await _assert_no_user_id_collisions(tx, entity_rows)
            existing = {label: await _existing_nodes(tx, label) for label in ALL_LABELS}
            changes, _ = _row_change_counts(entity_rows, existing)
            await _upsert_nodes(tx, entity_rows)
            deprecated = await _deprecate_removed(tx, entity_rows)
            active_transitions = _eligible_transition_ids(dataset)
            reconciled, deleted = await _reconcile_relationships(
                tx, dataset, entity_rows, active_transitions
            )
            cleanup = await tx.run(
                """
                MATCH (transition:Transition {owner:'CURATED'})-[relationship]-()
                WHERE transition.lifecycle_status='DEPRECATED'
                  AND relationship.owner='CURATED'
                DELETE relationship
                """
            )
            cleanup_summary = await cleanup.consume()
            deleted += cleanup_summary.counters.relationships_deleted
            return {
                **changes,
                "deprecated": deprecated + changes["explicitly_deprecated"],
                "relationships_reconciled": reconciled,
                "relationships_deleted": deleted,
            }

        imported = await session.execute_write(write)
    return {**summary, **imported, "dry_run": False}
