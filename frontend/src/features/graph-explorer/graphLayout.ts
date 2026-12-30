export type LayoutState = { id: string; name: string; perspective: string }
export type LayoutTransition = { id: string; source: { id: string }; destination: { id: string } }
export type Point = { x: number; y: number }

/** Deterministic layered placement for a bounded local graph, including cycles and shared nodes. */
export function layoutGraph(
  states: LayoutState[],
  transitions: LayoutTransition[],
  rootId: string,
): Map<string, Point> {
  const byId = new Map(states.map((state) => [state.id, state]))
  const neighbors = new Map<string, Set<string>>(
    states.map((state) => [state.id, new Set<string>()]),
  )
  for (const transition of transitions) {
    if (!byId.has(transition.source.id) || !byId.has(transition.destination.id)) continue
    neighbors.get(transition.source.id)?.add(transition.destination.id)
    neighbors.get(transition.destination.id)?.add(transition.source.id)
  }

  const root = byId.has(rootId) ? rootId : [...byId.keys()].sort()[0]
  const layers = new Map<string, number>()
  if (root) {
    layers.set(root, 0)
    const queue = [root]
    for (let cursor = 0; cursor < queue.length; cursor += 1) {
      const current = queue[cursor]
      for (const next of [...(neighbors.get(current) ?? [])].sort()) {
        if (layers.has(next)) continue
        layers.set(next, (layers.get(current) ?? 0) + 1)
        queue.push(next)
      }
    }
  }
  for (const id of [...byId.keys()].sort()) {
    if (!layers.has(id)) layers.set(id, (layers.size ? Math.max(...layers.values()) : -1) + 1)
  }

  const buckets = new Map<number, LayoutState[]>()
  for (const state of byId.values()) {
    const layer = layers.get(state.id) ?? 0
    const bucket = buckets.get(layer) ?? []
    bucket.push(state)
    buckets.set(layer, bucket)
  }
  const positions = new Map<string, Point>()
  for (const [layer, bucket] of [...buckets.entries()].sort(([a], [b]) => a - b)) {
    bucket.sort(
      (a, b) =>
        a.perspective.localeCompare(b.perspective) ||
        a.name.localeCompare(b.name) ||
        a.id.localeCompare(b.id),
    )
    bucket.forEach((state, index) => {
      positions.set(state.id, {
        x: 45 + layer * 285,
        y: 55 + index * 165,
      })
    })
  }
  return positions
}
