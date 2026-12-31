#!/usr/bin/env bash
set -euo pipefail

project="${BJJDL_ACCEPTANCE_COMPOSE_PROJECT:-${COMPOSE_PROJECT_NAME:-}}"
case "$project" in
  bjjdl-ci|bjjdl-accept|bjjdl-accept-*|bjjdl-stage2-acceptance|bjjdl-stage3-acceptance) ;;
  *) echo "Set BJJDL_ACCEPTANCE_COMPOSE_PROJECT to an approved disposable acceptance Compose project." >&2; exit 2 ;;
esac

cd "$(dirname "${BASH_SOURCE[0]}")/.."
fixture_file="$(mktemp /tmp/bjjdl-e2e-fixture.XXXXXX.json)"
restore_canonical() {
  docker compose -p "$project" exec -T api python -m app.cli import >/dev/null 2>&1 || true
  docker compose -p "$project" exec -T api python - >/dev/null 2>&1 <<'PY' || true
import asyncio

from app.infrastructure.neo4j.driver import create_driver


async def main():
    driver = create_driver()
    try:
        async with driver.session() as session:
            result = await session.run(
                "MATCH (node {owner:'CURATED'}) "
                "WHERE node.id IN $ids DETACH DELETE node",
                ids=["acceptance-fixture-technique", "acceptance-fixture-transition"],
            )
            await result.consume()
    finally:
        await driver.close()


asyncio.run(main())
PY
  rm -f "$fixture_file"
}
trap restore_canonical EXIT INT TERM

python3 scripts/create_e2e_knowledge_fixture.py --output "$fixture_file"
api_container_id="$(docker compose -p "$project" ps -q api)"
if [[ -z "$api_container_id" ]]; then
  echo "No API container is running in disposable Compose project $project." >&2
  exit 2
fi
docker cp "$fixture_file" "$api_container_id:/tmp/bjjdl-e2e-fixture.json"
docker compose -p "$project" exec -T api python -m app.cli --file /tmp/bjjdl-e2e-fixture.json import

if [[ -n "${BJJDL_BROWSER_RUNNER:-}" ]]; then
  docker exec -e "VITE_GRAPHQL_URL=${BJJDL_FIXTURE_GRAPHQL_URL:-http://api:8000/graphql}" "$BJJDL_BROWSER_RUNNER" npm run test:e2e:fixture
elif command -v npm >/dev/null 2>&1; then
  (cd frontend && VITE_GRAPHQL_URL="${BJJDL_FIXTURE_GRAPHQL_URL:-http://localhost:8000/graphql}" npm run test:e2e:fixture)
else
  docker compose -p "$project" exec -T -e "VITE_GRAPHQL_URL=${BJJDL_FIXTURE_GRAPHQL_URL:-http://api:8000/graphql}" frontend npm run test:e2e:fixture
fi
