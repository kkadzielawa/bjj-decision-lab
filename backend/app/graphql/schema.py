from __future__ import annotations

import logging
import asyncio
from concurrent.futures import ThreadPoolExecutor
from enum import Enum
from typing import Any, cast

import strawberry
from fastapi import Request
from graphql import GraphQLError
from strawberry.scalars import JSON
from strawberry.extensions import MaxAliasesLimiter, MaxTokensLimiter, QueryDepthLimiter
from strawberry.fastapi import GraphQLRouter
from strawberry.dataloader import DataLoader

from app.authoring.models import EntityType, KnowledgePackage
from app.authoring.security import AuthoringAccessError, authorize_request
from app.authoring.service import AuthoringError
from app.authoring.store import InvalidWorkspaceId, RevisionConflict, WorkspaceNotFound


logger = logging.getLogger(__name__)
_AUTHORING_EXECUTOR = ThreadPoolExecutor(max_workers=4, thread_name_prefix="authoring")


@strawberry.enum
class AuthoringEntityKind(Enum):
    POSITION = "POSITION"
    STATE = "STATE"
    REACTION = "REACTION"
    TECHNIQUE = "TECHNIQUE"
    TRANSITION = "TRANSITION"
    PREREQUISITE = "PREREQUISITE"
    CONCEPT = "CONCEPT"
    MEDIA = "MEDIA"
    SOURCE = "SOURCE"


@strawberry.type
class AuthoringWorkspace:
    id: strawberry.ID
    name: str
    description: str
    base_content_version: str
    base_fingerprint: str
    revision: int
    created_at: str
    modified_at: str
    candidate_dataset: JSON | None
    applied_packages: JSON

    @strawberry.field
    async def base_is_current(self, info: strawberry.Info) -> bool:
        return await _authoring_call(info, "is_baseline_current", str(self.id))


@strawberry.type
class AuthoringEntity:
    entity_type: AuthoringEntityKind
    id: strawberry.ID
    record: JSON


@strawberry.type
class AuthoringEntityPage:
    items: list[AuthoringEntity]
    total_count: int


@strawberry.type
class AuthoringFinding:
    code: str
    severity: str
    entity_type: str
    entity_id: strawberry.ID | None
    field_path: str
    message: str


@strawberry.type
class AuthoringValidation:
    valid: bool
    revision: int
    base_content_version: str
    base_fingerprint: str
    findings: list[AuthoringFinding]


@strawberry.enum
class WorkspaceGraphMode(Enum):
    BASELINE = "BASELINE"
    CANDIDATE = "CANDIDATE"
    COMPARISON = "COMPARISON"


@strawberry.enum
class WorkspaceGraphDirection(Enum):
    OUTGOING = "OUTGOING"
    INCOMING = "INCOMING"
    BOTH = "BOTH"


@strawberry.input
class WorkspaceGraphFilters:
    position_id: strawberry.ID | None = None
    perspective: str | None = None
    technique_category: str | None = None
    editorial_status: str | None = None
    lifecycle_status: str | None = None
    change_category: str | None = None
    practitioner_initiated: bool | None = None
    scramble_intensity: int | None = None
    inversion_required: str | None = None
    technical_difficulty: int | None = None


@strawberry.type
class WorkspaceGraphState:
    instance_id: str
    id: strawberry.ID
    name: str
    description: str
    position_id: strawberry.ID
    position_name: str
    perspective: str
    category: str
    control_objective: str
    recognition_cues: list[str]
    terminal: bool
    editorial_status: str
    lifecycle_status: str
    available: bool
    change_category: str
    baseline_record: JSON | None
    candidate_record: JSON | None
    findings: list[AuthoringFinding]
    supports_expansion_ids: list[str]


@strawberry.type
class WorkspaceGraphTransition:
    instance_id: str
    id: strawberry.ID
    source_state_id: strawberry.ID
    source_state_name: str
    destination_state_id: strawberry.ID
    destination_state_name: str
    reaction_id: strawberry.ID | None
    reaction_name: str | None
    technique_id: strawberry.ID
    technique_name: str
    technique_category: str | None
    prerequisite_ids: list[str]
    concept_ids: list[str]
    media_ids: list[str]
    source_ids: list[str]
    description: str
    recognition_cues: list[str]
    execution_notes: str
    expected_outcome: str
    failure_considerations: str
    scramble_intensity: int | None
    energy_demand: int | None
    technical_difficulty: int | None
    flexibility_demand: int | None
    inversion_required: bool | None
    spinal_loading: str | None
    positional_commitment: str | None
    editorial_status: str
    lifecycle_status: str
    available: bool
    historical: bool
    change_category: str
    previous_source_state_id: strawberry.ID | None
    previous_destination_state_id: strawberry.ID | None
    baseline_record: JSON | None
    candidate_record: JSON | None
    findings: list[AuthoringFinding]
    supports_expansion_ids: list[str]


@strawberry.type
class WorkspaceGraphProjection:
    workspace_id: strawberry.ID
    workspace_revision: int
    mode: str
    direction: str
    root_state_id: strawberry.ID
    base_content_version: str
    base_fingerprint: str
    base_is_current: bool
    max_depth: int
    node_limit: int
    transition_limit: int
    truncated: bool
    truncation_reason: str | None
    states: list[WorkspaceGraphState]
    transitions: list[WorkspaceGraphTransition]


@strawberry.type
class AuthoringPackagePreview:
    valid: bool
    package_id: str | None
    workspace_revision: int
    base_is_current: bool
    findings: list[AuthoringFinding]
    change_set: JSON | None


@strawberry.type
class AuthoringPackageApplyResult:
    workspace: AuthoringWorkspace
    preview: AuthoringPackagePreview


@strawberry.input
class AuthoringEntityInput:
    entity_type: AuthoringEntityKind
    record: JSON


def _workspace(value: Any, include_candidate: bool = True) -> AuthoringWorkspace:
    return AuthoringWorkspace(
        id=value.id,
        name=value.name,
        description=value.description,
        base_content_version=value.base_content_version,
        base_fingerprint=value.base_fingerprint,
        revision=value.revision,
        created_at=value.created_at.isoformat(),
        modified_at=value.modified_at.isoformat(),
        candidate_dataset=(
            value.candidate_dataset.model_dump(mode="json") if include_candidate else None
        ),
        applied_packages=cast(
            JSON, [item.model_dump(mode="json") for item in value.applied_packages]
        ),
    )


def _finding(item: Any) -> AuthoringFinding:
    return AuthoringFinding(
        code=item.code,
        severity=item.severity.value,
        entity_type=item.entity_type,
        entity_id=item.entity_id,
        field_path=item.field_path,
        message=item.message,
    )


def _validation(value: Any) -> AuthoringValidation:
    return AuthoringValidation(
        valid=value.valid,
        revision=value.revision,
        base_content_version=value.base_content_version,
        base_fingerprint=value.base_fingerprint,
        findings=[_finding(item) for item in value.findings],
    )


def _preview(value: Any) -> AuthoringPackagePreview:
    return AuthoringPackagePreview(
        valid=value.valid,
        package_id=value.package_id,
        workspace_revision=value.workspace_revision,
        base_is_current=value.base_is_current,
        findings=[_finding(item) for item in value.findings],
        change_set=(value.change_set.model_dump(mode="json") if value.change_set else None),
    )


async def _authoring_call(info: strawberry.Info, callback: str, *args: Any) -> Any:
    request: Request = info.context["request"]
    app = request.app
    try:
        authorize_request(request, app.state.settings)
        service = app.state.authoring_service
    except (AuthoringAccessError, AttributeError) as exc:
        code = exc.code if isinstance(exc, AuthoringAccessError) else "AUTHORING_UNAVAILABLE"
        message = (
            str(exc)
            if isinstance(exc, AuthoringAccessError)
            else "Authoring service is unavailable"
        )
        raise GraphQLError(message, extensions={"code": code}) from exc
    try:
        loop = asyncio.get_running_loop()
        future = _AUTHORING_EXECUTOR.submit(getattr(service, callback), *args)
        deadline = loop.time() + app.state.settings.authoring_timeout_seconds
        while not future.done():
            remaining = deadline - loop.time()
            if remaining <= 0:
                raise asyncio.TimeoutError
            await asyncio.sleep(min(0.01, remaining))
        return future.result()
    except asyncio.TimeoutError as exc:
        raise GraphQLError("Authoring operation timed out", extensions={"code": "TIMEOUT"}) from exc
    except (
        AuthoringError,
        RevisionConflict,
        WorkspaceNotFound,
        InvalidWorkspaceId,
        ValueError,
    ) as exc:
        code = getattr(
            exc,
            "code",
            "REVISION_CONFLICT" if isinstance(exc, RevisionConflict) else "INVALID_REQUEST",
        )
        raise GraphQLError(str(exc), extensions={"code": code}) from exc


@strawberry.type
class Position:
    id: strawberry.ID
    name: str
    description: str
    category: str
    aliases: list[str]
    editorial_status: str
    lifecycle_status: str
    content_status: str = strawberry.field(deprecation_reason="Use editorialStatus.")


@strawberry.type
class Reaction:
    id: strawberry.ID
    name: str
    description: str
    category: str
    visual_cues: list[str]
    tactile_cues: list[str]
    editorial_status: str
    lifecycle_status: str
    content_status: str = strawberry.field(deprecation_reason="Use editorialStatus.")


@strawberry.type
class Technique:
    id: strawberry.ID
    name: str
    description: str
    category: str
    aliases: list[str]
    applicability: list[str]
    execution_cues: list[str]
    editorial_status: str
    lifecycle_status: str
    content_status: str = strawberry.field(deprecation_reason="Use editorialStatus.")

    @strawberry.field
    async def contexts(self, info: strawberry.Info) -> list[Transition]:
        rows = await info.context["repository"].technique_contexts(str(self.id))
        return [transition_from(row) for row in rows]


@strawberry.type
class Prerequisite:
    id: strawberry.ID
    name: str
    description: str
    category: str
    editorial_status: str
    lifecycle_status: str
    content_status: str = strawberry.field(deprecation_reason="Use editorialStatus.")


@strawberry.type
class Media:
    id: strawberry.ID
    title: str
    media_type: str
    path_or_url: str
    alt_text: str
    verification_status: str
    editorial_status: str
    lifecycle_status: str
    content_status: str = strawberry.field(deprecation_reason="Use editorialStatus.")


@strawberry.type
class Source:
    id: strawberry.ID
    title: str
    author_or_instructor: str | None
    url: str | None
    source_type: str
    review_notes: str
    editorial_status: str
    lifecycle_status: str
    content_status: str = strawberry.field(deprecation_reason="Use editorialStatus.")


@strawberry.type
class Transition:
    id: strawberry.ID
    description: str
    execution_notes: str
    expected_outcome: str
    failure_considerations: str
    recognition_cues: list[str]
    scramble_intensity: int | None
    energy_demand: int | None
    technical_difficulty: int | None
    inversion_required: bool | None
    source: "State"
    destination: "State"
    technique: Technique
    reaction: Reaction | None
    prerequisites: list[Prerequisite]
    editorial_status: str
    lifecycle_status: str
    content_status: str = strawberry.field(deprecation_reason="Use editorialStatus.")


@strawberry.type
class State:
    id: strawberry.ID
    name: str
    description: str
    perspective: str
    category: str
    control_objective: str
    recognition_cues: list[str]
    terminal: bool
    editorial_status: str
    lifecycle_status: str
    position: Position | None
    content_status: str = strawberry.field(deprecation_reason="Use editorialStatus.")

    @strawberry.field
    async def transitions(
        self, info: strawberry.Info, reaction_id: strawberry.ID | None = None
    ) -> list[Transition]:
        loader: DataLoader[str, list[Transition]] = info.context["transition_loader"]
        rows = await loader.load(str(self.id))
        if reaction_id is None:
            return rows
        return [item for item in rows if item.reaction and item.reaction.id == reaction_id]


@strawberry.type
class Path:
    states: list[State]
    transitions: list[Transition]


@strawberry.type
class PathResult:
    paths: list[Path]
    truncated: bool


@strawberry.type
class NeighborhoodTransition:
    transition: Transition


@strawberry.type
class GraphNeighborhood:
    states: list[State]
    transitions: list[NeighborhoodTransition]
    truncated: bool


@strawberry.type
class SearchHit:
    id: strawberry.ID
    name: str
    kind: str
    description: str


def position_from(row: dict[str, Any] | None) -> Position | None:
    if not row:
        return None
    return Position(
        id=row["id"],
        name=row["name"],
        description=row.get("description", ""),
        category=row.get("category", ""),
        aliases=row.get("aliases", []),
        **status_fields(row),
    )


def status_fields(row: dict[str, Any]) -> dict[str, str]:
    editorial_status = row.get("editorial_status", row.get("content_status", "DRAFT"))
    return {
        "content_status": editorial_status,
        "editorial_status": editorial_status,
        "lifecycle_status": row.get("lifecycle_status", "ACTIVE"),
    }


def state_from(row: dict[str, Any] | None) -> State | None:
    if not row:
        return None
    return State(
        id=row["id"],
        name=row["name"],
        description=row.get("description", ""),
        perspective=row.get("perspective", "NEUTRAL"),
        category=row.get("category", ""),
        control_objective=row.get("control_objective", ""),
        recognition_cues=row.get("recognition_cues", []),
        terminal=row.get("terminal", False),
        **status_fields(row),
        position=position_from(row.get("position")),
    )


def reaction_from(row: dict[str, Any] | None) -> Reaction | None:
    if not row:
        return None
    return Reaction(
        id=row["id"],
        name=row["name"],
        description=row.get("description", ""),
        category=row.get("category", ""),
        visual_cues=row.get("visual_cues", []),
        tactile_cues=row.get("tactile_cues", []),
        **status_fields(row),
    )


def technique_from(row: dict[str, Any] | None) -> Technique | None:
    if not row:
        return None
    return Technique(
        id=row["id"],
        name=row["name"],
        description=row.get("description", ""),
        category=row.get("category", ""),
        aliases=row.get("aliases", []),
        applicability=row.get("applicability", []),
        execution_cues=row.get("execution_cues", []),
        **status_fields(row),
    )


def transition_from(row: dict[str, Any]) -> Transition:
    source = state_from(row.get("source"))
    destination = state_from(row.get("destination"))
    technique = technique_from(row.get("technique"))
    if source is None or destination is None or technique is None:
        raise ValueError("transition is missing its required source, destination, or technique")
    return Transition(
        id=row["id"],
        description=row.get("description", ""),
        execution_notes=row.get("execution_notes", ""),
        expected_outcome=row.get("expected_outcome", ""),
        failure_considerations=row.get("failure_considerations", ""),
        recognition_cues=row.get("recognition_cues", []),
        scramble_intensity=row.get("scramble_intensity"),
        energy_demand=row.get("energy_demand"),
        technical_difficulty=row.get("technical_difficulty"),
        inversion_required=row.get("inversion_required"),
        source=source,
        destination=destination,
        technique=technique,
        reaction=reaction_from(row.get("reaction")),
        prerequisites=[
            Prerequisite(
                id=p["id"],
                name=p["name"],
                description=p.get("description", ""),
                category=p.get("category", ""),
                **status_fields(p),
            )
            for p in row.get("prerequisites", [])
            if p
        ],
        **status_fields(row),
    )


@strawberry.type
class Query:
    @strawberry.field
    def authoring_enabled(self, info: strawberry.Info) -> bool:
        request: Request = info.context["request"]
        return bool(request.app.state.settings.authoring_enabled)

    @strawberry.field
    async def authoring_workspaces(
        self, info: strawberry.Info, limit: int = 50, offset: int = 0
    ) -> list[AuthoringWorkspace]:
        rows = await _authoring_call(info, "list_workspaces", limit, offset)
        return [_workspace(item, include_candidate=False) for item in rows]

    @strawberry.field
    async def authoring_workspace(
        self, info: strawberry.Info, workspace_id: strawberry.ID
    ) -> AuthoringWorkspace:
        return _workspace(await _authoring_call(info, "get_workspace", str(workspace_id)))

    @strawberry.field
    async def authoring_entity(
        self,
        info: strawberry.Info,
        workspace_id: strawberry.ID,
        entity_type: AuthoringEntityKind,
        entity_id: strawberry.ID,
    ) -> AuthoringEntity | None:
        record = await _authoring_call(
            info,
            "inspect_entity",
            str(workspace_id),
            EntityType(entity_type.value),
            str(entity_id),
        )
        if not record:
            return None
        return AuthoringEntity(entity_type=entity_type, id=strawberry.ID(entity_id), record=record)

    @strawberry.field
    async def search_authoring_entities(
        self,
        info: strawberry.Info,
        workspace_id: strawberry.ID,
        query: str = "",
        entity_type: AuthoringEntityKind | None = None,
        limit: int = 50,
        offset: int = 0,
    ) -> list[AuthoringEntity]:
        rows = await _authoring_call(
            info,
            "search_entities",
            str(workspace_id),
            query,
            EntityType(entity_type.value) if entity_type else None,
            limit,
            offset,
        )
        return [
            AuthoringEntity(
                entity_type=AuthoringEntityKind(item["entity_type"]),
                id=strawberry.ID(item["id"]),
                record=item["record"],
            )
            for item in rows
        ]

    @strawberry.field
    async def authoring_entity_page(
        self,
        info: strawberry.Info,
        workspace_id: strawberry.ID,
        query: str = "",
        entity_type: AuthoringEntityKind | None = None,
        category: str | None = None,
        editorial_status: str | None = None,
        lifecycle_status: str | None = None,
        limit: int = 50,
        offset: int = 0,
    ) -> AuthoringEntityPage:
        page = await _authoring_call(
            info,
            "search_entity_page",
            str(workspace_id),
            query,
            EntityType(entity_type.value) if entity_type else None,
            limit,
            offset,
            category,
            editorial_status,
            lifecycle_status,
        )
        return AuthoringEntityPage(
            total_count=page["total_count"],
            items=[
                AuthoringEntity(
                    entity_type=AuthoringEntityKind[item["entity_type"]],
                    id=strawberry.ID(item["id"]),
                    record=item["record"],
                )
                for item in page["items"]
            ],
        )

    @strawberry.field
    async def validate_authoring_workspace(
        self, info: strawberry.Info, workspace_id: strawberry.ID
    ) -> AuthoringValidation:
        return _validation(await _authoring_call(info, "validate_workspace", str(workspace_id)))

    @strawberry.field
    async def workspace_graph_neighborhood(
        self,
        info: strawberry.Info,
        workspace_id: strawberry.ID,
        expected_revision: int,
        root_state_id: strawberry.ID,
        mode: WorkspaceGraphMode = WorkspaceGraphMode.CANDIDATE,
        direction: WorkspaceGraphDirection = WorkspaceGraphDirection.OUTGOING,
        expanded_state_ids: list[strawberry.ID] | None = None,
        max_depth: int = 2,
        node_limit: int = 50,
        transition_limit: int = 100,
        filters: WorkspaceGraphFilters | None = None,
    ) -> WorkspaceGraphProjection:
        filter_values = {
            "position_id": str(filters.position_id) if filters and filters.position_id else None,
            "perspective": filters.perspective if filters else None,
            "technique_category": filters.technique_category if filters else None,
            "editorial_status": filters.editorial_status if filters else None,
            "lifecycle_status": filters.lifecycle_status if filters else None,
            "change_category": filters.change_category if filters else None,
            "practitioner_initiated": filters.practitioner_initiated if filters else None,
            "scramble_intensity": filters.scramble_intensity if filters else None,
            "inversion_required": filters.inversion_required if filters else None,
            "technical_difficulty": filters.technical_difficulty if filters else None,
        }
        value = await _authoring_call(
            info,
            "project_graph",
            str(workspace_id),
            expected_revision,
            str(root_state_id),
            mode.value,
            direction.value,
            [str(item) for item in (expanded_state_ids or [])],
            max_depth,
            node_limit,
            transition_limit,
            filter_values,
        )

        def graph_findings(items: list[dict[str, Any]]) -> list[AuthoringFinding]:
            return [
                AuthoringFinding(
                    code=item["code"],
                    severity=item["severity"],
                    entity_type=item["entity_type"],
                    entity_id=strawberry.ID(item["entity_id"]) if item.get("entity_id") else None,
                    field_path=item["field_path"],
                    message=item["message"],
                )
                for item in items
            ]

        states = [
            WorkspaceGraphState(
                instance_id=item["instance_id"],
                id=strawberry.ID(item["id"]),
                name=item["name"],
                description=item["description"],
                position_id=strawberry.ID(item["position_id"]),
                position_name=item["position_name"],
                perspective=item["perspective"],
                category=item["category"],
                control_objective=item["control_objective"],
                recognition_cues=item["recognition_cues"],
                terminal=item["terminal"],
                editorial_status=item["editorial_status"],
                lifecycle_status=item["lifecycle_status"],
                available=item["available"],
                change_category=item["change_category"],
                baseline_record=item["baseline_record"],
                candidate_record=item["candidate_record"],
                findings=graph_findings(item["findings"]),
                supports_expansion_ids=item["supports_expansion_ids"],
            )
            for item in value["states"]
        ]
        transitions = [
            WorkspaceGraphTransition(
                **{
                    **item,
                    "id": strawberry.ID(item["id"]),
                    "source_state_id": strawberry.ID(item["source_state_id"]),
                    "destination_state_id": strawberry.ID(item["destination_state_id"]),
                    "reaction_id": strawberry.ID(item["reaction_id"])
                    if item["reaction_id"]
                    else None,
                    "technique_id": strawberry.ID(item["technique_id"]),
                    "previous_source_state_id": (
                        strawberry.ID(item["previous_source_state_id"])
                        if item["previous_source_state_id"]
                        else None
                    ),
                    "previous_destination_state_id": (
                        strawberry.ID(item["previous_destination_state_id"])
                        if item["previous_destination_state_id"]
                        else None
                    ),
                    "findings": graph_findings(item["findings"]),
                }
            )
            for item in value["transitions"]
        ]
        return WorkspaceGraphProjection(
            workspace_id=strawberry.ID(value["workspace_id"]),
            workspace_revision=value["workspace_revision"],
            mode=value["mode"],
            direction=value["direction"],
            root_state_id=strawberry.ID(value["root_state_id"]),
            base_content_version=value["base_content_version"],
            base_fingerprint=value["base_fingerprint"],
            base_is_current=value["base_is_current"],
            max_depth=value["max_depth"],
            node_limit=value["node_limit"],
            transition_limit=value["transition_limit"],
            truncated=value["truncated"],
            truncation_reason=value["truncation_reason"],
            states=states,
            transitions=transitions,
        )

    @strawberry.field
    async def authoring_change_set(
        self, info: strawberry.Info, workspace_id: strawberry.ID
    ) -> JSON:
        value = await _authoring_call(info, "changeset", str(workspace_id))
        return value.model_dump(mode="json")

    @strawberry.field
    async def inspect_authoring_dependencies(
        self,
        info: strawberry.Info,
        workspace_id: strawberry.ID,
        entity_type: AuthoringEntityKind,
        entity_id: strawberry.ID,
    ) -> JSON:
        value = await _authoring_call(
            info,
            "inspect_dependencies",
            str(workspace_id),
            EntityType(entity_type.value),
            str(entity_id),
        )
        return value.model_dump(mode="json")

    @strawberry.field
    async def export_authoring_candidate(
        self, info: strawberry.Info, workspace_id: strawberry.ID
    ) -> str:
        return await _authoring_call(info, "export_candidate", str(workspace_id))

    @strawberry.field
    async def positions(self, info: strawberry.Info) -> list[Position]:
        rows = await info.context["repository"].positions()
        positions = [position_from(r["item"]) for r in rows]
        return [position for position in positions if position is not None]

    @strawberry.field
    async def position(self, info: strawberry.Info, id: strawberry.ID) -> Position | None:
        return position_from(await info.context["repository"].position(str(id)))

    @strawberry.field
    async def states(
        self, info: strawberry.Info, position_id: strawberry.ID | None = None
    ) -> list[State]:
        states = [
            state_from({**r["item"], "position": r["position"]})
            for r in await info.context["repository"].states(
                str(position_id) if position_id else None
            )
        ]
        return [state for state in states if state is not None]

    @strawberry.field
    async def state(self, info: strawberry.Info, id: strawberry.ID) -> State | None:
        return state_from(await info.context["repository"].state(str(id)))

    @strawberry.field
    async def reactions(self, info: strawberry.Info) -> list[Reaction]:
        rows = await info.context["repository"].reactions()
        reactions = [reaction_from(r["item"]) for r in rows]
        return [reaction for reaction in reactions if reaction is not None]

    @strawberry.field
    async def reaction(self, info: strawberry.Info, id: strawberry.ID) -> Reaction | None:
        return reaction_from(await info.context["repository"].reaction(str(id)))

    @strawberry.field
    async def techniques(self, info: strawberry.Info, search: str | None = None) -> list[Technique]:
        return [
            technique
            for r in await info.context["repository"].techniques(search)
            if (technique := technique_from(r["item"])) is not None
        ]

    @strawberry.field
    async def technique(self, info: strawberry.Info, id: strawberry.ID) -> Technique | None:
        return technique_from(await info.context["repository"].technique(str(id)))

    @strawberry.field
    async def search_knowledge(self, info: strawberry.Info, query: str) -> list[SearchHit]:
        if not query.strip():
            return []
        rows = await info.context["repository"].search(query.strip())
        return [
            SearchHit(
                id=row["id"],
                name=row["name"],
                kind=row["kind"],
                description=row.get("description", ""),
            )
            for row in rows
        ]

    @strawberry.field
    async def transition(self, info: strawberry.Info, id: strawberry.ID) -> Transition | None:
        row = await info.context["repository"].transition(str(id))
        return transition_from(row) if row else None

    @strawberry.field
    async def media(self, info: strawberry.Info, id: strawberry.ID) -> Media | None:
        row = await info.context["repository"].entity("Media", str(id))
        return (
            Media(
                id=row["id"],
                title=row["name"],
                media_type=row["media_type"],
                path_or_url=row["path_or_url"],
                alt_text=row["alt_text"],
                verification_status=row.get("verification_status", "UNVERIFIED"),
                **status_fields(row),
            )
            if row
            else None
        )

    @strawberry.field
    async def source(self, info: strawberry.Info, id: strawberry.ID) -> Source | None:
        row = await info.context["repository"].entity("Source", str(id))
        return (
            Source(
                id=row["id"],
                title=row["name"],
                author_or_instructor=row.get("author_or_instructor"),
                url=row.get("url"),
                source_type=row["source_type"],
                review_notes=row.get("review_notes", ""),
                **status_fields(row),
            )
            if row
            else None
        )

    @strawberry.field
    async def outgoing_transitions(
        self,
        info: strawberry.Info,
        state_id: strawberry.ID,
        reaction_id: strawberry.ID | None = None,
    ) -> list[Transition]:
        rows = await info.context["repository"].transitions(
            str(state_id), reaction_id=str(reaction_id) if reaction_id else None
        )
        return [transition_from(row) for row in rows]

    @strawberry.field
    async def incoming_transitions(
        self, info: strawberry.Info, state_id: strawberry.ID
    ) -> list[Transition]:
        return [
            transition_from(row)
            for row in await info.context["repository"].transitions(str(state_id), incoming=True)
        ]

    @strawberry.field
    async def graph_neighborhood(
        self,
        info: strawberry.Info,
        state_id: strawberry.ID,
        depth: int = 1,
        category: str | None = None,
        direction: str = "OUTGOING",
    ) -> GraphNeighborhood:
        if not 1 <= depth <= 4:
            raise ValueError("depth must be between 1 and 4")
        if direction not in {"OUTGOING", "INCOMING", "BOTH"}:
            raise ValueError("direction must be OUTGOING, INCOMING, or BOTH")
        row = await info.context["repository"].neighborhood(
            str(state_id), depth, category, direction
        )
        states = [state_from(s) for s in row["states"]]
        out = [
            NeighborhoodTransition(transition=transition_from(record))
            for record in row["transitions"]
        ]
        return GraphNeighborhood(
            states=[s for s in states if s is not None],
            transitions=out,
            truncated=row["truncated"],
        )

    @strawberry.field
    async def find_paths(
        self,
        info: strawberry.Info,
        from_state_id: strawberry.ID,
        to_state_id: strawberry.ID,
        max_depth: int = 4,
        max_results: int = 10,
        avoid_inversion: bool = False,
    ) -> PathResult:
        if not 1 <= max_depth <= 8:
            raise ValueError("maxDepth must be between 1 and 8")
        if not 1 <= max_results <= 50:
            raise ValueError("maxResults must be between 1 and 50")
        result = await info.context["repository"].paths(
            str(from_state_id), str(to_state_id), max_depth, max_results, avoid_inversion
        )
        paths = []
        for row in result["paths"]:
            state_rows = [state_from(state) for state in row["states"]]
            transitions = [transition_from(item) for item in row["transitions"]]
            if len(state_rows) != len(transitions) + 1 or any(
                state is None for state in state_rows
            ):
                logger.error("Repository returned a path with invalid state/transition cardinality")
                raise ValueError("path result failed graph continuity validation")
            states = [state for state in state_rows if state is not None]
            for index, transition in enumerate(transitions):
                if (
                    transition.source.id != states[index].id
                    or transition.destination.id != states[index + 1].id
                ):
                    logger.error("Repository returned a path with mismatched transition endpoints")
                    raise ValueError("path result failed graph continuity validation")
            paths.append(
                Path(
                    states=states,
                    transitions=transitions,
                )
            )
        return PathResult(paths=paths, truncated=result["truncated"])


@strawberry.type
class Mutation:
    @strawberry.mutation
    async def create_authoring_workspace(
        self, info: strawberry.Info, name: str, description: str = ""
    ) -> AuthoringWorkspace:
        return _workspace(await _authoring_call(info, "create_workspace", name, description))

    @strawberry.mutation
    async def update_authoring_workspace(
        self,
        info: strawberry.Info,
        workspace_id: strawberry.ID,
        expected_revision: int,
        name: str,
        description: str = "",
    ) -> AuthoringWorkspace:
        return _workspace(
            await _authoring_call(
                info, "update_workspace", str(workspace_id), expected_revision, name, description
            )
        )

    @strawberry.mutation
    async def discard_authoring_workspace(
        self, info: strawberry.Info, workspace_id: strawberry.ID, expected_revision: int
    ) -> bool:
        await _authoring_call(info, "discard_workspace", str(workspace_id), expected_revision)
        return True

    @strawberry.mutation
    async def create_authoring_entity(
        self,
        info: strawberry.Info,
        workspace_id: strawberry.ID,
        expected_revision: int,
        entity: AuthoringEntityInput,
    ) -> AuthoringWorkspace:
        return _workspace(
            await _authoring_call(
                info,
                "create_entity",
                str(workspace_id),
                expected_revision,
                EntityType(entity.entity_type.value),
                entity.record,
            )
        )

    @strawberry.mutation
    async def update_authoring_entity(
        self,
        info: strawberry.Info,
        workspace_id: strawberry.ID,
        expected_revision: int,
        entity_type: AuthoringEntityKind,
        entity_id: strawberry.ID,
        record: JSON,
    ) -> AuthoringWorkspace:
        return _workspace(
            await _authoring_call(
                info,
                "update_entity",
                str(workspace_id),
                expected_revision,
                EntityType(entity_type.value),
                str(entity_id),
                record,
            )
        )

    @strawberry.mutation
    async def deprecate_authoring_entity(
        self,
        info: strawberry.Info,
        workspace_id: strawberry.ID,
        expected_revision: int,
        entity_type: AuthoringEntityKind,
        entity_id: strawberry.ID,
    ) -> AuthoringWorkspace:
        from app.domain.models import LifecycleStatus

        return _workspace(
            await _authoring_call(
                info,
                "set_lifecycle",
                str(workspace_id),
                expected_revision,
                EntityType(entity_type.value),
                str(entity_id),
                LifecycleStatus.DEPRECATED,
            )
        )

    @strawberry.mutation
    async def reactivate_authoring_entity(
        self,
        info: strawberry.Info,
        workspace_id: strawberry.ID,
        expected_revision: int,
        entity_type: AuthoringEntityKind,
        entity_id: strawberry.ID,
    ) -> AuthoringWorkspace:
        from app.domain.models import LifecycleStatus

        return _workspace(
            await _authoring_call(
                info,
                "set_lifecycle",
                str(workspace_id),
                expected_revision,
                EntityType(entity_type.value),
                str(entity_id),
                LifecycleStatus.ACTIVE,
            )
        )

    @strawberry.mutation
    async def preview_knowledge_package(
        self, info: strawberry.Info, workspace_id: strawberry.ID, package: JSON
    ) -> AuthoringPackagePreview:
        try:
            parsed = KnowledgePackage.model_validate(package)
        except Exception as exc:
            raise GraphQLError(
                "Knowledge package JSON is invalid", extensions={"code": "INVALID_PACKAGE"}
            ) from exc
        value = await _authoring_call(info, "preview_package", str(workspace_id), parsed)
        return _preview(value)

    @strawberry.mutation
    async def apply_knowledge_package(
        self,
        info: strawberry.Info,
        workspace_id: strawberry.ID,
        expected_revision: int,
        package: JSON,
    ) -> AuthoringPackageApplyResult:
        try:
            parsed = KnowledgePackage.model_validate(package)
        except Exception as exc:
            raise GraphQLError(
                "Knowledge package JSON is invalid", extensions={"code": "INVALID_PACKAGE"}
            ) from exc
        workspace, preview = await _authoring_call(
            info, "apply_package", str(workspace_id), expected_revision, parsed
        )
        return AuthoringPackageApplyResult(
            workspace=_workspace(workspace), preview=_preview(preview)
        )


schema = strawberry.Schema(
    query=Query,
    mutation=Mutation,
    extensions=[
        lambda: QueryDepthLimiter(max_depth=10),
        lambda: MaxAliasesLimiter(max_alias_count=15),
        lambda: MaxTokensLimiter(max_token_count=2000),
    ],
)


async def get_context(request: Request) -> dict[str, Any]:
    repository = request.app.state.repository

    async def load_transitions(state_ids: list[str]) -> list[list[Transition]]:
        rows_by_state = await repository.transitions_many(state_ids)
        return [
            [transition_from(row) for row in rows_by_state.get(state_id, [])]
            for state_id in state_ids
        ]

    return {
        "request": request,
        "repository": repository,
        "transition_loader": DataLoader(load_fn=load_transitions),
    }


graphql_router = GraphQLRouter(schema, context_getter=get_context)
