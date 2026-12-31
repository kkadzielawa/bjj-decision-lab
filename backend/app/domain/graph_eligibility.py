from __future__ import annotations

from typing import Any

from app.domain.models import KnowledgeDataset


def eligible_transition_ids(dataset: KnowledgeDataset) -> set[str]:
    """Return movement transitions available to runtime and draft graph traversal."""
    states = {record.id: record for record in dataset.states}
    positions = {record.id: record for record in dataset.positions}
    techniques = {record.id: record for record in dataset.techniques}
    reactions = {record.id: record for record in dataset.reactions}
    prerequisites = {record.id: record for record in dataset.prerequisites}

    def active(record: Any | None) -> bool:
        return record is not None and str(record.lifecycle_status) == "ACTIVE"

    available_states = {
        state_id
        for state_id, state in states.items()
        if active(state) and active(positions.get(state.position_id))
    }
    result: set[str] = set()
    for transition in dataset.transitions:
        if not active(transition) or transition.source_state_id not in available_states:
            continue
        if states[transition.source_state_id].terminal:
            continue
        if transition.destination_state_id not in available_states:
            continue
        if not active(techniques.get(transition.technique_id)):
            continue
        if transition.reaction_id and not active(reactions.get(transition.reaction_id)):
            continue
        if any(not active(prerequisites.get(item)) for item in transition.prerequisite_ids):
            continue
        result.add(transition.id)
    return result
