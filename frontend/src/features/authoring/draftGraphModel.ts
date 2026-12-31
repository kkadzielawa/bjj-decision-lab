export type ExpansionState = { id: string; supportsExpansionIds: string[] }
export type GraphStateRef = { id: string; changeCategory: string }
export type GraphTransitionRef = { instanceId: string; sourceStateId: string; destinationStateId: string; changeCategory: string }

export function isCurrentGraphRevision<T extends { workspaceRevision: number }>(projection: T | undefined, revision: number): projection is T {
  return projection?.workspaceRevision === revision
}

export function visibleGraphRecords<State extends GraphStateRef, Transition extends GraphTransitionRef>(
  states: State[],
  transitions: Transition[],
  rootId: string,
  showUnchanged: boolean,
): { states: State[]; transitions: Transition[] } {
  const visibleTransitions = transitions.filter((item) => showUnchanged || item.changeCategory !== 'UNCHANGED')
  const relatedStateIds = new Set(visibleTransitions.flatMap((item) => [item.sourceStateId, item.destinationStateId]))
  return {
    states: states.filter((item) => showUnchanged || item.changeCategory !== 'UNCHANGED' || item.id === rootId || relatedStateIds.has(item.id)),
    transitions: visibleTransitions,
  }
}

/** Keep a shared branch expanded while pruning branches with no support from the root. */
export function collapseExpansionBranch(
  rootId: string,
  selectedId: string,
  expandedIds: string[],
  states: ExpansionState[],
): string[] {
  const candidates = new Set(expandedIds.filter((id) => id !== selectedId))
  candidates.add(rootId)
  const byId = new Map(states.map((state) => [state.id, state]))
  const reachable = new Set([rootId])
  let changed = true
  while (changed) {
    changed = false
    for (const id of candidates) {
      if (reachable.has(id)) continue
      const state = byId.get(id)
      if (state?.supportsExpansionIds.some((supportId) => reachable.has(supportId))) {
        reachable.add(id)
        changed = true
      }
    }
  }
  return [...candidates].filter((id) => reachable.has(id)).sort()
}

export function toggleExpansionBranch(
  rootId: string,
  selectedId: string,
  expandedIds: string[],
  states: ExpansionState[],
  maximum = 10,
): string[] {
  if (expandedIds.includes(selectedId)) {
    return collapseExpansionBranch(rootId, selectedId, expandedIds, states)
  }
  if (expandedIds.length >= maximum) return expandedIds
  return [...new Set([...expandedIds, selectedId])].sort()
}

export function returnGraphPath(values: {
  rootId: string
  mode: string
  direction: string
  depth: number
  focusId?: string
  expandedIds?: string[]
}): string {
  const search = new URLSearchParams({
    root: values.rootId,
    mode: values.mode,
    direction: values.direction,
    depth: String(values.depth),
  })
  if (values.focusId) search.set('focus', values.focusId)
  for (const id of values.expandedIds ?? []) if (id !== values.rootId) search.append('expand', id)
  return `/authoring/draft-graph?${search.toString()}`
}
