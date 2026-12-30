export type GraphStateRef = { id: string }
export type GraphTransitionRef = {
  id: string
  source: GraphStateRef
  destination: GraphStateRef
  technique: { name: string }
}
export type GraphNeighborhoodPart<State extends GraphStateRef, Transition extends GraphTransitionRef> = {
  truncated: boolean
  states: State[]
  transitions: { transition: Transition }[]
}
export type TransitionEdgeDetail = {
  id: string
  source: string
  target: string
  parallelOffset: number
  shortLabel: string
  labelVisible: boolean
}

/** Merge expanded neighborhoods by entity identity, preserving every distinct transition ID. */
export function mergeGraphNeighborhoods<
  State extends GraphStateRef,
  Transition extends GraphTransitionRef,
>(parts: GraphNeighborhoodPart<State, Transition>[]) {
  const states = new Map<string, State>()
  const transitions = new Map<string, { transition: Transition }>()
  let truncated = false
  for (const part of parts) {
    truncated ||= part.truncated
    for (const state of part.states) states.set(state.id, state)
    for (const item of part.transitions) transitions.set(item.transition.id, item)
  }
  return {
    states: [...states.values()].sort((a, b) => a.id.localeCompare(b.id)),
    transitions: [...transitions.values()].sort((a, b) =>
      a.transition.id.localeCompare(b.transition.id),
    ),
    truncated,
  }
}

/** Keep parallel movements separate by transition ID while offsetting their visual paths. */
export function buildTransitionEdgeDetails<Transition extends GraphTransitionRef>(
  transitions: Transition[],
): TransitionEdgeDetail[] {
  const groups = new Map<string, Transition[]>()
  for (const transition of transitions) {
    const key = `${transition.source.id}\u0000${transition.destination.id}`
    const group = groups.get(key) ?? []
    group.push(transition)
    groups.set(key, group)
  }
  const edges: TransitionEdgeDetail[] = []
  for (const group of groups.values()) {
    group.sort((a, b) => a.id.localeCompare(b.id))
    group.forEach((transition, index) => {
      const center = (group.length - 1) / 2
      edges.push({
        id: transition.id,
        source: transition.source.id,
        target: transition.destination.id,
        parallelOffset: (index - center) * 42,
        shortLabel: transition.technique.name,
        labelVisible: group.length === 1,
      })
    })
  }
  return edges.sort((a, b) => a.id.localeCompare(b.id))
}
