# Ontology

- **Position** is a broad family. It groups states.
- **State** is a specific configuration with an explicit practitioner perspective and category.
- **Reaction** is an observable opponent change, reusable across contexts.
- **Technique** is a reusable action.
- **Transition** is a contextual, first-class node linking one source state to one destination state and one technique, optionally triggered by a reaction and requiring prerequisites.
- **Prerequisite** describes a contextual condition; evaluation is not automated yet.
- **Concept** is a reusable principle connected to techniques and transitions.
- **Media** and **Source** are reserved schema relationships for future reviewed, licensed references.

Graph traversal is State → Transition → State. A cycle represents a recovery or re-entry route and is valid. A destination is a conditional outcome, never a guarantee. Missing movement characteristics stay null, not zero.

Relationship types are HAS_STATE, HAS_TRANSITION, TRIGGERED_BY, USES, LEADS_TO, REQUIRES and RELATED_CONCEPT. The first version has not seeded media/source nodes, since no verified sources or licensed media were provided.
