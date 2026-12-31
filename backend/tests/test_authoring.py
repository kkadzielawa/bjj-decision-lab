from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
import asyncio
import json
from pathlib import Path
import threading

import httpx
import pytest

from app.authoring.models import EntityType, KnowledgePackage
from app.authoring.service import AuthoringError, AuthoringService
from app.authoring.store import (
    InvalidWorkspaceId,
    RevisionConflict,
    WorkspaceNotFound,
    WorkspaceStore,
)
from app.authoring.validation import dataset_fingerprint
from app.config import Settings
from app.domain.models import KnowledgeDataset, LifecycleStatus
from app.main import create_app


def _dataset() -> KnowledgeDataset:
    return KnowledgeDataset.model_validate(
        {
            "schema_version": "1.0.0",
            "content_version": "test-1",
            "positions": [{"id": "closed-guard", "name": "Closed guard", "category": "GUARD"}],
            "states": [
                {
                    "id": "bottom-guard",
                    "name": "Bottom guard",
                    "position_id": "closed-guard",
                    "perspective": "BOTTOM",
                    "category": "STABLE_POSITION",
                },
                {
                    "id": "terminal-state",
                    "name": "Terminal",
                    "position_id": "closed-guard",
                    "perspective": "NEUTRAL",
                    "category": "TERMINAL_OUTCOME",
                    "terminal": True,
                },
            ],
            "reactions": [
                {"id": "posture-shift", "name": "Posture shift", "category": "POSTURE_CHANGE"}
            ],
            "techniques": [{"id": "hip-bump-sweep", "name": "Hip bump sweep", "category": "SWEEP"}],
            "prerequisites": [],
            "concepts": [
                {"id": "base-concept", "name": "Base", "category": "CONTROL"},
                {
                    "id": "deprecated-concept",
                    "name": "Deprecated",
                    "category": "CONTROL",
                    "lifecycle_status": "DEPRECATED",
                },
            ],
            "media": [],
            "sources": [],
            "transitions": [
                {
                    "id": "guard-to-terminal",
                    "source_state_id": "bottom-guard",
                    "destination_state_id": "terminal-state",
                    "technique_id": "hip-bump-sweep",
                }
            ],
        }
    )


def _service(tmp_path: Path, dataset: KnowledgeDataset | None = None) -> AuthoringService:
    path = tmp_path / "curriculum.json"
    path.write_text((dataset or _dataset()).model_dump_json(indent=2), encoding="utf-8")
    return AuthoringService(path, WorkspaceStore(tmp_path / "workspaces"))


def _package(dataset: KnowledgeDataset, **changes) -> KnowledgePackage:
    payload = {
        "package_version": "1.0.0",
        "metadata": {"package_id": "test-package", "name": "Test package", "author": "Test author"},
        "expected_base": {
            "content_version": dataset.content_version,
            "fingerprint": dataset_fingerprint(dataset),
        },
        "additions": {},
        "updates": {},
        "deprecations": [],
        "reactivations": [],
    }
    payload.update(changes)
    return KnowledgePackage.model_validate(payload)


def test_workspace_persists_after_store_restart_and_checks_revision(tmp_path: Path) -> None:
    service = _service(tmp_path)
    created = service.create_workspace("First draft", "description")
    updated = service.update_workspace(created.id, created.revision, "Renamed", "new description")
    assert updated.revision == 2
    restarted = AuthoringService(service.canonical_path, WorkspaceStore(tmp_path / "workspaces"))
    assert restarted.get_workspace(created.id).revision == 2
    assert restarted.get_workspace(created.id).name == "Renamed"
    with pytest.raises(RevisionConflict):
        restarted.update_workspace(created.id, 1, "Stale", "")


def test_workspace_list_discard_and_stale_discard(tmp_path: Path) -> None:
    service = _service(tmp_path)
    first = service.create_workspace("First")
    second = service.create_workspace("Second")
    assert len(service.list_workspaces(limit=1, offset=0)) == 1
    assert len(service.list_workspaces(limit=1, offset=1)) == 1
    with pytest.raises(RevisionConflict):
        service.discard_workspace(first.id, 0)
    service.discard_workspace(first.id, first.revision)
    with pytest.raises(WorkspaceNotFound):
        service.get_workspace(first.id)
    assert service.get_workspace(second.id).name == "Second"


def test_concurrent_writes_allow_only_one_expected_revision(tmp_path: Path) -> None:
    service = _service(tmp_path)
    workspace = service.create_workspace("Concurrent")
    store = WorkspaceStore(tmp_path / "workspaces")
    gate = threading.Barrier(2)

    def save(name: str) -> str:
        gate.wait()
        try:
            store.update(
                workspace.id,
                1,
                lambda current: current.model_copy(
                    update={"name": name, "revision": current.revision + 1}
                ),
            )
            return "saved"
        except RevisionConflict:
            return "conflict"

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(save, ["one", "two"]))
    assert sorted(results) == ["conflict", "saved"]
    assert store.get(workspace.id).revision == 2


def test_atomic_save_failure_preserves_previous_workspace(tmp_path: Path, monkeypatch) -> None:
    service = _service(tmp_path)
    workspace = service.create_workspace("Atomic")

    def fail_replace(*args, **kwargs):
        raise OSError("simulated replace failure")

    monkeypatch.setattr("app.authoring.store.os.replace", fail_replace)
    with pytest.raises(OSError):
        service.update_workspace(workspace.id, 1, "Changed", "")
    saved = WorkspaceStore(tmp_path / "workspaces").get(workspace.id)
    assert saved.name == "Atomic"
    assert saved.revision == 1


def test_create_defaults_to_draft_and_update_keeps_id_immutable(tmp_path: Path) -> None:
    service = _service(tmp_path)
    workspace = service.create_workspace("Entities")
    created = service.create_entity(
        workspace.id,
        1,
        EntityType.CONCEPT,
        {"id": "new-concept", "name": "New concept", "category": "CONTROL"},
    )
    concept = next(item for item in created.candidate_dataset.concepts if item.id == "new-concept")
    assert concept.editorial_status.value == "DRAFT"
    with pytest.raises(AuthoringError) as caught:
        service.update_entity(
            created.id,
            2,
            EntityType.CONCEPT,
            "new-concept",
            {"id": "changed-id", "name": "New concept", "category": "CONTROL"},
        )
    assert caught.value.code == "IDENTIFIER_IMMUTABLE"


def test_invalid_reference_and_duplicate_identifier_are_rejected_without_write(
    tmp_path: Path,
) -> None:
    service = _service(tmp_path)
    workspace = service.create_workspace("Validation")
    with pytest.raises(AuthoringError) as missing:
        service.create_entity(
            workspace.id,
            1,
            EntityType.STATE,
            {
                "id": "bad-state",
                "name": "Bad state",
                "position_id": "missing-position",
                "perspective": "NEUTRAL",
                "category": "STABLE_POSITION",
            },
        )
    assert missing.value.code == "CANDIDATE_INVALID"
    with pytest.raises(AuthoringError) as duplicate:
        service.create_entity(
            workspace.id,
            1,
            EntityType.CONCEPT,
            {
                "id": "closed-guard",
                "name": "Collision",
                "category": "CONTROL",
            },
        )
    assert duplicate.value.code == "IDENTIFIER_CONFLICT"
    assert service.get_workspace(workspace.id).revision == 1


def test_package_cross_references_apply_atomically_and_export_deterministically(
    tmp_path: Path,
) -> None:
    service = _service(tmp_path)
    workspace = service.create_workspace("Package")
    base = workspace.candidate_dataset
    technique = base.techniques[0].model_dump(mode="json")
    technique["concept_ids"] = ["package-concept"]
    technique["media_ids"] = ["package-media"]
    technique["source_ids"] = ["package-source"]
    package = _package(
        base,
        additions={
            "concepts": [
                {"id": "package-concept", "name": "Package concept", "category": "CONTROL"}
            ],
            "sources": [{"id": "package-source", "name": "Package source", "source_type": "BOOK"}],
            "media": [
                {
                    "id": "package-media",
                    "name": "Package media",
                    "media_type": "IMAGE",
                    "path_or_url": "https://example.invalid/media",
                    "alt_text": "Example",
                    "source_id": "package-source",
                }
            ],
        },
        updates={"techniques": [technique]},
    )
    preview = service.preview_package(workspace.id, package)
    assert preview.valid is True
    applied, _ = service.apply_package(workspace.id, 1, package)
    assert applied.revision == 2
    assert service.export_candidate(workspace.id) == service.export_candidate(workspace.id)
    assert "package-concept" in applied.candidate_dataset.techniques[0].concept_ids
    assert applied.applied_packages[0].package_id == "test-package"
    changes = service.changeset(workspace.id)
    assert any(
        item.entity_id == "hip-bump-sweep" and item.field == "concept_ids"
        for item in changes.relationship_changes
    )
    assert any(
        item.entity_id == "hip-bump-sweep" and item.target_id == "package-concept"
        for item in changes.affected_dependencies
    )


def test_identical_addition_is_reused_and_conflicting_addition_is_rejected(tmp_path: Path) -> None:
    service = _service(tmp_path)
    workspace = service.create_workspace("Reuse")
    base = workspace.candidate_dataset
    same = _package(base, additions={"positions": [base.positions[0].model_dump(mode="json")]})
    preview = service.preview_package(workspace.id, same)
    assert preview.valid is True
    assert preview.change_set is not None
    assert not preview.change_set.additions
    conflict_record = {**base.positions[0].model_dump(mode="json"), "name": "Different"}
    conflict = _package(base, additions={"positions": [conflict_record]})
    before = service.get_workspace(workspace.id)
    with pytest.raises(AuthoringError) as caught:
        service.apply_package(workspace.id, before.revision, conflict)
    assert caught.value.code == "PACKAGE_REJECTED"
    assert service.get_workspace(workspace.id).model_dump_json() == before.model_dump_json()


def test_lifecycle_is_explicit_and_appears_in_changeset(tmp_path: Path) -> None:
    service = _service(tmp_path)
    workspace = service.create_workspace("Lifecycle")
    deprecated = service.set_lifecycle(
        workspace.id, 1, EntityType.CONCEPT, "base-concept", LifecycleStatus.DEPRECATED
    )
    assert deprecated.revision == 2
    assert service.changeset(workspace.id).deprecations[0].id == "base-concept"
    active = service.set_lifecycle(
        workspace.id, 2, EntityType.CONCEPT, "deprecated-concept", LifecycleStatus.ACTIVE
    )
    assert active.revision == 3
    changes = service.changeset(workspace.id)
    assert changes.deprecations[0].id == "base-concept"
    assert changes.reactivations[0].id == "deprecated-concept"


def test_entity_page_filters_and_paginates_stably(tmp_path: Path) -> None:
    service = _service(tmp_path)
    workspace = service.create_workspace("Filtered search")
    page = service.search_entity_page(
        workspace.id,
        "guard",
        EntityType.STATE,
        1,
        0,
        category="STABLE_POSITION",
        editorial_status="DRAFT",
        lifecycle_status="ACTIVE",
    )
    assert page["total_count"] == 1
    assert [item["id"] for item in page["items"]] == ["bottom-guard"]
    empty_page = service.search_entity_page(
        workspace.id, "guard", EntityType.STATE, 1, 1, category="STABLE_POSITION"
    )
    assert empty_page == {"total_count": 1, "items": []}


def test_cycles_and_parallel_transitions_remain_valid(tmp_path: Path) -> None:
    service = _service(tmp_path)
    workspace = service.create_workspace("Graph shapes")
    parallel = service.create_entity(
        workspace.id,
        1,
        EntityType.TRANSITION,
        {
            "id": "parallel-guard-to-terminal",
            "source_state_id": "bottom-guard",
            "destination_state_id": "terminal-state",
            "technique_id": "hip-bump-sweep",
        },
    )
    cyclic = service.create_entity(
        parallel.id,
        parallel.revision,
        EntityType.TRANSITION,
        {
            "id": "terminal-to-guard",
            "source_state_id": "terminal-state",
            "destination_state_id": "bottom-guard",
            "technique_id": "hip-bump-sweep",
        },
    )
    assert len(cyclic.candidate_dataset.transitions) == 3


def test_invalid_package_does_not_change_workspace_and_stale_base_is_reported(
    tmp_path: Path,
) -> None:
    service = _service(tmp_path)
    workspace = service.create_workspace("Invalid package")
    invalid = _package(
        workspace.candidate_dataset,
        additions={
            "states": [
                {
                    "id": "package-bad-state",
                    "name": "Bad state",
                    "position_id": "missing-position",
                    "perspective": "NEUTRAL",
                    "category": "STABLE_POSITION",
                }
            ]
        },
    )
    before = service.get_workspace(workspace.id).model_dump_json()
    with pytest.raises(AuthoringError):
        service.apply_package(workspace.id, 1, invalid)
    assert service.get_workspace(workspace.id).model_dump_json() == before

    changed_canonical = service._canonical().model_dump(mode="json")
    changed_canonical["content_version"] = "test-2"
    service.canonical_path.write_text(json.dumps(changed_canonical), encoding="utf-8")
    valid = _package(workspace.candidate_dataset)
    preview = service.preview_package(workspace.id, valid)
    assert preview.base_is_current is False
    assert any(item.code == "STALE_CANONICAL_BASELINE" for item in preview.findings)


def test_path_traversal_is_rejected(tmp_path: Path) -> None:
    store = WorkspaceStore(tmp_path / "workspaces")
    with pytest.raises(InvalidWorkspaceId):
        store.get("../../curriculum")


class _UntouchedRepository:
    def __init__(self):
        self.calls = 0

    def __getattr__(self, name):
        def called(*args, **kwargs):
            self.calls += 1
            raise AssertionError(f"draft editing called runtime repository method {name}")

        return called


def test_graphql_disabled_unauthorized_request_size_and_runtime_isolation(tmp_path: Path) -> None:
    canonical = tmp_path / "curriculum.json"
    canonical.write_text(_dataset().model_dump_json(indent=2), encoding="utf-8")
    disabled_settings = Settings(
        _env_file=None,
        BJJDL_AUTHORING_ENABLED=False,
        authoring_workspace_dir=str(tmp_path / "disabled"),
        knowledge_dir=str(tmp_path),
    )
    disabled = create_app(disabled_settings, initialize_runtime=False)
    disabled.state.repository = _UntouchedRepository()

    enabled_settings = Settings(
        _env_file=None,
        BJJDL_AUTHORING_ENABLED=True,
        BJJDL_AUTHORING_TOKEN="t" * 40,
        authoring_workspace_dir=str(tmp_path / "enabled"),
        authoring_trusted_networks="127.0.0.1/32",
        authoring_max_request_bytes=1024,
        knowledge_dir=str(tmp_path),
    )
    enabled = create_app(enabled_settings, initialize_runtime=False)
    enabled.state.repository = _UntouchedRepository()
    enabled.state.authoring_service = AuthoringService(
        canonical, WorkspaceStore(tmp_path / "enabled")
    )

    async def exercise_api() -> None:
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=disabled, client=("127.0.0.1", 50001)),
            base_url="http://testserver",
        ) as client:
            status = await client.post("/graphql", json={"query": "{ authoringEnabled }"})
            assert status.json()["data"]["authoringEnabled"] is False
            response = await client.post(
                "/graphql", json={"query": "{ authoringWorkspaces { id } }"}
            )
            assert response.status_code == 200
            assert response.json()["errors"][0]["extensions"]["code"] == "AUTHORING_DISABLED"

        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=enabled, client=("127.0.0.1", 50002)),
            base_url="http://testserver",
        ) as client:
            no_token = await client.post(
                "/graphql",
                json={"query": 'mutation { createAuthoringWorkspace(name: "Draft") { id } }'},
            )
            assert no_token.json()["errors"][0]["extensions"]["code"] == "UNAUTHENTICATED"
            too_large = await client.post(
                "/graphql",
                content=b"x" * 1100,
                headers={"content-type": "application/json"},
            )
            assert too_large.status_code == 413
            auth = {"Authorization": "Bearer " + "t" * 40}
            created = await client.post(
                "/graphql",
                json={
                    "query": 'mutation { createAuthoringWorkspace(name: "Draft") { id revision } }'
                },
                headers=auth,
            )
            assert "errors" not in created.json()
            status = await client.post("/graphql", json={"query": "{ authoringEnabled }"})
            assert status.json()["data"]["authoringEnabled"] is True
            page = await client.post(
                "/graphql",
                headers=auth,
                json={
                    "query": """
                    query($id: ID!) {
                      authoringEntityPage(
                        workspaceId: $id, entityType: STATE, category: "STABLE_POSITION",
                        editorialStatus: "DRAFT", lifecycleStatus: "ACTIVE", limit: 1
                      ) { totalCount items { id entityType } }
                    }
                    """,
                    "variables": {"id": created.json()["data"]["createAuthoringWorkspace"]["id"]},
                },
            )
            assert "errors" not in page.json()
            assert page.json()["data"]["authoringEntityPage"]["totalCount"] == 1
            stale = await client.post(
                "/graphql",
                headers=auth,
                json={
                    "query": "query($id: ID!) { authoringWorkspace(workspaceId: $id) { baseIsCurrent } }",
                    "variables": {"id": created.json()["data"]["createAuthoringWorkspace"]["id"]},
                },
            )
            assert stale.json()["data"]["authoringWorkspace"]["baseIsCurrent"] is True
            graph_query = """
            query($id: ID!, $revision: Int!, $root: ID!, $nodeLimit: Int!) {
              workspaceGraphNeighborhood(
                workspaceId: $id, expectedRevision: $revision, rootStateId: $root,
                mode: CANDIDATE, direction: BOTH, maxDepth: 2, nodeLimit: $nodeLimit,
                transitionLimit: 100
              ) {
                workspaceRevision mode direction rootStateId baseIsCurrent truncated
                states { id name changeCategory available findings { code severity } }
                transitions { id instanceId sourceStateId destinationStateId available historical changeCategory }
              }
            }
            """
            graph = await client.post(
                "/graphql",
                headers=auth,
                json={
                    "query": graph_query,
                    "variables": {
                        "id": created.json()["data"]["createAuthoringWorkspace"]["id"],
                        "revision": 1,
                        "root": "bottom-guard",
                        "nodeLimit": 50,
                    },
                },
            )
            assert "errors" not in graph.json()
            projection = graph.json()["data"]["workspaceGraphNeighborhood"]
            assert projection["workspaceRevision"] == 1
            assert projection["mode"] == "CANDIDATE"
            assert projection["baseIsCurrent"] is True
            assert projection["transitions"][0]["sourceStateId"] == "bottom-guard"
            graph_without_auth = await client.post(
                "/graphql",
                json={
                    "query": graph_query,
                    "variables": {
                        "id": created.json()["data"]["createAuthoringWorkspace"]["id"],
                        "revision": 1,
                        "root": "bottom-guard",
                        "nodeLimit": 50,
                    },
                },
            )
            assert graph_without_auth.json()["errors"][0]["extensions"]["code"] == "UNAUTHENTICATED"
            too_wide = await client.post(
                "/graphql",
                headers=auth,
                json={
                    "query": graph_query,
                    "variables": {
                        "id": created.json()["data"]["createAuthoringWorkspace"]["id"],
                        "revision": 1,
                        "root": "bottom-guard",
                        "nodeLimit": 151,
                    },
                },
            )
            assert too_wide.json()["errors"][0]["extensions"]["code"] == "INVALID_REQUEST"
            assert enabled.state.repository.calls == 0

    asyncio.run(exercise_api())
