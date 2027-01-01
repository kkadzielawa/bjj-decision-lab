from __future__ import annotations

from collections import Counter, defaultdict, deque
from collections.abc import Sequence
from dataclasses import dataclass
import hashlib
import json
import re
import unicodedata
from typing import Any

from app.authoring.coverage_profile import (
    COVERAGE_DIMENSIONS,
    CurriculumCoverageProfile,
    PositionFamilyProfile,
    load_coverage_profile,
)
from app.authoring.validation import dataset_fingerprint, validate_dataset
from app.domain.graph_eligibility import eligible_transition_ids
from app.domain.models import Entity, KnowledgeDataset, Transition


COVERAGE_SCHEMA_VERSION = "1.0.0"
COVERAGE_MAX_STATES = 5_000
COVERAGE_MAX_TRANSITIONS = 30_000
COVERAGE_RECOVERY_WORK_LIMIT = 100_000
COVERAGE_FINDINGS_MAX_PAGE_SIZE = 100
COVERAGE_STATE_MAX_PAGE_SIZE = 100
COVERAGE_ANALYSIS_LIMITS = {
    "state_limit": COVERAGE_MAX_STATES,
    "eligible_transition_limit": COVERAGE_MAX_TRANSITIONS,
    "recovery_search_depth": 4,
    "recovery_work_limit": COVERAGE_RECOVERY_WORK_LIMIT,
    "finding_page_size": COVERAGE_FINDINGS_MAX_PAGE_SIZE,
    "state_page_size": COVERAGE_STATE_MAX_PAGE_SIZE,
}

_PRIORITY_ORDER = {
    "INTEGRITY_ERROR": 0,
    "HIGH": 1,
    "MEDIUM": 2,
    "LOW": 3,
    "INFORMATIONAL": 4,
}
_DIMENSION_LABELS = {
    "offensive": "offensive options",
    "defensive": "defensive options",
    "retention": "retention options",
    "reaction": "documented reaction responses",
    "chaining": "transitions with a documented follow-up",
    "recovery": "recovery options",
    "documentation": "required documentation fields",
}


@dataclass(frozen=True)
class _Edge:
    transition: Any
    source_id: str
    destination_id: str
    technique_id: str
    reaction_id: str | None
    category: str


class CurriculumCoverageAnalyzer:
    """Deterministic coverage and connectivity analysis over a complete dataset snapshot."""

    def analyze(
        self,
        dataset: KnowledgeDataset,
        *,
        profile_id: str = "controlled-no-gi",
        dataset_mode: str = "CANONICAL",
        workspace_id: str | None = None,
        workspace_revision: int | None = None,
        baseline_fingerprint: str | None = None,
        base_is_current: bool | None = None,
    ) -> dict[str, Any]:
        if dataset_mode not in {"CANONICAL", "WORKSPACE_BASELINE", "WORKSPACE_CANDIDATE"}:
            raise ValueError(
                "datasetMode must be CANONICAL, WORKSPACE_BASELINE, or WORKSPACE_CANDIDATE"
            )
        profile = load_coverage_profile(profile_id)
        fingerprint = dataset_fingerprint(dataset)
        positions = {record.id: record for record in dataset.positions}
        states = {record.id: record for record in dataset.states}
        reactions = {record.id: record for record in dataset.reactions}
        techniques = {record.id: record for record in dataset.techniques}
        family_by_position = {
            position_id: family
            for family in profile.families
            for position_id in family.position_ids
        }
        active_positions = {
            position_id
            for position_id, position in positions.items()
            if self._active(position) and self._applies(position.applicability, profile)
        }
        active_states = {
            state_id
            for state_id, state in states.items()
            if self._active(state) and state.position_id in active_positions
        }
        eligible_ids = eligible_transition_ids(dataset)
        edges: list[_Edge] = []
        eligible_edge_count = 0
        outgoing: dict[str, list[_Edge]] = defaultdict(list)
        incoming: dict[str, list[_Edge]] = defaultdict(list)
        for transition in sorted(dataset.transitions, key=lambda item: item.id):
            if transition.id not in eligible_ids:
                continue
            if (
                transition.source_state_id not in active_states
                or transition.destination_state_id not in active_states
            ):
                continue
            if not self._applies(transition.rulesets, profile):
                continue
            technique = techniques.get(transition.technique_id)
            if technique is None or not self._applies(technique.applicability, profile):
                continue
            eligible_edge_count += 1
            if len(edges) >= COVERAGE_MAX_TRANSITIONS:
                continue
            edge = _Edge(
                transition=transition,
                source_id=transition.source_state_id,
                destination_id=transition.destination_state_id,
                technique_id=transition.technique_id,
                reaction_id=transition.reaction_id,
                category=technique.category,
            )
            edges.append(edge)
            outgoing[edge.source_id].append(edge)
            incoming[edge.destination_id].append(edge)

        graph_complete = (
            len(active_states) <= COVERAGE_MAX_STATES
            and eligible_edge_count <= COVERAGE_MAX_TRANSITIONS
        )
        complete = graph_complete
        truncation_reasons: list[str] = []
        if len(active_states) > COVERAGE_MAX_STATES:
            truncation_reasons.append("state_limit_exceeded")
        if eligible_edge_count > COVERAGE_MAX_TRANSITIONS:
            truncation_reasons.append("eligible_transition_limit_exceeded")
        analyzed_state_ids = (
            set(sorted(active_states)[:COVERAGE_MAX_STATES]) if not complete else active_states
        )
        analyzed_edges = [
            edge
            for edge in edges
            if edge.source_id in analyzed_state_ids and edge.destination_id in analyzed_state_ids
        ]
        if not complete:
            analyzed_outgoing: dict[str, list[_Edge]] = defaultdict(list)
            analyzed_incoming: dict[str, list[_Edge]] = defaultdict(list)
            for edge in analyzed_edges:
                analyzed_outgoing[edge.source_id].append(edge)
                analyzed_incoming[edge.destination_id].append(edge)
            graph_outgoing = analyzed_outgoing
            graph_incoming = analyzed_incoming
        else:
            graph_outgoing = outgoing
            graph_incoming = incoming

        recovery_goals = {
            state_id
            for state_id, state in states.items()
            if state_id in analyzed_state_ids
            and (
                state_id in profile.recovery_destination_state_ids
                or state.category in profile.recovery_destination_categories
            )
        }
        recovery_distance, recovery_work = self._reverse_distances(
            recovery_goals,
            graph_incoming,
            max_depth=profile.recovery_search_depth,
            work_limit=COVERAGE_RECOVERY_WORK_LIMIT,
        )
        if recovery_work > COVERAGE_RECOVERY_WORK_LIMIT:
            complete = False
            truncation_reasons.append("recovery_work_limit_exceeded")

        state_rows, reaction_rows = self._state_rows(
            states=states,
            positions=positions,
            reactions=reactions,
            profile=profile,
            active_state_ids=analyzed_state_ids,
            outgoing=graph_outgoing,
            incoming=graph_incoming,
            recovery_goals=recovery_goals,
            recovery_distance=recovery_distance,
            analysis_complete=complete,
        )
        position_rows = self._position_rows(
            profile=profile,
            state_rows=state_rows,
            active_positions=active_positions,
            edges=analyzed_edges,
            family_by_position=family_by_position,
            graph_complete=graph_complete,
        )
        connectivity = self._connectivity(
            states=states,
            profile=profile,
            state_ids=analyzed_state_ids,
            outgoing=graph_outgoing,
            incoming=graph_incoming,
            family_by_position=family_by_position,
            complete=graph_complete,
        )
        findings = self._findings(
            dataset=dataset,
            profile=profile,
            states=states,
            reactions=reactions,
            techniques=techniques,
            state_rows=state_rows,
            position_rows=position_rows,
            edges=analyzed_edges,
            outgoing=graph_outgoing,
            recovery_distance=recovery_distance,
            recovery_goals=recovery_goals,
            fingerprint=fingerprint,
            workspace_revision=workspace_revision,
            analysis_complete=complete,
            graph_complete=graph_complete,
            truncation_reasons=truncation_reasons,
        )
        validation_errors = sum(
            1 for item in validate_dataset(dataset) if item.severity.value == "ERROR"
        )
        unreviewed = Counter(
            item.editorial_status.value
            for group in (
                dataset.positions,
                dataset.states,
                dataset.reactions,
                dataset.techniques,
                dataset.prerequisites,
                dataset.concepts,
                dataset.media,
                dataset.sources,
                dataset.transitions,
            )
            for item in group
            if self._active(item)
        )
        unreviewed_count = unreviewed.get("DRAFT", 0)
        finding_counts = Counter(item["priority"] for item in findings)
        family_present = sum(1 for row in position_rows if row["present"])
        recovery_source_ids = [
            state_id
            for state_id in active_states
            if states[state_id].category in profile.recovery_source_categories
        ]
        recovery_unreachable = (
            [
                state_id
                for state_id in recovery_source_ids
                if state_id not in recovery_distance and state_id not in recovery_goals
            ]
            if complete
            else None
        )
        summary = {
            "analysis_schema_version": COVERAGE_SCHEMA_VERSION,
            "profile_id": profile.profile_id,
            "profile_name": profile.name,
            "profile_version": profile.version,
            "dataset_mode": dataset_mode,
            "content_version": dataset.content_version,
            "dataset_fingerprint": fingerprint,
            "workspace_id": workspace_id,
            "workspace_revision": workspace_revision,
            "baseline_fingerprint": baseline_fingerprint,
            "base_is_current": base_is_current,
            "analysis_complete": complete,
            "truncation_reasons": sorted(set(truncation_reasons)),
            "limits": dict(
                COVERAGE_ANALYSIS_LIMITS, recovery_search_depth=profile.recovery_search_depth
            ),
            "position_count": len(dataset.positions),
            "state_count": len(dataset.states),
            "eligible_state_count": len(active_states),
            "eligible_transition_count": eligible_edge_count,
            "position_family_count": len(profile.families),
            "position_family_present_count": family_present,
            "position_family_missing_count": len(profile.families) - family_present,
            "finding_count": len(findings),
            "integrity_error_count": validation_errors,
            "high_priority_finding_count": finding_counts.get("HIGH", 0),
            "medium_priority_finding_count": finding_counts.get("MEDIUM", 0),
            "low_priority_finding_count": finding_counts.get("LOW", 0),
            "informational_finding_count": finding_counts.get("INFORMATIONAL", 0),
            "draft_entity_count": unreviewed_count,
            "recovery_source_count": len(recovery_source_ids),
            "recovery_unreachable_count": len(recovery_unreachable)
            if recovery_unreachable is not None
            else None,
            "weak_component_count": connectivity["weak_component_count"],
            "strong_component_count": connectivity["strong_component_count"],
            "isolated_state_count": connectivity["isolated_state_count"],
            "states_without_incoming_count": connectivity["states_without_incoming_count"],
            "nonterminal_dead_end_count": connectivity["nonterminal_dead_end_count"],
            "states_unreachable_from_entries_count": len(
                connectivity["unreachable_from_entry_ids"]
            ),
        }
        return {
            "summary": summary,
            "positions": position_rows,
            "states": state_rows,
            "reactions": reaction_rows,
            "connectivity": connectivity,
            "findings": findings,
            "profile": self.profile_metadata(profile),
        }

    @staticmethod
    def profile_metadata(profile: CurriculumCoverageProfile) -> dict[str, Any]:
        return {
            "profile_id": profile.profile_id,
            "name": profile.name,
            "description": profile.description,
            "schema_version": profile.schema_version,
            "version": profile.version,
            "applicable_rulesets": list(profile.applicable_rulesets),
            "preferred_position_family_ids": list(profile.preferred_position_family_ids),
            "excluded_position_family_ids": list(profile.excluded_position_family_ids),
            "preferred_state_categories": list(profile.preferred_state_categories),
            "preferred_technique_categories": list(profile.preferred_technique_categories),
            "movement_preferences": dict(sorted(profile.movement_preferences.items())),
            "families": [
                {
                    "id": family.id,
                    "name": family.name,
                    "position_ids": list(family.position_ids),
                    "priority": family.priority,
                    "preference": family.preference,
                    "description": family.description,
                    "expectations": [
                        {
                            "perspective": expectation.perspective,
                            "metrics": {
                                key: {
                                    "applicable": metric.applicable,
                                    "minimum": metric.minimum,
                                }
                                for key, metric in sorted(expectation.metrics.items())
                            },
                            "expected_reaction_ids": list(expectation.expected_reaction_ids),
                        }
                        for expectation in family.expectations
                    ],
                }
                for family in profile.families
            ],
        }

    def _state_rows(
        self,
        *,
        states: dict[str, Any],
        positions: dict[str, Any],
        reactions: dict[str, Any],
        profile: CurriculumCoverageProfile,
        active_state_ids: set[str],
        outgoing: dict[str, list[_Edge]],
        incoming: dict[str, list[_Edge]],
        recovery_goals: set[str],
        recovery_distance: dict[str, int],
        analysis_complete: bool,
    ) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
        family_by_position = {
            position_id: family
            for family in profile.families
            for position_id in family.position_ids
        }
        rows: list[dict[str, Any]] = []
        reaction_groups: list[dict[str, Any]] = []
        for state_id in sorted(active_state_ids):
            state = states[state_id]
            family = family_by_position.get(state.position_id)
            state_out = outgoing.get(state_id, [])
            state_in = incoming.get(state_id, [])
            by_reaction: dict[str, list[_Edge]] = defaultdict(list)
            practitioner_initiated = 0
            for edge in state_out:
                if edge.reaction_id:
                    by_reaction[edge.reaction_id].append(edge)
                else:
                    practitioner_initiated += 1
            groups: list[dict[str, Any]] = []
            for reaction_id in sorted(by_reaction):
                reaction = reactions.get(reaction_id)
                row = {
                    "state_id": state_id,
                    "reaction_id": reaction_id,
                    "reaction_name": reaction.name if reaction else reaction_id,
                    "response_count": len(by_reaction[reaction_id]),
                    "transition_ids": sorted(
                        edge.transition.id for edge in by_reaction[reaction_id]
                    ),
                    "response_kind": "MULTIPLE" if len(by_reaction[reaction_id]) > 1 else "SINGLE",
                    "expected": False,
                }
                groups.append(row)
                reaction_groups.append(row)
            expectation = self._perspective_expectation(
                family,
                state.perspective.value
                if hasattr(state.perspective, "value")
                else str(state.perspective),
            )
            expected_reactions = set(expectation.expected_reaction_ids) if expectation else set()
            existing_ids = set(by_reaction)
            for reaction_id in sorted(expected_reactions - existing_ids):
                reaction = reactions.get(reaction_id)
                groups.append(
                    {
                        "state_id": state_id,
                        "reaction_id": reaction_id,
                        "reaction_name": reaction.name if reaction else reaction_id,
                        "response_count": 0,
                        "transition_ids": [],
                        "response_kind": "EXPECTED_MISSING",
                        "expected": True,
                    }
                )
            if state_id in recovery_goals:
                recovery_status = "AT_DESTINATION"
                recovery_steps: int | None = 0
            elif state_id in recovery_distance:
                recovery_steps = recovery_distance[state_id]
                recovery_status = "DIRECT" if recovery_steps == 1 else "INDIRECT"
            else:
                recovery_status = "NO_ROUTE_WITHIN_DEPTH" if analysis_complete else "UNKNOWN"
                recovery_steps = None
            unclassified = sum(
                1
                for edge in state_out
                if not any(
                    edge.category in categories for categories in profile.technique_roles.values()
                )
            )
            roles = {
                role: sum(1 for edge in state_out if edge.category in categories)
                for role, categories in profile.technique_roles.items()
            }
            recovery_option_count = sum(
                1
                for edge in state_out
                if edge.category in set(profile.technique_roles.get("recovery", ()))
                or states[edge.destination_id].category in profile.recovery_destination_categories
                or (
                    edge.destination_id in profile.recovery_destination_state_ids
                    and str(states[edge.destination_id].perspective) == str(state.perspective)
                )
            )
            roles["recovery"] = recovery_option_count
            continuation_destinations = {
                edge.destination_id
                for edge in state_out
                if not states[edge.destination_id].terminal and outgoing.get(edge.destination_id)
            }
            required_fields = profile.editorial_required_fields.get("STATE", ())
            missing_fields = [
                field for field in required_fields if not self._filled(getattr(state, field, None))
            ]
            readiness = (
                100
                if not required_fields
                else round(
                    100 * (len(required_fields) - len(missing_fields)) / len(required_fields)
                )
            )
            record = {
                "id": state.id,
                "name": state.name,
                "position_id": state.position_id,
                "position_name": positions[state.position_id].name,
                "position_family_id": family.id if family else None,
                "perspective": state.perspective.value
                if hasattr(state.perspective, "value")
                else str(state.perspective),
                "category": state.category,
                "terminal": state.terminal,
                "editorial_status": state.editorial_status.value
                if hasattr(state.editorial_status, "value")
                else str(state.editorial_status),
                "lifecycle_status": state.lifecycle_status.value
                if hasattr(state.lifecycle_status, "value")
                else str(state.lifecycle_status),
                "eligible_incoming_count": len(state_in),
                "eligible_outgoing_count": len(state_out),
                "unique_incoming_source_count": len({edge.source_id for edge in state_in}),
                "unique_outgoing_destination_count": len(
                    {edge.destination_id for edge in state_out}
                ),
                "unique_technique_count": len({edge.technique_id for edge in state_out}),
                "unique_reaction_count": len(by_reaction),
                "practitioner_initiated_count": practitioner_initiated,
                "offensive_option_count": roles.get("offensive", 0),
                "defensive_option_count": roles.get("defensive", 0),
                "retention_option_count": roles.get("retention", 0),
                "recovery_option_count": recovery_option_count,
                "advancement_option_count": roles.get("advancement", 0),
                "submission_option_count": roles.get("submission", 0),
                "chaining_destination_count": len(continuation_destinations),
                "unclassified_transition_count": unclassified,
                "editorial_readiness_percent": readiness,
                "missing_documentation_fields": missing_fields,
                "media_reference_count": len(state.media_ids),
                "source_reference_count": 0,
                "recovery_route_status": recovery_status,
                "recovery_route_steps": recovery_steps,
                "reaction_groups": sorted(
                    groups,
                    key=lambda row: (
                        str(row["reaction_name"]).casefold(),
                        str(row["reaction_id"]),
                    ),
                ),
            }
            rows.append(record)
        reaction_groups.sort(key=lambda row: (row["state_id"], row["reaction_id"]))
        return rows, reaction_groups

    def _position_rows(
        self,
        *,
        profile: CurriculumCoverageProfile,
        state_rows: list[dict[str, Any]],
        active_positions: set[str],
        edges: list[_Edge],
        family_by_position: dict[str, PositionFamilyProfile],
        graph_complete: bool,
    ) -> list[dict[str, Any]]:
        states_by_family_perspective: dict[tuple[str, str], list[dict[str, Any]]] = defaultdict(
            list
        )
        for row in state_rows:
            if row["position_family_id"]:
                states_by_family_perspective[
                    (row["position_family_id"], row["perspective"])
                ].append(row)
        output = []
        for family in profile.families:
            active_ids = sorted(set(family.position_ids) & active_positions)
            family_present = bool(active_ids)
            perspective_rows = []
            for expectation in family.expectations:
                state_group = states_by_family_perspective.get(
                    (family.id, expectation.perspective), []
                )
                grouped_edges = [
                    edge for edge in edges if edge.source_id in {row["id"] for row in state_group}
                ]
                dimension_actuals = {
                    "offensive": sum(row["offensive_option_count"] for row in state_group),
                    "defensive": sum(row["defensive_option_count"] for row in state_group),
                    "retention": sum(row["retention_option_count"] for row in state_group),
                    "reaction": len(
                        {edge.reaction_id for edge in grouped_edges if edge.reaction_id}
                    ),
                    "chaining": sum(row["chaining_destination_count"] for row in state_group),
                    "recovery": sum(row["recovery_option_count"] for row in state_group),
                    "documentation": round(
                        sum(row["editorial_readiness_percent"] for row in state_group)
                        / len(state_group)
                    )
                    if state_group
                    else 0,
                }
                unknown_roles = sum(row["unclassified_transition_count"] for row in state_group)
                dimension_rows = []
                for dimension in COVERAGE_DIMENSIONS:
                    target = expectation.metrics.get(dimension)
                    if target is None or not target.applicable:
                        status = "NOT_APPLICABLE"
                        minimum = 0
                    elif not graph_complete:
                        status = "UNKNOWN"
                        minimum = target.minimum
                    else:
                        minimum = target.minimum
                        actual = dimension_actuals[dimension]
                        if not state_group:
                            status = "MISSING"
                        elif (
                            dimension in {"offensive", "defensive", "retention", "recovery"}
                            and actual == 0
                            and unknown_roles
                        ):
                            status = "UNKNOWN"
                        elif actual == 0:
                            status = "MISSING"
                        elif actual < minimum:
                            status = "LIMITED"
                        else:
                            status = "TARGET_MET"
                    dimension_rows.append(
                        {
                            "dimension": dimension.upper(),
                            "label": _DIMENSION_LABELS[dimension],
                            "status": status,
                            "applicable": bool(target and target.applicable),
                            "actual": dimension_actuals[dimension],
                            "minimum": minimum,
                            "unit": "percent" if dimension == "documentation" else "options",
                            "evidence": [
                                f"{len(state_group)} active {expectation.perspective.lower()} contextual states",
                                f"{sum(row['eligible_outgoing_count'] for row in state_group)} eligible outgoing transitions",
                                f"{unknown_roles} transitions have a technique category not mapped to a profile role",
                            ],
                        }
                    )
                expected_ids = set(expectation.expected_reaction_ids)
                observed_ids = {edge.reaction_id for edge in grouped_edges if edge.reaction_id}
                missing_expected = sorted(expected_ids - observed_ids) if graph_complete else []
                if not family_present:
                    bucket_status = "MISSING"
                elif not graph_complete:
                    bucket_status = "UNKNOWN"
                elif not state_group:
                    bucket_status = "MISSING"
                else:
                    applicable_rows = [row for row in dimension_rows if row["applicable"]]
                    bucket_status = (
                        "TARGET_MET"
                        if all(row["status"] == "TARGET_MET" for row in applicable_rows)
                        and not missing_expected
                        else (
                            "UNKNOWN"
                            if any(row["status"] == "UNKNOWN" for row in applicable_rows)
                            else "LIMITED"
                        )
                    )
                position_id = (
                    active_ids[0]
                    if active_ids
                    else (family.position_ids[0] if family.position_ids else None)
                )
                perspective_rows.append(
                    {
                        "perspective": expectation.perspective,
                        "state_count": len(state_group),
                        "eligible_incoming_count": sum(
                            row["eligible_incoming_count"] for row in state_group
                        ),
                        "eligible_outgoing_count": sum(
                            row["eligible_outgoing_count"] for row in state_group
                        ),
                        "unique_reaction_count": len(
                            {edge.reaction_id for edge in grouped_edges if edge.reaction_id}
                        ),
                        "unique_technique_count": len(
                            {edge.technique_id for edge in grouped_edges}
                        ),
                        "practitioner_initiated_count": sum(
                            row["practitioner_initiated_count"] for row in state_group
                        ),
                        "editorial_readiness_percent": dimension_actuals["documentation"],
                        "coverage_status": bucket_status,
                        "metrics": dimension_rows,
                        "expected_reaction_ids": sorted(expected_ids),
                        "missing_expected_reaction_ids": missing_expected,
                        "state_ids": [row["id"] for row in state_group],
                        "position_id": position_id,
                    }
                )
            family_state_rows = [
                row for row in state_rows if row["position_family_id"] == family.id
            ]
            family_edges = [
                edge for edge in edges if edge.source_id in {row["id"] for row in family_state_rows}
            ]
            output.append(
                {
                    "family_id": family.id,
                    "name": family.name,
                    "priority": family.priority,
                    "preference": family.preference,
                    "description": family.description,
                    "present": family_present,
                    "position_ids": list(family.position_ids),
                    "active_position_ids": active_ids,
                    "active_state_count": len(family_state_rows),
                    "eligible_transition_count": len(family_edges),
                    "unique_technique_count": len({edge.technique_id for edge in family_edges}),
                    "unique_reaction_count": len(
                        {edge.reaction_id for edge in family_edges if edge.reaction_id}
                    ),
                    "editorial_readiness_percent": round(
                        sum(row["editorial_readiness_percent"] for row in family_state_rows)
                        / len(family_state_rows)
                    )
                    if family_state_rows
                    else 0,
                    "perspectives": perspective_rows,
                }
            )
        return output

    def _connectivity(
        self,
        *,
        states: dict[str, Any],
        profile: CurriculumCoverageProfile,
        state_ids: set[str],
        outgoing: dict[str, list[_Edge]],
        incoming: dict[str, list[_Edge]],
        family_by_position: dict[str, PositionFamilyProfile],
        complete: bool,
    ) -> dict[str, Any]:
        undirected: dict[str, set[str]] = {state_id: set() for state_id in state_ids}
        for edge_list in outgoing.values():
            for edge in edge_list:
                if edge.source_id in undirected and edge.destination_id in undirected:
                    undirected[edge.source_id].add(edge.destination_id)
                    undirected[edge.destination_id].add(edge.source_id)
        weak_components = self._components(state_ids, undirected)
        directed = {
            state_id: sorted(
                {
                    edge.destination_id
                    for edge in outgoing.get(state_id, [])
                    if edge.destination_id in state_ids
                }
            )
            for state_id in state_ids
        }
        reverse = {
            state_id: sorted(
                {
                    edge.source_id
                    for edge in incoming.get(state_id, [])
                    if edge.source_id in state_ids
                }
            )
            for state_id in state_ids
        }
        strong_components = self._strong_components(state_ids, directed, reverse)
        entry_ids = sorted(set(profile.entry_state_ids) & state_ids)
        goal_ids = sorted(set(profile.goal_state_ids) & state_ids)
        reachable_from_entries = self._reachable(entry_ids, directed)
        reaches_goals = self._reachable(goal_ids, reverse)
        degrees = []
        for state_id in sorted(state_ids):
            state = states[state_id]
            position_family = family_by_position.get(state.position_id)
            out_neighbors = sorted(set(directed[state_id]))
            in_neighbors = sorted(set(reverse[state_id]))
            degrees.append(
                {
                    "state_id": state_id,
                    "state_name": state.name,
                    "position_id": state.position_id,
                    "position_family_id": position_family.id if position_family else None,
                    "perspective": state.perspective.value
                    if hasattr(state.perspective, "value")
                    else str(state.perspective),
                    "incoming_transition_degree": len(incoming.get(state_id, [])),
                    "outgoing_transition_degree": len(outgoing.get(state_id, [])),
                    "unique_incoming_neighbor_count": len(in_neighbors),
                    "unique_outgoing_neighbor_count": len(out_neighbors),
                    "unique_neighbor_count": len(set(in_neighbors) | set(out_neighbors)),
                    "reachable_position_family_count": None,
                }
            )
        hubs = sorted(
            degrees,
            key=lambda row: (
                -row["unique_neighbor_count"],
                -(row["incoming_transition_degree"] + row["outgoing_transition_degree"]),
                row["state_id"],
            ),
        )[:10]
        for row in hubs:
            row["reachable_position_family_count"] = self._reachable_family_count(
                row["state_id"], directed, states, family_by_position, max_depth=4
            )
        samples = []
        for index, component in enumerate(weak_components[:25], start=1):
            component_edges = sum(
                1
                for source_id in component
                for target_id in directed[source_id]
                if target_id in component
            )
            families = sorted(
                {
                    family_by_position[states[state_id].position_id].id
                    for state_id in component
                    if states[state_id].position_id in family_by_position
                }
            )
            samples.append(
                {
                    "component_id": f"W{index:03d}",
                    "state_count": len(component),
                    "transition_count": component_edges,
                    "position_family_ids": families,
                    "sample_state_ids": component[:5],
                }
            )
        strong_samples = [
            {
                "component_id": f"S{index:03d}",
                "state_count": len(component),
                "sample_state_ids": component[:5],
            }
            for index, component in enumerate(strong_components[:25], start=1)
        ]
        isolated = sorted(
            state_id for state_id in state_ids if not directed[state_id] and not reverse[state_id]
        )
        no_incoming = sorted(state_id for state_id in state_ids if not reverse[state_id])
        dead_ends = sorted(
            state_id
            for state_id in state_ids
            if not states[state_id].terminal and not directed[state_id]
        )
        return {
            "analysis_complete": complete,
            "weak_component_count": len(weak_components),
            "strong_component_count": len(strong_components),
            "isolated_state_count": len(isolated),
            "states_without_incoming_count": len(no_incoming),
            "nonterminal_dead_end_count": len(dead_ends),
            "weak_component_samples": samples,
            "strong_component_samples": strong_samples,
            "isolated_state_ids": isolated[:100],
            "isolated_state_ids_truncated": len(isolated) > 100,
            "states_without_incoming_ids": no_incoming[:100],
            "states_without_incoming_ids_truncated": len(no_incoming) > 100,
            "nonterminal_dead_end_ids": dead_ends[:100],
            "nonterminal_dead_end_ids_truncated": len(dead_ends) > 100,
            "entry_state_ids": entry_ids,
            "missing_entry_state_ids": sorted(set(profile.entry_state_ids) - state_ids),
            "goal_state_ids": goal_ids,
            "missing_goal_state_ids": sorted(set(profile.goal_state_ids) - state_ids),
            "reachable_from_entry_ids": sorted(reachable_from_entries),
            "unreachable_from_entry_ids": sorted(state_ids - reachable_from_entries),
            "can_reach_goal_ids": sorted(reaches_goals),
            "unable_to_reach_goal_ids": sorted(state_ids - reaches_goals),
            "hubs": hubs,
            "degrees": degrees,
        }

    def _findings(
        self,
        *,
        dataset: KnowledgeDataset,
        profile: CurriculumCoverageProfile,
        states: dict[str, Any],
        reactions: dict[str, Any],
        techniques: dict[str, Any],
        state_rows: list[dict[str, Any]],
        position_rows: list[dict[str, Any]],
        edges: list[_Edge],
        outgoing: dict[str, list[_Edge]],
        recovery_distance: dict[str, int],
        recovery_goals: set[str],
        fingerprint: str,
        workspace_revision: int | None,
        analysis_complete: bool,
        graph_complete: bool,
        truncation_reasons: list[str],
    ) -> list[dict[str, Any]]:
        findings: dict[str, dict[str, Any]] = {}

        def add(
            code: str,
            category: str,
            priority: str,
            entity_type: str,
            entity_id: str | None,
            explanation: str,
            evidence: list[str],
            expectation: str | None = None,
            suggested_action: str = "Review the evidence and update the draft only if it matches the intended curriculum.",
            family_id: str | None = None,
            perspective: str | None = None,
            editorial_status: str | None = None,
            affected_entity_ids: list[str] | None = None,
        ) -> None:
            affected = sorted(set(affected_entity_ids or ([entity_id] if entity_id else [])))
            signature = "|".join(
                (code, entity_type, entity_id or "", family_id or "", perspective or "")
            )
            finding_id = f"{code.lower()}-{hashlib.sha1(signature.encode()).hexdigest()[:12]}"
            findings[finding_id] = {
                "id": finding_id,
                "signature": signature,
                "code": code,
                "category": category,
                "priority": priority,
                "entity_type": entity_type,
                "entity_id": entity_id,
                "affected_entity_ids": affected,
                "affected_entity_count": len(affected),
                "position_family_id": family_id,
                "perspective": perspective,
                "explanation": explanation,
                "evidence": sorted(set(evidence)),
                "expectation": expectation,
                "suggested_action": suggested_action,
                "editorial_status": editorial_status,
                "dataset_fingerprint": fingerprint,
                "workspace_revision": workspace_revision,
            }

        for item in validate_dataset(dataset):
            if item.severity.value != "ERROR":
                continue
            add(
                item.code,
                "INTEGRITY",
                "INTEGRITY_ERROR",
                item.entity_type,
                item.entity_id,
                item.message,
                [item.field_path],
                suggested_action="Repair the referenced identifier or field in the existing editor before treating coverage results as complete.",
            )

        if not analysis_complete:
            add(
                "ANALYSIS_INCOMPLETE",
                "INTEGRITY",
                "INFORMATIONAL",
                "DATASET",
                None,
                "The configured analysis bounds were reached, so one or more graph measurements are partial.",
                [f"Truncation reason: {reason}" for reason in sorted(truncation_reasons)],
                "Read analysisComplete and truncationReasons before interpreting graph totals or missing routes.",
                "Use this report as a bounded snapshot summary and run the analysis again after choosing an appropriate dataset scope.",
            )

        for family_row in position_rows:
            family = next(item for item in profile.families if item.id == family_row["family_id"])
            family_priority = self._priority_for_family(family)
            if not family_row["present"]:
                add(
                    "POSITIONAL_FAMILY_MISSING",
                    "COVERAGE",
                    family_priority,
                    "POSITION",
                    None,
                    f"{family.name} is an explicit {profile.name} target but has no active applicable position record.",
                    [
                        f"Expected position identifiers: {', '.join(family.position_ids) if family.position_ids else 'none assigned in the current ontology'}",
                        f"Profile priority: {family.priority}/5",
                    ],
                    "This profile includes the positional family.",
                    "Review whether an existing position identifier should be reused or whether a new position is justified. Do not add a record solely to satisfy the report.",
                    family_id=family.id,
                )
                continue
            if not graph_complete:
                continue
            for bucket in family_row["perspectives"]:
                if bucket["state_count"] == 0:
                    add(
                        "PERSPECTIVE_CONTEXT_MISSING",
                        "COVERAGE",
                        family_priority,
                        "POSITION",
                        bucket["position_id"],
                        f"{family.name} has no active {bucket['perspective'].lower()} contextual state.",
                        [
                            f"Active position identifiers: {', '.join(family_row['active_position_ids'])}"
                        ],
                        f"The profile expects a {bucket['perspective'].lower()} context.",
                        "Inspect the existing position and add a contextual state only if it belongs in this curriculum.",
                        family_id=family.id,
                        perspective=bucket["perspective"],
                    )
                    continue
                for metric in bucket["metrics"]:
                    if not metric["applicable"] or metric["status"] not in {"MISSING", "LIMITED"}:
                        continue
                    code_prefix = "MISSING" if metric["status"] == "MISSING" else "LIMITED"
                    code = f"{code_prefix}_{metric['dimension']}"
                    add(
                        code,
                        "COVERAGE",
                        family_priority,
                        "POSITION",
                        bucket["position_id"],
                        f"{family.name} ({bucket['perspective'].lower()}) has {metric['actual']} {metric['label']}; this profile expects at least {metric['minimum']}.",
                        metric["evidence"],
                        f"{metric['label']}: {metric['minimum']} or more.",
                        f"Open the {family.name} context and review existing branches before adding an appropriate {metric['label']}.",
                        family_id=family.id,
                        perspective=bucket["perspective"],
                    )
                for reaction_id in bucket["missing_expected_reaction_ids"]:
                    reaction = reactions.get(reaction_id)
                    add(
                        "EXPECTED_REACTION_WITHOUT_RESPONSE",
                        "REACTION",
                        family_priority,
                        "POSITION",
                        bucket["position_id"],
                        f"The profile expects a response to {reaction.name if reaction else reaction_id} in {family.name} ({bucket['perspective'].lower()}), but no eligible transition documents one.",
                        [
                            f"Expected reaction identifier: {reaction_id}",
                            f"Active contextual states: {', '.join(bucket['state_ids'])}",
                        ],
                        "A profile-authored reaction expectation has no eligible response.",
                        "Inspect current actions from the affected state and reuse an existing reaction identifier where appropriate.",
                        family_id=family.id,
                        perspective=bucket["perspective"],
                    )

        family_priority_map = {
            family.id: self._priority_for_family(family) for family in profile.families
        }
        for row in state_rows if graph_complete else []:
            state = states[row["id"]]
            family_id = row["position_family_id"]
            priority = family_priority_map.get(family_id or "", "MEDIUM")
            outgoing_edges = outgoing.get(state.id, [])
            if not state.terminal and not outgoing_edges:
                add(
                    "NONTERMINAL_STATE_WITHOUT_EXIT",
                    "STRUCTURE",
                    priority,
                    "STATE",
                    state.id,
                    "This active nonterminal state has no eligible outgoing transition in the selected ruleset.",
                    [
                        f"State category: {state.category}",
                        f"Position: {row['position_name']} ({row['perspective'].lower()})",
                        f"Eligible outgoing transitions: {row['eligible_outgoing_count']}",
                    ],
                    "Nonterminal states should have documented exits when they are part of an active decision flow.",
                    "Open the state editor or Draft Graph centered on this state and review whether an exit belongs here.",
                    family_id=family_id,
                    perspective=row["perspective"],
                    editorial_status=row["editorial_status"],
                )
            recovery_missing = row["recovery_route_status"] == "NO_ROUTE_WITHIN_DEPTH"
            if state.category == "ATTACK_IN_PROGRESS":
                if not outgoing_edges:
                    add(
                        "ATTACK_WITHOUT_FOLLOW_UP",
                        "RECOVERY",
                        priority,
                        "STATE",
                        state.id,
                        "This attack-in-progress state has no eligible follow-up transition.",
                        [f"State category: {state.category}", "Eligible outgoing transitions: 0"],
                        "The profile calls for review of attack-chain continuity.",
                        "Open the transition editor from this state and document a valid continuation or recovery option if applicable.",
                        family_id=family_id,
                        perspective=row["perspective"],
                    )
                if recovery_missing:
                    add(
                        "ATTACK_WITHOUT_RECOVERY_BRANCH",
                        "RECOVERY",
                        priority,
                        "STATE",
                        state.id,
                        f"No profile-approved recovery destination is reachable within {profile.recovery_search_depth} movement steps.",
                        [
                            f"Eligible outgoing transitions: {len(outgoing_edges)}",
                            f"Approved recovery destinations present: {len(recovery_goals)}",
                        ],
                        "Recovery reachability uses the destinations and source categories declared by the selected profile.",
                        "Review the attack's existing branches and add a contextually valid recovery route only if it belongs in the instructional model.",
                        family_id=family_id,
                        perspective=row["perspective"],
                    )
            if state.category == "SUBMISSION_CONTROL":
                terminal_edges = [
                    edge for edge in outgoing_edges if states[edge.destination_id].terminal
                ]
                defensive_edges = [
                    edge
                    for edge in outgoing_edges
                    if edge.category in set(profile.technique_roles.get("defensive", ()))
                    or edge.category in set(profile.technique_roles.get("recovery", ()))
                ]
                if not terminal_edges:
                    add(
                        "SUBMISSION_CONTROL_WITHOUT_COMPLETION",
                        "COVERAGE",
                        priority,
                        "STATE",
                        state.id,
                        "This submission-control state has no eligible transition to a documented terminal completion outcome.",
                        [
                            f"Eligible outgoing transitions: {len(outgoing_edges)}",
                            f"Terminal outcomes: {sum(1 for candidate in states.values() if candidate.terminal and candidate.id in {edge.destination_id for edge in outgoing_edges})}",
                        ],
                        "Submission-control completion is a profile review expectation; no finishing method is inferred from a name.",
                        "Review the submission-control branches and add a conditional completion outcome if this state represents one.",
                        family_id=family_id,
                        perspective=row["perspective"],
                    )
                if not defensive_edges:
                    add(
                        "SUBMISSION_CONTROL_WITHOUT_DEFENSIVE_BRANCH",
                        "RECOVERY",
                        priority,
                        "STATE",
                        state.id,
                        "No eligible defensive, escape, retention, or recovery transition is documented from this submission-control state.",
                        [
                            f"Eligible outgoing transitions: {len(outgoing_edges)}",
                            "Defensive classification uses profile-mapped technique categories.",
                        ],
                        "The profile asks authors to review the opponent-response branch.",
                        "Review whether the submission control has a valid defensive response or reassessment branch.",
                        family_id=family_id,
                        perspective=row["perspective"],
                    )
            if (
                state.category in {"DEFENSIVE_EMERGENCY", "ATTACK_IN_PROGRESS"}
                and recovery_missing
                and state.category != "ATTACK_IN_PROGRESS"
            ):
                add(
                    "DEFENSIVE_STATE_WITHOUT_RECOVERY_ROUTE",
                    "RECOVERY",
                    priority,
                    "STATE",
                    state.id,
                    f"No profile-approved recovery destination is reachable within {profile.recovery_search_depth} movement steps.",
                    [
                        f"State category: {state.category}",
                        f"Eligible outgoing transitions: {len(outgoing_edges)}",
                    ],
                    "Recovery destinations are the explicit profile state IDs and RECOVERY_STATE categories.",
                    "Inspect the state and its Draft Graph neighborhood for a contextually appropriate recovery route.",
                    family_id=family_id,
                    perspective=row["perspective"],
                )

        self._editorial_findings(dataset, profile, add)
        if graph_complete:
            self._reuse_findings(dataset, profile, states, techniques, edges, add)
        return sorted(
            findings.values(),
            key=lambda item: (
                _PRIORITY_ORDER[item["priority"]],
                item["position_family_id"] or "~",
                item["perspective"] or "~",
                item["category"],
                item["entity_type"],
                item["entity_id"] or "~",
                item["code"],
                item["id"],
            ),
        )

    def _editorial_findings(
        self, dataset: KnowledgeDataset, profile: CurriculumCoverageProfile, add: Any
    ) -> None:
        groups: list[tuple[str, Sequence[Entity | Transition]]] = [
            ("STATE", dataset.states),
            ("TECHNIQUE", dataset.techniques),
            ("TRANSITION", dataset.transitions),
        ]
        for entity_type, records in groups:
            fields = profile.editorial_required_fields.get(entity_type, ())
            for record in records:
                if not self._active(record):
                    continue
                for field in fields:
                    if self._filled(getattr(record, field, None)):
                        continue
                    code = self._missing_field_code(field)
                    priority = "LOW"
                    add(
                        code,
                        "EDITORIAL",
                        priority,
                        entity_type,
                        record.id,
                        f"The active {entity_type.lower()} record {record.id} has no documented {field.replace('_', ' ')}.",
                        [
                            f"Editorial status: {record.editorial_status.value if hasattr(record.editorial_status, 'value') else record.editorial_status}",
                            f"Required by profile {profile.profile_id} v{profile.version}",
                        ],
                        f"Profile documentation field: {field}.",
                        "Add concise, reviewable documentation in the existing editor; leave the record unverified until a human review occurs.",
                        editorial_status=record.editorial_status.value
                        if hasattr(record.editorial_status, "value")
                        else str(record.editorial_status),
                    )
                if entity_type in {"TECHNIQUE", "TRANSITION"}:
                    for field, code, label in (
                        ("media_ids", "MISSING_MEDIA_REFERENCE", "media"),
                        ("source_ids", "MISSING_INSTRUCTIONAL_SOURCE", "instructional source"),
                    ):
                        if getattr(record, field, []):
                            continue
                        add(
                            code,
                            "EDITORIAL",
                            "LOW",
                            entity_type,
                            record.id,
                            f"The active {entity_type.lower()} record {record.id} has no linked {label}.",
                            [
                                f"Profile: {profile.name}",
                                "Media and source links are reported as documentation gaps, not as technical-validity or safety judgments.",
                            ],
                            f"Add a {label} reference where one is available and appropriate.",
                            "Use the existing metadata editor and keep any rights or attribution details attached to the referenced record.",
                            editorial_status=record.editorial_status.value
                            if hasattr(record.editorial_status, "value")
                            else str(record.editorial_status),
                        )

    def _reuse_findings(
        self,
        dataset: KnowledgeDataset,
        profile: CurriculumCoverageProfile,
        states: dict[str, Any],
        techniques: dict[str, Any],
        edges: list[_Edge],
        add: Any,
    ) -> None:
        used_techniques = {edge.technique_id for edge in edges}
        used_reactions = {edge.reaction_id for edge in edges if edge.reaction_id}
        used_prerequisites = {item for edge in edges for item in edge.transition.prerequisite_ids}
        used_concepts = {item for edge in edges for item in edge.transition.concept_ids} | {
            item for technique in techniques.values() for item in technique.concept_ids
        }
        used_media = (
            {item for edge in edges for item in edge.transition.media_ids}
            | {item for state in states.values() for item in state.media_ids}
            | {item for technique in techniques.values() for item in technique.media_ids}
        )
        used_sources = (
            {item for edge in edges for item in edge.transition.source_ids}
            | {item for technique in techniques.values() for item in technique.source_ids}
            | {media.source_id for media in dataset.media if media.source_id}
        )
        for technique in dataset.techniques:
            if (
                self._active(technique)
                and self._applies(technique.applicability, profile)
                and technique.id not in used_techniques
            ):
                add(
                    "TECHNIQUE_WITHOUT_CONTEXT",
                    "REUSE",
                    "LOW",
                    "TECHNIQUE",
                    technique.id,
                    f"Technique {technique.name} has no eligible contextual transition in the selected ruleset.",
                    [
                        f"Technique category: {technique.category}",
                        f"Rulesets: {', '.join(technique.applicability)}",
                    ],
                    "A technique can remain in the library without a context; this is a reuse observation, not an error.",
                    "Review whether an existing transition should reuse this technique.",
                    editorial_status=technique.editorial_status.value
                    if hasattr(technique.editorial_status, "value")
                    else str(technique.editorial_status),
                )
        for reaction in dataset.reactions:
            if self._active(reaction) and reaction.id not in used_reactions:
                add(
                    "UNUSED_REACTION",
                    "REUSE",
                    "INFORMATIONAL",
                    "REACTION",
                    reaction.id,
                    f"Reaction {reaction.name} has no eligible contextual response transition in the selected ruleset.",
                    [f"Reaction category: {reaction.category}"],
                    "The profile does not require every ontology reaction to occur in every state.",
                    "Review this reaction only when expanding a relevant positional context.",
                )
        for kind, records, used, code in (
            ("PREREQUISITE", dataset.prerequisites, used_prerequisites, "UNUSED_PREREQUISITE"),
            ("CONCEPT", dataset.concepts, used_concepts, "UNUSED_CONCEPT"),
            ("MEDIA", dataset.media, used_media, "UNREFERENCED_MEDIA"),
            ("SOURCE", dataset.sources, used_sources, "UNREFERENCED_SOURCE"),
        ):
            for record in records:
                if self._active(record) and record.id not in used:
                    add(
                        code,
                        "REUSE",
                        "LOW",
                        kind,
                        record.id,
                        f"{kind.lower().capitalize()} {record.name} is not referenced by an eligible transition in this ruleset.",
                        [f"Identifier: {record.id}"],
                        "An unreferenced record is an authoring observation, not an integrity error.",
                        "Review whether this record should be linked from an existing technique or transition.",
                        editorial_status=record.editorial_status.value
                        if hasattr(record.editorial_status, "value")
                        else str(record.editorial_status),
                    )
        duplicate_groups: dict[tuple[Any, ...], list[str]] = defaultdict(list)
        for edge in edges:
            transition = edge.transition
            signature = (
                transition.source_state_id,
                transition.destination_state_id,
                transition.reaction_id,
                transition.technique_id,
                tuple(sorted(transition.prerequisite_ids)),
                tuple(sorted(transition.concept_ids)),
                tuple(sorted(transition.rulesets)),
                transition.inversion_required,
                transition.positional_commitment,
            )
            duplicate_groups[signature].append(transition.id)
        for signature, transition_ids in sorted(
            duplicate_groups.items(), key=lambda item: item[1][0]
        ):
            if len(transition_ids) < 2:
                continue
            source_id, destination_id = signature[:2]
            add(
                "POSSIBLE_DUPLICATE_TRANSITION",
                "REUSE",
                "MEDIUM",
                "TRANSITION",
                transition_ids[0],
                "These eligible transitions share the same endpoints, reaction, technique, prerequisites, concepts, ruleset, inversion value, and positional commitment.",
                [
                    f"Potential duplicate transition IDs: {', '.join(sorted(transition_ids))}",
                    f"Source state: {source_id}",
                    f"Destination state: {destination_id}",
                ],
                "Exact semantic signatures are a review cue; parallel transitions can still be intentional.",
                "Compare the complete records and instructor intent. Do not merge or delete automatically.",
                affected_entity_ids=transition_ids,
            )
        entity_groups: dict[str, list[tuple[str, str, str]]] = defaultdict(list)
        entity_collections: list[tuple[str, Sequence[Entity]]] = [
            ("POSITION", dataset.positions),
            ("STATE", dataset.states),
            ("REACTION", dataset.reactions),
            ("TECHNIQUE", dataset.techniques),
            ("PREREQUISITE", dataset.prerequisites),
            ("CONCEPT", dataset.concepts),
        ]
        for kind, entity_records in entity_collections:
            for entity_record in entity_records:
                if not self._active(entity_record):
                    continue
                labels = {entity_record.name}
                aliases = getattr(entity_record, "aliases", [])
                if isinstance(aliases, list):
                    labels.update(alias for alias in aliases if isinstance(alias, str))
                for label in labels:
                    normalized = self._normalized_name(label)
                    if normalized:
                        entity_groups[normalized].append((kind, entity_record.id, label))
        for normalized, rows in sorted(entity_groups.items()):
            unique = sorted(set((kind, entity_id) for kind, entity_id, _ in rows))
            if len(unique) < 2:
                continue
            ids = [f"{kind}:{entity_id}" for kind, entity_id in unique]
            add(
                "POSSIBLE_DUPLICATE_ENTITY_NAME",
                "REUSE",
                "LOW",
                unique[0][0],
                unique[0][1],
                f"Active entity names or aliases normalize to the same phrase: {normalized}.",
                [f"Entities: {', '.join(ids)}"],
                "Name similarity is a review cue; it does not prove semantic duplication.",
                "Review canonical identifiers, aliases, and domain meaning before changing records.",
                affected_entity_ids=[entity_id for _, entity_id in unique],
            )

    @staticmethod
    def _metric_status(
        actual: int, minimum: int, *, applicable: bool, state_count: int, unknown: bool = False
    ) -> str:
        if not applicable:
            return "NOT_APPLICABLE"
        if not state_count:
            return "MISSING"
        if actual == 0 and unknown:
            return "UNKNOWN"
        if actual == 0:
            return "MISSING"
        return "TARGET_MET" if actual >= minimum else "LIMITED"

    @staticmethod
    def _perspective_expectation(
        family: PositionFamilyProfile | None, perspective: str
    ) -> Any | None:
        if family is None:
            return None
        return next((item for item in family.expectations if item.perspective == perspective), None)

    @staticmethod
    def _priority_for_family(family: PositionFamilyProfile) -> str:
        if family.preference == "DEPRIORITIZED":
            return "LOW"
        if family.priority <= 2:
            return "HIGH"
        if family.priority <= 4:
            return "MEDIUM"
        return "LOW"

    @staticmethod
    def _active(record: Any) -> bool:
        status = getattr(record, "lifecycle_status", "ACTIVE")
        return (status.value if hasattr(status, "value") else str(status)) == "ACTIVE"

    @staticmethod
    def _applies(rulesets: list[str] | tuple[str, ...], profile: CurriculumCoverageProfile) -> bool:
        return bool(set(rulesets) & set(profile.applicable_rulesets))

    @staticmethod
    def _filled(value: Any) -> bool:
        if value is None:
            return False
        if isinstance(value, str):
            return bool(value.strip())
        if isinstance(value, (list, tuple, set, dict)):
            return bool(value)
        return True

    @staticmethod
    def _missing_field_code(field: str) -> str:
        return {
            "recognition_cues": "MISSING_RECOGNITION_CUES",
            "control_objective": "MISSING_CONTROL_OBJECTIVE",
            "execution_cues": "MISSING_EXECUTION_CUES",
            "common_mistakes": "MISSING_COMMON_MISTAKES",
            "description": "MISSING_DESCRIPTION",
            "execution_notes": "MISSING_EXECUTION_NOTES",
            "expected_outcome": "MISSING_EXPECTED_OUTCOME",
            "failure_considerations": "MISSING_FAILURE_CONSIDERATIONS",
        }.get(field, f"MISSING_{field.upper()}")

    @staticmethod
    def _normalized_name(value: str) -> str:
        folded = unicodedata.normalize("NFKC", value).casefold()
        return re.sub(r"\s+", " ", re.sub(r"[^\w\s-]", " ", folded)).strip()

    @staticmethod
    def _reverse_distances(
        goals: set[str],
        incoming: dict[str, list[_Edge]],
        *,
        max_depth: int,
        work_limit: int,
    ) -> tuple[dict[str, int], int]:
        distance = {state_id: 0 for state_id in sorted(goals)}
        queue = deque(sorted(goals))
        work = 0
        while queue:
            current = queue.popleft()
            current_distance = distance[current]
            if current_distance >= max_depth:
                continue
            for edge in sorted(
                incoming.get(current, []), key=lambda item: (item.source_id, item.transition.id)
            ):
                work += 1
                if work > work_limit:
                    return {}, work
                if edge.source_id not in distance:
                    distance[edge.source_id] = current_distance + 1
                    queue.append(edge.source_id)
        return distance, work

    @staticmethod
    def _components(state_ids: set[str], adjacency: dict[str, set[str]]) -> list[list[str]]:
        unseen = set(state_ids)
        components = []
        while unseen:
            root = min(unseen)
            queue = deque([root])
            unseen.remove(root)
            component = []
            while queue:
                current = queue.popleft()
                component.append(current)
                for neighbor in sorted(adjacency[current]):
                    if neighbor in unseen:
                        unseen.remove(neighbor)
                        queue.append(neighbor)
            components.append(sorted(component))
        return sorted(components, key=lambda item: (item[0], len(item)))

    @staticmethod
    def _strong_components(
        state_ids: set[str], adjacency: dict[str, list[str]], reverse: dict[str, list[str]]
    ) -> list[list[str]]:
        visited: set[str] = set()
        order: list[str] = []
        for root in sorted(state_ids):
            if root in visited:
                continue
            visited.add(root)
            stack: list[tuple[str, Any]] = [(root, iter(adjacency[root]))]
            while stack:
                node, neighbors = stack[-1]
                try:
                    neighbor = next(neighbors)
                except StopIteration:
                    order.append(node)
                    stack.pop()
                    continue
                if neighbor not in visited:
                    visited.add(neighbor)
                    stack.append((neighbor, iter(adjacency[neighbor])))
        assigned: set[str] = set()
        components = []
        for root in reversed(order):
            if root in assigned:
                continue
            assigned.add(root)
            queue = [root]
            component = []
            while queue:
                node = queue.pop()
                component.append(node)
                for neighbor in reverse[node]:
                    if neighbor not in assigned:
                        assigned.add(neighbor)
                        queue.append(neighbor)
            components.append(sorted(component))
        return sorted(components, key=lambda item: (item[0], len(item)))

    @staticmethod
    def _reachable(starts: list[str], adjacency: dict[str, list[str]]) -> set[str]:
        visited = set(starts)
        queue = deque(starts)
        while queue:
            for neighbor in adjacency.get(queue.popleft(), []):
                if neighbor not in visited:
                    visited.add(neighbor)
                    queue.append(neighbor)
        return visited

    @staticmethod
    def _reachable_family_count(
        start: str,
        adjacency: dict[str, list[str]],
        states: dict[str, Any],
        family_by_position: dict[str, PositionFamilyProfile],
        *,
        max_depth: int,
    ) -> int:
        visited = {start}
        queue: deque[tuple[str, int]] = deque([(start, 0)])
        families: set[str] = set()
        while queue:
            current, depth = queue.popleft()
            family = family_by_position.get(states[current].position_id)
            if family:
                families.add(family.id)
            if depth == max_depth:
                continue
            for neighbor in adjacency.get(current, []):
                if neighbor not in visited:
                    visited.add(neighbor)
                    queue.append((neighbor, depth + 1))
        return len(families)


def filter_findings(
    findings: list[dict[str, Any]],
    *,
    query: str = "",
    priority: str | None = None,
    category: str | None = None,
    position_family_id: str | None = None,
    perspective: str | None = None,
    entity_type: str | None = None,
    editorial_status: str | None = None,
) -> list[dict[str, Any]]:
    needle = query.strip().casefold()
    if priority is not None and priority not in _PRIORITY_ORDER:
        raise ValueError("priority filter is invalid")
    allowed_categories = {
        "INTEGRITY",
        "STRUCTURE",
        "COVERAGE",
        "REACTION",
        "RECOVERY",
        "CONNECTIVITY",
        "REUSE",
        "EDITORIAL",
    }
    if category is not None and category not in allowed_categories:
        raise ValueError("category filter is invalid")
    if editorial_status is not None and editorial_status not in {"DRAFT", "REVIEWED", "VERIFIED"}:
        raise ValueError("editorialStatus filter is invalid")
    rows = []
    for item in findings:
        if priority and item["priority"] != priority:
            continue
        if category and item["category"] != category:
            continue
        if position_family_id and item["position_family_id"] != position_family_id:
            continue
        if perspective and item["perspective"] != perspective:
            continue
        if entity_type and item["entity_type"] != entity_type:
            continue
        if editorial_status and item["editorial_status"] != editorial_status:
            continue
        if needle:
            searchable = " ".join(
                (
                    item["code"],
                    item["explanation"],
                    item["entity_id"] or "",
                    item["entity_type"],
                    " ".join(item["evidence"]),
                    " ".join(item["affected_entity_ids"]),
                )
            ).casefold()
            if needle not in searchable:
                continue
        rows.append(item)
    return rows


def paginate_findings(findings: list[dict[str, Any]], *, limit: int, offset: int) -> dict[str, Any]:
    if not 1 <= limit <= COVERAGE_FINDINGS_MAX_PAGE_SIZE:
        raise ValueError(f"limit must be between 1 and {COVERAGE_FINDINGS_MAX_PAGE_SIZE}")
    if not 0 <= offset <= 1_000_000:
        raise ValueError("offset is invalid")
    return {
        "items": findings[offset : offset + limit],
        "total_count": len(findings),
        "limit": limit,
        "offset": offset,
    }


def paginate_states(states: list[dict[str, Any]], *, limit: int, offset: int) -> dict[str, Any]:
    if not 1 <= limit <= COVERAGE_STATE_MAX_PAGE_SIZE:
        raise ValueError(f"limit must be between 1 and {COVERAGE_STATE_MAX_PAGE_SIZE}")
    if not 0 <= offset <= 1_000_000:
        raise ValueError("offset is invalid")
    return {
        "items": states[offset : offset + limit],
        "total_count": len(states),
        "limit": limit,
        "offset": offset,
    }


def compare_coverage_reports(baseline: dict[str, Any], candidate: dict[str, Any]) -> dict[str, Any]:
    if (
        baseline["summary"]["profile_id"] != candidate["summary"]["profile_id"]
        or baseline["summary"]["profile_version"] != candidate["summary"]["profile_version"]
    ):
        raise ValueError("Coverage comparison requires the same profile and profile version")
    baseline_findings = {item["signature"]: item for item in baseline["findings"]}
    candidate_findings = {item["signature"]: item for item in candidate["findings"]}
    resolved = [
        baseline_findings[key] for key in sorted(set(baseline_findings) - set(candidate_findings))
    ]
    introduced = [
        candidate_findings[key] for key in sorted(set(candidate_findings) - set(baseline_findings))
    ]
    remaining = [
        candidate_findings[key] for key in sorted(set(baseline_findings) & set(candidate_findings))
    ]
    baseline_positions = {row["family_id"]: row for row in baseline["positions"]}
    candidate_positions = {row["family_id"]: row for row in candidate["positions"]}
    position_deltas = []
    for family_id in sorted(set(baseline_positions) | set(candidate_positions)):
        before = baseline_positions.get(family_id)
        after = candidate_positions.get(family_id)
        reference = after if after is not None else before
        if reference is None:
            continue
        position_deltas.append(
            {
                "family_id": family_id,
                "name": reference["name"],
                "baseline_present": bool(before and before["present"]),
                "candidate_present": bool(after and after["present"]),
                "baseline_state_count": before["active_state_count"] if before else 0,
                "candidate_state_count": after["active_state_count"] if after else 0,
                "state_count_delta": (after["active_state_count"] if after else 0)
                - (before["active_state_count"] if before else 0),
                "baseline_transition_count": before["eligible_transition_count"] if before else 0,
                "candidate_transition_count": after["eligible_transition_count"] if after else 0,
                "transition_count_delta": (after["eligible_transition_count"] if after else 0)
                - (before["eligible_transition_count"] if before else 0),
                "baseline_editorial_readiness_percent": before["editorial_readiness_percent"]
                if before
                else 0,
                "candidate_editorial_readiness_percent": after["editorial_readiness_percent"]
                if after
                else 0,
            }
        )
    before_summary = baseline["summary"]
    after_summary = candidate["summary"]
    return {
        "profile_id": after_summary["profile_id"],
        "profile_version": after_summary["profile_version"],
        "workspace_id": after_summary["workspace_id"],
        "workspace_revision": after_summary["workspace_revision"],
        "base_content_version": before_summary["content_version"],
        "base_fingerprint": before_summary["dataset_fingerprint"],
        "candidate_fingerprint": after_summary["dataset_fingerprint"],
        "base_is_current": after_summary["base_is_current"],
        "eligible_transition_delta": after_summary["eligible_transition_count"]
        - before_summary["eligible_transition_count"],
        "state_count_delta": after_summary["eligible_state_count"]
        - before_summary["eligible_state_count"],
        "position_family_present_delta": after_summary["position_family_present_count"]
        - before_summary["position_family_present_count"],
        "weak_component_delta": after_summary["weak_component_count"]
        - before_summary["weak_component_count"],
        "strong_component_delta": after_summary["strong_component_count"]
        - before_summary["strong_component_count"],
        "recovery_unreachable_delta": after_summary["recovery_unreachable_count"]
        - before_summary["recovery_unreachable_count"],
        "baseline_summary": before_summary,
        "candidate_summary": after_summary,
        "position_deltas": position_deltas,
        "resolved_findings": resolved,
        "introduced_findings": introduced,
        "remaining_findings": remaining,
    }


def deterministic_export(report: dict[str, Any], export_format: str) -> str:
    if export_format == "JSON":
        return json.dumps(report, ensure_ascii=False, sort_keys=True, indent=2) + "\n"
    if export_format != "MARKDOWN":
        raise ValueError("format must be JSON or MARKDOWN")
    summary = report["summary"]
    lines = [
        f"# Curriculum coverage: {summary['profile_name']}",
        "",
        f"- Profile version: {summary['profile_version']}",
        f"- Dataset mode: {summary['dataset_mode']}",
        f"- Content version: {summary['content_version']}",
        f"- Dataset fingerprint: `{summary['dataset_fingerprint']}`",
        f"- Workspace revision: {summary['workspace_revision'] if summary['workspace_revision'] is not None else 'not applicable'}",
        f"- Analysis complete: {str(summary['analysis_complete']).lower()}",
        f"- Active contextual states: {summary['eligible_state_count']}",
        f"- Eligible transitions: {summary['eligible_transition_count']}",
        f"- Present positional families: {summary['position_family_present_count']} / {summary['position_family_count']}",
        f"- High priority findings: {summary['high_priority_finding_count']}",
        f"- Recovery sources without a route: {summary['recovery_unreachable_count']}",
        "",
        "## Positional coverage",
        "",
        "| Family | Perspective | States | Eligible transitions | Coverage |",
        "| --- | --- | ---: | ---: | --- |",
    ]
    for family in report["positions"]:
        for perspective in family["perspectives"]:
            lines.append(
                f"| {family['name']} | {perspective['perspective']} | {perspective['state_count']} | {perspective['eligible_outgoing_count']} | {perspective['coverage_status']} |"
            )
    lines.extend(["", "## Findings", ""])
    if not report["findings"]:
        lines.append("No findings for this profile.")
    else:
        for finding in report["findings"]:
            entity = f" `{finding['entity_id']}`" if finding["entity_id"] else ""
            lines.append(
                f"- **{finding['priority']} · {finding['code']}** — {finding['explanation']} ({finding['entity_type']}{entity})"
            )
    lines.extend(
        [
            "",
            "Structural and curriculum coverage findings describe recorded data and profile expectations. They do not verify instructional quality or safety.",
            "",
        ]
    )
    return "\n".join(lines)
