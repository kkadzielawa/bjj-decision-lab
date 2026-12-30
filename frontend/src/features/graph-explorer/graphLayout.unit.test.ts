import { describe, expect, it } from 'vitest'
import { layoutGraph } from './graphLayout'

describe('layoutGraph', () => {
  it('places cycles and shared branches deterministically in non-overlapping layers', () => {
    const states = [
      { id: 'a', name: 'Root', perspective: 'BOTTOM' },
      { id: 'b', name: 'Branch B', perspective: 'TOP' },
      { id: 'c', name: 'Branch C', perspective: 'BOTTOM' },
      { id: 'd', name: 'Shared destination', perspective: 'TOP' },
    ]
    const transitions = [
      { id: 'ab', source: { id: 'a' }, destination: { id: 'b' } },
      { id: 'ac', source: { id: 'a' }, destination: { id: 'c' } },
      { id: 'bd', source: { id: 'b' }, destination: { id: 'd' } },
      { id: 'cd', source: { id: 'c' }, destination: { id: 'd' } },
      { id: 'da', source: { id: 'd' }, destination: { id: 'a' } },
      { id: 'parallel', source: { id: 'a' }, destination: { id: 'b' } },
    ]
    const first = layoutGraph(states, transitions, 'a')
    const second = layoutGraph([...states].reverse(), [...transitions].reverse(), 'a')
    expect(first).toEqual(second)
    expect(first.size).toBe(4)
    expect(first.get('a')?.x).toBeLessThan(first.get('b')?.x ?? 0)
    expect(first.get('b')?.y).not.toBe(first.get('c')?.y)
    expect(first.get('d')?.x).toBe(first.get('b')?.x)
  })
})
