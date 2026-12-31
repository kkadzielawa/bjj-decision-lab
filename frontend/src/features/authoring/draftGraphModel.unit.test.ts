import { describe, expect, it } from 'vitest'
import { collapseExpansionBranch, isCurrentGraphRevision, returnGraphPath, toggleExpansionBranch, visibleGraphRecords } from './draftGraphModel'

describe('draft graph branch state', () => {
  const states = [
    { id: 'root', supportsExpansionIds: ['root', 'a'] },
    { id: 'a', supportsExpansionIds: ['root'] },
    { id: 'b', supportsExpansionIds: ['root'] },
    { id: 'shared', supportsExpansionIds: ['a', 'b'] },
    { id: 'cycle', supportsExpansionIds: ['shared', 'cycle'] },
  ]

  it('preserves a shared descendant when one supporting branch collapses', () => {
    expect(collapseExpansionBranch('root', 'a', ['root', 'a', 'b', 'shared', 'cycle'], states))
      .toEqual(['b', 'cycle', 'root', 'shared'])
  })

  it('prunes a cyclic branch after its last root support is removed', () => {
    const afterFirstCollapse = collapseExpansionBranch('root', 'a', ['root', 'a', 'b', 'shared', 'cycle'], states)
    expect(collapseExpansionBranch('root', 'b', afterFirstCollapse, states)).toEqual(['root'])
  })

  it('keeps expansion bounded and adds only stable state identifiers', () => {
    expect(toggleExpansionBranch('root', 'extra', ['root', 'a'], states, 2)).toEqual(['root', 'a'])
    expect(toggleExpansionBranch('root', 'b', ['root', 'a'], states, 3)).toEqual(['a', 'b', 'root'])
  })

  it('preserves graph navigation state in a return URL', () => {
    expect(returnGraphPath({ rootId: 'closed-guard-bottom', mode: 'COMPARISON', direction: 'BOTH', depth: 3, focusId: 'hip-bump' }))
      .toBe('/authoring/draft-graph?root=closed-guard-bottom&mode=COMPARISON&direction=BOTH&depth=3&focus=hip-bump')
  })

  it('keeps separate parallel and changed-endpoint edge instances in comparison view', () => {
    const states = [
      { id: 'source', changeCategory: 'UNCHANGED' },
      { id: 'old-destination', changeCategory: 'UNCHANGED' },
      { id: 'new-destination', changeCategory: 'ADDED' },
    ]
    const transitions = [
      { instanceId: 'sweep:baseline', sourceStateId: 'source', destinationStateId: 'old-destination', changeCategory: 'MODIFIED' },
      { instanceId: 'sweep:candidate', sourceStateId: 'source', destinationStateId: 'new-destination', changeCategory: 'MODIFIED' },
      { instanceId: 'parallel:candidate', sourceStateId: 'source', destinationStateId: 'new-destination', changeCategory: 'ADDED' },
    ]
    const view = visibleGraphRecords(states, transitions, 'source', false)
    expect(view.transitions.map((item) => item.instanceId)).toEqual(['sweep:baseline', 'sweep:candidate', 'parallel:candidate'])
    expect(view.states.map((item) => item.id)).toEqual(['source', 'old-destination', 'new-destination'])
  })

  it('drops unchanged presentation while retaining nodes incident to changed edges', () => {
    const states = [
      { id: 'root', changeCategory: 'UNCHANGED' },
      { id: 'unchanged-only', changeCategory: 'UNCHANGED' },
      { id: 'changed', changeCategory: 'MODIFIED' },
    ]
    const transitions = [
      { instanceId: 'old', sourceStateId: 'root', destinationStateId: 'unchanged-only', changeCategory: 'UNCHANGED' },
      { instanceId: 'new', sourceStateId: 'root', destinationStateId: 'changed', changeCategory: 'ADDED' },
    ]
    const view = visibleGraphRecords(states, transitions, 'root', false)
    expect(view.transitions.map((item) => item.instanceId)).toEqual(['new'])
    expect(view.states.map((item) => item.id)).toEqual(['root', 'changed'])
  })

  it('rejects graph results from a different workspace revision', () => {
    expect(isCurrentGraphRevision({ workspaceRevision: 4 }, 4)).toBe(true)
    expect(isCurrentGraphRevision({ workspaceRevision: 3 }, 4)).toBe(false)
    expect(isCurrentGraphRevision(undefined, 4)).toBe(false)
  })
})
