from typing import Any, Literal

from neo4j import AsyncDriver


MAX_NEIGHBORHOOD_EDGES = 60
MAX_PATH_EXPANSIONS = 5_000


def _active(alias: str) -> str:
    return f"{alias}.owner='CURATED' AND coalesce({alias}.lifecycle_status,'ACTIVE')='ACTIVE'"


def _available_state(alias: str) -> str:
    return (
        f"{_active(alias)} AND EXISTS {{ MATCH (owning_position:Position)"
        f"-[:HAS_STATE {{owner:'CURATED'}}]->({alias}) WHERE {_active('owning_position')} }}"
    )


def _eligible_transition(
    transition: str = "transition",
    source: str = "source",
    destination: str = "destination",
    technique: str = "technique",
    reaction: str = "reaction",
    prerequisites: str = "prerequisites",
) -> str:
    return f"""
        {_active(transition)}
        AND {_available_state(source)}
        AND {_available_state(destination)}
        AND NOT coalesce({source}.terminal,false)
        AND {_active(technique)}
        AND {technique}.id={transition}.technique_id
        AND (({transition}.reaction_id IS NULL AND {reaction} IS NULL)
          OR ({transition}.reaction_id IS NOT NULL AND {reaction} IS NOT NULL
              AND {reaction}.id={transition}.reaction_id AND {_active(reaction)}))
        AND size([item IN {prerequisites} WHERE item IS NOT NULL])
            = size(coalesce({transition}.prerequisite_ids, []))
        AND all(item IN [value IN {prerequisites} WHERE value IS NOT NULL]
                WHERE {_active('item')} AND item.id IN coalesce({transition}.prerequisite_ids, []))
        AND all(required_id IN coalesce({transition}.prerequisite_ids, [])
                WHERE any(item IN [value IN {prerequisites} WHERE value IS NOT NULL]
                          WHERE item.id=required_id AND {_active('item')}))
    """


class KnowledgeRepository:
    def __init__(self, driver: AsyncDriver):
        self.driver = driver

    async def _read(self, query: str, **params: Any) -> list[dict[str, Any]]:
        async with self.driver.session() as session:
            result = await session.run(query, **params)
            return [record.data() async for record in result]

    @staticmethod
    def _shape_transition(row: dict[str, Any]) -> dict[str, Any]:
        return {
            **row["item"],
            "source": {**row["source"], "position": row.get("source_position")},
            "destination": {**row["destination"], "position": row.get("destination_position")},
            "technique": row["technique"],
            "reaction": row.get("reaction"),
            "prerequisites": row.get("prerequisites", []),
        }

    async def positions(self) -> list[dict[str, Any]]:
        return await self._read(
            f"MATCH (position:Position) WHERE {_active('position')} "
            "RETURN properties(position) AS item ORDER BY position.name, position.id"
        )

    async def position(self, position_id: str) -> dict[str, Any] | None:
        rows = await self._read(
            f"MATCH (position:Position {{id:$id}}) WHERE {_active('position')} "
            "RETURN properties(position) AS item",
            id=position_id,
        )
        return rows[0]["item"] if rows else None

    async def states(self, position_id: str | None = None) -> list[dict[str, Any]]:
        return await self._read(
            f"""
            MATCH (state:State)
            WHERE {_available_state('state')}
              AND ($position_id IS NULL OR EXISTS {{
                  MATCH (position:Position {{id:$position_id}})-[:HAS_STATE {{owner:'CURATED'}}]->(state)
                  WHERE {_active('position')}
              }})
            OPTIONAL MATCH (owning_position:Position)-[:HAS_STATE {{owner:'CURATED'}}]->(state)
            WHERE {_active('owning_position')}
            RETURN properties(state) AS item, properties(owning_position) AS position
            ORDER BY state.name, state.id
            """,
            position_id=position_id,
        )

    async def state(self, state_id: str) -> dict[str, Any] | None:
        rows = await self._read(
            f"""
            MATCH (state:State {{id:$id}})
            WHERE {_available_state('state')}
            MATCH (position:Position)-[:HAS_STATE {{owner:'CURATED'}}]->(state)
            WHERE {_active('position')}
            RETURN properties(state) AS item, properties(position) AS position
            ORDER BY position.id LIMIT 1
            """,
            id=state_id,
        )
        if not rows:
            return None
        return {**rows[0]["item"], "position": rows[0]["position"]}

    async def reactions(self) -> list[dict[str, Any]]:
        return await self._read(
            f"MATCH (reaction:Reaction) WHERE {_active('reaction')} "
            "RETURN properties(reaction) AS item ORDER BY reaction.name, reaction.id"
        )

    async def reaction(self, reaction_id: str) -> dict[str, Any] | None:
        rows = await self._read(
            f"MATCH (reaction:Reaction {{id:$id}}) WHERE {_active('reaction')} "
            "RETURN properties(reaction) AS item",
            id=reaction_id,
        )
        return rows[0]["item"] if rows else None

    async def techniques(self, query: str | None = None) -> list[dict[str, Any]]:
        return await self._read(
            f"""
            MATCH (technique:Technique)
            WHERE {_active('technique')}
              AND ($q IS NULL OR toLower(technique.name) CONTAINS toLower($q)
                   OR any(alias IN coalesce(technique.aliases, [])
                          WHERE toLower(alias) CONTAINS toLower($q)))
            RETURN properties(technique) AS item
            ORDER BY technique.name, technique.id LIMIT 100
            """,
            q=query,
        )

    async def technique(self, technique_id: str) -> dict[str, Any] | None:
        rows = await self._read(
            f"MATCH (technique:Technique {{id:$id}}) WHERE {_active('technique')} "
            "RETURN properties(technique) AS item",
            id=technique_id,
        )
        return rows[0]["item"] if rows else None

    async def technique_contexts(self, technique_id: str) -> list[dict[str, Any]]:
        rows = await self._read(
            f"""
            MATCH (source:State)-[:HAS_TRANSITION {{owner:'CURATED'}}]->
                  (transition:Transition)-[:LEADS_TO {{owner:'CURATED'}}]->(destination:State)
            MATCH (transition)-[:USES {{owner:'CURATED'}}]->(technique:Technique {{id:$id}})
            OPTIONAL MATCH (transition)-[:TRIGGERED_BY {{owner:'CURATED'}}]->(reaction:Reaction)
            OPTIONAL MATCH (transition)-[:REQUIRES {{owner:'CURATED'}}]->(prerequisite:Prerequisite)
            WITH source,transition,destination,technique,reaction,
                 collect(DISTINCT prerequisite) AS prerequisites
            WHERE {_eligible_transition()}
            RETURN properties(transition) AS item, properties(source) AS source,
                   head([(position:Position)-[:HAS_STATE {{owner:'CURATED'}}]->(source)
                         WHERE {_active('position')} | properties(position)]) AS source_position,
                   properties(destination) AS destination,
                   head([(position:Position)-[:HAS_STATE {{owner:'CURATED'}}]->(destination)
                         WHERE {_active('position')} | properties(position)]) AS destination_position,
                   properties(technique) AS technique,
                   CASE WHEN reaction IS NULL THEN null ELSE properties(reaction) END AS reaction,
                   [item IN prerequisites WHERE item IS NOT NULL | properties(item)] AS prerequisites
            ORDER BY transition.id
            """,
            id=technique_id,
        )
        return [self._shape_transition(row) for row in rows]

    async def search(self, query: str) -> list[dict[str, Any]]:
        cypher = f"""
            CALL {{
                MATCH (node:Position) WHERE {_active('node')}
                    AND toLower(node.name) CONTAINS toLower($q)
                RETURN node.id AS id,node.name AS name,'POSITION' AS kind,node.description AS description
                UNION ALL
                MATCH (node:State) WHERE {_available_state('node')}
                    AND toLower(node.name) CONTAINS toLower($q)
                RETURN node.id AS id,node.name AS name,'STATE' AS kind,node.description AS description
                UNION ALL
                MATCH (node:Reaction) WHERE {_active('node')}
                    AND toLower(node.name) CONTAINS toLower($q)
                RETURN node.id AS id,node.name AS name,'REACTION' AS kind,node.description AS description
                UNION ALL
                MATCH (node:Technique) WHERE {_active('node')}
                    AND (toLower(node.name) CONTAINS toLower($q)
                         OR any(alias IN coalesce(node.aliases, [])
                                WHERE toLower(alias) CONTAINS toLower($q)))
                RETURN node.id AS id,node.name AS name,'TECHNIQUE' AS kind,node.description AS description
            }}
            RETURN id,name,kind,description ORDER BY kind,name,id LIMIT 100
        """
        return await self._read(cypher, q=query)

    async def export_entities(self, label: str) -> list[dict[str, Any]]:
        if label not in {
            "Position",
            "State",
            "Reaction",
            "Technique",
            "Prerequisite",
            "Concept",
            "Media",
            "Source",
        }:
            raise ValueError("unsupported graph entity")
        rows = await self._read(
            f"MATCH (node:{label}) WHERE {_active('node')} "
            "RETURN properties(node) AS item ORDER BY node.id"
        )
        return [row["item"] for row in rows]

    async def entity(self, label: str, entity_id: str) -> dict[str, Any] | None:
        if label not in {"Media", "Source"}:
            raise ValueError("unsupported graph entity")
        rows = await self._read(
            f"MATCH (node:{label} {{id:$id}}) WHERE {_active('node')} "
            "RETURN properties(node) AS item",
            id=entity_id,
        )
        return rows[0]["item"] if rows else None

    async def _transition_rows(
        self,
        state_ids: list[str],
        *,
        direction: Literal["OUTGOING", "INCOMING"],
        limit: int = 5_000,
    ) -> dict[str, list[dict[str, Any]]]:
        if not state_ids:
            return {}
        state_match = (
            "source.id=requested_id" if direction == "OUTGOING" else "destination.id=requested_id"
        )
        query = f"""
            UNWIND $state_ids AS requested_id
            MATCH (source:State)-[:HAS_TRANSITION {{owner:'CURATED'}}]->
                  (transition:Transition)-[:LEADS_TO {{owner:'CURATED'}}]->(destination:State)
            MATCH (transition)-[:USES {{owner:'CURATED'}}]->(technique:Technique)
            OPTIONAL MATCH (transition)-[:TRIGGERED_BY {{owner:'CURATED'}}]->(reaction:Reaction)
            OPTIONAL MATCH (transition)-[:REQUIRES {{owner:'CURATED'}}]->(prerequisite:Prerequisite)
            WITH requested_id,source,transition,destination,technique,reaction,
                 collect(DISTINCT prerequisite) AS prerequisites
            WHERE {state_match}
              AND {_eligible_transition()}
            RETURN requested_id,
                   properties(transition) AS item,
                   properties(source) AS source,
                   head([(position:Position)-[:HAS_STATE {{owner:'CURATED'}}]->(source)
                         WHERE {_active('position')} | properties(position)]) AS source_position,
                   properties(destination) AS destination,
                   head([(position:Position)-[:HAS_STATE {{owner:'CURATED'}}]->(destination)
                         WHERE {_active('position')} | properties(position)]) AS destination_position,
                   properties(technique) AS technique,
                   CASE WHEN reaction IS NULL THEN null ELSE properties(reaction) END AS reaction,
                   [item IN prerequisites WHERE item IS NOT NULL | properties(item)] AS prerequisites
            ORDER BY requested_id, coalesce(reaction.name,''), technique.name, transition.id
            LIMIT $limit
        """
        rows = await self._read(query, state_ids=state_ids, limit=limit)
        result: dict[str, list[dict[str, Any]]] = {state_id: [] for state_id in state_ids}
        for row in rows:
            requested_id = row.pop("requested_id")
            result[requested_id].append(self._shape_transition(row))
        return result

    async def transitions_many(self, state_ids: list[str]) -> dict[str, list[dict[str, Any]]]:
        return await self._transition_rows(state_ids, direction="OUTGOING")

    async def incoming_transitions_many(
        self, state_ids: list[str]
    ) -> dict[str, list[dict[str, Any]]]:
        return await self._transition_rows(state_ids, direction="INCOMING")

    async def transitions(
        self, state_id: str, incoming: bool = False, reaction_id: str | None = None
    ) -> list[dict[str, Any]]:
        rows_by_state = (
            await self.incoming_transitions_many([state_id])
            if incoming
            else await self.transitions_many([state_id])
        )
        rows = rows_by_state.get(state_id, [])
        if reaction_id is not None:
            rows = [row for row in rows if row["reaction"] and row["reaction"]["id"] == reaction_id]
        return rows

    async def transition(self, transition_id: str) -> dict[str, Any] | None:
        rows = await self._read(
            f"""
            MATCH (source:State)-[:HAS_TRANSITION {{owner:'CURATED'}}]->
                  (transition:Transition {{id:$id}})-[:LEADS_TO {{owner:'CURATED'}}]->
                  (destination:State)
            MATCH (transition)-[:USES {{owner:'CURATED'}}]->(technique:Technique)
            OPTIONAL MATCH (transition)-[:TRIGGERED_BY {{owner:'CURATED'}}]->(reaction:Reaction)
            OPTIONAL MATCH (transition)-[:REQUIRES {{owner:'CURATED'}}]->(prerequisite:Prerequisite)
            WITH source,transition,destination,technique,reaction,
                 collect(DISTINCT prerequisite) AS prerequisites
            WHERE {_eligible_transition()}
            RETURN properties(transition) AS item, properties(source) AS source,
                   head([(position:Position)-[:HAS_STATE {{owner:'CURATED'}}]->(source)
                         WHERE {_active('position')} | properties(position)]) AS source_position,
                   properties(destination) AS destination, properties(technique) AS technique,
                   head([(position:Position)-[:HAS_STATE {{owner:'CURATED'}}]->(destination)
                         WHERE {_active('position')} | properties(position)]) AS destination_position,
                   CASE WHEN reaction IS NULL THEN null ELSE properties(reaction) END AS reaction,
                   [item IN prerequisites WHERE item IS NOT NULL | properties(item)] AS prerequisites
            LIMIT 1
            """,
            id=transition_id,
        )
        return self._shape_transition(rows[0]) if rows else None

    async def transitions_by_ids(self, transition_ids: list[str]) -> dict[str, dict[str, Any]]:
        if not transition_ids:
            return {}
        rows = await self._read(
            f"""
            UNWIND $ids AS requested_id
            MATCH (source:State)-[:HAS_TRANSITION {{owner:'CURATED'}}]->
                  (transition:Transition {{id:requested_id}})-[:LEADS_TO {{owner:'CURATED'}}]->
                  (destination:State)
            MATCH (transition)-[:USES {{owner:'CURATED'}}]->(technique:Technique)
            OPTIONAL MATCH (transition)-[:TRIGGERED_BY {{owner:'CURATED'}}]->(reaction:Reaction)
            OPTIONAL MATCH (transition)-[:REQUIRES {{owner:'CURATED'}}]->(prerequisite:Prerequisite)
            WITH source,transition,destination,technique,reaction,
                 collect(DISTINCT prerequisite) AS prerequisites
            WHERE {_eligible_transition()}
            RETURN transition.id AS id, properties(transition) AS item,
                   properties(source) AS source, properties(destination) AS destination,
                   head([(position:Position)-[:HAS_STATE {{owner:'CURATED'}}]->(source)
                         WHERE {_active('position')} | properties(position)]) AS source_position,
                   head([(position:Position)-[:HAS_STATE {{owner:'CURATED'}}]->(destination)
                         WHERE {_active('position')} | properties(position)]) AS destination_position,
                   properties(technique) AS technique,
                   CASE WHEN reaction IS NULL THEN null ELSE properties(reaction) END AS reaction,
                   [item IN prerequisites WHERE item IS NOT NULL | properties(item)] AS prerequisites
            ORDER BY id
            """,
            ids=transition_ids,
        )
        return {row["id"]: self._shape_transition(row) for row in rows}

    async def neighborhood(
        self,
        state_id: str,
        depth: int = 1,
        category: str | None = None,
        direction: str = "OUTGOING",
    ) -> dict[str, Any]:
        if not 1 <= depth <= 4:
            raise ValueError("depth must be between 1 and 4")
        if direction not in {"OUTGOING", "INCOMING", "BOTH"}:
            raise ValueError("direction must be OUTGOING, INCOMING, or BOTH")
        start = await self.state(state_id)
        if start is None:
            return {"states": [], "transitions": [], "truncated": False}
        states = {state_id: start}
        edges: dict[str, dict[str, Any]] = {}
        frontier = {state_id}
        visited = {state_id}
        truncated = False
        for _ in range(depth):
            ids = sorted(frontier)
            outgoing = (
                await self._transition_rows(
                    ids, direction="OUTGOING", limit=MAX_NEIGHBORHOOD_EDGES + 1
                )
                if direction in {"OUTGOING", "BOTH"}
                else {}
            )
            incoming = (
                await self._transition_rows(
                    ids, direction="INCOMING", limit=MAX_NEIGHBORHOOD_EDGES + 1
                )
                if direction in {"INCOMING", "BOTH"}
                else {}
            )
            next_frontier: set[str] = set()
            for current_id in ids:
                adjacent = outgoing.get(current_id, []) + incoming.get(current_id, [])
                for transition in adjacent:
                    if category and transition["technique"].get("category") != category:
                        continue
                    transition_id = transition["id"]
                    if transition_id not in edges:
                        if len(edges) == MAX_NEIGHBORHOOD_EDGES:
                            truncated = True
                            break
                        edges[transition_id] = transition
                    if transition["source"]["id"] == current_id:
                        neighbor = {
                            **transition["destination"],
                            "position": transition["destination"].get("position"),
                        }
                    else:
                        neighbor = {
                            **transition["source"],
                            "position": transition["source"].get("position"),
                        }
                    states[neighbor["id"]] = neighbor
                    if neighbor["id"] not in visited:
                        next_frontier.add(neighbor["id"])
                if truncated:
                    break
            if truncated:
                break
            visited.update(next_frontier)
            frontier = next_frontier
            if not frontier:
                break
        return {
            "states": [states[key] for key in sorted(states)],
            "transitions": [edges[key] for key in sorted(edges)],
            "truncated": truncated,
        }

    async def paths(
        self,
        from_id: str,
        to_id: str,
        max_depth: int = 4,
        max_results: int = 10,
        avoid_inversion: bool = False,
    ) -> dict[str, Any]:
        if not 1 <= max_depth <= 8:
            raise ValueError("maxDepth must be between 1 and 8")
        if not 1 <= max_results <= 50:
            raise ValueError("maxResults must be between 1 and 50")
        start = await self.state(from_id)
        destination = await self.state(to_id)
        if start is None or destination is None:
            return {"paths": [], "truncated": False}
        if from_id == to_id:
            return {"paths": [{"states": [start], "transitions": []}], "truncated": False}

        frontier: list[dict[str, Any]] = [
            {"states": [start], "transitions": [], "visited": {from_id}}
        ]
        results: list[dict[str, Any]] = []
        expansions = 0
        truncated = False
        for _ in range(max_depth):
            if not frontier:
                break
            state_ids = sorted({path["states"][-1]["id"] for path in frontier})
            adjacency = await self._transition_rows(
                state_ids,
                direction="OUTGOING",
                limit=MAX_PATH_EXPANSIONS - expansions + 1,
            )
            candidates: list[dict[str, Any]] = []
            for path in frontier:
                current_id = path["states"][-1]["id"]
                for transition in adjacency.get(current_id, []):
                    if avoid_inversion and transition.get("inversion_required") is not False:
                        continue
                    expansions += 1
                    if expansions > MAX_PATH_EXPANSIONS:
                        truncated = True
                        break
                    next_state = transition["destination"]
                    next_id = next_state["id"]
                    if next_id in path["visited"]:
                        continue
                    candidate = {
                        "states": [*path["states"], next_state],
                        "transitions": [*path["transitions"], transition],
                        "visited": {*path["visited"], next_id},
                    }
                    if next_id == to_id:
                        results.append(
                            {"states": candidate["states"], "transitions": candidate["transitions"]}
                        )
                        if len(results) > max_results:
                            return {"paths": results[:max_results], "truncated": True}
                    else:
                        candidates.append(candidate)
                if truncated:
                    break
            if truncated:
                break
            frontier = candidates
        results.sort(
            key=lambda path: (
                len(path["transitions"]),
                tuple(state["id"] for state in path["states"]),
                tuple(item["id"] for item in path["transitions"]),
            )
        )
        return {"paths": results[:max_results], "truncated": truncated}

    async def export_transitions(self) -> list[dict[str, Any]]:
        rows = await self._read(
            f"""
            MATCH (source:State)-[:HAS_TRANSITION {{owner:'CURATED'}}]->
                  (transition:Transition)-[:LEADS_TO {{owner:'CURATED'}}]->(destination:State)
            MATCH (transition)-[:USES {{owner:'CURATED'}}]->(technique:Technique)
            OPTIONAL MATCH (transition)-[:TRIGGERED_BY {{owner:'CURATED'}}]->(reaction:Reaction)
            OPTIONAL MATCH (transition)-[:REQUIRES {{owner:'CURATED'}}]->(prerequisite:Prerequisite)
            OPTIONAL MATCH (transition)-[:RELATED_CONCEPT {{owner:'CURATED'}}]->(concept:Concept)
            OPTIONAL MATCH (transition)-[:ILLUSTRATED_BY {{owner:'CURATED'}}]->(media:Media)
            OPTIONAL MATCH (transition)-[:SUPPORTED_BY {{owner:'CURATED'}}]->(source_record:Source)
            WITH source,transition,destination,technique,reaction,
                 collect(DISTINCT prerequisite) AS prerequisites,
                 collect(DISTINCT concept) AS concepts,
                 collect(DISTINCT media) AS media_items,
                 collect(DISTINCT source_record) AS sources
            WHERE {_eligible_transition(prerequisites='prerequisites')}
            RETURN properties(transition) AS item,
                   source.id AS source_state_id,
                   technique.id AS technique_id,
                   destination.id AS destination_state_id,
                   reaction.id AS reaction_id,
                   [item IN prerequisites WHERE item IS NOT NULL | item.id] AS prerequisite_ids,
                   [item IN concepts WHERE item IS NOT NULL | item.id] AS concept_ids,
                   [item IN media_items WHERE item IS NOT NULL | item.id] AS media_ids,
                   [item IN sources WHERE item IS NOT NULL | item.id] AS source_ids
            ORDER BY item.id
            """
        )
        return [
            {
                **row["item"],
                **{key: value for key, value in row.items() if key != "item"},
            }
            for row in rows
        ]
