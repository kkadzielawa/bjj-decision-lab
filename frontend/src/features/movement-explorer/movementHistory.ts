export type HistoryEntry<State, Transition> = {
  state: State
  transition?: Transition
}

export function startHistory<State, Transition = never>(state: State): HistoryEntry<State, Transition>[] {
  return [{ state }]
}

export function appendHistory<State, Transition extends { destination: State }>(
  history: HistoryEntry<State, Transition>[],
  transition: Transition,
): HistoryEntry<State, Transition>[] {
  return [...history, { state: transition.destination, transition }]
}

export function truncateHistory<State, Transition>(
  history: HistoryEntry<State, Transition>[],
  index: number,
): HistoryEntry<State, Transition>[] {
  return history.slice(0, Math.max(1, Math.min(history.length, index + 1)))
}

export function resetHistory<State, Transition>(
  history: HistoryEntry<State, Transition>[],
  initial?: State,
): HistoryEntry<State, Transition>[] {
  const root = initial ?? history[0]?.state
  return root === undefined ? [] : [{ state: root }]
}
