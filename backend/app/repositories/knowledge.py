from typing import Any

from neo4j import AsyncDriver


class KnowledgeRepository:
    def __init__(self, driver: AsyncDriver):
        self.driver = driver

    async def _read(self, query: str, **params: Any) -> list[dict[str, Any]]:
        async with self.driver.session() as session:
            result = await session.run(query, **params)
            return [record.data() async for record in result]

    async def positions(self) -> list[dict[str, Any]]:
        return await self._read(
            "MATCH (p:Position) WHERE p.curated = true AND p.content_status <> 'DEPRECATED' RETURN properties(p) AS item ORDER BY p.name"
        )

    async def states(self, position_id: str | None = None) -> list[dict[str, Any]]:
        return await self._read(
            "MATCH (s:State) WHERE s.curated = true AND ($position_id IS NULL OR EXISTS { MATCH (:Position {id:$position_id})-[:HAS_STATE]->(s) }) AND s.content_status <> 'DEPRECATED' OPTIONAL MATCH (p:Position)-[:HAS_STATE]->(s) RETURN properties(s) AS item,properties(p) AS position ORDER BY s.name",
            position_id=position_id,
        )

    async def state(self, state_id: str) -> dict[str, Any] | None:
        rows = await self._read(
            "MATCH (s:State {id:$id}) WHERE s.curated=true OPTIONAL MATCH (p:Position)-[:HAS_STATE]->(s) RETURN properties(s) AS item, properties(p) AS position",
            id=state_id,
        )
        if not rows:
            return None
        return {**rows[0]["item"], "position": rows[0]["position"]}

    async def reactions(self) -> list[dict[str, Any]]:
        return await self._read(
            "MATCH (r:Reaction) WHERE r.curated = true AND r.content_status <> 'DEPRECATED' RETURN properties(r) AS item ORDER BY r.name"
        )

    async def techniques(self, query: str | None = None) -> list[dict[str, Any]]:
        return await self._read(
            "MATCH (t:Technique) WHERE t.curated = true AND t.content_status <> 'DEPRECATED' AND ($q IS NULL OR toLower(t.name) CONTAINS toLower($q) OR any(a IN coalesce(t.aliases,[]) WHERE toLower(a) CONTAINS toLower($q))) RETURN properties(t) AS item ORDER BY t.name LIMIT 100",
            q=query,
        )

    async def technique(self, technique_id: str) -> dict[str, Any] | None:
        rows = await self._read(
            "MATCH (t:Technique {id:$id}) WHERE t.curated=true RETURN properties(t) AS item",
            id=technique_id,
        )
        return rows[0]["item"] if rows else None

    async def search(self, query: str) -> list[dict[str, Any]]:
        cypher = "CALL { MATCH (n:Position) WHERE n.curated=true AND n.content_status <> 'DEPRECATED' AND toLower(n.name) CONTAINS toLower($q) RETURN n.id AS id,n.name AS name,'POSITION' AS kind,n.description AS description UNION ALL MATCH (n:State) WHERE n.curated=true AND n.content_status <> 'DEPRECATED' AND toLower(n.name) CONTAINS toLower($q) RETURN n.id AS id,n.name AS name,'STATE' AS kind,n.description AS description UNION ALL MATCH (n:Reaction) WHERE n.curated=true AND n.content_status <> 'DEPRECATED' AND toLower(n.name) CONTAINS toLower($q) RETURN n.id AS id,n.name AS name,'REACTION' AS kind,n.description AS description UNION ALL MATCH (n:Technique) WHERE n.curated=true AND n.content_status <> 'DEPRECATED' AND (toLower(n.name) CONTAINS toLower($q) OR any(a IN coalesce(n.aliases,[]) WHERE toLower(a) CONTAINS toLower($q))) RETURN n.id AS id,n.name AS name,'TECHNIQUE' AS kind,n.description AS description } RETURN id,name,kind,description ORDER BY kind,name LIMIT 100"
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
            f"MATCH (n:{label}) WHERE n.curated = true AND coalesce(n.content_status,'DRAFT') <> 'DEPRECATED' RETURN properties(n) AS item ORDER BY n.id"
        )
        result = []
        for row in rows:
            item = row["item"]
            item.pop("curated", None)
            result.append(item)
        return result

    async def entity(self, label: str, entity_id: str) -> dict[str, Any] | None:
        if label not in {"Media", "Source"}:
            raise ValueError("unsupported graph entity")
        rows = await self._read(
            f"MATCH (n:{label} {{id:$id}}) WHERE n.curated=true RETURN properties(n) AS item",
            id=entity_id,
        )
        return rows[0]["item"] if rows else None

    async def export_transitions(self) -> list[dict[str, Any]]:
        query = "MATCH (s:State)-[:HAS_TRANSITION]->(tr:Transition)-[:USES]->(t:Technique) MATCH (tr)-[:LEADS_TO]->(d:State) WHERE tr.curated = true OPTIONAL MATCH (tr)-[:TRIGGERED_BY]->(r:Reaction) OPTIONAL MATCH (tr)-[:REQUIRES]->(p:Prerequisite) OPTIONAL MATCH (tr)-[:RELATED_CONCEPT]->(c:Concept) OPTIONAL MATCH (tr)-[:ILLUSTRATED_BY]->(m:Media) OPTIONAL MATCH (tr)-[:SUPPORTED_BY]->(src:Source) RETURN properties(tr) AS item,s.id AS source,t.id AS technique,d.id AS destination,r.id AS reaction,collect(DISTINCT p.id) AS prerequisites,collect(DISTINCT c.id) AS concepts,collect(DISTINCT m.id) AS media,collect(DISTINCT src.id) AS sources ORDER BY item.id"
        rows = await self._read(query)
        result = []
        for row in rows:
            item = row["item"]
            item.pop("curated", None)
            result.append(
                {
                    **item,
                    "source_state_id": row["source"],
                    "technique_id": row["technique"],
                    "destination_state_id": row["destination"],
                    "reaction_id": row["reaction"],
                    "prerequisite_ids": [x for x in row["prerequisites"] if x],
                    "concept_ids": [x for x in row["concepts"] if x],
                    "media_ids": [x for x in row["media"] if x],
                    "source_ids": [x for x in row["sources"] if x],
                }
            )
        return result

    async def transition(self, transition_id: str) -> dict[str, Any] | None:
        rows = await self._read(
            "MATCH (s:State)-[:HAS_TRANSITION]->(tr:Transition {id:$id})-[:USES]->(t:Technique) WHERE tr.curated=true MATCH (tr)-[:LEADS_TO]->(d:State) OPTIONAL MATCH (sp:Position)-[:HAS_STATE]->(s) OPTIONAL MATCH (dp:Position)-[:HAS_STATE]->(d) OPTIONAL MATCH (tr)-[:TRIGGERED_BY]->(r:Reaction) OPTIONAL MATCH (tr)-[:REQUIRES]->(p:Prerequisite) RETURN properties(tr) AS item, properties(s) AS source, properties(sp) AS source_position, properties(d) AS destination, properties(dp) AS destination_position, properties(t) AS technique, properties(r) AS reaction, collect(properties(p)) AS prerequisites",
            id=transition_id,
        )
        if not rows:
            return None
        row = rows[0]
        return {
            **row["item"],
            "source": {**row["source"], "position": row["source_position"]},
            "destination": {**row["destination"], "position": row["destination_position"]},
            "technique": row["technique"],
            "reaction": row["reaction"],
            "prerequisites": row["prerequisites"],
        }

    async def transitions(
        self, state_id: str, incoming: bool = False, reaction_id: str | None = None
    ) -> list[dict[str, Any]]:
        if incoming:
            query = "MATCH (s:State)-[:HAS_TRANSITION]->(tr:Transition)-[:LEADS_TO]->(dest:State {id:$id}) WHERE tr.curated=true MATCH (tr)-[:USES]->(t:Technique) OPTIONAL MATCH (sp:Position)-[:HAS_STATE]->(s) OPTIONAL MATCH (dp:Position)-[:HAS_STATE]->(dest) OPTIONAL MATCH (tr)-[:TRIGGERED_BY]->(r:Reaction) WITH s,tr,dest,t,r,sp,dp ORDER BY t.name OPTIONAL MATCH (tr)-[:REQUIRES]->(p:Prerequisite) RETURN properties(tr) AS item, properties(s) AS source, properties(sp) AS source_position, properties(dest) AS destination, properties(dp) AS destination_position, properties(t) AS technique, properties(r) AS reaction, collect(properties(p)) AS prerequisites LIMIT 100"
        else:
            query = "MATCH (s:State {id:$id})-[:HAS_TRANSITION]->(tr:Transition)-[:LEADS_TO]->(dest:State) WHERE tr.curated=true MATCH (tr)-[:USES]->(t:Technique) OPTIONAL MATCH (sp:Position)-[:HAS_STATE]->(s) OPTIONAL MATCH (dp:Position)-[:HAS_STATE]->(dest) OPTIONAL MATCH (tr)-[:TRIGGERED_BY]->(r:Reaction) WITH s,tr,dest,t,r,sp,dp WHERE $reaction_id IS NULL OR r.id = $reaction_id ORDER BY coalesce(r.name,''),t.name OPTIONAL MATCH (tr)-[:REQUIRES]->(p:Prerequisite) RETURN properties(tr) AS item, properties(s) AS source, properties(sp) AS source_position, properties(dest) AS destination, properties(dp) AS destination_position, properties(t) AS technique, properties(r) AS reaction, collect(properties(p)) AS prerequisites LIMIT 100"
        rows = await self._read(query, id=state_id, reaction_id=reaction_id)
        return [
            {
                **row["item"],
                "source": {**row["source"], "position": row["source_position"]},
                "destination": {**row["destination"], "position": row["destination_position"]},
                "technique": row["technique"],
                "reaction": row["reaction"],
                "prerequisites": row["prerequisites"],
            }
            for row in rows
        ]

    async def neighborhood(
        self,
        state_id: str,
        depth: int = 1,
        category: str | None = None,
        direction: str = "OUTGOING",
    ) -> dict[str, Any]:
        if direction not in {"OUTGOING", "INCOMING", "BOTH"}:
            raise ValueError("direction must be OUTGOING, INCOMING, or BOTH")
        frontier = [state_id]
        seen = {state_id}
        edges: dict[str, dict[str, Any]] = {}
        for _ in range(depth):
            next_frontier = []
            for current in frontier:
                adjacent: list[tuple[dict[str, Any], dict[str, Any]]] = []
                if direction in {"OUTGOING", "BOTH"}:
                    adjacent.extend(
                        (transition, transition["destination"])
                        for transition in await self.transitions(current)
                    )
                if direction in {"INCOMING", "BOTH"}:
                    adjacent.extend(
                        (transition, transition["source"])
                        for transition in await self.transitions(current, incoming=True)
                    )
                for transition, neighbor in adjacent:
                    if category and transition["technique"].get("category") != category:
                        continue
                    edges[transition["id"]] = transition
                    if neighbor["id"] not in seen:
                        seen.add(neighbor["id"])
                        next_frontier.append(neighbor["id"])
                    if len(edges) >= 60:
                        return {
                            "states": [await self.state(sid) for sid in sorted(seen)],
                            "transitions": list(edges.values()),
                            "truncated": True,
                        }
            frontier = next_frontier
            if not frontier:
                break
        state_rows = [await self.state(sid) for sid in sorted(seen)]
        return {
            "states": [{k: v for k, v in s.items() if k != "position"} for s in state_rows if s],
            "transitions": list(edges.values()),
            "truncated": False,
        }

    async def paths(
        self,
        from_id: str,
        to_id: str,
        max_depth: int = 4,
        max_results: int = 10,
        avoid_inversion: bool = False,
    ) -> dict[str, Any]:
        inversion_filter = (
            " AND all(t IN [x IN nodes(path) WHERE x:Transition] WHERE t.inversion_required=false)"
            if avoid_inversion
            else ""
        )
        query = f"MATCH path=(a:State {{id:$from_id}})-[:HAS_TRANSITION|LEADS_TO*2..16]->(b:State {{id:$to_id}}) WHERE length(path) % 2 = 0 AND length(path) <= $depth*2 AND all(n IN nodes(path) WHERE n:State OR (n:Transition AND n.curated=true)) AND all(s IN [x IN nodes(path) WHERE x:State] WHERE single(y IN [z IN nodes(path) WHERE z:State] WHERE y.id=s.id)){inversion_filter} WITH path ORDER BY length(path) LIMIT $limit RETURN [n IN nodes(path) WHERE n:State | properties(n)] AS states, [n IN nodes(path) WHERE n:Transition | properties(n)] AS transitions"
        rows = await self._read(
            query,
            from_id=from_id,
            to_id=to_id,
            depth=max_depth,
            limit=max_results + 1,
        )
        return {"paths": rows[:max_results], "truncated": len(rows) > max_results}
