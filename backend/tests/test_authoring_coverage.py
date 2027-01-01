from __future__ import annotations

import asyncio
from pathlib import Path

import httpx
import pytest

from app.authoring import coverage
from app.authoring.coverage import (
    CurriculumCoverageAnalyzer,
    deterministic_export,
    filter_findings,
    paginate_findings,
)
from app.authoring.service import AuthoringService
from app.authoring.store import WorkspaceStore
from app.authoring.validation import normalized_dataset
from app.config import Settings
from app.domain.models import KnowledgeDataset
from app.main import create_app


def dataset() -> KnowledgeDataset:
    return KnowledgeDataset.model_validate(
        {
            "schema_version": "1.0.0",
            "content_version": "coverage-test-1",
            "positions": [
                {
                    "id": "closed-guard",
                    "name": "Closed guard",
                    "category": "GUARD",
                    "applicability": ["NO_GI"],
                }
            ],
            "states": [
                {
                    "id": "closed-bottom",
                    "name": "Closed guard bottom",
                    "position_id": "closed-guard",
                    "perspective": "BOTTOM",
                    "category": "STABLE_POSITION",
                    "control_objective": "Keep a stable connection.",
                    "recognition_cues": ["The legs control distance."],
                },
                {
                    "id": "closed-finish",
                    "name": "Terminal outcome",
                    "position_id": "closed-guard",
                    "perspective": "NEUTRAL",
                    "category": "TERMINAL_OUTCOME",
                    "terminal": True,
                },
            ],
            "reactions": [
                {
                    "id": "weight-back",
                    "name": "Opponent shifts weight back",
                    "category": "WEIGHT_SHIFT",
                }
            ],
            "techniques": [
                {
                    "id": "hip-bump",
                    "name": "Hip bump sweep",
                    "category": "SWEEP",
                    "applicability": ["NO_GI"],
                }
            ],
            "prerequisites": [],
            "concepts": [],
            "media": [],
            "sources": [],
            "transitions": [
                {
                    "id": "hip-bump-finish",
                    "source_state_id": "closed-bottom",
                    "destination_state_id": "closed-finish",
                    "technique_id": "hip-bump",
                    "reaction_id": "weight-back",
                    "rulesets": ["NO_GI"],
                }
            ],
        }
    )


def test_coverage_is_deterministic_and_keeps_missing_families_explicit() -> None:
    current = normalized_dataset(dataset())
    analyzer = CurriculumCoverageAnalyzer()
    first = analyzer.analyze(current)
    second = analyzer.analyze(current)

    assert deterministic_export(first, "JSON") == deterministic_export(second, "JSON")
    assert first["summary"]["analysis_complete"] is True
    assert first["summary"]["position_family_present_count"] == 1
    assert first["summary"]["position_family_missing_count"] == 17
    assert first["states"][0]["eligible_outgoing_count"] == 1
    assert first["states"][0]["reaction_groups"][0]["reaction_id"] == "weight-back"
    assert (
        next(row for row in first["positions"] if row["family_id"] == "knee-shield")["present"]
        is False
    )


def test_findings_filters_paging_and_exports_are_stable() -> None:
    report = CurriculumCoverageAnalyzer().analyze(normalized_dataset(dataset()))
    matching = filter_findings(report["findings"], category="EDITORIAL", query="control")
    page = paginate_findings(matching, limit=1, offset=0)

    assert page["total_count"] >= 1
    assert len(page["items"]) == 1
    assert deterministic_export(report, "MARKDOWN").startswith("# Curriculum coverage:")
    with pytest.raises(ValueError, match="limit"):
        paginate_findings(matching, limit=101, offset=0)


def test_state_limit_marks_analysis_partial_and_keeps_full_counts(monkeypatch) -> None:
    monkeypatch.setattr(coverage, "COVERAGE_MAX_STATES", 1)
    report = CurriculumCoverageAnalyzer().analyze(normalized_dataset(dataset()))

    assert report["summary"]["eligible_state_count"] == 2
    assert report["summary"]["eligible_transition_count"] == 1
    assert report["summary"]["analysis_complete"] is False
    assert report["summary"]["recovery_unreachable_count"] is None
    assert report["summary"]["truncation_reasons"] == ["state_limit_exceeded"]
    assert len(report["states"]) == 1
    bottom = next(row for row in report["positions"] if row["family_id"] == "closed-guard")[
        "perspectives"
    ][0]
    assert bottom["coverage_status"] == "UNKNOWN"
    assert all(
        metric["status"] == "UNKNOWN" for metric in bottom["metrics"] if metric["applicable"]
    )
    assert not any(item["code"] == "NONTERMINAL_STATE_WITHOUT_EXIT" for item in report["findings"])


def test_connectivity_counts_are_not_limited_to_sampled_state_ids() -> None:
    payload = dataset().model_dump(mode="json")
    payload["states"] = [
        {
            "id": f"isolated-{index:03d}",
            "name": f"Isolated {index}",
            "position_id": "closed-guard",
            "perspective": "BOTTOM",
            "category": "STABLE_POSITION",
        }
        for index in range(150)
    ]
    payload["transitions"] = []
    report = CurriculumCoverageAnalyzer().analyze(KnowledgeDataset.model_validate(payload))

    assert report["summary"]["isolated_state_count"] == 150
    assert report["summary"]["states_without_incoming_count"] == 150
    assert report["summary"]["nonterminal_dead_end_count"] == 150
    assert len(report["connectivity"]["isolated_state_ids"]) == 100
    assert report["connectivity"]["isolated_state_ids_truncated"] is True


def test_transition_limit_marks_graph_metrics_unknown(monkeypatch) -> None:
    monkeypatch.setattr(coverage, "COVERAGE_MAX_TRANSITIONS", 0)
    report = CurriculumCoverageAnalyzer().analyze(normalized_dataset(dataset()))

    assert report["summary"]["eligible_transition_count"] == 1
    assert report["summary"]["analysis_complete"] is False
    assert report["summary"]["truncation_reasons"] == ["eligible_transition_limit_exceeded"]
    assert report["states"][0]["eligible_outgoing_count"] == 0
    assert report["states"][0]["recovery_route_status"] == "UNKNOWN"


def test_synthetic_500_state_3000_transition_analysis_completes() -> None:
    from scripts.benchmark_curriculum_coverage import synthetic_dataset

    current = synthetic_dataset()
    report = CurriculumCoverageAnalyzer().analyze(current)
    assert len(current.states) == 500
    assert len(current.transitions) == 3000
    assert report["summary"]["analysis_complete"] is True
    assert report["summary"]["eligible_state_count"] == 500
    assert report["summary"]["eligible_transition_count"] == 3000


class UntouchedRuntimeRepository:
    calls = 0

    def __getattr__(self, name: str):
        def called(*args, **kwargs):
            self.calls += 1
            raise AssertionError(f"coverage called runtime repository method {name}")

        return called


def test_graphql_coverage_requires_auth_checks_revisions_and_avoids_runtime(tmp_path: Path) -> None:
    canonical = tmp_path / "curriculum.json"
    canonical.write_text(dataset().model_dump_json(indent=2), encoding="utf-8")
    settings = Settings(
        _env_file=None,
        BJJDL_AUTHORING_ENABLED=True,
        BJJDL_AUTHORING_TOKEN="v" * 40,
        authoring_workspace_dir=str(tmp_path / "workspaces"),
        authoring_trusted_networks="127.0.0.1/32",
        knowledge_dir=str(tmp_path),
        authoring_max_request_bytes=20_000,
    )
    app = create_app(settings, initialize_runtime=False)
    app.state.repository = UntouchedRuntimeRepository()
    app.state.authoring_service = AuthoringService(
        canonical, WorkspaceStore(tmp_path / "workspaces")
    )
    auth = {"Authorization": "Bearer " + "v" * 40}

    async def exercise() -> None:
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app, client=("127.0.0.1", 50111)),
            base_url="http://testserver",
        ) as client:
            denied = await client.post(
                "/graphql", json={"query": "{ curriculumCoverageProfiles { profileId } }"}
            )
            assert denied.json()["errors"][0]["extensions"]["code"] == "UNAUTHENTICATED"

            created = await client.post(
                "/graphql",
                headers=auth,
                json={
                    "query": 'mutation { createAuthoringWorkspace(name: "Coverage") { id revision } }'
                },
            )
            assert "errors" not in created.json()
            workspace_id = created.json()["data"]["createAuthoringWorkspace"]["id"]
            query = """
            query($id: ID!, $revision: Int!) {
              curriculumCoverageDashboard(datasetMode: WORKSPACE_CANDIDATE, workspaceId: $id, expectedRevision: $revision, limit: 10) {
                summary { workspaceRevision datasetFingerprint analysisComplete positionFamilyCount }
                positions { familyId present perspectives { perspective coverageStatus metrics { dimension status } } }
                findings { totalCount items { id code priority } }
                connectivity { weakComponentCount hubs { stateId } }
              }
            }
            """
            result = await client.post(
                "/graphql",
                headers=auth,
                json={"query": query, "variables": {"id": workspace_id, "revision": 1}},
            )
            assert "errors" not in result.json(), result.json().get("errors")
            dashboard = result.json()["data"]["curriculumCoverageDashboard"]
            assert dashboard["summary"]["workspaceRevision"] == 1
            assert dashboard["summary"]["analysisComplete"] is True
            assert dashboard["summary"]["positionFamilyCount"] == 18

            stale = await client.post(
                "/graphql",
                headers=auth,
                json={"query": query, "variables": {"id": workspace_id, "revision": 2}},
            )
            assert stale.json()["errors"][0]["extensions"]["code"] == "REVISION_CONFLICT"
            assert app.state.authoring_service.get_workspace(workspace_id).revision == 1
            assert app.state.repository.calls == 0

    asyncio.run(exercise())
