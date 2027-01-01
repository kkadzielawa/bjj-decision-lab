from __future__ import annotations

import json
from pathlib import Path
import sys
import time
import tracemalloc

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "backend"))

from app.authoring.coverage import CurriculumCoverageAnalyzer  # noqa: E402
from app.domain.models import KnowledgeDataset  # noqa: E402


def synthetic_dataset(state_count: int = 500, transition_count: int = 3000) -> KnowledgeDataset:
    states = [
        {
            "id": f"benchmark-state-{index:04d}",
            "name": f"Benchmark state {index:04d}",
            "position_id": "closed-guard",
            "perspective": "BOTTOM",
            "category": "STABLE_POSITION",
            "control_objective": "Maintain a stable connection.",
            "recognition_cues": ["Recognize the available connection."],
        }
        for index in range(state_count)
    ]
    transitions = [
        {
            "id": f"benchmark-transition-{index:05d}",
            "source_state_id": f"benchmark-state-{index % state_count:04d}",
            "destination_state_id": f"benchmark-state-{(index + 1) % state_count:04d}",
            "technique_id": "benchmark-sweep",
            "rulesets": ["NO_GI"],
        }
        for index in range(transition_count)
    ]
    return KnowledgeDataset.model_validate(
        {
            "schema_version": "1.0.0",
            "content_version": "coverage-benchmark",
            "positions": [
                {
                    "id": "closed-guard",
                    "name": "Closed guard",
                    "category": "GUARD",
                    "applicability": ["NO_GI"],
                }
            ],
            "states": states,
            "reactions": [],
            "techniques": [
                {
                    "id": "benchmark-sweep",
                    "name": "Benchmark sweep",
                    "category": "SWEEP",
                    "applicability": ["NO_GI"],
                }
            ],
            "prerequisites": [],
            "concepts": [],
            "media": [],
            "sources": [],
            "transitions": transitions,
        }
    )


def main() -> None:
    dataset = synthetic_dataset()
    tracemalloc.start()
    started = time.perf_counter()
    report = CurriculumCoverageAnalyzer().analyze(dataset)
    elapsed = time.perf_counter() - started
    _, peak_bytes = tracemalloc.get_traced_memory()
    print(
        json.dumps(
            {
                "fixture": "synthetic",
                "state_count": len(dataset.states),
                "transition_count": len(dataset.transitions),
                "eligible_state_count": report["summary"]["eligible_state_count"],
                "eligible_transition_count": report["summary"]["eligible_transition_count"],
                "analysis_complete": report["summary"]["analysis_complete"],
                "elapsed_seconds": round(elapsed, 3),
                "peak_traced_bytes": peak_bytes,
            },
            indent=2,
            sort_keys=True,
        )
    )


if __name__ == "__main__":
    main()
