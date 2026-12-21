from typing import Any

import strawberry
from fastapi import Request
from strawberry.extensions import MaxAliasesLimiter, MaxTokensLimiter, QueryDepthLimiter
from strawberry.fastapi import GraphQLRouter


@strawberry.type
class Position:
    id: strawberry.ID
    name: str
    description: str
    category: str
    aliases: list[str]
    content_status: str


@strawberry.type
class Reaction:
    id: strawberry.ID
    name: str
    description: str
    category: str
    visual_cues: list[str]
    tactile_cues: list[str]


@strawberry.type
class Technique:
    id: strawberry.ID
    name: str
    description: str
    category: str
    aliases: list[str]
    applicability: list[str]
    execution_cues: list[str]


@strawberry.type
class Prerequisite:
    id: strawberry.ID
    name: str
    description: str
    category: str


@strawberry.type
class Media:
    id: strawberry.ID
    title: str
    media_type: str
    path_or_url: str
    alt_text: str
    verification_status: str


@strawberry.type
class Source:
    id: strawberry.ID
    title: str
    author_or_instructor: str | None
    url: str | None
    source_type: str
    review_notes: str


@strawberry.type
class Transition:
    id: strawberry.ID
    description: str
    execution_notes: str
    expected_outcome: str
    failure_considerations: str
    scramble_intensity: int | None
    energy_demand: int | None
    technical_difficulty: int | None
    inversion_required: bool | None
    source: "State"
    destination: "State"
    technique: Technique
    reaction: Reaction | None
    prerequisites: list[Prerequisite]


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
    content_status: str
    position: Position | None

    @strawberry.field
    async def transitions(
        self, info: strawberry.Info, reaction_id: strawberry.ID | None = None
    ) -> list[Transition]:
        rows = await info.context["repository"].transitions(
            str(self.id), reaction_id=str(reaction_id) if reaction_id else None
        )
        return [transition_from(row) for row in rows]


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
        content_status=row.get("content_status", "DRAFT"),
    )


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
        content_status=row.get("content_status", "DRAFT"),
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
    )


def technique_from(row: dict[str, Any] | None) -> Technique:
    row = row or {"id": "unknown", "name": "Unknown technique"}
    return Technique(
        id=row["id"],
        name=row["name"],
        description=row.get("description", ""),
        category=row.get("category", ""),
        aliases=row.get("aliases", []),
        applicability=row.get("applicability", []),
        execution_cues=row.get("execution_cues", []),
    )


def transition_from(row: dict[str, Any]) -> Transition:
    source = state_from(row.get("source"))
    destination = state_from(row.get("destination"))
    if source is None or destination is None:
        raise ValueError("transition is missing its required source or destination state")
    return Transition(
        id=row["id"],
        description=row.get("description", ""),
        execution_notes=row.get("execution_notes", ""),
        expected_outcome=row.get("expected_outcome", ""),
        failure_considerations=row.get("failure_considerations", ""),
        scramble_intensity=row.get("scramble_intensity"),
        energy_demand=row.get("energy_demand"),
        technical_difficulty=row.get("technical_difficulty"),
        inversion_required=row.get("inversion_required"),
        source=source,
        destination=destination,
        technique=technique_from(row.get("technique")),
        reaction=reaction_from(row.get("reaction")),
        prerequisites=[
            Prerequisite(
                id=p["id"],
                name=p["name"],
                description=p.get("description", ""),
                category=p.get("category", ""),
            )
            for p in row.get("prerequisites", [])
            if p
        ],
    )


@strawberry.type
class Query:
    @strawberry.field
    async def positions(self, info: strawberry.Info) -> list[Position]:
        rows = await info.context["repository"].positions()
        positions = [position_from(r["item"]) for r in rows]
        return [position for position in positions if position is not None]

    @strawberry.field
    async def position(self, info: strawberry.Info, id: strawberry.ID) -> Position | None:
        rows = await info.context["repository"].positions()
        return next((position_from(r["item"]) for r in rows if r["item"]["id"] == str(id)), None)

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
    async def techniques(self, info: strawberry.Info, search: str | None = None) -> list[Technique]:
        return [
            technique_from(r["item"]) for r in await info.context["repository"].techniques(search)
        ]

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
        return GraphNeighborhood(states=[s for s in states if s is not None], transitions=out)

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
            transitions = []
            for item in row["transitions"]:
                details = await info.context["repository"].transition(item["id"])
                if details:
                    transitions.append(transition_from(details))
            states = [state_from(state) for state in row["states"]]
            paths.append(
                Path(
                    states=[state for state in states if state is not None],
                    transitions=transitions,
                )
            )
        return PathResult(paths=paths, truncated=result["truncated"])


schema = strawberry.Schema(
    query=Query,
    extensions=[
        lambda: QueryDepthLimiter(max_depth=10),
        lambda: MaxAliasesLimiter(max_alias_count=15),
        lambda: MaxTokensLimiter(max_token_count=2000),
    ],
)


async def get_context(request: Request) -> dict[str, Any]:
    return {"repository": request.app.state.repository}


graphql_router = GraphQLRouter(schema, context_getter=get_context)
