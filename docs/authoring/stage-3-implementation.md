# Stage 3 implementation notes

## Draft graph projection

The Draft Graph uses the saved JSON snapshots already stored in each authoring workspace. `base_dataset` is the immutable snapshot captured at workspace creation; `candidate_dataset` is the current saved draft. Graph exploration does not use Neo4j and does not reconstruct the baseline from the current canonical file.

`WorkspaceGraphProjectionService` builds state, dependency, outgoing, and incoming indexes for each request, applies lifecycle eligibility, and returns a deterministic bounded projection. It does not cache projections, so a later workspace revision cannot reuse a prior response. The service checks the caller's expected revision before building the projection. The response includes the revision and stored baseline fingerprint/version.

The shared domain eligibility function is used by the authoring projection and the Neo4j importer. Runtime Cypher applies matching active dependency and nonterminal-source rules. A transition is traversable only when its source and destination states and positions, technique, optional reaction, optional prerequisites, and transition are active. Terminal states have no outgoing movement transitions.

## Comparison projection

Comparison mode projects baseline and candidate records together. Added, modified, deprecated, removed, and reactivated categories are attached to records. When a transition's source or destination changes, the response contains separate `:baseline` and `:candidate` instances with their own endpoint IDs. Historical and unavailable instances are marked and dashed in the interface; candidate mode contains only eligible candidate transitions.

The baseline is labelled by its captured content version. The Studio compares its fingerprint with the current canonical file and prominently marks stale baselines. A stale baseline remains the workspace's actual stored snapshot and is never labelled as the latest published runtime graph.

## GraphQL operation

`workspaceGraphNeighborhood` is a typed authoring query. It accepts a workspace ID, expected revision, root state, graph mode, traversal direction, expanded state IDs, depth and visible record limits, and typed filters. State and transition results include stable IDs, labels, lifecycle and editorial status, change category, available/historical flags, baseline and candidate records, and attached structured validation findings.

Resolvers only convert GraphQL inputs and outputs. The application service validates limits and filter values. Authoring authorization, request-size limits, operation timeouts, and revision-conflict responses use the existing Stage 1 and Stage 2 controls.

## Expansion and filters

The initial graph expands only the selected root. The interface tracks expanded state IDs separately from returned nodes and edges and submits those IDs with each request. The projection reports which expanded branches support each visible state and transition. Collapse removes one expansion and preserves shared descendants supported by another expansion. Stable transition instance IDs preserve parallel edges; cycles and self-loops do not recursively expand unless their state is explicitly expanded.

Filters are applied during traversal. A filtered endpoint does not leave a dangling edge, and the result is a valid neighborhood in the filtered graph. Unknown ratings remain distinct from `false` and from numeric zero. The “Show unchanged” control is a display-only comparison toggle; it retains endpoints for every displayed edge.

## Graph-assisted authoring

State and transition details link to the existing editors. Creating a transition from a state opens the existing transition editor with source or destination prefilled. Saving returns to the graph with the relevant record focused. Transition forms show an explicitly unsaved local summary and a separate saved-revision graph context; unsaved fields never change the workspace revision.

## Isolation and limitations

Workspace graph operations read the stored JSON workspace and canonical file for stale-baseline comparison. They do not call runtime repository methods, write canonical JSON, or create Neo4j entities or relationships. Stage 3 adds no workspace-specific Neo4j databases.

Validation findings are structural authoring findings, not instructor verification. The canvas itself is not a complete screen-reader graph representation; the interface also provides an accessible table of visible states and transitions. Automated axe and keyboard checks do not replace manual assistive-technology review.

Traversal, comparison, and scalability measurements are recorded in [the Stage 3 acceptance report](../audits/authoring-stage-3-acceptance.md) after the isolated acceptance runs finish.
