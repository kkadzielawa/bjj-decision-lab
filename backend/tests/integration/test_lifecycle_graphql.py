"""Real-Neo4j import, lifecycle, and GraphQL contract regressions.

These tests skip unless an explicitly disposable Neo4j database and API endpoint are
provided. Never point BJJDL_TEST_NEO4J_URI at a user's development database.
"""

from __future__ import annotations

import asyncio
import json
import os
from pathlib import Path
import subprocess
import sys
from unittest.mock import AsyncMock, patch

import httpx
import pytest
from fastapi.testclient import TestClient
from neo4j import AsyncGraphDatabase

from app.config import settings
from app.domain.models import LifecycleStatus
from app.services.graph_integrity import inspect_graph
from app.services.knowledge_importer import import_dataset, load_dataset


TEST_NEO4J_URI = os.environ.get("BJJDL_TEST_NEO4J_URI")
TEST_GRAPHQL_URL = os.environ.get("BJJDL_TEST_GRAPHQL_URL")
ALLOW_DISPOSABLE_IMPORTS = os.environ.get("BJJDL_TEST_ALLOW_DISPOSABLE_IMPORTS") == "1"
KNOWLEDGE_FILE = Path(__file__).parents[3] / "knowledge" / "curriculum.json"

pytestmark = pytest.mark.skipif(
    not (TEST_NEO4J_URI and TEST_GRAPHQL_URL and ALLOW_DISPOSABLE_IMPORTS),
    reason="requires an explicitly disposable Neo4j database and GraphQL endpoint",
)


def _graphql(query: str) -> dict:
    response = httpx.post(TEST_GRAPHQL_URL or "", json={"query": query}, timeout=20)
    assert response.status_code == 200, response.text
    payload = response.json()
    assert "errors" not in payload, payload
    return payload["data"]


def _fully_active(dataset):
    def activate_unretired(item):
        if item.lifecycle_status == LifecycleStatus.DEPRECATED:
            return item
        return item.model_copy(update={"lifecycle_status": LifecycleStatus.ACTIVE})

    groups = (
        "positions",
        "states",
        "reactions",
        "techniques",
        "prerequisites",
        "concepts",
        "media",
        "sources",
        "transitions",
    )
    return dataset.model_copy(
        update={
            group: [activate_unretired(item) for item in getattr(dataset, group)]
            for group in groups
        }
    )


def _run_scenario(operation):
    async def scenario():
        canonical = _fully_active(load_dataset(KNOWLEDGE_FILE))
        driver = AsyncGraphDatabase.driver(
            TEST_NEO4J_URI or "", auth=(settings.neo4j_user, settings.neo4j_password)
        )
        try:
            await import_dataset(driver, canonical)
            return await operation(driver, canonical)
        finally:
            await import_dataset(driver, canonical)
            await driver.close()

    return asyncio.run(scenario())


def test_deprecated_state_cannot_be_returned_or_form_a_malformed_path() -> None:
    """Original P0: reproduce the audit failure, now require its absence."""

    async def operation(driver, canonical):
        removed_state_id = "front-headlock-attacker"
        reduced = canonical.model_copy(
            update={
                "states": [s for s in canonical.states if s.id != removed_state_id],
                "transitions": [
                    t
                    for t in canonical.transitions
                    if t.source_state_id != removed_state_id
                    and t.destination_state_id != removed_state_id
                ],
            }
        )
        reduced.validate_references()
        await import_dataset(driver, reduced)
        state_payload = _graphql(
            '{ state(id:"front-headlock-attacker") { id editorialStatus lifecycleStatus } }'
        )
        path_payload = _graphql(
            """
            { findPaths(fromStateId:"turtle-defender", toStateId:"front-headlock-attacker",
                maxDepth:8, maxResults:10) {
              paths { states { id } transitions { id source { id } destination { id } } }
            } }
            """
        )
        state = state_payload["state"]
        paths = path_payload["findPaths"]["paths"]
        assert state is None
        for path in paths:
            assert len(path["states"]) == len(path["transitions"]) + 1, path
            for index, transition in enumerate(path["transitions"]):
                assert transition["source"]["id"] == path["states"][index]["id"], path
                assert transition["destination"]["id"] == path["states"][index + 1]["id"], path
        assert paths == []

    _run_scenario(operation)


def test_import_is_idempotent_and_relationship_replacements_reconcile() -> None:
    async def operation(driver, canonical):
        first = await import_dataset(driver, canonical)
        second = await import_dataset(driver, canonical)
        assert first["counts"] == second["counts"]
        assert second["created"] == second["updated"] == 0
        assert second["unchanged"] == sum(first["counts"].values())

        original = canonical.transitions[0]
        other_state = next(
            item.id for item in canonical.states if item.id != original.source_state_id
        )
        other_destination = next(
            item.id for item in canonical.states if item.id != original.destination_state_id
        )
        other_technique = next(
            item.id for item in canonical.techniques if item.id != original.technique_id
        )
        other_reaction = next(
            item.id for item in canonical.reactions if item.id != original.reaction_id
        )
        other_prerequisite = canonical.prerequisites[0].id
        replacement = original.model_copy(
            update={
                "source_state_id": other_state,
                "destination_state_id": other_destination,
                "technique_id": other_technique,
                "reaction_id": other_reaction,
                "prerequisite_ids": [other_prerequisite],
            }
        )
        changed = canonical.model_copy(
            update={
                "transitions": [
                    replacement if item.id == original.id else item
                    for item in canonical.transitions
                ]
            }
        )
        changed.validate_references()
        await import_dataset(driver, changed)
        details = _graphql(
            f'{{ transition(id:"{original.id}") {{ id source {{ id }} destination {{ id }} '
            "technique { id } reaction { id } prerequisites { id } } }"
        )["transition"]
        assert details["source"]["id"] == other_state
        assert details["destination"]["id"] == other_destination
        assert details["technique"]["id"] == other_technique
        assert details["reaction"]["id"] == other_reaction
        assert [item["id"] for item in details["prerequisites"]] == [other_prerequisite]

    _run_scenario(operation)


def test_explicit_and_removed_lifecycle_dependencies_are_filtered() -> None:
    async def operation(driver, canonical):
        transition = next(item for item in canonical.transitions if item.prerequisite_ids)
        state = next(item for item in canonical.states if item.id == transition.source_state_id)
        position = next(item for item in canonical.positions if item.id == state.position_id)
        technique = next(
            item for item in canonical.techniques if item.id == transition.technique_id
        )
        reaction = next(item for item in canonical.reactions if item.id == transition.reaction_id)
        prerequisite = next(
            item for item in canonical.prerequisites if item.id in transition.prerequisite_ids
        )
        cases = [
            ("transition", transition.id),
            ("state", state.id),
            ("position", position.id),
            ("technique", technique.id),
            ("reaction", reaction.id),
            ("prerequisite", prerequisite.id),
        ]
        for kind, entity_id in cases:
            await import_dataset(driver, canonical)
            changed = canonical.model_copy(
                update={
                    "transitions": [
                        item.model_copy(update={"lifecycle_status": LifecycleStatus.DEPRECATED})
                        if kind == "transition" and item.id == entity_id
                        else item
                        for item in canonical.transitions
                    ],
                    "states": [
                        item.model_copy(update={"lifecycle_status": LifecycleStatus.DEPRECATED})
                        if kind == "state" and item.id == entity_id
                        else item
                        for item in canonical.states
                    ],
                    "positions": [
                        item.model_copy(update={"lifecycle_status": LifecycleStatus.DEPRECATED})
                        if kind == "position" and item.id == entity_id
                        else item
                        for item in canonical.positions
                    ],
                    "techniques": [
                        item.model_copy(update={"lifecycle_status": LifecycleStatus.DEPRECATED})
                        if kind == "technique" and item.id == entity_id
                        else item
                        for item in canonical.techniques
                    ],
                    "reactions": [
                        item.model_copy(update={"lifecycle_status": LifecycleStatus.DEPRECATED})
                        if kind == "reaction" and item.id == entity_id
                        else item
                        for item in canonical.reactions
                    ],
                    "prerequisites": [
                        item.model_copy(update={"lifecycle_status": LifecycleStatus.DEPRECATED})
                        if kind == "prerequisite" and item.id == entity_id
                        else item
                        for item in canonical.prerequisites
                    ],
                }
            )
            await import_dataset(driver, changed)
            assert (
                _graphql(f'{{ transition(id:"{transition.id}") {{ id }} }}')["transition"] is None
            )
            if kind == "state":
                assert _graphql(f'{{ state(id:"{entity_id}") {{ id }} }}')["state"] is None
            if kind == "position":
                assert _graphql(f'{{ position(id:"{entity_id}") {{ id }} }}')["position"] is None
            if kind == "technique":
                assert _graphql(f'{{ technique(id:"{entity_id}") {{ id }} }}')["technique"] is None
            if kind == "reaction":
                assert _graphql(f'{{ reaction(id:"{entity_id}") {{ id }} }}')["reaction"] is None

        await import_dataset(driver, canonical)
        reduced = canonical.model_copy(
            update={
                "states": [item for item in canonical.states if item.id != state.id],
                "transitions": [
                    item
                    for item in canonical.transitions
                    if item.source_state_id != state.id and item.destination_state_id != state.id
                ],
            }
        )
        reduced.validate_references()
        await import_dataset(driver, reduced)
        assert _graphql(f'{{ state(id:"{state.id}") {{ id }} }}')["state"] is None

        reactivated = canonical.model_copy(
            update={
                "states": [
                    item.model_copy(update={"lifecycle_status": LifecycleStatus.ACTIVE})
                    if item.id == state.id
                    else item
                    for item in canonical.states
                ]
            }
        )
        summary = await import_dataset(driver, reactivated)
        assert summary["reactivated"] >= 1
        assert _graphql(f'{{ state(id:"{state.id}") {{ id lifecycleStatus }} }}')["state"] == {
            "id": state.id,
            "lifecycleStatus": "ACTIVE",
        }

    _run_scenario(operation)


def test_deprecated_transition_is_absent_from_state_and_neighborhood_queries() -> None:
    """Ordinary GraphQL exploration must not expose a deprecated curated edge."""

    async def operation(driver, canonical):
        target_id = "back-control-rnc-setup"
        changed = canonical.model_copy(
            update={
                "transitions": [
                    item.model_copy(update={"lifecycle_status": LifecycleStatus.DEPRECATED})
                    if item.id == target_id
                    else item
                    for item in canonical.transitions
                ]
            }
        )
        changed.validate_references()
        await import_dataset(driver, changed)

        state = _graphql('{ state(id:"back-control-attacker") { transitions { id } } }')["state"]
        outgoing = _graphql('{ outgoingTransitions(stateId:"back-control-attacker") { id } }')[
            "outgoingTransitions"
        ]
        neighborhood = _graphql(
            '{ graphNeighborhood(stateId:"back-control-attacker",depth:1,direction:"OUTGOING") '
            "{ states { id } transitions { transition { id } } } }"
        )["graphNeighborhood"]
        singular = _graphql(f'{{ transition(id:"{target_id}") {{ id }} }}')["transition"]

        assert state is not None
        assert target_id not in {item["id"] for item in state["transitions"]}
        assert target_id not in {item["id"] for item in outgoing}
        assert target_id not in {item["transition"]["id"] for item in neighborhood["transitions"]}
        assert singular is None

    _run_scenario(operation)


def test_dry_run_validation_and_transaction_failures_do_not_change_graph() -> None:
    async def operation(driver, canonical):
        target = canonical.positions[0]
        original_name = target.name
        dry = canonical.model_copy(update={"transitions": canonical.transitions[1:]})
        summary = await import_dataset(driver, dry, dry_run=True)
        assert summary["dry_run"] is True and summary["would_deprecate"] >= 1
        assert (
            _graphql(f'{{ position(id:"{target.id}") {{ name }} }}')["position"]["name"]
            == original_name
        )

        invalid_transition = canonical.transitions[0].model_copy(
            update={"destination_state_id": "missing-state"}
        )
        invalid = canonical.model_copy(
            update={
                "transitions": [invalid_transition, *canonical.transitions[1:]],
            }
        )
        with pytest.raises(ValueError, match="missing"):
            await import_dataset(driver, invalid)
        assert (
            _graphql(f'{{ position(id:"{target.id}") {{ name }} }}')["position"]["name"]
            == original_name
        )

        changed = canonical.model_copy(
            update={
                "positions": [
                    item.model_copy(update={"name": "Rollback probe"})
                    if item.id == target.id
                    else item
                    for item in canonical.positions
                ]
            }
        )
        with patch(
            "app.services.knowledge_importer._reconcile_relationships",
            new_callable=AsyncMock,
            side_effect=RuntimeError("injected transaction failure"),
        ):
            with pytest.raises(RuntimeError, match="injected transaction failure"):
                await import_dataset(driver, changed)
        assert (
            _graphql(f'{{ position(id:"{target.id}") {{ name }} }}')["position"]["name"]
            == original_name
        )

    _run_scenario(operation)


def test_user_owned_records_survive_curated_imports() -> None:
    async def operation(driver, canonical):
        async with driver.session() as session:
            await session.run(
                "MERGE (a:State {id:'user-preserved-state', owner:'USER'}) "
                "MERGE (b:Transition {id:'user-preserved-transition', owner:'USER'}) "
                "MERGE (a)-[:HAS_TRANSITION {owner:'USER'}]->(b)"
            )
        try:
            await import_dataset(driver, canonical)
            async with driver.session() as session:
                result = await session.run(
                    "MATCH (a:State {id:'user-preserved-state'})-"
                    "[r:HAS_TRANSITION {owner:'USER'}]->(b:Transition) "
                    "RETURN a.owner AS owner, b.id AS id, count(r) AS relationships"
                )
                record = await result.single()
            assert record and record["owner"] == "USER"
            assert record["id"] == "user-preserved-transition"
            assert record["relationships"] == 1
        finally:
            async with driver.session() as session:
                await session.run(
                    "MATCH (n) WHERE n.id IN ['user-preserved-state',"
                    "'user-preserved-transition'] DETACH DELETE n"
                )

    _run_scenario(operation)


def test_graphql_contract_paths_neighborhood_and_nested_query_batching(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    async def operation(driver, canonical):
        data = _graphql(
            """
            { position(id:"closed-guard") { id name }
              states(positionId:"closed-guard") { id transitions { id technique { id name }
                destination { id } } }
              reactions { id }
              reaction(id:"weight-back") { id name }
              technique(id:"hip-bump-sweep") { id name contexts { id } }
              techniques(search:"armbar") { id contexts { id source { id } destination { id } } }
              searchKnowledge(query:"mount") { id kind }
              incomingTransitions(stateId:"mount-bottom") { id }
              outgoingTransitions(stateId:"closed-guard-bottom") { id }
              graphNeighborhood(stateId:"closed-guard-bottom",depth:2,direction:"BOTH") {
                truncated states { id } transitions { transition { id } }
              }
              findPaths(fromStateId:"closed-guard-bottom",toStateId:"closed-guard-bottom") {
                paths { states { id } transitions { id } } truncated
              }
            }
            """
        )
        assert data["position"] and data["states"]
        assert data["reactions"] and data["techniques"]
        assert data["reaction"]["id"] == "weight-back"
        assert data["technique"]["id"] == "hip-bump-sweep"
        assert data["technique"]["contexts"]
        assert data["searchKnowledge"]
        assert data["graphNeighborhood"]["states"]
        self_path = data["findPaths"]["paths"][0]
        assert len(self_path["states"]) == 1 and self_path["transitions"] == []
        assert data["findPaths"]["truncated"] is False

        from app.main import app

        monkeypatch.setattr(
            settings,
            "authoring_workspace_dir",
            str(tmp_path / "test-client-workspaces"),
        )
        with TestClient(app) as client:
            repository = app.state.repository
            original_read = repository._read
            query_count = 0

            async def counted_read(*args, **kwargs):
                nonlocal query_count
                query_count += 1
                return await original_read(*args, **kwargs)

            with patch.object(repository, "_read", counted_read):
                response = client.post(
                    "/graphql",
                    json={
                        "query": "{ states { id transitions { id technique { name } destination { id } } } }"
                    },
                )
            assert response.status_code == 200, response.text
            assert "errors" not in response.json(), response.text
            assert (
                query_count == 2
            ), f"expected one state read and one batched transition read, got {query_count}"

    _run_scenario(operation)


def test_paths_match_independent_reference_for_cycles_parallel_edges_and_limits() -> None:
    """Compare bounded Neo4j traversal to a small, separately implemented DFS oracle."""

    async def operation(driver, canonical):
        state_ids = [
            "closed-guard-bottom",
            "closed-guard-posture-broken",
            "hip-bump-attempt",
            "mount-top",
        ]
        states_by_id = {item.id: item for item in canonical.states}
        selected_states = [states_by_id[state_id] for state_id in state_ids]
        templates = canonical.transitions[:6]
        edge_specs = [
            (state_ids[0], state_ids[1], None),
            (state_ids[0], state_ids[1], None),
            (state_ids[1], state_ids[2], False),
            (state_ids[0], state_ids[2], False),
            (state_ids[2], state_ids[0], None),
            (state_ids[3], state_ids[3], None),
        ]
        edges = [
            template.model_copy(
                update={
                    "source_state_id": source,
                    "destination_state_id": destination,
                    "prerequisite_ids": [],
                    "concept_ids": [],
                    "media_ids": [],
                    "source_ids": [],
                    "inversion_required": inversion,
                }
            )
            for template, (source, destination, inversion) in zip(templates, edge_specs)
        ]
        technique_ids = {edge.technique_id for edge in edges}
        reaction_ids = {edge.reaction_id for edge in edges if edge.reaction_id}
        fixture = canonical.model_copy(
            update={
                "positions": [
                    item
                    for item in canonical.positions
                    if item.id in {state.position_id for state in selected_states}
                ],
                "states": [item.model_copy(update={"media_ids": []}) for item in selected_states],
                "reactions": [item for item in canonical.reactions if item.id in reaction_ids],
                "techniques": [
                    item.model_copy(update={"concept_ids": [], "media_ids": [], "source_ids": []})
                    for item in canonical.techniques
                    if item.id in technique_ids
                ],
                "prerequisites": [],
                "concepts": [],
                "media": [],
                "sources": [],
                "transitions": edges,
            }
        )
        fixture.validate_references()
        await import_dataset(driver, fixture)

        adjacency: dict[str, list] = {}
        for edge in edges:
            adjacency.setdefault(edge.source_state_id, []).append(edge)

        def reference_paths(start: str, goal: str, max_depth: int, avoid_inversion: bool = False):
            results = []

            def visit(current: str, state_path: tuple[str, ...], edge_path: tuple[str, ...]):
                if len(edge_path) >= max_depth:
                    return
                for edge in sorted(adjacency.get(current, []), key=lambda item: item.id):
                    if avoid_inversion and edge.inversion_required is not False:
                        continue
                    following = edge.destination_state_id
                    if following in state_path:
                        continue
                    next_states = (*state_path, following)
                    next_edges = (*edge_path, edge.id)
                    if following == goal:
                        results.append({"states": next_states, "transitions": next_edges})
                    else:
                        visit(following, next_states, next_edges)

            visit(start, (start,), ())
            results.sort(
                key=lambda path: (
                    len(path["transitions"]),
                    path["states"],
                    path["transitions"],
                )
            )
            return results

        def signatures(paths):
            return [
                {
                    "states": tuple(state["id"] for state in path["states"]),
                    "transitions": tuple(item["id"] for item in path["transitions"]),
                }
                for path in paths
            ]

        expected = reference_paths(state_ids[0], state_ids[2], 3)
        result = _graphql(
            '{ findPaths(fromStateId:"closed-guard-bottom",toStateId:"hip-bump-attempt",'
            "maxDepth:3,maxResults:10) { truncated paths { states { id } transitions { id } } } }"
        )["findPaths"]
        assert result["truncated"] is False
        assert signatures(result["paths"]) == expected
        assert len(expected) == 3

        depth_one = _graphql(
            '{ findPaths(fromStateId:"closed-guard-bottom",toStateId:"hip-bump-attempt",'
            "maxDepth:1,maxResults:10) { truncated paths { states { id } transitions { id } } } }"
        )["findPaths"]
        expected_depth_one = reference_paths(state_ids[0], state_ids[2], 1)
        assert signatures(depth_one["paths"]) == expected_depth_one
        assert depth_one["truncated"] is False

        limited = _graphql(
            '{ findPaths(fromStateId:"closed-guard-bottom",toStateId:"hip-bump-attempt",'
            "maxDepth:3,maxResults:2) { truncated paths { states { id } transitions { id } } } }"
        )["findPaths"]
        assert limited["truncated"] is True
        assert signatures(limited["paths"]) == expected[:2]

        constrained = _graphql(
            '{ findPaths(fromStateId:"closed-guard-bottom",toStateId:"hip-bump-attempt",'
            "maxDepth:3,maxResults:10,avoidInversion:true) { paths { states { id } "
            "transitions { id } } } }"
        )["findPaths"]["paths"]
        expected_constrained = reference_paths(state_ids[0], state_ids[2], 3, True)
        assert signatures(constrained) == expected_constrained
        assert len(expected_constrained) == 1

        disconnected = _graphql(
            '{ findPaths(fromStateId:"mount-top",toStateId:"closed-guard-bottom",'
            "maxDepth:3,maxResults:10) { paths { states { id } transitions { id } } } }"
        )["findPaths"]["paths"]
        assert disconnected == []

    _run_scenario(operation)


def test_graph_integrity_report_and_cli_exit_status() -> None:
    async def operation(driver, canonical):
        clean_report = await inspect_graph(driver)
        assert clean_report["ok"] is True, clean_report
        assert clean_report["counts"]["active_states"] == 28
        assert clean_report["counts"]["active_transitions"] == 51
        assert clean_report["analysis"]["active_state_components"] == 1
        assert clean_report["analysis"]["unreachable_active_states"] == 0
        assert all(
            warning["code"] != "DISCONNECTED_SUBGRAPHS" for warning in clean_report["warnings"]
        )
        assert clean_report["errors"] == []

        clean_cli = subprocess.run(
            [sys.executable, "-m", "app.cli", "check", "--json"],
            capture_output=True,
            text=True,
            check=False,
        )
        assert clean_cli.returncode == 0, clean_cli.stderr
        assert json.loads(clean_cli.stdout)["ok"] is True

        transition_id = canonical.transitions[0].id
        async with driver.session() as session:
            await session.run(
                "MATCH (transition:Transition {id:$id})-"
                "[relationship:LEADS_TO {owner:'CURATED'}]->() DELETE relationship",
                id=transition_id,
            )
        broken_report = await inspect_graph(driver)
        assert broken_report["ok"] is False, broken_report
        assert any(
            error["code"] == "INVALID_TRANSITION_CARDINALITY" for error in broken_report["errors"]
        )

        broken_cli = subprocess.run(
            [sys.executable, "-m", "app.cli", "check", "--json"],
            capture_output=True,
            text=True,
            check=False,
        )
        assert broken_cli.returncode == 1, broken_cli.stdout + broken_cli.stderr
        assert json.loads(broken_cli.stdout)["ok"] is False

    _run_scenario(operation)
