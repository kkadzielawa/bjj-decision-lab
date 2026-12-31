from __future__ import annotations

from collections import defaultdict, deque
from dataclasses import dataclass
from typing import Any

from app.authoring.models import WorkspaceDocument
from app.domain.graph_eligibility import eligible_transition_ids
from app.authoring.validation import validate_dataset


GRAPH_MAX_DEPTH = 4
GRAPH_DEFAULT_DEPTH = 2
GRAPH_MAX_NODES = 150
GRAPH_DEFAULT_NODES = 50
GRAPH_MAX_TRANSITIONS = 300
GRAPH_DEFAULT_TRANSITIONS = 100
GRAPH_MAX_EXPANDED_STATES = 10
GRAPH_MAX_WORK = 5_000


@dataclass(frozen=True)
class GraphFilters:
    position_id: str | None = None
    perspective: str | None = None
    technique_category: str | None = None
    editorial_status: str | None = None
    lifecycle_status: str | None = None
    change_category: str | None = None
    practitioner_initiated: bool | None = None
    scramble_intensity: int | None = None
    inversion_required: str | None = None
    technical_difficulty: int | None = None


def _dump(record: Any) -> dict[str, Any]:
    return record.model_dump(mode="json", exclude_none=False)


def _record_map(dataset: Any, name: str) -> dict[str, Any]:
    return {str(record.id): record for record in getattr(dataset, name)}


def _status(record: Any) -> str:
    return str(getattr(record, "lifecycle_status", "ACTIVE"))


def _editorial(record: Any) -> str:
    return str(getattr(record, "editorial_status", "DRAFT"))


def _active(record: Any | None) -> bool:
    return record is not None and _status(record) == "ACTIVE"


def _entity_change(before: Any | None, after: Any | None) -> str:
    if before is None:
        return "ADDED"
    if after is None:
        return "REMOVED"
    old = _dump(before)
    new = _dump(after)
    if _status(before) == "ACTIVE" and _status(after) == "DEPRECATED":
        return "DEPRECATED"
    if _status(before) == "DEPRECATED" and _status(after) == "ACTIVE":
        return "REACTIVATED"
    return "UNCHANGED" if old == new else "MODIFIED"


def _dataset_indexes(dataset: Any) -> dict[str, dict[str, Any]]:
    return {
        "positions": _record_map(dataset, "positions"),
        "states": _record_map(dataset, "states"),
        "reactions": _record_map(dataset, "reactions"),
        "techniques": _record_map(dataset, "techniques"),
        "prerequisites": _record_map(dataset, "prerequisites"),
    }


def _filters_match_state(
    state: Any,
    position_id: str | None,
    change_category: str,
    filters: GraphFilters,
) -> bool:
    if filters.position_id and position_id != filters.position_id:
        return False
    if filters.perspective and str(state.perspective) != filters.perspective:
        return False
    if filters.editorial_status and _editorial(state) != filters.editorial_status:
        return False
    if filters.lifecycle_status and _status(state) != filters.lifecycle_status:
        return False
    if filters.change_category and change_category != filters.change_category:
        return False
    return True


def _filters_match_transition(
    transition: Any,
    technique: Any | None,
    change_category: str,
    filters: GraphFilters,
) -> bool:
    if filters.technique_category and (
        technique is None or technique.category != filters.technique_category
    ):
        return False
    if filters.editorial_status and _editorial(transition) != filters.editorial_status:
        return False
    if filters.lifecycle_status and _status(transition) != filters.lifecycle_status:
        return False
    if filters.change_category and change_category != filters.change_category:
        return False
    if filters.practitioner_initiated is not None:
        if (transition.reaction_id is None) != filters.practitioner_initiated:
            return False
    if (
        filters.scramble_intensity is not None
        and transition.scramble_intensity != filters.scramble_intensity
    ):
        return False
    if filters.inversion_required:
        value = transition.inversion_required
        wanted = {"YES": True, "NO": False, "UNKNOWN": None}.get(filters.inversion_required)
        if filters.inversion_required not in {"YES", "NO", "UNKNOWN"} or value is not wanted:
            return False
    if (
        filters.technical_difficulty is not None
        and transition.technical_difficulty != filters.technical_difficulty
    ):
        return False
    return True


def _state_projection(
    state: Any,
    position: Any | None,
    change_category: str,
    baseline: Any | None,
    candidate: Any | None,
    findings: list[dict[str, Any]],
) -> dict[str, Any]:
    return {
        "instance_id": state.id,
        "id": state.id,
        "name": state.name,
        "description": state.description,
        "position_id": state.position_id,
        "position_name": position.name if position else state.position_id,
        "perspective": str(state.perspective),
        "category": state.category,
        "control_objective": state.control_objective,
        "recognition_cues": list(state.recognition_cues),
        "terminal": state.terminal,
        "editorial_status": _editorial(state),
        "lifecycle_status": _status(state),
        "available": _active(state) and _active(position),
        "change_category": change_category,
        "baseline_record": _dump(baseline) if baseline is not None else None,
        "candidate_record": _dump(candidate) if candidate is not None else None,
        "findings": findings,
        "supports_expansion_ids": set(),
    }


def _transition_projection(
    transition: Any,
    indexes: dict[str, dict[str, Any]],
    instance_id: str,
    change_category: str,
    available: bool,
    historical: bool,
    baseline: Any | None,
    candidate: Any | None,
    findings: list[dict[str, Any]],
) -> dict[str, Any]:
    source = indexes["states"].get(transition.source_state_id)
    destination = indexes["states"].get(transition.destination_state_id)
    reaction = indexes["reactions"].get(transition.reaction_id) if transition.reaction_id else None
    technique = indexes["techniques"].get(transition.technique_id)
    return {
        "instance_id": instance_id,
        "id": transition.id,
        "source_state_id": transition.source_state_id,
        "source_state_name": source.name if source else transition.source_state_id,
        "destination_state_id": transition.destination_state_id,
        "destination_state_name": destination.name
        if destination
        else transition.destination_state_id,
        "reaction_id": transition.reaction_id,
        "reaction_name": reaction.name if reaction else None,
        "technique_id": transition.technique_id,
        "technique_name": technique.name if technique else transition.technique_id,
        "technique_category": technique.category if technique else None,
        "prerequisite_ids": list(transition.prerequisite_ids),
        "concept_ids": list(transition.concept_ids),
        "media_ids": list(transition.media_ids),
        "source_ids": list(transition.source_ids),
        "description": transition.description,
        "recognition_cues": list(transition.recognition_cues),
        "execution_notes": transition.execution_notes,
        "expected_outcome": transition.expected_outcome,
        "failure_considerations": transition.failure_considerations,
        "scramble_intensity": transition.scramble_intensity,
        "energy_demand": transition.energy_demand,
        "technical_difficulty": transition.technical_difficulty,
        "flexibility_demand": transition.flexibility_demand,
        "inversion_required": transition.inversion_required,
        "spinal_loading": transition.spinal_loading,
        "positional_commitment": transition.positional_commitment,
        "editorial_status": _editorial(transition),
        "lifecycle_status": _status(transition),
        "available": available,
        "historical": historical,
        "change_category": change_category,
        "previous_source_state_id": baseline.source_state_id if baseline else None,
        "previous_destination_state_id": baseline.destination_state_id if baseline else None,
        "baseline_record": _dump(baseline) if baseline is not None else None,
        "candidate_record": _dump(candidate) if candidate is not None else None,
        "findings": findings,
        "supports_expansion_ids": set(),
    }


class WorkspaceGraphProjectionService:
    """Build a bounded, deterministic graph projection from a saved workspace snapshot."""

    def project(
        self,
        workspace: WorkspaceDocument,
        *,
        mode: str,
        direction: str,
        root_state_id: str,
        expanded_state_ids: list[str] | None = None,
        max_depth: int = GRAPH_DEFAULT_DEPTH,
        node_limit: int = GRAPH_DEFAULT_NODES,
        transition_limit: int = GRAPH_DEFAULT_TRANSITIONS,
        filters: GraphFilters | None = None,
        base_is_current: bool = True,
    ) -> dict[str, Any]:
        if mode not in {"BASELINE", "CANDIDATE", "COMPARISON"}:
            raise ValueError("mode must be BASELINE, CANDIDATE, or COMPARISON")
        if direction not in {"OUTGOING", "INCOMING", "BOTH"}:
            raise ValueError("direction must be OUTGOING, INCOMING, or BOTH")
        if not 1 <= max_depth <= GRAPH_MAX_DEPTH:
            raise ValueError(f"maxDepth must be between 1 and {GRAPH_MAX_DEPTH}")
        if not 1 <= node_limit <= GRAPH_MAX_NODES:
            raise ValueError(f"nodeLimit must be between 1 and {GRAPH_MAX_NODES}")
        if not 1 <= transition_limit <= GRAPH_MAX_TRANSITIONS:
            raise ValueError(f"transitionLimit must be between 1 and {GRAPH_MAX_TRANSITIONS}")
        expanded = sorted(set(expanded_state_ids or []))
        if len(expanded) > GRAPH_MAX_EXPANDED_STATES:
            raise ValueError(
                f"expandedStateIds may contain at most {GRAPH_MAX_EXPANDED_STATES} identifiers"
            )
        filters = filters or GraphFilters()
        for name in (
            "position_id",
            "perspective",
            "technique_category",
            "editorial_status",
            "lifecycle_status",
            "change_category",
            "inversion_required",
        ):
            value = getattr(filters, name)
            if value is not None and len(value) > 120:
                raise ValueError(f"{name} filter is too long")
        if filters.perspective and filters.perspective not in {
            "TOP",
            "BOTTOM",
            "ATTACKER",
            "DEFENDER",
            "NEUTRAL",
        }:
            raise ValueError("perspective filter is invalid")
        if filters.editorial_status and filters.editorial_status not in {
            "DRAFT",
            "REVIEWED",
            "VERIFIED",
        }:
            raise ValueError("editorialStatus filter is invalid")
        if filters.lifecycle_status and filters.lifecycle_status not in {"ACTIVE", "DEPRECATED"}:
            raise ValueError("lifecycleStatus filter is invalid")
        if filters.change_category and filters.change_category not in {
            "UNCHANGED",
            "ADDED",
            "MODIFIED",
            "DEPRECATED",
            "REMOVED",
            "REACTIVATED",
        }:
            raise ValueError("changeCategory filter is invalid")
        if filters.inversion_required and filters.inversion_required not in {
            "YES",
            "NO",
            "UNKNOWN",
        }:
            raise ValueError("inversionRequired filter must be YES, NO, or UNKNOWN")
        for name in ("scramble_intensity", "technical_difficulty"):
            value = getattr(filters, name)
            if value is not None and not 1 <= value <= 5:
                raise ValueError(f"{name} filter must be between 1 and 5")

        baseline = workspace.base_dataset
        candidate = workspace.candidate_dataset
        base_indexes = _dataset_indexes(baseline)
        candidate_indexes = _dataset_indexes(candidate)
        baseline_states = base_indexes["states"]
        candidate_states = candidate_indexes["states"]
        baseline_transitions = _record_map(baseline, "transitions")
        candidate_transitions = _record_map(candidate, "transitions")
        active_indexes = base_indexes if mode == "BASELINE" else candidate_indexes
        all_state_ids = set(baseline_states) | set(candidate_states)
        root_state = (
            baseline_states.get(root_state_id)
            if mode == "BASELINE"
            else candidate_states.get(root_state_id)
        )
        if mode == "COMPARISON":
            root_state = candidate_states.get(root_state_id) or baseline_states.get(root_state_id)
        if root_state is None:
            raise ValueError(f"state {root_state_id} was not found in the selected graph mode")

        baseline_findings = validate_dataset(baseline)
        candidate_findings = validate_dataset(candidate)
        finding_source = baseline_findings if mode == "BASELINE" else candidate_findings
        findings_by_entity: dict[tuple[str, str], list[dict[str, Any]]] = defaultdict(list)
        for finding in finding_source:
            if finding.entity_id:
                findings_by_entity[(finding.entity_type, finding.entity_id)].append(
                    {
                        "code": finding.code,
                        "severity": finding.severity.value,
                        "entity_type": finding.entity_type,
                        "entity_id": finding.entity_id,
                        "field_path": finding.field_path,
                        "message": finding.message,
                    }
                )

        state_change: dict[str, str] = {}
        for state_id in all_state_ids:
            state_change[state_id] = _entity_change(
                baseline_states.get(state_id), candidate_states.get(state_id)
            )

        edge_rows: list[dict[str, Any]] = []
        if mode == "BASELINE":
            eligible = eligible_transition_ids(baseline)
            for transition_id in sorted(eligible):
                transition = baseline_transitions[transition_id]
                edge_rows.append(
                    {
                        "instance_id": transition_id,
                        "id": transition_id,
                        "transition": transition,
                        "indexes": base_indexes,
                        "change": "UNCHANGED",
                        "available": True,
                        "historical": False,
                        "baseline": transition,
                        "candidate": candidate_transitions.get(transition_id),
                    }
                )
        elif mode == "CANDIDATE":
            eligible = eligible_transition_ids(candidate)
            for transition_id in sorted(eligible):
                transition = candidate_transitions[transition_id]
                edge_rows.append(
                    {
                        "instance_id": transition_id,
                        "id": transition_id,
                        "transition": transition,
                        "indexes": candidate_indexes,
                        "change": _entity_change(
                            baseline_transitions.get(transition_id), transition
                        ),
                        "available": True,
                        "historical": False,
                        "baseline": baseline_transitions.get(transition_id),
                        "candidate": transition,
                    }
                )
        else:
            base_eligible = eligible_transition_ids(baseline)
            candidate_eligible = eligible_transition_ids(candidate)
            for transition_id in sorted(set(baseline_transitions) | set(candidate_transitions)):
                before = baseline_transitions.get(transition_id)
                after = candidate_transitions.get(transition_id)
                change = _entity_change(before, after)
                before_ok = transition_id in base_eligible
                after_ok = transition_id in candidate_eligible
                endpoints_changed = bool(
                    before
                    and after
                    and (
                        before.source_state_id != after.source_state_id
                        or before.destination_state_id != after.destination_state_id
                    )
                )
                if before is not None and (after is None or endpoints_changed or not after_ok):
                    historical_change = (
                        "REMOVED"
                        if after is None
                        else ("DEPRECATED" if before_ok and not after_ok else change)
                    )
                    edge_rows.append(
                        {
                            "instance_id": f"{transition_id}:baseline",
                            "id": transition_id,
                            "transition": before,
                            "indexes": base_indexes,
                            "change": historical_change,
                            "available": False,
                            "historical": True,
                            "baseline": before,
                            "candidate": after,
                        }
                    )
                if after is not None and after_ok:
                    edge_rows.append(
                        {
                            "instance_id": f"{transition_id}:candidate"
                            if before is None or endpoints_changed
                            else transition_id,
                            "id": transition_id,
                            "transition": after,
                            "indexes": candidate_indexes,
                            "change": change,
                            "available": True,
                            "historical": False,
                            "baseline": before,
                            "candidate": after,
                        }
                    )
                elif after is not None and (
                    before is None or endpoints_changed or change in {"MODIFIED", "REACTIVATED"}
                ):
                    # Keep a proposed but unavailable relationship visible as a warning, never as a valid path.
                    edge_rows.append(
                        {
                            "instance_id": f"{transition_id}:candidate-unavailable",
                            "id": transition_id,
                            "transition": after,
                            "indexes": candidate_indexes,
                            "change": change if change != "UNCHANGED" else "DEPRECATED",
                            "available": False,
                            "historical": False,
                            "baseline": before,
                            "candidate": after,
                        }
                    )

        edge_rows.sort(
            key=lambda row: (
                row["transition"].source_state_id,
                row["transition"].destination_state_id,
                row["id"],
                row["instance_id"],
            )
        )
        by_source: dict[str, list[dict[str, Any]]] = defaultdict(list)
        by_destination: dict[str, list[dict[str, Any]]] = defaultdict(list)
        for row in edge_rows:
            transition = row["transition"]
            by_source[transition.source_state_id].append(row)
            by_destination[transition.destination_state_id].append(row)

        def get_state(state_id: str) -> Any | None:
            if mode == "BASELINE":
                return baseline_states.get(state_id)
            if mode == "CANDIDATE":
                return candidate_states.get(state_id)
            return candidate_states.get(state_id) or baseline_states.get(state_id)

        def state_row(state_id: str) -> dict[str, Any] | None:
            state = get_state(state_id)
            if state is None:
                return None
            before = baseline_states.get(state_id)
            after = candidate_states.get(state_id)
            position = active_indexes["positions"].get(state.position_id)
            if mode == "COMPARISON":
                position = candidate_indexes["positions"].get(state.position_id) or base_indexes[
                    "positions"
                ].get(state.position_id)
            category = (
                "UNCHANGED" if mode == "BASELINE" else state_change.get(state_id, "UNCHANGED")
            )
            return _state_projection(
                state,
                position,
                category,
                before,
                after,
                findings_by_entity.get(("STATE", state_id), []),
            )

        root = state_row(root_state_id)
        if root is None:
            raise ValueError(f"state {root_state_id} was not found in the selected graph mode")
        root["supports_expansion_ids"].add(root_state_id)
        visible_states: dict[str, dict[str, Any]] = {root_state_id: root}
        visible_edges: dict[str, dict[str, Any]] = {}
        queue: deque[tuple[str, int]] = deque([(root_state_id, 0)])
        expanded_set = set(expanded) | {root_state_id}
        reached_expansions = {root_state_id}
        truncated = False
        truncation_reason: str | None = None
        work = 0

        while queue:
            current_id, distance = queue.popleft()
            if distance >= max_depth or current_id not in expanded_set:
                continue
            if current_id != root_state_id:
                reached_expansions.add(current_id)
            adjacent = []
            if direction in {"OUTGOING", "BOTH"}:
                adjacent.extend(by_source.get(current_id, []))
            if direction in {"INCOMING", "BOTH"}:
                adjacent.extend(by_destination.get(current_id, []))
            deduped = {row["instance_id"]: row for row in adjacent}
            for row in sorted(
                deduped.values(),
                key=lambda item: (
                    item["transition"].destination_state_id,
                    item["id"],
                    item["instance_id"],
                ),
            ):
                work += 1
                if work > GRAPH_MAX_WORK:
                    truncated = True
                    truncation_reason = "WORK_BUDGET"
                    break
                transition = row["transition"]
                neighbor_id = (
                    transition.destination_state_id
                    if transition.source_state_id == current_id
                    else transition.source_state_id
                )
                neighbor = state_row(neighbor_id)
                if neighbor is None:
                    continue
                technique = row["indexes"]["techniques"].get(transition.technique_id)
                neighbor_change = str(neighbor["change_category"])
                if (
                    not _filters_match_state(
                        get_state(neighbor_id),
                        neighbor.get("position_id"),
                        neighbor_change,
                        filters,
                    )
                    and neighbor_id != root_state_id
                ):
                    continue
                if not _filters_match_transition(transition, technique, row["change"], filters):
                    continue
                if row["instance_id"] not in visible_edges:
                    if len(visible_edges) >= transition_limit:
                        truncated = True
                        truncation_reason = "TRANSITION_LIMIT"
                        break
                    if neighbor_id not in visible_states and len(visible_states) >= node_limit:
                        truncated = True
                        truncation_reason = "NODE_LIMIT"
                        break
                    visible_edges[row["instance_id"]] = _transition_projection(
                        transition,
                        row["indexes"],
                        row["instance_id"],
                        row["change"],
                        bool(row["available"]),
                        bool(row["historical"]),
                        row["baseline"],
                        row["candidate"],
                        findings_by_entity.get(("TRANSITION", transition.id), []),
                    )
                visible_edges[row["instance_id"]]["supports_expansion_ids"].add(current_id)
                if neighbor_id in visible_states:
                    visible_states[neighbor_id]["supports_expansion_ids"].add(current_id)
                else:
                    neighbor["supports_expansion_ids"].add(current_id)
                visible_states.setdefault(neighbor_id, neighbor)
                if neighbor_id in expanded_set and (neighbor_id, distance + 1) not in queue:
                    if neighbor_id not in reached_expansions:
                        queue.append((neighbor_id, distance + 1))
            if truncated:
                break

        return {
            "workspace_id": workspace.id,
            "workspace_revision": workspace.revision,
            "mode": mode,
            "direction": direction,
            "root_state_id": root_state_id,
            "base_content_version": workspace.base_content_version,
            "base_fingerprint": workspace.base_fingerprint,
            "base_is_current": base_is_current,
            "max_depth": max_depth,
            "node_limit": node_limit,
            "transition_limit": transition_limit,
            "truncated": truncated,
            "truncation_reason": truncation_reason,
            "states": [
                {**item, "supports_expansion_ids": sorted(item["supports_expansion_ids"])}
                for item in sorted(
                    visible_states.values(), key=lambda row: (row["name"].casefold(), row["id"])
                )
            ],
            "transitions": [
                {**item, "supports_expansion_ids": sorted(item["supports_expansion_ids"])}
                for item in sorted(visible_edges.values(), key=lambda row: row["instance_id"])
            ],
        }
