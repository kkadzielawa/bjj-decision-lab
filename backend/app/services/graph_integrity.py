"""Graph integrity and connectivity checks for curated knowledge."""

from __future__ import annotations

from collections import defaultdict, deque
from typing import Any

from neo4j import AsyncDriver

from app.repositories.knowledge import KnowledgeRepository
from app.services.knowledge_importer import ALL_LABELS, RELATIONSHIP_TYPES


async def _records(driver: AsyncDriver, query: str, **params: Any) -> list[dict[str, Any]]:
    async with driver.session() as session:
        result = await session.run(query, **params)
        return [record.data() async for record in result]


async def _count(driver: AsyncDriver, query: str) -> int:
    rows = await _records(driver, query)
    return int(rows[0]["count"]) if rows else 0


def _reachable(start_ids: set[str], adjacency: dict[str, set[str]]) -> set[str]:
    reached = set(start_ids)
    frontier = deque(sorted(start_ids))
    while frontier:
        current = frontier.popleft()
        for neighbor in sorted(adjacency.get(current, set())):
            if neighbor not in reached:
                reached.add(neighbor)
                frontier.append(neighbor)
    return reached


def _component_count(state_ids: set[str], adjacency: dict[str, set[str]]) -> int:
    remaining = set(state_ids)
    count = 0
    while remaining:
        seed = min(remaining)
        connected = _reachable({seed}, adjacency)
        remaining.difference_update(connected)
        count += 1
    return count


async def inspect_graph(driver: AsyncDriver) -> dict[str, Any]:
    """Return a machine-readable graph report without changing the database."""

    counts: dict[str, Any] = {
        "nodes_by_label": {
            label: await _count(driver, f"MATCH (node:{label}) RETURN count(node) AS count")
            for label in ALL_LABELS
        }
    }
    relationship_counts = await _records(
        driver,
        "MATCH ()-[relationship]->() RETURN type(relationship) AS type, count(*) AS count "
        "ORDER BY type",
    )
    counts["relationships_by_type"] = {
        row["type"]: int(row["count"]) for row in relationship_counts
    }
    counts["nodes_total"] = sum(counts["nodes_by_label"].values())
    counts["relationships_total"] = sum(counts["relationships_by_type"].values())

    duplicate_rows = await _records(
        driver,
        "MATCH (node) WHERE node.id IS NOT NULL "
        "WITH node.id AS id, count(node) AS instances, collect(labels(node)) AS labels "
        "WHERE instances > 1 RETURN id, instances, labels ORDER BY id",
    )
    duplicate_ids = [
        {"id": row["id"], "instances": row["instances"], "labels": row["labels"]}
        for row in duplicate_rows
    ]

    missing_state_positions = await _records(
        driver,
        "MATCH (state:State {owner:'CURATED'}) "
        "WHERE NOT EXISTS { MATCH (:Position {id:state.position_id, owner:'CURATED'}) } "
        "RETURN state.id AS id ORDER BY id",
    )
    missing_transition_refs = await _records(
        driver,
        "MATCH (transition:Transition {owner:'CURATED'}) "
        "WHERE NOT EXISTS { MATCH (:State {id:transition.source_state_id, owner:'CURATED'}) } "
        "OR NOT EXISTS { MATCH (:State {id:transition.destination_state_id, owner:'CURATED'}) } "
        "OR NOT EXISTS { MATCH (:Technique {id:transition.technique_id, owner:'CURATED'}) } "
        "OR (transition.reaction_id IS NOT NULL AND NOT EXISTS { "
        "MATCH (:Reaction {id:transition.reaction_id, owner:'CURATED'}) }) "
        "OR any(required_id IN coalesce(transition.prerequisite_ids, []) WHERE NOT EXISTS { "
        "MATCH (:Prerequisite {id:required_id, owner:'CURATED'}) }) "
        "RETURN transition.id AS id ORDER BY id",
    )

    cardinality_rows = await _records(
        driver,
        "MATCH (transition:Transition {owner:'CURATED'}) "
        "WHERE coalesce(transition.lifecycle_status,'ACTIVE')='ACTIVE' "
        "RETURN transition.id AS id, "
        "size([(source:State)-[:HAS_TRANSITION {owner:'CURATED'}]->(transition) | source]) AS sources, "
        "size([(transition)-[:LEADS_TO {owner:'CURATED'}]->(destination:State) | destination]) AS destinations, "
        "size([(transition)-[:USES {owner:'CURATED'}]->(technique:Technique) | technique]) AS techniques, "
        "size([(transition)-[:TRIGGERED_BY {owner:'CURATED'}]->(reaction:Reaction) | reaction]) AS reactions, "
        "size([(transition)-[:REQUIRES {owner:'CURATED'}]->(prerequisite:Prerequisite) | prerequisite]) AS prerequisites, "
        "coalesce(transition.prerequisite_ids, []) AS prerequisite_ids "
        "ORDER BY transition.id",
    )
    invalid_cardinality = [
        row
        for row in cardinality_rows
        if row["sources"] != 1
        or row["destinations"] != 1
        or row["techniques"] != 1
        or row["reactions"] > 1
        or row["prerequisites"] != len(row["prerequisite_ids"])
    ]

    invalid_status_rows = await _records(
        driver,
        "MATCH (node {owner:'CURATED'}) "
        "WHERE (node.lifecycle_status IS NOT NULL AND NOT ("
        "node.lifecycle_status IN ['ACTIVE','DEPRECATED'])) "
        "OR (node.editorial_status IS NOT NULL AND NOT ("
        "node.editorial_status IN ['DRAFT','REVIEWED','VERIFIED'])) "
        "RETURN labels(node) AS labels, node.id AS id ORDER BY id",
    )
    relation_pairs = {(source, kind, target) for source, kind, target in RELATIONSHIP_TYPES}
    relation_rows = await _records(
        driver,
        "MATCH (source)-[relationship {owner:'CURATED'}]->(target) "
        "RETURN labels(source) AS source_labels, type(relationship) AS type, "
        "labels(target) AS target_labels, source.id AS source_id, target.id AS target_id",
    )
    invalid_relationships = [
        row
        for row in relation_rows
        if not any(
            (source_label, row["type"], target_label) in relation_pairs
            for source_label in row["source_labels"]
            for target_label in row["target_labels"]
        )
    ]

    repository = KnowledgeRepository(driver)
    active_state_rows = await repository.states()
    active_state_ids = {row["item"]["id"] for row in active_state_rows}
    valid_transitions = await repository.export_transitions()
    active_transition_rows = await _records(
        driver,
        "MATCH (transition:Transition {owner:'CURATED'}) "
        "WHERE coalesce(transition.lifecycle_status,'ACTIVE')='ACTIVE' "
        "RETURN transition.id AS id ORDER BY id",
    )
    active_transition_ids = {row["id"] for row in active_transition_rows}
    valid_transition_ids = {row["id"] for row in valid_transitions}
    unavailable_transition_ids = sorted(active_transition_ids - valid_transition_ids)

    outgoing: dict[str, set[str]] = defaultdict(set)
    incoming: dict[str, set[str]] = defaultdict(set)
    undirected: dict[str, set[str]] = defaultdict(set)
    semantic_groups: dict[tuple[Any, ...], list[str]] = defaultdict(list)
    for transition in valid_transitions:
        source_id = transition["source_state_id"]
        destination_id = transition["destination_state_id"]
        outgoing[source_id].add(destination_id)
        incoming[destination_id].add(source_id)
        undirected[source_id].add(destination_id)
        undirected[destination_id].add(source_id)
        semantic_key = (
            source_id,
            transition.get("reaction_id"),
            transition["technique_id"],
            destination_id,
            tuple(sorted(transition.get("prerequisite_ids", []))),
        )
        semantic_groups[semantic_key].append(transition["id"])

    terminal_outgoing = sorted(
        state_id
        for row in active_state_rows
        if row["item"].get("terminal")
        if (state_id := row["item"]["id"]) and outgoing.get(state_id)
    )
    nonterminal_sinks = sorted(
        row["item"]["id"]
        for row in active_state_rows
        if not row["item"].get("terminal") and not outgoing.get(row["item"]["id"])
    )
    roots = {state_id for state_id in active_state_ids if not incoming.get(state_id)}
    reachable = _reachable(roots, outgoing)
    unreachable = sorted(active_state_ids - reachable)
    component_count = _component_count(active_state_ids, undirected)
    duplicate_semantics = [
        {"transition_ids": sorted(ids), "semantic_key": key}
        for key, ids in semantic_groups.items()
        if len(ids) > 1
    ]

    errors: list[dict[str, Any]] = []
    if duplicate_ids:
        errors.append({"code": "DUPLICATE_ID", "items": duplicate_ids})
    if missing_state_positions or missing_transition_refs:
        errors.append(
            {
                "code": "MISSING_REFERENCE",
                "states": [row["id"] for row in missing_state_positions],
                "transitions": [row["id"] for row in missing_transition_refs],
            }
        )
    if invalid_cardinality:
        errors.append({"code": "INVALID_TRANSITION_CARDINALITY", "items": invalid_cardinality})
    if invalid_status_rows:
        errors.append(
            {"code": "INVALID_LIFECYCLE_OR_EDITORIAL_STATUS", "items": invalid_status_rows}
        )
    if invalid_relationships:
        errors.append({"code": "INVALID_RELATIONSHIP_ENDPOINT", "items": invalid_relationships})
    if unavailable_transition_ids:
        errors.append(
            {
                "code": "ACTIVE_TRANSITION_UNAVAILABLE",
                "transition_ids": unavailable_transition_ids,
            }
        )
    if terminal_outgoing:
        errors.append(
            {"code": "TERMINAL_STATE_HAS_OUTGOING_TRANSITIONS", "state_ids": terminal_outgoing}
        )

    warnings: list[dict[str, Any]] = []
    if nonterminal_sinks:
        warnings.append(
            {
                "code": "NONTERMINAL_STATE_WITHOUT_OUTGOING_TRANSITIONS",
                "state_ids": nonterminal_sinks,
            }
        )
    if unreachable:
        warnings.append({"code": "UNREACHABLE_STATES", "state_ids": unreachable})
    if component_count > 1:
        warnings.append({"code": "DISCONNECTED_SUBGRAPHS", "component_count": component_count})
    if duplicate_semantics:
        warnings.append({"code": "POTENTIAL_DUPLICATE_SEMANTICS", "items": duplicate_semantics})

    counts["active_positions"] = len(
        {row["position"]["id"] for row in active_state_rows if row.get("position")}
    )
    counts["active_states"] = len(active_state_ids)
    counts["active_transitions"] = len(active_transition_ids)
    counts["eligible_transitions"] = len(valid_transition_ids)
    counts["active_reactions"] = len(await repository.reactions())
    counts["active_techniques"] = len(await repository.techniques())
    return {
        "ok": not errors,
        "counts": counts,
        "analysis": {
            "active_state_components": component_count,
            "reachable_from_zero_incoming_roots": len(reachable & active_state_ids),
            "unreachable_active_states": len(unreachable),
        },
        "errors": errors,
        "warnings": warnings,
    }
