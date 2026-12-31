# Draft Graph Explorer

The Draft Graph is a visual review surface for saved workspace content. It displays a workspace candidate and its immutable starting snapshot. It does not publish knowledge or modify the active runtime graph.

## Graph representations

- **Workspace baseline snapshot** shows the exact canonical data captured when the workspace was created.
- **Saved draft candidate** shows the current saved workspace revision. Only lifecycle-eligible movement transitions are ordinary candidate paths.
- **Baseline and candidate comparison** marks unchanged, added, modified, deprecated, removed, and reactivated content. Changed transition endpoints appear as separate historical and proposed edges. A historical edge is unavailable in the candidate.

The graph header includes the workspace revision, baseline content version, and fingerprint. If canonical content has changed since workspace creation, a warning identifies the baseline as stale. The baseline remains the stored workspace snapshot; it is not a representation of the latest runtime graph.

## Traversal bounds

The default depth is two movement steps. A step is one contextual transition. The default projection contains at most 50 states and 100 transitions. The API allows up to depth 4, 150 states, and 300 transitions. At most 10 states can be expanded at once, and the service stops after 5,000 examined adjacency rows. Every limit and truncation reason is returned; visible transitions always have both endpoint states in the projection.

Only the root is expanded initially. Select a visible state and choose **Expand branch**, or double-click a state in the canvas. **Collapse branch** removes that expansion while keeping states supported by other expanded branches. Cycles, self-loops, and parallel transitions are supported.

## Filters and comparison visibility

Position, perspective, technique category, editorial status, lifecycle, change category, initiation type, scramble intensity, inversion requirement, and technical difficulty filters constrain traversal. Unknown values are separate from `No` and from numeric values. “Show unchanged” only changes comparison display and retains the endpoints of visible edges.

## Inspecting and editing

Select a state or transition in the canvas or the structured record list. The inspector shows entity metadata, relationships, and associated validation findings. State details can open the state editor or start an incoming or outgoing transition form. Transition details can open the transition editor and linked source, destination, technique, or reaction records.

Graph actions do not save directly. The existing validated editor performs the save with the current workspace revision. After saving, the Studio refreshes the graph and focuses the saved entity. Transition editor summaries label unsaved form values and show saved graph context separately.

## Accessibility

Use the structured state and transition list to inspect visible graph records without relying on canvas interaction. The change legend includes labels and symbols as well as colors. Graph controls have accessible names and keyboard focus styles. The canvas still has limits for nonvisual spatial navigation; refer to the acceptance report for tested views and remaining manual checks.
