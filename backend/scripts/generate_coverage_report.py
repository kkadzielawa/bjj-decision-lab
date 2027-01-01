from __future__ import annotations

import argparse
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "backend"))

from app.authoring.coverage import CurriculumCoverageAnalyzer, deterministic_export  # noqa: E402
from app.authoring.validation import normalized_dataset  # noqa: E402
from app.domain.models import KnowledgeDataset  # noqa: E402


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Generate deterministic curriculum coverage artifacts."
    )
    parser.add_argument("--profile", default="controlled-no-gi")
    parser.add_argument("--output-dir", type=Path, default=ROOT / "docs" / "audits")
    parser.add_argument("--canonical", type=Path, default=ROOT / "knowledge" / "curriculum.json")
    args = parser.parse_args()

    dataset = normalized_dataset(
        KnowledgeDataset.model_validate_json(args.canonical.read_text(encoding="utf-8"))
    )
    report = CurriculumCoverageAnalyzer().analyze(
        dataset, profile_id=args.profile, dataset_mode="CANONICAL", base_is_current=True
    )
    args.output_dir.mkdir(parents=True, exist_ok=True)
    prefix = f"{args.profile}-coverage-baseline"
    (args.output_dir / f"{prefix}.json").write_text(
        deterministic_export(report, "JSON"), encoding="utf-8"
    )
    (args.output_dir / f"{prefix}.md").write_text(
        deterministic_export(report, "MARKDOWN"), encoding="utf-8"
    )
    print(f"Wrote {args.output_dir / f'{prefix}.json'} and {args.output_dir / f'{prefix}.md'}")


if __name__ == "__main__":
    main()
