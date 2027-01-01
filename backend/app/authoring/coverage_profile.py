from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


COVERAGE_DIMENSIONS = (
    "offensive",
    "defensive",
    "retention",
    "reaction",
    "chaining",
    "recovery",
    "documentation",
)


class StrictProfileModel(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)


class MetricExpectation(StrictProfileModel):
    applicable: bool
    minimum: int = Field(default=1, ge=0, le=100)


class PerspectiveExpectation(StrictProfileModel):
    perspective: Literal["TOP", "BOTTOM", "ATTACKER", "DEFENDER", "NEUTRAL"]
    metrics: dict[str, MetricExpectation]
    expected_reaction_ids: tuple[str, ...] = ()

    @field_validator("metrics")
    @classmethod
    def known_metrics(cls, value: dict[str, MetricExpectation]) -> dict[str, MetricExpectation]:
        unknown = set(value) - set(COVERAGE_DIMENSIONS)
        if unknown:
            raise ValueError(f"Unknown coverage dimensions: {', '.join(sorted(unknown))}")
        return value


class PositionFamilyProfile(StrictProfileModel):
    id: str = Field(pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
    name: str = Field(min_length=1, max_length=160)
    position_ids: tuple[str, ...] = ()
    priority: int = Field(ge=1, le=5)
    preference: Literal["PREFERRED", "DEPRIORITIZED"] = "PREFERRED"
    description: str = ""
    expectations: tuple[PerspectiveExpectation, ...]


class CurriculumCoverageProfile(StrictProfileModel):
    profile_id: str = Field(pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
    name: str = Field(min_length=1, max_length=160)
    description: str = Field(min_length=1)
    schema_version: Literal["1.0.0"]
    version: str = Field(min_length=1, max_length=32)
    applicable_rulesets: tuple[str, ...] = Field(min_length=1)
    preferred_position_family_ids: tuple[str, ...]
    excluded_position_family_ids: tuple[str, ...] = ()
    preferred_state_categories: tuple[str, ...] = ()
    preferred_technique_categories: tuple[str, ...] = ()
    technique_roles: dict[str, tuple[str, ...]]
    families: tuple[PositionFamilyProfile, ...]
    entry_state_ids: tuple[str, ...] = ()
    goal_state_ids: tuple[str, ...] = ()
    recovery_destination_state_ids: tuple[str, ...] = ()
    recovery_destination_categories: tuple[str, ...] = ()
    recovery_source_categories: tuple[str, ...] = ()
    recovery_search_depth: int = Field(default=4, ge=1, le=8)
    editorial_required_fields: dict[str, tuple[str, ...]]
    movement_preferences: dict[str, str]

    @field_validator("technique_roles")
    @classmethod
    def role_categories_are_unique(
        cls, value: dict[str, tuple[str, ...]]
    ) -> dict[str, tuple[str, ...]]:
        if len(set(value)) != len(value):
            raise ValueError("Technique role names must be unique")
        for role, categories in value.items():
            if not role or len(categories) != len(set(categories)):
                raise ValueError("Technique role names and categories must be unique and nonempty")
        return value

    @field_validator("families")
    @classmethod
    def family_ids_are_unique(
        cls, value: tuple[PositionFamilyProfile, ...]
    ) -> tuple[PositionFamilyProfile, ...]:
        ids = [family.id for family in value]
        if len(ids) != len(set(ids)):
            raise ValueError("Position family identifiers must be unique")
        position_ids = [position_id for family in value for position_id in family.position_ids]
        if len(position_ids) != len(set(position_ids)):
            raise ValueError("A position identifier can belong to only one profile family")
        return value


def _profile_path(profile_id: str) -> Path:
    if not profile_id or any(
        character not in "abcdefghijklmnopqrstuvwxyz0123456789-" for character in profile_id
    ):
        raise ValueError("profileId is invalid")
    return Path(__file__).parent / "profiles" / f"{profile_id}.json"


@lru_cache(maxsize=8)
def load_coverage_profile(profile_id: str) -> CurriculumCoverageProfile:
    path = _profile_path(profile_id)
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
        profile = CurriculumCoverageProfile.model_validate(payload)
    except FileNotFoundError as exc:
        raise ValueError(f"Coverage profile {profile_id} was not found") from exc
    except (json.JSONDecodeError, OSError) as exc:
        raise ValueError(f"Coverage profile {profile_id} could not be loaded") from exc
    if profile.profile_id != profile_id:
        raise ValueError(f"Coverage profile file identity does not match {profile_id}")
    return profile


def list_coverage_profiles() -> list[CurriculumCoverageProfile]:
    directory = Path(__file__).parent / "profiles"
    return [load_coverage_profile(path.stem) for path in sorted(directory.glob("*.json"))]
