import argparse
import asyncio
import json
from pathlib import Path

from app.config import settings
from app.infrastructure.neo4j.driver import create_driver
from app.repositories.knowledge import KnowledgeRepository
from app.services.knowledge_importer import import_dataset, load_dataset


async def main() -> None:
    parser = argparse.ArgumentParser(
        description="Validate, import, or export BJJ Decision Lab knowledge"
    )
    sub = parser.add_subparsers(dest="command", required=True)
    for name in ("validate", "import", "export"):
        cmd = sub.add_parser(name)
        if name != "export":
            cmd.add_argument("--deprecate-removed", action="store_true")
    parser.add_argument("--file", default=str(Path(settings.knowledge_dir) / "curriculum.json"))
    args = parser.parse_args()
    path = Path(args.file)
    if args.command in ("validate", "import"):
        dataset = load_dataset(path)
        if args.command == "validate":
            from app.services.knowledge_importer import report

            print(json.dumps(report(dataset), indent=2, sort_keys=True))
            return
        driver = create_driver()
        try:
            result = await import_dataset(driver, dataset, args.deprecate_removed)
            print(json.dumps(result, indent=2, sort_keys=True))
        finally:
            await driver.close()
    else:
        driver = create_driver()
        try:
            repository = KnowledgeRepository(driver)
            labels = {
                "Position": "positions",
                "State": "states",
                "Reaction": "reactions",
                "Technique": "techniques",
                "Prerequisite": "prerequisites",
                "Concept": "concepts",
                "Media": "media",
                "Source": "sources",
            }
            payload = {
                "schema_version": "1.0.0",
                "content_version": "exported",
                "transitions": await repository.export_transitions(),
            }
            for label, key in labels.items():
                payload[key] = await repository.export_entities(label)
            print(json.dumps(payload, indent=2))
        finally:
            await driver.close()


if __name__ == "__main__":
    asyncio.run(main())
