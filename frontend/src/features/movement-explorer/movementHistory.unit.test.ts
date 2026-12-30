import { describe, expect, it } from 'vitest'
import { appendHistory, resetHistory, startHistory, truncateHistory } from './movementHistory'

type State = { id: string }
type Transition = { id: string; destination: State }

describe('movement history', () => {
  it('records technique destinations, supports backtracking, and appends an alternative', () => {
    const root = { id: 'closed-guard' }
    const hipBump = { id: 'hip-bump' }
    const kimura = { id: 'kimura' }
    const alternate = { id: 'open-guard' }
    const first: Transition = { id: 'transition-hip-bump', destination: hipBump }
    const second: Transition = { id: 'transition-kimura', destination: kimura }
    const alternative: Transition = { id: 'transition-open-guard', destination: alternate }

    const history = appendHistory(appendHistory(startHistory<State, Transition>(root), first), second)
    expect(history.map((entry) => entry.state.id)).toEqual(['closed-guard', 'hip-bump', 'kimura'])
    expect(history[2].transition?.id).toBe('transition-kimura')

    const backtracked = truncateHistory(history, 0)
    expect(backtracked.map((entry) => entry.state.id)).toEqual(['closed-guard'])
    const chosenAlternative = appendHistory(backtracked, alternative)
    expect(chosenAlternative.map((entry) => entry.state.id)).toEqual(['closed-guard', 'open-guard'])
  })

  it('resets to the original round state after a multi-step chain', () => {
    const root = { id: 'back-control' }
    const next = { id: 'neck-defense' }
    const transition: Transition = { id: 'protect-neck', destination: next }
    const history = appendHistory(startHistory<State, Transition>(root), transition)
    expect(resetHistory(history).map((entry) => entry.state.id)).toEqual(['back-control'])
    expect(resetHistory([], root).map((entry) => entry.state.id)).toEqual(['back-control'])
  })
})
