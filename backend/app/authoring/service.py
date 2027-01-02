from __future__ import annotations

from datetime import UTC, datetime
import hashlib
import json
from pathlib import Path
from typing import Any
from uuid import uuid4

from pydantic import BaseModel, ValidationError

from app.authoring.coverage import (
    CurriculumCoverageAnalyzer,
    compare_coverage_reports,
    deterministic_export,
    filter_findings,
    paginate_findings,
    paginate_states,
)
from app.authoring.coverage_profile import load_coverage_profile, list_coverage_profiles
from app.authoring.graph import GraphFilters, WorkspaceGraphProjectionService
from app.authoring.models import (
    AffectedDependency,
    AppliedPackage,
    ChangeSet,
    DependencyInspection,
    EntityChange,
    EntityType,
    FindingSeverity,
    KnowledgePackage,
    PackagePreview,
    RelationshipChange,
    ValidationFinding,
    ValidationReport,
    WorkspaceDocument,
)
from app.authoring.store import RevisionConflict, WorkspaceStore
from app.authoring.validation import (
    ENTITY_GROUPS,
    RELATIONSHIP_FIELDS,
    canonical_json,
    dataset_export_json,
    dataset_fingerprint,
    normalized_dataset,
    validate_dataset,
)
from app.domain.models import KnowledgeDataset, LifecycleStatus


class AuthoringError(RuntimeError):
    def __init__(self, code: str, message: str, findings: list[ValidationFinding] | None = None):
        self.code = code
        self.findings = findings or []
        super().__init__(message)


def _now() -> datetime:
    return datetime.now(UTC)


def _records(dataset: KnowledgeDataset, kind: EntityType) -> list[Any]:
    return getattr(dataset, ENTITY_GROUPS[kind])


def _record_map(dataset: KnowledgeDataset, kind: EntityType) -> dict[str, Any]:
    return {str(record.id): record for record in _records(dataset, kind)}


def _dump(value: BaseModel) -> dict[str, Any]:
    return value.model_dump(mode="json", exclude_none=False)


class AuthoringService:
    """Draft-only application service. It has no Neo4j dependency by design."""

    def __init__(self, canonical_path: str | Path, store: WorkspaceStore):
        self.canonical_path = Path(canonical_path).resolve()
        self.store = store
        self.graph_projection = WorkspaceGraphProjectionService()
        self.coverage_analyzer = CurriculumCoverageAnalyzer()

    def coverage_profiles(self) -> list[dict[str, Any]]:
        return [
            self.coverage_analyzer.profile_metadata(profile) for profile in list_coverage_profiles()
        ]

    def coverage_report(
        self,
        *,
        dataset_mode: str = "CANONICAL",
        profile_id: str = "controlled-no-gi",
        workspace_id: str | None = None,
        expected_revision: int | None = None,
    ) -> dict[str, Any]:
        load_coverage_profile(profile_id)
        if dataset_mode == "CANONICAL":
            if workspace_id is not None or expected_revision is not None:
                raise ValueError(
                    "Canonical coverage does not accept workspaceId or expectedRevision"
                )
            dataset = normalized_dataset(self._canonical())
            return self.coverage_analyzer.analyze(
                dataset,
                profile_id=profile_id,
                dataset_mode="CANONICAL",
                base_is_current=True,
            )
        if dataset_mode not in {"WORKSPACE_BASELINE", "WORKSPACE_CANDIDATE"}:
            raise ValueError("datasetMode is invalid")
        if not workspace_id or expected_revision is None:
            raise ValueError("Workspace coverage requires workspaceId and expectedRevision")
        workspace = self.get_workspace(workspace_id)
        if workspace.revision != expected_revision:
            raise RevisionConflict(expected_revision, workspace.revision)
        canonical = normalized_dataset(self._canonical())
        base_is_current = (
            canonical.content_version == workspace.base_content_version
            and dataset_fingerprint(canonical) == workspace.base_fingerprint
        )
        dataset = (
            workspace.base_dataset
            if dataset_mode == "WORKSPACE_BASELINE"
            else workspace.candidate_dataset
        )
        return self.coverage_analyzer.analyze(
            dataset,
            profile_id=profile_id,
            dataset_mode=dataset_mode,
            workspace_id=workspace.id,
            workspace_revision=workspace.revision,
            baseline_fingerprint=workspace.base_fingerprint,
            base_is_current=base_is_current,
        )

    def coverage_dashboard(
        self,
        *,
        dataset_mode: str = "CANONICAL",
        profile_id: str = "controlled-no-gi",
        workspace_id: str | None = None,
        expected_revision: int | None = None,
        query: str = "",
        priority: str | None = None,
        category: str | None = None,
        position_family_id: str | None = None,
        perspective: str | None = None,
        entity_type: str | None = None,
        editorial_status: str | None = None,
        limit: int = 50,
        offset: int = 0,
    ) -> dict[str, Any]:
        report = self.coverage_report(
            dataset_mode=dataset_mode,
            profile_id=profile_id,
            workspace_id=workspace_id,
            expected_revision=expected_revision,
        )
        selected = filter_findings(
            report["findings"],
            query=query,
            priority=priority,
            category=category,
            position_family_id=position_family_id,
            perspective=perspective,
            entity_type=entity_type,
            editorial_status=editorial_status,
        )
        return {
            "summary": report["summary"],
            "positions": report["positions"],
            "connectivity": report["connectivity"],
            "findings": paginate_findings(selected, limit=limit, offset=offset),
            "profile": report["profile"],
        }

    def coverage_states(
        self,
        *,
        dataset_mode: str = "CANONICAL",
        profile_id: str = "controlled-no-gi",
        workspace_id: str | None = None,
        expected_revision: int | None = None,
        query: str = "",
        position_family_id: str | None = None,
        perspective: str | None = None,
        editorial_status: str | None = None,
        limit: int = 50,
        offset: int = 0,
    ) -> dict[str, Any]:
        report = self.coverage_report(
            dataset_mode=dataset_mode,
            profile_id=profile_id,
            workspace_id=workspace_id,
            expected_revision=expected_revision,
        )
        if perspective is not None and perspective not in {
            "TOP",
            "BOTTOM",
            "ATTACKER",
            "DEFENDER",
            "NEUTRAL",
        }:
            raise ValueError("perspective filter is invalid")
        if editorial_status is not None and editorial_status not in {
            "DRAFT",
            "REVIEWED",
            "VERIFIED",
        }:
            raise ValueError("editorialStatus filter is invalid")
        needle = query.strip().casefold()
        rows = [
            row
            for row in report["states"]
            if (not position_family_id or row["position_family_id"] == position_family_id)
            and (not perspective or row["perspective"] == perspective)
            and (not editorial_status or row["editorial_status"] == editorial_status)
            and (
                not needle
                or needle
                in f"{row['id']} {row['name']} {row['position_name']} {row['category']}".casefold()
            )
        ]
        return paginate_states(rows, limit=limit, offset=offset)

    def coverage_findings(
        self,
        *,
        dataset_mode: str = "CANONICAL",
        profile_id: str = "controlled-no-gi",
        workspace_id: str | None = None,
        expected_revision: int | None = None,
        query: str = "",
        priority: str | None = None,
        category: str | None = None,
        position_family_id: str | None = None,
        perspective: str | None = None,
        entity_type: str | None = None,
        editorial_status: str | None = None,
        limit: int = 50,
        offset: int = 0,
    ) -> dict[str, Any]:
        report = self.coverage_report(
            dataset_mode=dataset_mode,
            profile_id=profile_id,
            workspace_id=workspace_id,
            expected_revision=expected_revision,
        )
        rows = filter_findings(
            report["findings"],
            query=query,
            priority=priority,
            category=category,
            position_family_id=position_family_id,
            perspective=perspective,
            entity_type=entity_type,
            editorial_status=editorial_status,
        )
        return paginate_findings(rows, limit=limit, offset=offset)

    def coverage_state_detail(
        self,
        *,
        state_id: str,
        dataset_mode: str = "CANONICAL",
        profile_id: str = "controlled-no-gi",
        workspace_id: str | None = None,
        expected_revision: int | None = None,
    ) -> dict[str, Any] | None:
        report = self.coverage_report(
            dataset_mode=dataset_mode,
            profile_id=profile_id,
            workspace_id=workspace_id,
            expected_revision=expected_revision,
        )
        return next((row for row in report["states"] if row["id"] == state_id), None)

    def coverage_connectivity(
        self,
        *,
        dataset_mode: str = "CANONICAL",
        profile_id: str = "controlled-no-gi",
        workspace_id: str | None = None,
        expected_revision: int | None = None,
    ) -> dict[str, Any]:
        return self.coverage_report(
            dataset_mode=dataset_mode,
            profile_id=profile_id,
            workspace_id=workspace_id,
            expected_revision=expected_revision,
        )["connectivity"]

    def coverage_comparison(
        self, workspace_id: str, expected_revision: int, profile_id: str = "controlled-no-gi"
    ) -> dict[str, Any]:
        workspace = self.get_workspace(workspace_id)
        if workspace.revision != expected_revision:
            raise RevisionConflict(expected_revision, workspace.revision)
        canonical = normalized_dataset(self._canonical())
        base_is_current = (
            canonical.content_version == workspace.base_content_version
            and dataset_fingerprint(canonical) == workspace.base_fingerprint
        )
        baseline = self.coverage_analyzer.analyze(
            workspace.base_dataset,
            profile_id=profile_id,
            dataset_mode="WORKSPACE_BASELINE",
            workspace_id=workspace.id,
            workspace_revision=workspace.revision,
            baseline_fingerprint=workspace.base_fingerprint,
            base_is_current=base_is_current,
        )
        candidate = self.coverage_analyzer.analyze(
            workspace.candidate_dataset,
            profile_id=profile_id,
            dataset_mode="WORKSPACE_CANDIDATE",
            workspace_id=workspace.id,
            workspace_revision=workspace.revision,
            baseline_fingerprint=workspace.base_fingerprint,
            base_is_current=base_is_current,
        )
        return compare_coverage_reports(baseline, candidate)

    def export_coverage(
        self,
        *,
        export_format: str,
        dataset_mode: str = "CANONICAL",
        profile_id: str = "controlled-no-gi",
        workspace_id: str | None = None,
        expected_revision: int | None = None,
    ) -> str:
        report = self.coverage_report(
            dataset_mode=dataset_mode,
            profile_id=profile_id,
            workspace_id=workspace_id,
            expected_revision=expected_revision,
        )
        return deterministic_export(report, export_format)

    def _canonical(self) -> KnowledgeDataset:
        try:
            payload = json.loads(self.canonical_path.read_text(encoding="utf-8"))
            return KnowledgeDataset.model_validate(payload)
        except (OSError, json.JSONDecodeError, ValidationError) as exc:
            raise AuthoringError(
                "CANONICAL_UNAVAILABLE", "Canonical knowledge could not be loaded"
            ) from exc

    def create_workspace(self, name: str, description: str = "") -> WorkspaceDocument:
        if not name.strip() or len(name) > 120 or len(description) > 4000:
            raise AuthoringError("INVALID_WORKSPACE", "Workspace name or description is invalid")
        base = normalized_dataset(self._canonical())
        findings = validate_dataset(base)
        errors = [item for item in findings if item.severity == FindingSeverity.ERROR]
        if errors:
            raise AuthoringError(
                "CANONICAL_INVALID", "Canonical dataset has structural errors", errors
            )
        now = _now()
        doc = WorkspaceDocument(
            id=f"ws-{uuid4().hex}",
            name=name.strip(),
            description=description,
            base_content_version=base.content_version,
            base_fingerprint=dataset_fingerprint(base),
            base_dataset=base,
            candidate_dataset=base,
            revision=1,
            created_at=now,
            modified_at=now,
        )
        return self.store.create(doc)

    def get_workspace(self, workspace_id: str) -> WorkspaceDocument:
        return self.store.get(workspace_id)

    def is_baseline_current(self, workspace_id: str) -> bool:
        workspace = self.get_workspace(workspace_id)
        canonical = normalized_dataset(self._canonical())
        return (
            canonical.content_version == workspace.base_content_version
            and dataset_fingerprint(canonical) == workspace.base_fingerprint
        )

    def project_graph(
        self,
        workspace_id: str,
        expected_revision: int,
        root_state_id: str,
        mode: str = "CANDIDATE",
        direction: str = "OUTGOING",
        expanded_state_ids: list[str] | None = None,
        max_depth: int = 2,
        node_limit: int = 50,
        transition_limit: int = 100,
        filters: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        workspace = self.get_workspace(workspace_id)
        if workspace.revision != expected_revision:
            raise RevisionConflict(expected_revision, workspace.revision)
        canonical = normalized_dataset(self._canonical())
        base_is_current = (
            canonical.content_version == workspace.base_content_version
            and dataset_fingerprint(canonical) == workspace.base_fingerprint
        )
        return self.graph_projection.project(
            workspace,
            mode=mode,
            direction=direction,
            root_state_id=root_state_id,
            expanded_state_ids=expanded_state_ids,
            max_depth=max_depth,
            node_limit=node_limit,
            transition_limit=transition_limit,
            filters=GraphFilters(**(filters or {})),
            base_is_current=base_is_current,
        )

    def list_workspaces(self, limit: int = 50, offset: int = 0) -> list[WorkspaceDocument]:
        if not 1 <= limit <= 100:
            raise AuthoringError("INVALID_PAGINATION", "limit must be between 1 and 100")
        return self.store.list(limit, offset)

    def update_workspace(
        self, workspace_id: str, expected_revision: int, name: str, description: str
    ) -> WorkspaceDocument:
        if not name.strip() or len(name) > 120 or len(description) > 4000:
            raise AuthoringError("INVALID_WORKSPACE", "Workspace name or description is invalid")

        def change(current: WorkspaceDocument) -> WorkspaceDocument:
            return current.model_copy(
                update={
                    "name": name.strip(),
                    "description": description,
                    "revision": current.revision + 1,
                    "modified_at": _now(),
                }
            )

        return self.store.update(workspace_id, expected_revision, change)

    def discard_workspace(self, workspace_id: str, expected_revision: int) -> None:
        self.store.discard(workspace_id, expected_revision)

    @staticmethod
    def _entity_class(entity_type: EntityType):
        from app.authoring.models import ENTITY_MODELS

        return ENTITY_MODELS[entity_type]

    def create_entity(
        self,
        workspace_id: str,
        expected_revision: int,
        entity_type: EntityType,
        record: dict[str, Any],
    ) -> WorkspaceDocument:
        try:
            entity = self._entity_class(entity_type).model_validate(record)
        except ValidationError as exc:
            raise AuthoringError(
                "INVALID_ENTITY",
                "Entity record is invalid",
                _validation_findings(exc, entity_type),
            ) from exc
        candidate = self.get_workspace(workspace_id)
        if candidate.revision != expected_revision:
            raise RevisionConflict(expected_revision, candidate.revision)
        existing = _find_any(candidate.candidate_dataset, str(entity.id))
        if existing is not None:
            raise AuthoringError("IDENTIFIER_CONFLICT", f"Identifier {entity.id} already exists")
        changed_dataset = _replace_group(
            candidate.candidate_dataset,
            entity_type,
            _records(candidate.candidate_dataset, entity_type) + [entity],
        )
        return self._save_candidate(workspace_id, expected_revision, changed_dataset)

    def update_entity(
        self,
        workspace_id: str,
        expected_revision: int,
        entity_type: EntityType,
        entity_id: str,
        record: dict[str, Any],
    ) -> WorkspaceDocument:
        if str(record.get("id", "")) != entity_id:
            raise AuthoringError("IDENTIFIER_IMMUTABLE", "Entity identifiers cannot be changed")
        try:
            entity = self._entity_class(entity_type).model_validate(record)
        except ValidationError as exc:
            raise AuthoringError(
                "INVALID_ENTITY",
                "Entity record is invalid",
                _validation_findings(exc, entity_type),
            ) from exc
        current = self.get_workspace(workspace_id)
        if current.revision != expected_revision:
            raise RevisionConflict(expected_revision, current.revision)
        records = _records(current.candidate_dataset, entity_type)
        if not any(str(item.id) == entity_id for item in records):
            raise AuthoringError(
                "ENTITY_NOT_FOUND", f"{entity_type.value} {entity_id} was not found"
            )
        changed = [entity if str(item.id) == entity_id else item for item in records]
        return self._save_candidate(
            workspace_id,
            expected_revision,
            _replace_group(current.candidate_dataset, entity_type, changed),
        )

    def set_lifecycle(
        self,
        workspace_id: str,
        expected_revision: int,
        entity_type: EntityType,
        entity_id: str,
        lifecycle: LifecycleStatus,
    ) -> WorkspaceDocument:
        current = self.get_workspace(workspace_id)
        if current.revision != expected_revision:
            raise RevisionConflict(expected_revision, current.revision)
        records = _records(current.candidate_dataset, entity_type)
        found = False
        changed = []
        for item in records:
            if str(item.id) == entity_id:
                found = True
                changed.append(item.model_copy(update={"lifecycle_status": lifecycle}))
            else:
                changed.append(item)
        if not found:
            raise AuthoringError(
                "ENTITY_NOT_FOUND", f"{entity_type.value} {entity_id} was not found"
            )
        return self._save_candidate(
            workspace_id,
            expected_revision,
            _replace_group(current.candidate_dataset, entity_type, changed),
        )

    def _save_candidate(
        self,
        workspace_id: str,
        expected_revision: int,
        candidate: KnowledgeDataset,
        applied_package: AppliedPackage | None = None,
        ensure_base_current: bool = False,
    ) -> WorkspaceDocument:
        candidate = normalized_dataset(candidate)
        findings = validate_dataset(candidate)
        errors = [item for item in findings if item.severity == FindingSeverity.ERROR]
        if errors:
            raise AuthoringError(
                "CANDIDATE_INVALID",
                "Change would make the candidate structurally invalid",
                errors,
            )

        def change(current: WorkspaceDocument) -> WorkspaceDocument:
            if ensure_base_current:
                canonical = normalized_dataset(self._canonical())
                if (
                    canonical.content_version != current.base_content_version
                    or dataset_fingerprint(canonical) != current.base_fingerprint
                ):
                    raise AuthoringError(
                        "STALE_CANONICAL_BASELINE",
                        "Canonical knowledge changed while the package was being applied",
                    )
            packages = list(current.applied_packages)
            if applied_package is not None:
                packages.append(applied_package)
            return current.model_copy(
                update={
                    "candidate_dataset": candidate,
                    "applied_packages": packages,
                    "revision": current.revision + 1,
                    "modified_at": _now(),
                }
            )

        return self.store.update(workspace_id, expected_revision, change)

    def validate_workspace(self, workspace_id: str) -> ValidationReport:
        workspace = self.get_workspace(workspace_id)
        findings = validate_dataset(workspace.candidate_dataset)
        return ValidationReport(
            valid=not any(item.severity == FindingSeverity.ERROR for item in findings),
            revision=workspace.revision,
            base_content_version=workspace.base_content_version,
            base_fingerprint=workspace.base_fingerprint,
            findings=findings,
        )

    def inspect_entity(
        self, workspace_id: str, entity_type: EntityType, entity_id: str
    ) -> dict[str, Any] | None:
        workspace = self.get_workspace(workspace_id)
        record = _record_map(workspace.candidate_dataset, entity_type).get(entity_id)
        return _dump(record) if record else None

    def search_entities(
        self,
        workspace_id: str,
        query: str,
        entity_type: EntityType | None,
        limit: int,
        offset: int,
        category: str | None = None,
        editorial_status: str | None = None,
        lifecycle_status: str | None = None,
    ) -> list[dict[str, Any]]:
        return self.search_entity_page(
            workspace_id,
            query,
            entity_type,
            limit,
            offset,
            category,
            editorial_status,
            lifecycle_status,
        )["items"]

    def search_entity_page(
        self,
        workspace_id: str,
        query: str,
        entity_type: EntityType | None,
        limit: int,
        offset: int,
        category: str | None = None,
        editorial_status: str | None = None,
        lifecycle_status: str | None = None,
    ) -> dict[str, Any]:
        if not 1 <= limit <= 100 or offset < 0:
            raise AuthoringError(
                "INVALID_PAGINATION", "limit must be 1..100 and offset non-negative"
            )
        workspace = self.get_workspace(workspace_id)
        kinds = [entity_type] if entity_type else list(EntityType)
        needle = query.casefold().strip()
        matches = []
        for kind in kinds:
            for record in _records(workspace.candidate_dataset, kind):
                payload = _dump(record)
                text = " ".join(
                    [
                        str(payload.get("id", "")),
                        str(payload.get("name", "")),
                        str(payload.get("description", "")),
                        *payload.get("aliases", []),
                    ]
                )
                if (
                    (not needle or needle in text.casefold())
                    and (category is None or str(payload.get("category", "")) == category)
                    and (
                        editorial_status is None
                        or str(payload.get("editorial_status", "")) == editorial_status
                    )
                    and (
                        lifecycle_status is None
                        or str(payload.get("lifecycle_status", "")) == lifecycle_status
                    )
                ):
                    matches.append(
                        {"entity_type": kind.value, "id": str(record.id), "record": payload}
                    )
        matches.sort(key=lambda item: (item["entity_type"], item["id"]))
        return {"total_count": len(matches), "items": matches[offset : offset + limit]}

    def preview_package(self, workspace_id: str, package: KnowledgePackage) -> PackagePreview:
        workspace = self.get_workspace(workspace_id)
        candidate, package_findings = self._package_candidate(workspace, package)
        current = self._canonical()
        base_is_current = (
            dataset_fingerprint(normalized_dataset(current)) == workspace.base_fingerprint
            and current.content_version == workspace.base_content_version
        )
        findings = list(package_findings)
        if not base_is_current:
            findings.append(
                _finding(
                    "STALE_CANONICAL_BASELINE",
                    FindingSeverity.ERROR,
                    "Dataset",
                    None,
                    "expected_base",
                    "Workspace base no longer matches canonical knowledge.",
                )
            )
        if candidate is not None:
            findings.extend(validate_dataset(candidate))
        findings = _dedupe_findings(findings)
        valid = (
            candidate is not None
            and base_is_current
            and not any(item.severity == FindingSeverity.ERROR for item in findings)
        )
        return PackagePreview(
            valid=valid,
            package_id=package.metadata.package_id,
            workspace_revision=workspace.revision,
            base_is_current=base_is_current,
            findings=findings,
            change_set=self._changeset_for(workspace, candidate) if valid and candidate else None,
        )

    def apply_package(
        self, workspace_id: str, expected_revision: int, package: KnowledgePackage
    ) -> tuple[WorkspaceDocument, PackagePreview]:
        workspace = self.get_workspace(workspace_id)
        if workspace.revision != expected_revision:
            raise RevisionConflict(expected_revision, workspace.revision)
        preview = self.preview_package(workspace_id, package)
        if not preview.valid:
            raise AuthoringError(
                "PACKAGE_REJECTED", "Package did not pass preview validation", preview.findings
            )
        candidate, findings = self._package_candidate(workspace, package)
        if candidate is None or findings:
            raise AuthoringError("PACKAGE_REJECTED", "Package could not be applied", findings)
        applied = AppliedPackage(
            package_id=package.metadata.package_id,
            package_name=package.metadata.name,
            author=package.metadata.author,
            package_fingerprint=(
                "sha256:"
                + hashlib.sha256(
                    canonical_json(package.model_dump(mode="json")).encode("utf-8")
                ).hexdigest()
            ),
            applied_at=_now(),
            authoring_notes=package.metadata.authoring_notes,
            provenance_notes=package.metadata.provenance_notes,
        )
        updated = self._save_candidate(
            workspace_id,
            expected_revision,
            candidate,
            applied,
            ensure_base_current=True,
        )
        return updated, preview.model_copy(update={"workspace_revision": updated.revision})

    def _package_candidate(
        self, workspace: WorkspaceDocument, package: KnowledgePackage
    ) -> tuple[KnowledgeDataset | None, list[ValidationFinding]]:
        findings: list[ValidationFinding] = []
        if (
            package.expected_base.content_version != workspace.base_content_version
            or package.expected_base.fingerprint != workspace.base_fingerprint
        ):
            findings.append(
                _finding(
                    "PACKAGE_BASE_MISMATCH",
                    FindingSeverity.ERROR,
                    "KnowledgePackage",
                    package.metadata.package_id,
                    "expected_base",
                    "Package expected base does not match this workspace.",
                )
            )
            return None, findings
        candidate = workspace.candidate_dataset
        payload = candidate.model_dump(mode="python")
        seen_package_keys: set[tuple[EntityType, str, str]] = set()
        for action, groups in (("addition", package.additions), ("update", package.updates)):
            for kind, group in ENTITY_GROUPS.items():
                for record in getattr(groups, group):
                    key = (kind, record.id, action)
                    if key in seen_package_keys:
                        findings.append(
                            _finding(
                                "DUPLICATE_PACKAGE_RECORD",
                                FindingSeverity.ERROR,
                                kind.value,
                                record.id,
                                action,
                                "Entity is repeated in package.",
                            )
                        )
                        continue
                    seen_package_keys.add(key)
                    other = _find_any(candidate, record.id)
                    existing = _record_map(candidate, kind).get(record.id)
                    if other is not None and existing is None:
                        findings.append(
                            _finding(
                                "CROSS_ENTITY_TYPE_IDENTIFIER_CONFLICT",
                                FindingSeverity.ERROR,
                                kind.value,
                                record.id,
                                "id",
                                "Identifier is already used by a different entity type.",
                            )
                        )
                    elif action == "addition" and existing is not None:
                        if _dump(existing) == _dump(record):
                            continue
                        findings.append(
                            _finding(
                                "ADDITION_CONFLICT",
                                FindingSeverity.ERROR,
                                kind.value,
                                record.id,
                                "additions",
                                "Addition conflicts with an existing record; "
                                "use an explicit update.",
                            )
                        )
                    elif action == "update" and existing is None:
                        findings.append(
                            _finding(
                                "UPDATE_TARGET_MISSING",
                                FindingSeverity.ERROR,
                                kind.value,
                                record.id,
                                "updates",
                                "Updates require an existing record.",
                            )
                        )
                    elif action == "update" and existing is not None:
                        rows = payload[group]
                        payload[group] = [
                            _dump(record) if item["id"] == record.id else item for item in rows
                        ]
                    elif action == "addition" and existing is None:
                        payload[group].append(_dump(record))

        lifecycle_keys: set[tuple[EntityType, str]] = set()
        for status, requests in (
            (LifecycleStatus.DEPRECATED, package.deprecations),
            (LifecycleStatus.ACTIVE, package.reactivations),
        ):
            for request in requests:
                lifecycle_key = (request.entity_type, request.id)
                if lifecycle_key in lifecycle_keys:
                    findings.append(
                        _finding(
                            "DUPLICATE_LIFECYCLE_ACTION",
                            FindingSeverity.ERROR,
                            request.entity_type.value,
                            request.id,
                            "lifecycle",
                            "Entity has more than one lifecycle action in package.",
                        )
                    )
                    continue
                lifecycle_keys.add(lifecycle_key)
                group = ENTITY_GROUPS[request.entity_type]
                found = False
                for item in payload[group]:
                    if item["id"] == request.id:
                        item["lifecycle_status"] = status.value
                        found = True
                        break
                if not found:
                    findings.append(
                        _finding(
                            "LIFECYCLE_TARGET_MISSING",
                            FindingSeverity.ERROR,
                            request.entity_type.value,
                            request.id,
                            "lifecycle",
                            "Lifecycle action target does not exist.",
                        )
                    )
        if any(item.severity == FindingSeverity.ERROR for item in findings):
            return None, findings
        try:
            return normalized_dataset(KnowledgeDataset.model_validate(payload)), findings
        except ValidationError as exc:
            return None, findings + _validation_findings(exc, EntityType.POSITION)

    def changeset(self, workspace_id: str) -> ChangeSet:
        return self._changeset_for(self.get_workspace(workspace_id))

    def _changeset_for(
        self, workspace: WorkspaceDocument, candidate: KnowledgeDataset | None = None
    ) -> ChangeSet:
        candidate = candidate or workspace.candidate_dataset
        additions: list[EntityChange] = []
        modifications: list[EntityChange] = []
        unchanged: list[EntityChange] = []
        deprecations: list[EntityChange] = []
        reactivations: list[EntityChange] = []
        relationships: list[RelationshipChange] = []
        affected: list[tuple[EntityType, str, str, str]] = []
        changed_ids: set[str] = set()
        for kind in EntityType:
            base_records = _record_map(workspace.base_dataset, kind)
            candidate_records = _record_map(candidate, kind)
            for entity_id in sorted(candidate_records):
                record = candidate_records[entity_id]
                current = _dump(record)
                baseline = _dump(base_records[entity_id]) if entity_id in base_records else None
                name = str(current.get("name", current.get("description", entity_id)))
                if baseline is None:
                    additions.append(
                        EntityChange(entity_type=kind, id=entity_id, name=name, after=current)
                    )
                    changed_ids.add(entity_id)
                    continue
                changed_fields = sorted(
                    field for field in current if current.get(field) != baseline.get(field)
                )
                if not changed_fields:
                    unchanged.append(EntityChange(entity_type=kind, id=entity_id, name=name))
                    continue
                if (
                    baseline.get("lifecycle_status") != "DEPRECATED"
                    and current.get("lifecycle_status") == "DEPRECATED"
                ):
                    deprecations.append(
                        EntityChange(
                            entity_type=kind,
                            id=entity_id,
                            name=name,
                            changed_fields=changed_fields,
                            before=baseline,
                            after=current,
                        )
                    )
                elif (
                    baseline.get("lifecycle_status") == "DEPRECATED"
                    and current.get("lifecycle_status") == "ACTIVE"
                ):
                    reactivations.append(
                        EntityChange(
                            entity_type=kind,
                            id=entity_id,
                            name=name,
                            changed_fields=changed_fields,
                            before=baseline,
                            after=current,
                        )
                    )
                else:
                    modifications.append(
                        EntityChange(
                            entity_type=kind,
                            id=entity_id,
                            name=name,
                            changed_fields=changed_fields,
                            before=baseline,
                            after=current,
                        )
                    )
                changed_ids.add(entity_id)
                for field in RELATIONSHIP_FIELDS.get(kind, ()):
                    before = _as_ids(baseline.get(field))
                    after = _as_ids(current.get(field))
                    if before != after:
                        added = sorted(after - before)
                        removed = sorted(before - after)
                        relationships.append(
                            RelationshipChange(
                                entity_type=kind,
                                entity_id=entity_id,
                                field=field,
                                added=added,
                                removed=removed,
                                added_labels=[_display_name(candidate, item) for item in added],
                                removed_labels=[
                                    _display_name(workspace.base_dataset, item) for item in removed
                                ],
                            )
                        )
        for kind in EntityType:
            for record in _records(candidate, kind):
                payload = _dump(record)
                for field in RELATIONSHIP_FIELDS.get(kind, ()):
                    for target_id in _as_ids(payload.get(field)) & changed_ids:
                        affected.append((kind, str(record.id), field, target_id))
        return ChangeSet(
            base_content_version=workspace.base_content_version,
            base_fingerprint=workspace.base_fingerprint,
            candidate_fingerprint=dataset_fingerprint(candidate),
            workspace_revision=workspace.revision,
            additions=sorted(additions, key=_change_sort),
            modifications=sorted(modifications, key=_change_sort),
            unchanged=sorted(unchanged, key=_change_sort),
            deprecations=sorted(deprecations, key=_change_sort),
            reactivations=sorted(reactivations, key=_change_sort),
            relationship_changes=sorted(
                relationships, key=lambda x: (x.entity_type.value, x.entity_id, x.field)
            ),
            affected_dependencies=[
                AffectedDependency(
                    entity_type=kind,
                    entity_id=entity_id,
                    field=field,
                    target_id=target_id,
                    entity_name=str(payload.get("name", record.id)),
                )
                for kind, entity_id, field, target_id in sorted(
                    set(affected), key=lambda x: (x[0].value, x[1], x[2], x[3])
                )
            ],
        )

    def inspect_dependencies(
        self, workspace_id: str, entity_type: EntityType, entity_id: str
    ) -> DependencyInspection:
        workspace = self.get_workspace(workspace_id)
        dependents: list[AffectedDependency] = []
        for kind in EntityType:
            for record in _records(workspace.candidate_dataset, kind):
                payload = _dump(record)
                for field in RELATIONSHIP_FIELDS.get(kind, ()):
                    if entity_id in _as_ids(payload.get(field)):
                        dependents.append(
                            AffectedDependency(
                                entity_type=kind,
                                entity_id=record.id,
                                field=field,
                                target_id=entity_id,
                                entity_name=str(payload.get("name", record.id)),
                            )
                        )
        return DependencyInspection(
            entity_type=entity_type,
            entity_id=entity_id,
            dependents=sorted(
                dependents, key=lambda x: (x.entity_type.value, x.entity_id, x.field)
            ),
        )

    def export_candidate(self, workspace_id: str) -> str:
        workspace = self.get_workspace(workspace_id)
        report = self.validate_workspace(workspace_id)
        if not report.valid:
            raise AuthoringError(
                "CANDIDATE_INVALID",
                "Cannot export a structurally invalid candidate",
                report.findings,
            )
        return dataset_export_json(workspace.candidate_dataset)


def _replace_group(
    dataset: KnowledgeDataset, kind: EntityType, records: list[BaseModel]
) -> KnowledgeDataset:
    return dataset.model_copy(update={ENTITY_GROUPS[kind]: records})


def _find_any(dataset: KnowledgeDataset, entity_id: str) -> tuple[EntityType, Any] | None:
    for kind in EntityType:
        record = _record_map(dataset, kind).get(entity_id)
        if record is not None:
            return kind, record
    return None


def _display_name(dataset: KnowledgeDataset, entity_id: str) -> str:
    found = _find_any(dataset, entity_id)
    if found is None:
        return entity_id
    record = found[1]
    return str(getattr(record, "name", entity_id))


def _as_ids(value: Any) -> set[str]:
    if value is None:
        return set()
    if isinstance(value, list):
        return {str(item) for item in value if item is not None}
    return {str(value)}


def _change_sort(item: EntityChange) -> tuple[str, str]:
    return item.entity_type.value, item.id


def _finding(
    code: str,
    severity: FindingSeverity,
    entity_type: str,
    entity_id: str | None,
    field_path: str,
    message: str,
) -> ValidationFinding:
    return ValidationFinding(
        code=code,
        severity=severity,
        entity_type=entity_type,
        entity_id=entity_id,
        field_path=field_path,
        message=message,
    )


def _validation_findings(
    error: ValidationError, entity_type: EntityType
) -> list[ValidationFinding]:
    findings = []
    for item in error.errors(include_url=False, include_input=False):
        findings.append(
            ValidationFinding(
                code="INVALID_FIELD_VALUE",
                severity=FindingSeverity.ERROR,
                entity_type=entity_type.value,
                entity_id=(
                    str(item.get("input", {}).get("id"))
                    if isinstance(item.get("input"), dict)
                    else None
                ),
                field_path=".".join(map(str, item.get("loc", ()))) or "$",
                message=str(item.get("msg", "Invalid field value")),
            )
        )
    return findings


def _dedupe_findings(findings: list[ValidationFinding]) -> list[ValidationFinding]:
    unique = {
        (item.code, item.entity_type, item.entity_id, item.field_path, item.message): item
        for item in findings
    }
    return sorted(
        unique.values(),
        key=lambda item: (
            item.severity.value,
            item.entity_type,
            item.entity_id or "",
            item.field_path,
            item.code,
        ),
    )
