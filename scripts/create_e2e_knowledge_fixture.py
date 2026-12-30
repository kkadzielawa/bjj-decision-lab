#!/usr/bin/env python3
"""Create a disposable canonical-plus-update fixture for browser propagation checks."""

from __future__ import annotations

import argparse
import json
from pathlib import Path


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument(
        "--canonical",
        type=Path,
        default=Path(__file__).resolve().parents[1] / "knowledge" / "curriculum.json",
    )
    args = parser.parse_args()

    dataset = json.loads(args.canonical.read_text(encoding="utf-8"))
    dataset["content_version"] = f"{dataset['content_version']}-e2e-fixture"
    dataset["techniques"].append(
        {
            "id": "acceptance-fixture-technique",
            "name": "Fixture-only decision",
            "description": "Temporary test content proving imported knowledge reaches GraphQL and the browser.",
            "category": "RETENTION",
            "aliases": [],
            "applicability": ["NO_GI"],
            "execution_cues": [],
            "common_mistakes": [],
            "concept_ids": [],
            "editorial_status": "DRAFT",
            "lifecycle_status": "ACTIVE",
            "media_ids": [],
            "source_ids": [],
        }
    )
    for transition in dataset["transitions"]:
        if transition["id"] == "back-control-rnc-setup":
            transition["lifecycle_status"] = "DEPRECATED"
            break
    else:
        raise SystemExit("canonical back-control-rnc-setup transition is missing")

    dataset["transitions"].append(
        {
            "id": "acceptance-fixture-transition",
            "source_state_id": "back-control-attacker",
            "destination_state_id": "back-control-attacker",
            "technique_id": "acceptance-fixture-technique",
            "reaction_id": "opponent-hand-fights-neck",
            "prerequisite_ids": ["chest-back-connection-condition"],
            "concept_ids": [],
            "description": "Temporary fixture option. It must appear after import and remain DRAFT.",
            "recognition_cues": [],
            "execution_notes": "Test-only update; this transition is not part of canonical knowledge.",
            "expected_outcome": "The test option is visible after the fixture import.",
            "failure_considerations": "The surrounding test restores canonical data after execution.",
            "rulesets": ["NO_GI"],
            "editorial_status": "DRAFT",
            "lifecycle_status": "ACTIVE",
        }
    )
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(dataset, indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    main()
