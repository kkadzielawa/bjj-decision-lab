# GraphQL API

Open `/graphql` for the Strawberry IDE. Main queries: `positions`, `position(id)`, `states(positionId)`, `state(id)`, `reactions`, `techniques(search)`, `searchKnowledge(query)`, `transition(id)`, `media(id)`, `source(id)`, `outgoingTransitions(stateId, reactionId)`, `incomingTransitions(stateId)`, `graphNeighborhood(stateId, depth, category)` and `findPaths(fromStateId, toStateId, maxDepth, maxResults, avoidInversion)`.

Neighborhood depth is 1–4. Path depth is 1–8 and results 1–50. Candidate paths avoid repeated states and expose a truncation flag. Query operations do not accept Cypher. GraphQL subscriptions and write mutations are intentionally absent; curated changes go through validated imports.
