from enum import StrEnum
from typing import Any

from pydantic import AliasChoices, BaseModel, ConfigDict, Field, field_validator, model_validator


class EditorialStatus(StrEnum):
    DRAFT = "DRAFT"
    REVIEWED = "REVIEWED"
    VERIFIED = "VERIFIED"


class LifecycleStatus(StrEnum):
    ACTIVE = "ACTIVE"
    DEPRECATED = "DEPRECATED"


class Perspective(StrEnum):
    TOP = "TOP"
    BOTTOM = "BOTTOM"
    ATTACKER = "ATTACKER"
    DEFENDER = "DEFENDER"
    NEUTRAL = "NEUTRAL"


class LifecycleFields(BaseModel):
    model_config = ConfigDict(extra="forbid")
    editorial_status: EditorialStatus = Field(
        default=EditorialStatus.DRAFT,
        validation_alias=AliasChoices("editorial_status", "content_status"),
    )
    lifecycle_status: LifecycleStatus = LifecycleStatus.ACTIVE

    @model_validator(mode="before")
    @classmethod
    def map_legacy_combined_status(cls, value: Any) -> Any:
        if not isinstance(value, dict):
            return value
        data = dict(value)
        if data.get("content_status") == "DEPRECATED":
            data.pop("content_status")
            data.setdefault("editorial_status", "DRAFT")
            data.setdefault("lifecycle_status", "DEPRECATED")
        return data


class Entity(LifecycleFields):
    id: str = Field(pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
    name: str = Field(min_length=1)
    description: str = ""


class Position(Entity):
    category: str
    aliases: list[str] = []
    applicability: list[str] = ["NO_GI", "GI"]
    learning_priority: int | None = None


class State(Entity):
    position_id: str
    perspective: Perspective
    category: str
    control_objective: str = ""
    recognition_cues: list[str] = []
    control_points: list[str] = []
    common_mistakes: list[str] = []
    media_ids: list[str] = []
    terminal: bool = False


class Reaction(Entity):
    category: str
    visual_cues: list[str] = []
    tactile_cues: list[str] = []
    aliases: list[str] = []


class Technique(Entity):
    category: str
    aliases: list[str] = []
    applicability: list[str] = ["NO_GI"]
    difficulty: int | None = None
    execution_cues: list[str] = []
    common_mistakes: list[str] = []
    concept_ids: list[str] = []
    media_ids: list[str] = []
    source_ids: list[str] = []


class Prerequisite(Entity):
    category: str


class Concept(Entity):
    category: str


class Media(Entity):
    media_type: str
    path_or_url: str
    thumbnail_reference: str | None = None
    alt_text: str
    creator: str | None = None
    license: str | None = None
    copyright_attribution: str | None = None
    verification_status: str = "UNVERIFIED"
    source_id: str | None = None


class Source(Entity):
    author_or_instructor: str | None = None
    url: str | None = None
    source_type: str
    publication_date: str | None = None
    review_notes: str = ""


class Transition(LifecycleFields):
    id: str = Field(pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
    source_state_id: str
    destination_state_id: str
    technique_id: str
    reaction_id: str | None = None
    prerequisite_ids: list[str] = []
    concept_ids: list[str] = []
    media_ids: list[str] = []
    source_ids: list[str] = []
    description: str = ""
    recognition_cues: list[str] = []
    execution_notes: str = ""
    expected_outcome: str = ""
    failure_considerations: str = ""
    scramble_intensity: int | None = Field(default=None, ge=1, le=5)
    energy_demand: int | None = Field(default=None, ge=1, le=5)
    technical_difficulty: int | None = Field(default=None, ge=1, le=5)
    flexibility_demand: int | None = Field(default=None, ge=1, le=5)
    inversion_required: bool | None = None
    spinal_loading: str | None = None
    positional_commitment: str | None = None
    personal_priority: int | None = Field(default=None, ge=1, le=5)
    rulesets: list[str] = ["NO_GI"]


class KnowledgeDataset(BaseModel):
    model_config = ConfigDict(extra="forbid")
    schema_version: str
    content_version: str
    positions: list[Position]
    states: list[State]
    reactions: list[Reaction]
    techniques: list[Technique]
    prerequisites: list[Prerequisite] = []
    concepts: list[Concept] = []
    media: list[Media] = []
    sources: list[Source] = []
    transitions: list[Transition]

    @field_validator("schema_version", "content_version")
    @classmethod
    def nonempty_version(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("version must not be empty")
        return value

    def validate_references(self) -> None:
        allowed_categories = {
            "positions": {
                "GUARD",
                "PIN",
                "BACK",
                "TURTLE",
                "STANDING",
                "FRONT_HEADLOCK",
                "RECOVERY",
            },
            "states": {
                "STABLE_POSITION",
                "TRANSITIONAL_POSITION",
                "ATTACK_IN_PROGRESS",
                "SUBMISSION_CONTROL",
                "DEFENSIVE_EMERGENCY",
                "RECOVERY_STATE",
                "TERMINAL_OUTCOME",
            },
            "reactions": {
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
            "techniques": {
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
        groups: dict[str, set[str]] = {}
        global_ids: set[str] = set()
        for key in (
            "positions",
            "states",
            "reactions",
            "techniques",
            "prerequisites",
            "concepts",
            "media",
            "sources",
        ):
            entities = getattr(self, key)
            ids = [item.id for item in entities]
            if len(ids) != len(set(ids)):
                raise ValueError(f"duplicate identifiers in {key}")
            overlap = global_ids.intersection(ids)
            if overlap:
                raise ValueError(
                    f"identifier {sorted(overlap)[0]} is duplicated across entity types"
                )
            global_ids.update(ids)
            groups[key] = set(ids)
            if key in allowed_categories:
                for item in entities:
                    if item.category not in allowed_categories[key]:
                        raise ValueError(
                            f"invalid category {item.category} for {key[:-1]} {item.id}"
                        )
        transition_ids = [t.id for t in self.transitions]
        if len(transition_ids) != len(set(transition_ids)):
            raise ValueError("duplicate identifiers in transitions")
        overlap = global_ids.intersection(transition_ids)
        if overlap:
            raise ValueError(f"identifier {sorted(overlap)[0]} is duplicated across entity types")
        groups["transitions"] = set(transition_ids)
        for state in self.states:
            if state.position_id not in groups["positions"]:
                raise ValueError(
                    f"state {state.id} references missing position {state.position_id}"
                )
            if state.terminal and state.category != "TERMINAL_OUTCOME":
                raise ValueError(f"terminal state {state.id} must use TERMINAL_OUTCOME category")
            for ref in state.media_ids:
                if ref not in groups["media"]:
                    raise ValueError(f"state {state.id} references missing media {ref}")
        for transition in self.transitions:
            refs: list[tuple[str, str]] = [
                ("states", transition.source_state_id),
                ("states", transition.destination_state_id),
                ("techniques", transition.technique_id),
            ]
            if transition.reaction_id:
                refs.append(("reactions", transition.reaction_id))
            refs.extend(("prerequisites", item) for item in transition.prerequisite_ids)
            refs.extend(("concepts", item) for item in transition.concept_ids)
            refs.extend(("media", item) for item in transition.media_ids)
            refs.extend(("sources", item) for item in transition.source_ids)
            for group, ref in refs:
                if ref not in groups[group]:
                    raise ValueError(
                        f"transition {transition.id} references missing {group[:-1]} {ref}"
                    )
        for technique in self.techniques:
            for ref in technique.concept_ids:
                if ref not in groups["concepts"]:
                    raise ValueError(f"technique {technique.id} references missing concept {ref}")
            for ref in technique.media_ids:
                if ref not in groups["media"]:
                    raise ValueError(f"technique {technique.id} references missing media {ref}")
            for ref in technique.source_ids:
                if ref not in groups["sources"]:
                    raise ValueError(f"technique {technique.id} references missing source {ref}")
        for media in self.media:
            if media.source_id and media.source_id not in groups["sources"]:
                raise ValueError(f"media {media.id} references missing source {media.source_id}")


def to_properties(value: BaseModel) -> dict[str, Any]:
    return value.model_dump(mode="json", exclude={"id"})
