from pathlib import Path
import os

import pytest
from pydantic import ValidationError

from app.domain.models import KnowledgeDataset
from app.services.knowledge_importer import load_dataset, report


KNOWLEDGE = (
    Path(os.environ.get("KNOWLEDGE_DIR", str(Path(__file__).parents[2] / "knowledge")))
    / "curriculum.json"
)


def test_seed_dataset_has_unique_entities_and_valid_references() -> None:
    dataset = load_dataset(KNOWLEDGE)
    summary = report(dataset)
    assert summary["counts"] == {
        "positions": 10,
        "states": 26,
        "reactions": 17,
        "techniques": 18,
        "prerequisites": 4,
        "concepts": 8,
        "media": 0,
        "sources": 0,
        "transitions": 40,
    }
    assert not any("missing" in warning for warning in summary["warnings"])


def test_duplicate_transition_ids_are_rejected() -> None:
    raw = __import__("json").loads(KNOWLEDGE.read_text())
    raw["transitions"].append(raw["transitions"][0])
    dataset = KnowledgeDataset.model_validate(raw)
    with pytest.raises(ValueError, match="duplicate identifiers in transitions"):
        dataset.validate_references()


def test_unknown_movement_ratings_remain_unknown() -> None:
    dataset = load_dataset(KNOWLEDGE)
    assert all(
        t.scramble_intensity is None and t.inversion_required is None for t in dataset.transitions
    )


def test_invalid_movement_rating_is_rejected() -> None:
    raw = __import__("json").loads(KNOWLEDGE.read_text())
    raw["transitions"][0]["energy_demand"] = 0
    with pytest.raises(ValidationError):
        KnowledgeDataset.model_validate(raw)


def test_terminal_state_requires_terminal_category() -> None:
    raw = __import__("json").loads(KNOWLEDGE.read_text())
    raw["states"][0]["terminal"] = True
    dataset = KnowledgeDataset.model_validate(raw)
    with pytest.raises(ValueError, match="TERMINAL_OUTCOME"):
        dataset.validate_references()
