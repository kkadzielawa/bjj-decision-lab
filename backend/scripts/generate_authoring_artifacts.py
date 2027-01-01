from __future__ import annotations

import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "backend"))

from app.authoring.models import ENTITY_GROUPS, EntityType, KnowledgePackage  # noqa: E402
from app.authoring.coverage_profile import load_coverage_profile  # noqa: E402
from app.authoring.validation import (  # noqa: E402
    dataset_fingerprint,
    normalized_dataset,
    validate_dataset,
)
from app.domain.models import KnowledgeDataset  # noqa: E402


def main() -> None:
    source = ROOT / "knowledge" / "curriculum.json"
    dataset = normalized_dataset(
        KnowledgeDataset.model_validate_json(source.read_text(encoding="utf-8"))
    )
    errors = [item for item in validate_dataset(dataset) if item.severity.value == "ERROR"]
    if errors:
        raise SystemExit(
            f"Canonical dataset has {len(errors)} structural error(s); artifacts not generated"
        )

    out = ROOT / "docs" / "authoring"
    schemas = out / "schemas"
    examples = out / "examples"
    schemas.mkdir(parents=True, exist_ok=True)
    examples.mkdir(parents=True, exist_ok=True)
    _write_json(schemas / "canonical-knowledge.schema.json", dataset.model_json_schema())
    _write_json(schemas / "incremental-package.schema.json", KnowledgePackage.model_json_schema())
    coverage_profile = load_coverage_profile("controlled-no-gi")
    _write_json(
        schemas / "curriculum-coverage-profile.schema.json",
        coverage_profile.__class__.model_json_schema(),
    )

    catalog = {
        "catalog_version": "1.0.0",
        "content_version": dataset.content_version,
        "base_fingerprint": dataset_fingerprint(dataset),
        "coverage_profiles": [{
            "profile_id": coverage_profile.profile_id,
            "version": coverage_profile.version,
            "schema_version": coverage_profile.schema_version,
            "applicable_rulesets": list(coverage_profile.applicable_rulesets),
            "families": [
                {"id": family.id, "position_ids": list(family.position_ids)}
                for family in coverage_profile.families
            ],
        }],
        "entities": [],
    }
    relationship_fields = {
        EntityType.STATE: ("position_id", "media_ids"),
        EntityType.TECHNIQUE: ("concept_ids", "media_ids", "source_ids"),
        EntityType.TRANSITION: ("source_state_id", "destination_state_id", "technique_id",
                                "reaction_id", "prerequisite_ids", "concept_ids", "media_ids",
                                "source_ids"),
        EntityType.MEDIA: ("source_id",),
    }
    for kind, group in ENTITY_GROUPS.items():
        for record in getattr(dataset, group):
            data = record.model_dump(mode="json", exclude_none=False)
            relationships = {field: data[field] for field in relationship_fields.get(kind, ())
                             if data.get(field) not in (None, [], "")}
            catalog["entities"].append({
                "id": record.id,
                "entity_type": kind.value,
                "name": getattr(record, "name", getattr(record, "description", record.id)),
                "aliases": getattr(record, "aliases", []),
                "relationships": relationships,
            })
    catalog["entities"].sort(key=lambda item: (item["entity_type"], item["id"]))
    _write_json(out / "reference-catalog.json", catalog)

    used = {item["id"] for item in catalog["entities"]}
    concept_id = "external-authoring-example-concept"
    state_id = "external-authoring-invalid-example-state"
    index = 2
    while concept_id in used:
        concept_id = f"external-authoring-example-concept-{index}"
        index += 1
    while state_id in used:
        state_id = f"external-authoring-invalid-example-state-{index}"
        index += 1
    base = {"content_version": dataset.content_version, "fingerprint": dataset_fingerprint(dataset)}
    common = {
        "package_version": "1.0.0",
        "metadata": {
            "package_id": "external-authoring-example",
            "name": "External authoring example",
            "author": "Example Author",
            "authoring_notes": ["Illustrative DRAFT concept for integration testing."],
            "provenance_notes": ["No instructional claim; replace with reviewed source material."],
        },
        "expected_base": base,
        "updates": {},
        "deprecations": [],
        "reactivations": [],
    }
    valid = dict(common)
    valid["additions"] = {"concepts": [{
        "id": concept_id,
        "name": "External authoring example concept",
        "description": "Example only; replace with a sourced and reviewed concept.",
        "category": "EXAMPLE",
    }]}
    invalid = dict(common)
    invalid["metadata"] = {**common["metadata"], "package_id": "external-authoring-invalid-example",
                           "name": "Invalid authoring example"}
    invalid["additions"] = {"states": [{
        "id": state_id,
        "name": "State with a missing position",
        "description": "This package is intentionally invalid.",
        "position_id": "missing-position-for-validation-example",
        "perspective": "NEUTRAL",
        "category": "STABLE_POSITION",
        "editorial_status": "DRAFT",
        "lifecycle_status": "ACTIVE",
    }]}
    _write_json(examples / "valid-incremental-package.json", valid)
    _write_json(examples / "invalid-incremental-package.json", invalid)


def _write_json(path: Path, payload: object) -> None:
    path.write_text(json.dumps(payload, ensure_ascii=False, sort_keys=True, indent=2) + "\n",
                    encoding="utf-8")


if __name__ == "__main__":
    main()
