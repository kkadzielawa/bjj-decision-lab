from __future__ import annotations

from datetime import UTC, datetime
import json

import pytest

from app.authoring.graph import WorkspaceGraphProjectionService
from app.authoring.models import EntityType, WorkspaceDocument
from app.authoring.service import AuthoringService
from app.authoring.store import RevisionConflict
from app.authoring.store import WorkspaceStore
from app.domain.graph_eligibility import eligible_transition_ids
from app.domain.models import (
    KnowledgeDataset,
    LifecycleStatus,
    Position,
    Reaction,
    State,
    Technique,
    Transition,
)


def _state(identifier: str, *, terminal: bool = False, lifecycle: str = "ACTIVE") -> State:
    return State(
        id=identifier,
        name=identifier.replace("-", " ").title(),
        position_id="guard",
        perspective="BOTTOM",
        category="TERMINAL_OUTCOME" if terminal else "STABLE_POSITION",
        terminal=terminal,
        lifecycle_status=lifecycle,
        editorial_status="REVIEWED",
    )


def _transition(
    identifier: str,
    source: str,
    destination: str,
    *,
    reaction: str | None = None,
    technique: str = "move",
    lifecycle: str = "ACTIVE",
    inversion: bool | None = None,
) -> Transition:
    return Transition(
        id=identifier,
        source_state_id=source,
        destination_state_id=destination,
        technique_id=technique,
        reaction_id=reaction,
        lifecycle_status=lifecycle,
        editorial_status="REVIEWED",
        inversion_required=inversion,
        execution_notes=f"Execute {identifier}.",
    )


def _dataset(
    states: list[State] | None = None,
    transitions: list[Transition] | None = None,
    *,
    technique_lifecycle: str = "ACTIVE",
    reaction_lifecycle: str = "ACTIVE",
) -> KnowledgeDataset:
    return KnowledgeDataset(
        schema_version="1.0.0",
        content_version="fixture-v1",
        positions=[
            Position(id="guard", name="Guard", category="GUARD", editorial_status="REVIEWED")
        ],
        states=states or [_state("a"), _state("b"), _state("c"), _state("terminal", terminal=True)],
        reactions=[
            Reaction(
                id="reaction",
                name="Opponent shifts",
                category="WEIGHT_SHIFT",
                lifecycle_status=reaction_lifecycle,
            )
        ],
        techniques=[
            Technique(
                id="move", name="Hip bump", category="SWEEP", lifecycle_status=technique_lifecycle
            )
        ],
        transitions=transitions
        or [
            _transition("a-b-one", "a", "b"),
            _transition("a-b-two", "a", "b", reaction="reaction"),
            _transition("b-c", "b", "c"),
            _transition("c-a", "c", "a"),
            _transition("b-self", "b", "b"),
            _transition("b-terminal", "b", "terminal"),
        ],
    )


def _workspace(
    baseline: KnowledgeDataset | None = None, candidate: KnowledgeDataset | None = None
) -> WorkspaceDocument:
    base = baseline or _dataset()
    current = candidate or base
    now = datetime.now(UTC)
    return WorkspaceDocument(
        id="ws-" + "1" * 32,
        name="Graph fixture",
        description="",
        base_content_version=base.content_version,
        base_fingerprint="sha256:" + "a" * 64,
        base_dataset=base,
        candidate_dataset=current,
        revision=3,
        created_at=now,
        modified_at=now,
    )


def _project(
    workspace: WorkspaceDocument,
    *,
    mode: str = "CANDIDATE",
    direction: str = "OUTGOING",
    root: str = "a",
    expanded: list[str] | None = None,
    depth: int = 2,
    nodes: int = 50,
    transitions: int = 100,
    filters: dict[str, object] | None = None,
) -> dict[str, object]:
    from app.authoring.graph import GraphFilters

    return WorkspaceGraphProjectionService().project(
        workspace,
        mode=mode,
        direction=direction,
        root_state_id=root,
        expanded_state_ids=expanded,
        max_depth=depth,
        node_limit=nodes,
        transition_limit=transitions,
        filters=GraphFilters(**(filters or {})),
    )


def _ids(projection: dict[str, object], key: str) -> list[str]:
    rows = projection[key]
    assert isinstance(rows, list)
    return [str(row["id"]) for row in rows]


def test_candidate_preserves_parallel_transitions_cycles_and_self_loops() -> None:
    graph = _project(_workspace())
    transitions = graph["transitions"]
    assert isinstance(transitions, list)
    identifiers = [item["id"] for item in transitions]
    assert identifiers.count("a-b-one") == 1
    assert identifiers.count("a-b-two") == 1
    assert "b-self" not in identifiers
    assert "c-a" not in identifiers  # not expanded through c unless c is selected

    expanded = _project(_workspace(), expanded=["b", "c"], depth=3)
    expanded_ids = {item["id"] for item in expanded["transitions"]}
    assert {"a-b-one", "a-b-two", "b-c", "b-self", "b-terminal", "c-a"} <= expanded_ids
    assert all(
        item["source_state_id"] in set(_ids(expanded, "states")) for item in expanded["transitions"]
    )
    assert all(
        item["destination_state_id"] in set(_ids(expanded, "states"))
        for item in expanded["transitions"]
    )


def test_incoming_and_bidirectional_traversal_are_distinct_and_deterministic() -> None:
    incoming = _project(_workspace(), root="b", direction="INCOMING", depth=1)
    assert set(_ids(incoming, "transitions")) == {"a-b-one", "a-b-two", "b-self"}
    both = _project(_workspace(), root="b", direction="BOTH", depth=1)
    assert set(_ids(both, "transitions")) == {"a-b-one", "a-b-two", "b-c", "b-self", "b-terminal"}
    assert _project(_workspace()) == _project(_workspace())


def test_comparison_keeps_old_and_proposed_endpoints_separate() -> None:
    baseline = _dataset()
    transitions = [
        item.model_copy(update={"destination_state_id": "c"}) if item.id == "a-b-one" else item
        for item in baseline.transitions
    ]
    candidate = baseline.model_copy(update={"transitions": transitions})
    graph = _project(_workspace(baseline, candidate), mode="COMPARISON", expanded=["b", "c"])
    rows = [item for item in graph["transitions"] if item["id"] == "a-b-one"]
    assert {
        (
            item["instance_id"],
            item["source_state_id"],
            item["destination_state_id"],
            item["available"],
        )
        for item in rows
    } == {
        ("a-b-one:baseline", "a", "b", False),
        ("a-b-one:candidate", "a", "c", True),
    }
    visible = set(_ids(graph, "states"))
    assert all(
        item["source_state_id"] in visible and item["destination_state_id"] in visible
        for item in graph["transitions"]
    )


def test_comparison_preserves_changed_source_endpoints() -> None:
    baseline = _dataset()
    transitions = [
        item.model_copy(update={"source_state_id": "a", "destination_state_id": "b"})
        if item.id == "b-c"
        else item
        for item in baseline.transitions
    ]
    candidate = baseline.model_copy(update={"transitions": transitions})
    graph = _project(
        _workspace(baseline, candidate),
        mode="COMPARISON",
        root="b",
        direction="BOTH",
        depth=1,
    )
    rows = [item for item in graph["transitions"] if item["id"] == "b-c"]
    assert {
        (item["instance_id"], item["source_state_id"], item["destination_state_id"])
        for item in rows
    } == {("b-c:baseline", "b", "c"), ("b-c:candidate", "a", "b")}


def test_metadata_modification_is_annotated_and_keeps_before_and_after_records() -> None:
    baseline = _dataset()
    transitions = [
        item.model_copy(update={"execution_notes": "Revised execution detail."})
        if item.id == "a-b-one"
        else item
        for item in baseline.transitions
    ]
    graph = _project(
        _workspace(baseline, baseline.model_copy(update={"transitions": transitions})),
        mode="COMPARISON",
    )
    edge = next(item for item in graph["transitions"] if item["id"] == "a-b-one")
    assert edge["change_category"] == "MODIFIED"
    assert edge["baseline_record"]["execution_notes"] == "Execute a-b-one."
    assert edge["candidate_record"]["execution_notes"] == "Revised execution detail."


def test_deprecated_state_and_its_relationship_are_historical_only() -> None:
    baseline = _dataset()
    states = [
        item.model_copy(update={"lifecycle_status": LifecycleStatus.DEPRECATED})
        if item.id == "b"
        else item
        for item in baseline.states
    ]
    candidate = baseline.model_copy(update={"states": states})
    workspace = _workspace(baseline, candidate)
    ordinary = _project(workspace, root="a", mode="CANDIDATE")
    assert not {"a-b-one", "a-b-two"} & set(_ids(ordinary, "transitions"))
    comparison = _project(workspace, root="a", mode="COMPARISON")
    historical = [item for item in comparison["transitions"] if item["id"] == "a-b-one"]
    assert len(historical) == 1
    assert historical[0]["historical"] is True
    assert historical[0]["available"] is False
    assert historical[0]["change_category"] == "DEPRECATED"


def test_shared_eligibility_rules_exclude_terminal_source_and_match_import_projection() -> None:
    from app.services.knowledge_importer import eligible_transition_ids as importer_eligibility

    data = _dataset(
        transitions=[
            _transition("a-b", "a", "b"),
            _transition("terminal-a", "terminal", "a"),
        ]
    )
    assert eligible_transition_ids(data) == {"a-b"}
    assert importer_eligibility(data) == {"a-b"}


def test_added_state_and_transition_appear_only_in_candidate_and_comparison() -> None:
    baseline = _dataset()
    extra_state = _state("new-state")
    candidate = baseline.model_copy(
        update={
            "states": [*baseline.states, extra_state],
            "transitions": [*baseline.transitions, _transition("new-move", "a", "new-state")],
        }
    )
    workspace = _workspace(baseline, candidate)
    base_graph = _project(workspace, mode="BASELINE")
    candidate_graph = _project(workspace)
    comparison = _project(workspace, mode="COMPARISON")
    assert "new-state" not in _ids(base_graph, "states")
    assert "new-state" in _ids(candidate_graph, "states")
    assert "new-move" not in _ids(base_graph, "transitions")
    assert "new-move" in _ids(candidate_graph, "transitions")
    new_edge = next(item for item in comparison["transitions"] if item["id"] == "new-move")
    assert new_edge["change_category"] == "ADDED"


def test_baseline_projection_stays_unchanged_when_candidate_entities_are_modified() -> None:
    baseline = _dataset()
    states = [
        item.model_copy(update={"description": "Candidate-only change."})
        if item.id == "a"
        else item
        for item in baseline.states
    ]
    transitions = [
        item.model_copy(update={"execution_notes": "Candidate-only transition change."})
        if item.id == "a-b-one"
        else item
        for item in baseline.transitions
    ]
    candidate = baseline.model_copy(update={"states": states, "transitions": transitions})
    baseline_graph = _project(_workspace(baseline, candidate), mode="BASELINE")
    assert (
        next(item for item in baseline_graph["states"] if item["id"] == "a")["change_category"]
        == "UNCHANGED"
    )
    assert (
        next(item for item in baseline_graph["transitions"] if item["id"] == "a-b-one")[
            "change_category"
        ]
        == "UNCHANGED"
    )


@pytest.mark.parametrize("kind", ["transition", "technique", "reaction"])
def test_deprecated_dependencies_are_not_candidate_paths_but_remain_historical(kind: str) -> None:
    baseline = _dataset()
    if kind == "transition":
        changed = [
            _transition("a-b-one", "a", "b", lifecycle="DEPRECATED")
            if item.id == "a-b-one"
            else item
            for item in baseline.transitions
        ]
        candidate = baseline.model_copy(update={"transitions": changed})
    elif kind == "technique":
        techniques = [
            item.model_copy(update={"lifecycle_status": "DEPRECATED"})
            for item in baseline.techniques
        ]
        candidate = baseline.model_copy(update={"techniques": techniques})
    else:
        reactions = [
            item.model_copy(update={"lifecycle_status": "DEPRECATED"})
            for item in baseline.reactions
        ]
        candidate = baseline.model_copy(update={"reactions": reactions})
    workspace = _workspace(baseline, candidate)
    ordinary = _project(workspace, expanded=["b"])
    assert "a-b-one" not in _ids(ordinary, "transitions") if kind == "transition" else True
    if kind == "technique":
        assert _ids(ordinary, "transitions") == []
    if kind == "reaction":
        assert "a-b-two" not in _ids(ordinary, "transitions")
    comparison = _project(workspace, mode="COMPARISON", expanded=["b"])
    assert any(item["historical"] for item in comparison["transitions"])
    assert all(
        item["source_state_id"] in _ids(comparison, "states") for item in comparison["transitions"]
    )


def test_reactivation_is_marked_and_candidate_edge_is_available() -> None:
    baseline = _dataset(transitions=[_transition("a-b-one", "a", "b", lifecycle="DEPRECATED")])
    candidate = baseline.model_copy(update={"transitions": [_transition("a-b-one", "a", "b")]})
    graph = _project(_workspace(baseline, candidate), mode="COMPARISON")
    edge = graph["transitions"][0]
    assert edge["change_category"] == "REACTIVATED"
    assert edge["available"] is True


def test_terminal_states_have_no_outgoing_movement() -> None:
    graph = _project(_workspace(), root="terminal", direction="OUTGOING", depth=4)
    assert _ids(graph, "transitions") == []


def test_limits_are_bounded_truncation_is_explicit_and_edges_never_dangle() -> None:
    graph = _project(_workspace(), depth=2, nodes=1)
    assert graph["truncated"] is True
    assert graph["truncation_reason"] == "NODE_LIMIT"
    visible = set(_ids(graph, "states"))
    assert len(visible) <= 1
    assert all(
        item["source_state_id"] in visible and item["destination_state_id"] in visible
        for item in graph["transitions"]
    )
    with pytest.raises(ValueError, match="maxDepth"):
        _project(_workspace(), depth=5)
    with pytest.raises(ValueError, match="nodeLimit"):
        _project(_workspace(), nodes=151)
    with pytest.raises(ValueError, match="transitionLimit"):
        _project(_workspace(), transitions=301)


def test_missing_root_and_excessive_expansion_are_rejected() -> None:
    with pytest.raises(ValueError, match="not found"):
        _project(_workspace(), root="missing")
    with pytest.raises(ValueError, match="expandedStateIds"):
        _project(_workspace(), expanded=["a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k"])


def test_filters_keep_unknown_distinct_and_can_select_practitioner_initiated() -> None:
    data = _dataset(
        transitions=[
            _transition("unknown", "a", "b", inversion=None),
            _transition("no-inversion", "a", "c", inversion=False),
            _transition("opponent", "a", "terminal", reaction="reaction", inversion=False),
        ]
    )
    unknown = _project(_workspace(data), filters={"inversion_required": "UNKNOWN"})
    assert _ids(unknown, "transitions") == ["unknown"]
    practitioner = _project(_workspace(data), filters={"practitioner_initiated": True})
    assert "opponent" not in _ids(practitioner, "transitions")
    opponent = _project(_workspace(data), filters={"practitioner_initiated": False})
    assert _ids(opponent, "transitions") == ["opponent"]


def test_shared_descendant_survives_collapsing_one_branch() -> None:
    dataset = _dataset(
        states=[_state(item) for item in ("a", "b", "c", "shared")],
        transitions=[
            _transition("a-b", "a", "b"),
            _transition("a-c", "a", "c"),
            _transition("b-shared", "b", "shared"),
            _transition("c-shared", "c", "shared"),
            _transition("shared-a", "shared", "a"),
        ],
    )
    expanded_both = _project(_workspace(dataset), expanded=["b", "c"])
    assert _ids(expanded_both, "states").count("shared") == 1
    collapsed_b = _project(_workspace(dataset), expanded=["c"])
    assert "shared" in _ids(collapsed_b, "states")
    assert "b-shared" not in _ids(collapsed_b, "transitions")
    assert "c-shared" in _ids(collapsed_b, "transitions")


def test_workspace_service_rejects_stale_revision_and_keeps_actual_baseline(tmp_path) -> None:
    baseline = _dataset()
    canonical_path = tmp_path / "curriculum.json"
    canonical_path.write_text(json.dumps(baseline.model_dump(mode="json")), encoding="utf-8")
    service = AuthoringService(canonical_path, WorkspaceStore(tmp_path / "workspaces"))
    workspace = service.create_workspace("Revision fixture")
    service.update_entity(
        workspace.id,
        workspace.revision,
        entity_type=EntityType.STATE,
        entity_id="a",
        record={
            **workspace.candidate_dataset.states[0].model_dump(mode="json"),
            "description": "Updated",
        },
    )
    with pytest.raises(RevisionConflict):
        service.project_graph(workspace.id, 1, "a")

    changed_canonical = baseline.model_copy(update={"content_version": "fixture-v2"})
    canonical_path.write_text(
        json.dumps(changed_canonical.model_dump(mode="json")), encoding="utf-8"
    )
    projection = service.project_graph(workspace.id, 2, "a", mode="BASELINE")
    assert projection["base_is_current"] is False
    root = projection["states"][0]
    assert (
        root["description"] == ""
    )  # read from the retained workspace baseline, not the changed canonical file
