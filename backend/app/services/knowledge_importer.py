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


def load_dataset(path: Path) -> KnowledgeDataset:
    raw = json.loads(path.read_text(encoding="utf-8"))
    dataset = KnowledgeDataset.model_validate(raw)
    dataset.validate_references()
    return dataset


def report(dataset: KnowledgeDataset) -> dict[str, Any]:
    outgoing = {state.id: 0 for state in dataset.states}
    incoming = {state.id: 0 for state in dataset.states}
    for transition in dataset.transitions:
        outgoing[transition.source_state_id] += 1
        incoming[transition.destination_state_id] += 1
    warnings = [
        f"state {sid} has no documented outgoing transitions"
        for sid, count in outgoing.items()
        if not count and not next(s for s in dataset.states if s.id == sid).terminal
    ]
    warnings += [
        f"state {sid} has no incoming transitions" for sid, count in incoming.items() if not count
    ]
    roots = {sid for sid, count in incoming.items() if count == 0}
    reached = set(roots)
    frontier = list(roots)
    while frontier:
        current = frontier.pop()
        for transition in dataset.transitions:
            if (
                transition.source_state_id == current
                and transition.destination_state_id not in reached
            ):
                reached.add(transition.destination_state_id)
                frontier.append(transition.destination_state_id)
    unreachable = sorted(set(outgoing) - reached)
    if unreachable:
        warnings.append(
            f"{len(unreachable)} states are unreachable from zero-incoming roots (including any isolated cycles)"
        )
    missing_illustrations = sum(not s.media_ids for s in dataset.states)
    if missing_illustrations:
        warnings.append(f"{missing_illustrations} states have no illustrations")
    missing_sources = sum(not t.source_ids for t in dataset.transitions)
    if missing_sources:
        warnings.append(f"{missing_sources} transitions have no source references")
    semantics: dict[tuple[str, str | None, str, str], int] = {}
    for transition in dataset.transitions:
        key = (
            transition.source_state_id,
            transition.reaction_id,
            transition.technique_id,
            transition.destination_state_id,
        )
        semantics[key] = semantics.get(key, 0) + 1
    duplicates = sum(count - 1 for count in semantics.values() if count > 1)
    if duplicates:
        warnings.append(f"{duplicates} duplicate semantic transitions")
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
        for label in (*LABELS.values(), "Transition")
    ]
    queries += [
        "CREATE INDEX state_name_idx IF NOT EXISTS FOR (n:State) ON (n.name)",
        "CREATE INDEX technique_name_idx IF NOT EXISTS FOR (n:Technique) ON (n.name)",
        "CREATE INDEX reaction_name_idx IF NOT EXISTS FOR (n:Reaction) ON (n.name)",
    ]
    async with driver.session() as session:
        for query in queries:
            await session.run(query)


async def import_dataset(
    driver: AsyncDriver, dataset: KnowledgeDataset, deprecate_removed: bool = False
) -> dict[str, Any]:
    await ensure_constraints(driver)
    async with driver.session() as session:

        async def write(tx: Any) -> None:
            entity_rows = [
                (
                    LABELS[group],
                    [
                        {**item.model_dump(mode="json"), "curated": True}
                        for item in getattr(dataset, group)
                    ],
                )
                for group in LABELS
            ]
            entity_rows.append(
                (
                    "Transition",
                    [
                        {**item.model_dump(mode="json"), "curated": True}
                        for item in dataset.transitions
                    ],
                )
            )
            for label, rows in entity_rows:
                await tx.run(
                    f"UNWIND $rows AS row MERGE (n:{label} {{id:row.id}}) SET n += row", rows=rows
                )
            relationship_batches: list[tuple[str, str, str, list[dict[str, str]]]] = []
            relationship_batches.append(
                (
                    "Position",
                    "HAS_STATE",
                    "State",
                    [{"a": s.position_id, "b": s.id} for s in dataset.states],
                )
            )
            relationship_batches.append(
                (
                    "State",
                    "HAS_TRANSITION",
                    "Transition",
                    [{"a": t.source_state_id, "b": t.id} for t in dataset.transitions],
                )
            )
            relationship_batches.append(
                (
                    "Transition",
                    "USES",
                    "Technique",
                    [{"a": t.id, "b": t.technique_id} for t in dataset.transitions],
                )
            )
            relationship_batches.append(
                (
                    "Transition",
                    "LEADS_TO",
                    "State",
                    [{"a": t.id, "b": t.destination_state_id} for t in dataset.transitions],
                )
            )
            relationship_batches.append(
                (
                    "Transition",
                    "TRIGGERED_BY",
                    "Reaction",
                    [{"a": t.id, "b": t.reaction_id} for t in dataset.transitions if t.reaction_id],
                )
            )
            relationship_batches.append(
                (
                    "Transition",
                    "REQUIRES",
                    "Prerequisite",
                    [{"a": t.id, "b": p} for t in dataset.transitions for p in t.prerequisite_ids],
                )
            )
            relationship_batches.append(
                (
                    "Transition",
                    "RELATED_CONCEPT",
                    "Concept",
                    [{"a": t.id, "b": c} for t in dataset.transitions for c in t.concept_ids],
                )
            )
            relationship_batches.append(
                (
                    "Technique",
                    "RELATED_CONCEPT",
                    "Concept",
                    [{"a": t.id, "b": c} for t in dataset.techniques for c in t.concept_ids],
                )
            )
            relationship_batches.append(
                (
                    "State",
                    "ILLUSTRATED_BY",
                    "Media",
                    [{"a": s.id, "b": m} for s in dataset.states for m in s.media_ids],
                )
            )
            relationship_batches.append(
                (
                    "Technique",
                    "ILLUSTRATED_BY",
                    "Media",
                    [{"a": t.id, "b": m} for t in dataset.techniques for m in t.media_ids],
                )
            )
            relationship_batches.append(
                (
                    "Transition",
                    "ILLUSTRATED_BY",
                    "Media",
                    [{"a": t.id, "b": m} for t in dataset.transitions for m in t.media_ids],
                )
            )
            relationship_batches.append(
                (
                    "Transition",
                    "SUPPORTED_BY",
                    "Source",
                    [{"a": t.id, "b": s} for t in dataset.transitions for s in t.source_ids],
                )
            )
            relationship_batches.append(
                (
                    "Technique",
                    "SUPPORTED_BY",
                    "Source",
                    [{"a": t.id, "b": s} for t in dataset.techniques for s in t.source_ids],
                )
            )
            for source, rel, target, rows in relationship_batches:
                # Reconcile this importer-owned edge set so edited destinations do not linger.
                await tx.run(
                    f"MATCH (a:{source})-[r:{rel}]->(b:{target}) WHERE (a.curated = true AND a.id IN $source_ids) OR (b.curated = true AND b.id IN $target_ids) DELETE r",
                    source_ids=sorted({row["a"] for row in rows}),
                    target_ids=sorted({row["b"] for row in rows}),
                )
                if rows:
                    await tx.run(
                        f"UNWIND $rows AS row MATCH (a:{source} {{id:row.a}}),(b:{target} {{id:row.b}}) MERGE (a)-[:{rel}]->(b)",
                        rows=rows,
                    )
            if deprecate_removed:
                for label, rows in entity_rows:
                    ids = [row["id"] for row in rows]
                    await tx.run(
                        f"MATCH (n:{label}) WHERE n.curated = true AND NOT (n.id IN $ids) AND coalesce(n.content_status,'DRAFT') <> 'DEPRECATED' SET n.content_status='DEPRECATED'",
                        ids=ids,
                    )

        await session.execute_write(write)
    return report(dataset)
