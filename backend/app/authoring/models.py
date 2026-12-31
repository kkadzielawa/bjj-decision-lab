from __future__ import annotations

from datetime import datetime
from enum import StrEnum
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.domain.models import (
    Concept,
    KnowledgeDataset,
    Media,
    Position,
    Prerequisite,
    Reaction,
    Source,
    State,
    Technique,
    Transition,
)


class EntityType(StrEnum):
    POSITION = "POSITION"
    STATE = "STATE"
    REACTION = "REACTION"
    TECHNIQUE = "TECHNIQUE"
    TRANSITION = "TRANSITION"
    PREREQUISITE = "PREREQUISITE"
    CONCEPT = "CONCEPT"
    MEDIA = "MEDIA"
    SOURCE = "SOURCE"


ENTITY_GROUPS: dict[EntityType, str] = {
    EntityType.POSITION: "positions",
    EntityType.STATE: "states",
    EntityType.REACTION: "reactions",
    EntityType.TECHNIQUE: "techniques",
    EntityType.TRANSITION: "transitions",
    EntityType.PREREQUISITE: "prerequisites",
    EntityType.CONCEPT: "concepts",
    EntityType.MEDIA: "media",
    EntityType.SOURCE: "sources",
}

ENTITY_MODELS: dict[EntityType, type[BaseModel]] = {
    EntityType.POSITION: Position,
    EntityType.STATE: State,
    EntityType.REACTION: Reaction,
    EntityType.TECHNIQUE: Technique,
    EntityType.TRANSITION: Transition,
    EntityType.PREREQUISITE: Prerequisite,
    EntityType.CONCEPT: Concept,
    EntityType.MEDIA: Media,
    EntityType.SOURCE: Source,
}


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class EntityGroups(StrictModel):
    positions: list[Position] = Field(default_factory=list)
    states: list[State] = Field(default_factory=list)
    reactions: list[Reaction] = Field(default_factory=list)
    techniques: list[Technique] = Field(default_factory=list)
    transitions: list[Transition] = Field(default_factory=list)
    prerequisites: list[Prerequisite] = Field(default_factory=list)
    concepts: list[Concept] = Field(default_factory=list)
    media: list[Media] = Field(default_factory=list)
    sources: list[Source] = Field(default_factory=list)


class PackageMetadata(StrictModel):
    package_id: str = Field(pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$", min_length=3, max_length=120)
    name: str = Field(min_length=1, max_length=200)
    author: str = Field(min_length=1, max_length=200)
    authoring_notes: list[str] = Field(default_factory=list, max_length=100)
    provenance_notes: list[str] = Field(default_factory=list, max_length=100)


class ExpectedBase(StrictModel):
    content_version: str = Field(min_length=1, max_length=100)
    fingerprint: str = Field(pattern=r"^sha256:[0-9a-f]{64}$")


class LifecycleRequest(StrictModel):
    entity_type: EntityType
    id: str = Field(pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
    reason: str = Field(min_length=1, max_length=2000)


class KnowledgePackage(StrictModel):
    package_version: Literal["1.0.0"]
    metadata: PackageMetadata
    expected_base: ExpectedBase
    additions: EntityGroups = Field(default_factory=EntityGroups)
    updates: EntityGroups = Field(default_factory=EntityGroups)
    deprecations: list[LifecycleRequest] = Field(default_factory=list)
    reactivations: list[LifecycleRequest] = Field(default_factory=list)


class AppliedPackage(StrictModel):
    package_id: str
    package_name: str
    author: str
    package_fingerprint: str
    applied_at: datetime
    authoring_notes: list[str] = Field(default_factory=list)
    provenance_notes: list[str] = Field(default_factory=list)


class WorkspaceDocument(StrictModel):
    id: str
    name: str = Field(min_length=1, max_length=120)
    description: str = Field(default="", max_length=4000)
    base_content_version: str
    base_fingerprint: str
    base_dataset: KnowledgeDataset
    candidate_dataset: KnowledgeDataset
    revision: int = Field(ge=1)
    created_at: datetime
    modified_at: datetime
    applied_packages: list[AppliedPackage] = Field(default_factory=list)


class FindingSeverity(StrEnum):
    ERROR = "ERROR"
    WARNING = "WARNING"
    INFO = "INFO"


class ValidationFinding(StrictModel):
    code: str
    severity: FindingSeverity
    entity_type: str
    entity_id: str | None = None
    field_path: str
    message: str


class ValidationReport(StrictModel):
    valid: bool
    revision: int
    base_content_version: str
    base_fingerprint: str
    findings: list[ValidationFinding]


class EntityChange(StrictModel):
    entity_type: EntityType
    id: str
    name: str
    changed_fields: list[str] = Field(default_factory=list)
    before: dict[str, object] | None = None
    after: dict[str, object] | None = None


class RelationshipChange(StrictModel):
    entity_type: EntityType
    entity_id: str
    field: str
    added: list[str] = Field(default_factory=list)
    removed: list[str] = Field(default_factory=list)
    added_labels: list[str] = Field(default_factory=list)
    removed_labels: list[str] = Field(default_factory=list)


class AffectedDependency(StrictModel):
    entity_type: EntityType
    entity_id: str
    field: str
    target_id: str
    entity_name: str | None = None


class ChangeSet(StrictModel):
    base_content_version: str
    base_fingerprint: str
    candidate_fingerprint: str
    workspace_revision: int
    additions: list[EntityChange]
    modifications: list[EntityChange]
    unchanged: list[EntityChange]
    deprecations: list[EntityChange]
    reactivations: list[EntityChange]
    relationship_changes: list[RelationshipChange]
    affected_dependencies: list[AffectedDependency]


class PackagePreview(StrictModel):
    valid: bool
    package_id: str | None = None
    workspace_revision: int
    base_is_current: bool
    findings: list[ValidationFinding]
    change_set: ChangeSet | None = None


class WorkspaceEntity(StrictModel):
    entity_type: EntityType
    id: str
    record: dict[str, object]


class DependencyInspection(StrictModel):
    entity_type: EntityType
    entity_id: str
    dependents: list[AffectedDependency]
