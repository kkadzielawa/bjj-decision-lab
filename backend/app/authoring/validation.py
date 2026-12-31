from __future__ import annotations

from collections import Counter
import hashlib
import json
from typing import Any

from pydantic import ValidationError

from app.authoring.models import (
    ENTITY_GROUPS,
    EntityType,
    FindingSeverity,
    ValidationFinding,
)
from app.domain.graph_eligibility import eligible_transition_ids
from app.domain.models import KnowledgeDataset


RELATIONSHIP_FIELDS: dict[EntityType, tuple[str, ...]] = {
    EntityType.STATE: ("position_id", "media_ids"),
    EntityType.TECHNIQUE: ("concept_ids", "media_ids", "source_ids"),
    EntityType.TRANSITION: (
        "source_state_id",
        "destination_state_id",
        "technique_id",
        "reaction_id",
        "prerequisite_ids",
        "concept_ids",
        "media_ids",
        "source_ids",
    ),
    EntityType.MEDIA: ("source_id",),
}


def canonical_json(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def dataset_fingerprint(dataset: KnowledgeDataset) -> str:
    payload = dataset.model_dump(mode="json", exclude_none=False)
    return "sha256:" + hashlib.sha256(canonical_json(payload).encode("utf-8")).hexdigest()


def normalized_dataset(dataset: KnowledgeDataset) -> KnowledgeDataset:
    payload = dataset.model_dump(mode="json", exclude_none=False)
    for group in ENTITY_GROUPS.values():
        payload[group] = sorted(payload.get(group, []), key=lambda record: record["id"])
    return KnowledgeDataset.model_validate(payload)


def dataset_export_json(dataset: KnowledgeDataset) -> str:
    payload = normalized_dataset(dataset).model_dump(mode="json", exclude_none=False)
    return json.dumps(payload, ensure_ascii=False, sort_keys=True, indent=2) + "\n"


def _finding(
    code: str,
    severity: FindingSeverity,
    entity_type: str,
    entity_id: str | None,
    field_path: str,
    message: str,
) -> ValidationFinding:
    return ValidationFinding(
        code=code,
        severity=severity,
        entity_type=entity_type,
        entity_id=entity_id,
        field_path=field_path,
        message=message,
    )


def validation_error_findings(error: ValidationError) -> list[ValidationFinding]:
    findings = []
    for item in error.errors(include_url=False, include_input=False):
        location = tuple(item.get("loc", ()))
        field_path = ".".join(str(part) for part in location) or "$"
        entity_type = str(location[0]) if location else "Dataset"
        entity_id = str(location[1]) if len(location) > 1 else None
        findings.append(
            _finding(
                code="INVALID_FIELD_VALUE",
                severity=FindingSeverity.ERROR,
                entity_type=entity_type,
                entity_id=entity_id,
                field_path=field_path,
                message=str(item.get("msg", "Invalid field value")),
            )
        )
    return sorted(findings, key=lambda f: (f.entity_type, f.entity_id or "", f.field_path, f.code))


def validate_dataset(dataset: KnowledgeDataset) -> list[ValidationFinding]:
    """Collect structural errors and non-blocking editorial/curriculum warnings."""

    findings: list[ValidationFinding] = []
    typed_records: dict[EntityType, list[Any]] = {
        kind: getattr(dataset, group) for kind, group in ENTITY_GROUPS.items()
    }
    by_kind = {
        kind: {record.id: record for record in records} for kind, records in typed_records.items()
    }
    id_owners: dict[str, EntityType] = {}

    for kind in EntityType:
        group = ENTITY_GROUPS[kind]
        counts = Counter(record.id for record in typed_records[kind])
        for entity_id, count in counts.items():
            if count > 1:
                findings.append(
                    _finding(
                        "DUPLICATE_IDENTIFIER",
                        FindingSeverity.ERROR,
                        kind.value,
                        entity_id,
                        f"{group}.*.id",
                        f"Identifier {entity_id} occurs {count} times in {group}.",
                    )
                )
            previous = id_owners.get(entity_id)
            if previous is not None and previous != kind:
                findings.append(
                    _finding(
                        "CROSS_ENTITY_TYPE_IDENTIFIER_CONFLICT",
                        FindingSeverity.ERROR,
                        kind.value,
                        entity_id,
                        f"{group}.*.id",
                        f"Identifier {entity_id} is also used by {previous.value}.",
                    )
                )
            else:
                id_owners[entity_id] = kind

    allowed_categories: dict[EntityType, set[str]] = {
        EntityType.POSITION: {
            "GUARD",
            "PIN",
            "BACK",
            "TURTLE",
            "STANDING",
            "FRONT_HEADLOCK",
            "RECOVERY",
        },
        EntityType.STATE: {
            "STABLE_POSITION",
            "TRANSITIONAL_POSITION",
            "ATTACK_IN_PROGRESS",
            "SUBMISSION_CONTROL",
            "DEFENSIVE_EMERGENCY",
            "RECOVERY_STATE",
            "TERMINAL_OUTCOME",
        },
        EntityType.REACTION: {
            "POSTURE_CHANGE",
            "WEIGHT_SHIFT",
            "GRIP_CHANGE",
            "DEFENSIVE_POST",
            "LIMB_EXPOSURE",
            "ROTATION",
            "DISTANCE_CHANGE",
            "ESCAPE_ATTEMPT",
            "SUBMISSION_DEFENSE",
            "SUBMISSION_OUTCOME",
            "CONTROL_LOSS",
        },
        EntityType.TECHNIQUE: {
            "SWEEP",
            "SUBMISSION",
            "TAKEDOWN",
            "GUARD_PASS",
            "ESCAPE",
            "REVERSAL",
            "BACK_TAKE",
            "POSITIONAL_ADVANCE",
            "CONTROL",
            "RETENTION",
            "RECOVERY",
            "RESET",
        },
    }
    for kind, categories in allowed_categories.items():
        for record in typed_records[kind]:
            if record.category not in categories:
                findings.append(
                    _finding(
                        "INVALID_CATEGORY",
                        FindingSeverity.ERROR,
                        kind.value,
                        record.id,
                        "category",
                        f"Category {record.category} is not valid for {kind.value}.",
                    )
                )

    def require_ref(
        source_type: EntityType, source_id: str, field: str, target_type: EntityType, target_id: str
    ) -> None:
        if target_id not in by_kind[target_type]:
            findings.append(
                _finding(
                    "MISSING_REFERENCE",
                    FindingSeverity.ERROR,
                    source_type.value,
                    source_id,
                    field,
                    f"References missing {target_type.value} identifier {target_id}.",
                )
            )

    for state in dataset.states:
        require_ref(
            EntityType.STATE, state.id, "position_id", EntityType.POSITION, state.position_id
        )
        if state.terminal and state.category != "TERMINAL_OUTCOME":
            findings.append(
                _finding(
                    "TERMINAL_CATEGORY_MISMATCH",
                    FindingSeverity.ERROR,
                    EntityType.STATE.value,
                    state.id,
                    "category",
                    "A terminal state must use the TERMINAL_OUTCOME category.",
                )
            )
        for media_id in state.media_ids:
            require_ref(EntityType.STATE, state.id, "media_ids", EntityType.MEDIA, media_id)

    for transition in dataset.transitions:
        require_ref(
            EntityType.TRANSITION,
            transition.id,
            "source_state_id",
            EntityType.STATE,
            transition.source_state_id,
        )
        require_ref(
            EntityType.TRANSITION,
            transition.id,
            "destination_state_id",
            EntityType.STATE,
            transition.destination_state_id,
        )
        require_ref(
            EntityType.TRANSITION,
            transition.id,
            "technique_id",
            EntityType.TECHNIQUE,
            transition.technique_id,
        )
        if transition.reaction_id:
            require_ref(
                EntityType.TRANSITION,
                transition.id,
                "reaction_id",
                EntityType.REACTION,
                transition.reaction_id,
            )
        for field, kind, references in (
            ("prerequisite_ids", EntityType.PREREQUISITE, transition.prerequisite_ids),
            ("concept_ids", EntityType.CONCEPT, transition.concept_ids),
            ("media_ids", EntityType.MEDIA, transition.media_ids),
            ("source_ids", EntityType.SOURCE, transition.source_ids),
        ):
            for target_id in references:
                require_ref(EntityType.TRANSITION, transition.id, field, kind, target_id)

    for technique in dataset.techniques:
        for field, kind, references in (
            ("concept_ids", EntityType.CONCEPT, technique.concept_ids),
            ("media_ids", EntityType.MEDIA, technique.media_ids),
            ("source_ids", EntityType.SOURCE, technique.source_ids),
        ):
            for target_id in references:
                require_ref(EntityType.TECHNIQUE, technique.id, field, kind, target_id)
    for media in dataset.media:
        if media.source_id:
            require_ref(EntityType.MEDIA, media.id, "source_id", EntityType.SOURCE, media.source_id)

    traversable_transition_ids = eligible_transition_ids(dataset)
    outgoing = Counter(
        transition.source_state_id
        for transition in dataset.transitions
        if transition.id in traversable_transition_ids
    )
    for state in dataset.states:
        if (
            not state.terminal
            and state.lifecycle_status == "ACTIVE"
            and by_kind[EntityType.POSITION].get(state.position_id)
            and by_kind[EntityType.POSITION][state.position_id].lifecycle_status == "ACTIVE"
            and not outgoing[state.id]
        ):
            findings.append(
                _finding(
                    "NONTERMINAL_STATE_WITHOUT_OUTGOING_TRANSITIONS",
                    FindingSeverity.WARNING,
                    EntityType.STATE.value,
                    state.id,
                    "transitions",
                    "This active nonterminal state has no documented outgoing transition.",
                )
            )

    unreviewed_count = sum(
        1
        for records in typed_records.values()
        for record in records
        if record.editorial_status == "DRAFT" and record.lifecycle_status == "ACTIVE"
    )
    if unreviewed_count:
        findings.append(
            _finding(
                "DRAFT_CONTENT_PRESENT",
                FindingSeverity.WARNING,
                "Dataset",
                "candidate",
                "editorial_status",
                f"{unreviewed_count} active entities remain DRAFT and need human review.",
            )
        )

    findings.sort(
        key=lambda item: (
            item.severity.value,
            item.entity_type,
            item.entity_id or "",
            item.field_path,
            item.code,
        )
    )
    return findings


def package_input_findings(error: ValidationError) -> list[ValidationFinding]:
    findings = validation_error_findings(error)
    return [
        item.model_copy(
            update={
                "code": "INVALID_PACKAGE_FIELD",
                "entity_type": "KnowledgePackage",
            }
        )
        for item in findings
    ]
