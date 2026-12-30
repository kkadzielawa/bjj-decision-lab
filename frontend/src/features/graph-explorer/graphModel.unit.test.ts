import { describe, expect, it } from 'vitest'
import { buildTransitionEdgeDetails, mergeGraphNeighborhoods } from './graphModel'

const shared = { id: 'shared', name: 'Shared state' }
const root = { id: 'root', name: 'Root state' }
const other = { id: 'other', name: 'Other branch' }

function edge(id: string, source: string, destination: string, technique: string) {
  const states = { root, shared, other }
  return {
    id,
    source: states[source as keyof typeof states],
    destination: states[destination as keyof typeof states],
    technique: { name: technique },
  }
}

describe('graph neighborhood model', () => {
  it('deduplicates shared states but preserves distinct parallel transition IDs', () => {
    const first = edge('root-to-shared-a', 'root', 'shared', 'Hip bump')
    const parallel = edge('root-to-shared-b', 'root', 'shared', 'Arm drag')
    const fromRoot = {
      truncated: false,
      states: [root, shared],
      transitions: [{ transition: first }, { transition: parallel }],
    }
    const fromOtherBranch = {
      truncated: true,
      states: [other, shared],
      transitions: [{ transition: edge('other-to-shared', 'other', 'shared', 'Recover') }],
    }

    const merged = mergeGraphNeighborhoods([fromRoot, fromOtherBranch])
    expect(merged.states.map((state) => state.id)).toEqual(['other', 'root', 'shared'])
    expect(merged.transitions.map((item) => item.transition.id)).toEqual([
      'other-to-shared',
      'root-to-shared-a',
      'root-to-shared-b',
    ])
    expect(merged.truncated).toBe(true)

    // Collapsing one expanded branch must leave a shared node present through the other.
    const afterCollapse = mergeGraphNeighborhoods([fromOtherBranch])
    expect(afterCollapse.states.map((state) => state.id)).toEqual(['other', 'shared'])
  })

  it('uses transition IDs as edge IDs and gives parallel paths separate offsets', () => {
    const details = buildTransitionEdgeDetails([
      edge('parallel-b', 'root', 'shared', 'Arm drag'),
      edge('parallel-a', 'root', 'shared', 'Hip bump'),
      edge('single', 'shared', 'other', 'Recover guard'),
    ])
    expect(details.map((item) => item.id)).toEqual(['parallel-a', 'parallel-b', 'single'])
    expect(details[0].source).toBe('root')
    expect(details[0].target).toBe('shared')
    expect(details[0].parallelOffset).not.toBe(details[1].parallelOffset)
    expect(details[0].labelVisible).toBe(false)
    expect(details[1].labelVisible).toBe(false)
    expect(details[2].labelVisible).toBe(true)
  })
})
