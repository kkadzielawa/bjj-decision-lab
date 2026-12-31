import { MockedProvider, type MockedResponse } from '@apollo/client/testing'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AuthoringEntityKind, WorkspaceGraphDirection, WorkspaceGraphMode } from '../../graphql/schema-types'
import { ENTITY_PAGE, WORKSPACE_GRAPH } from './operations'
import { DraftGraphExplorer } from './DraftGraphExplorer'
import type { WorkspaceSummary } from './types'
import type { Edge, Node } from '@xyflow/react'

type MockNodeData = { state: { name: string; id: string } }
type MockFlowProps = {
  nodes: Node<MockNodeData>[]
  edges: Edge[]
  onNodeClick: (event: unknown, node: Node<MockNodeData>) => void
  onEdgeClick: (event: unknown, edge: Edge) => void
}

vi.mock('@xyflow/react', async () => {
  return {
    Background: () => null,
    BaseEdge: () => null,
    Controls: () => null,
    EdgeLabelRenderer: ({ children }: { children: ReactNode }) => <>{children}</>,
    MarkerType: { ArrowClosed: 'arrowclosed' },
    MiniMap: () => null,
    ReactFlowProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
    ReactFlow: (props: MockFlowProps) => <div role="group" aria-label="Mock graph canvas">
      {props.nodes.map((node) => <button key={node.id} onClick={(event) => props.onNodeClick(event, node)}>Select state {node.data.state.name}</button>)}
      {props.edges.map((edge) => <button key={edge.id} onClick={(event) => props.onEdgeClick(event, edge)}>Select transition {edge.id}</button>)}
    </div>,
  }
})

const workspace: WorkspaceSummary = {
  id: 'ws-graph-component', name: 'Graph component draft', description: '',
  baseContentVersion: 'curriculum-v1', baseFingerprint: `sha256:${'a'.repeat(64)}`,
  revision: 4, createdAt: '2026-12-30T12:00:00Z', modifiedAt: '2026-12-30T12:00:00Z', baseIsCurrent: false,
}

const state = {
  instanceId: 'root', id: 'root', name: 'Root state', description: 'State description', positionId: 'closed-guard', positionName: 'Closed guard',
  perspective: 'BOTTOM', category: 'STABLE_POSITION', controlObjective: 'Keep posture', recognitionCues: ['Opponent posts'], terminal: false,
  editorialStatus: 'REVIEWED', lifecycleStatus: 'ACTIVE', available: true, changeCategory: 'MODIFIED', baselineRecord: {}, candidateRecord: {},
  supportsExpansionIds: ['root'], findings: [{ code: 'NONTERMINAL_STATE_WITHOUT_OUTGOING_TRANSITIONS', severity: 'WARNING', entityType: 'STATE', entityId: 'root', fieldPath: 'transitions', message: 'No saved outgoing transition.' }],
}

const projection = {
  workspaceId: workspace.id, workspaceRevision: workspace.revision, mode: 'CANDIDATE', direction: 'BOTH', rootStateId: 'root',
  baseContentVersion: workspace.baseContentVersion, baseFingerprint: workspace.baseFingerprint, baseIsCurrent: false,
  maxDepth: 2, nodeLimit: 50, transitionLimit: 100, truncated: false, truncationReason: null, states: [state], transitions: [],
}

function response(query: unknown, result: unknown, variables: Record<string, unknown>): MockedResponse {
  return { request: { query: query as never, variables }, result: { data: result as never } }
}

function mocks(): MockedResponse[] {
  const states = response(ENTITY_PAGE, { authoringEntityPage: { totalCount: 1, items: [{ entityType: AuthoringEntityKind.State, id: state.id, record: { id: state.id, name: state.name } }] } }, {
    workspaceId: workspace.id, query: '', entityType: AuthoringEntityKind.State, category: null, editorialStatus: null, lifecycleStatus: null, limit: 30, offset: 0,
  })
  const positions = response(ENTITY_PAGE, { authoringEntityPage: { totalCount: 1, items: [{ entityType: AuthoringEntityKind.Position, id: state.positionId, record: { id: state.positionId, name: state.positionName } }] } }, {
    workspaceId: workspace.id, query: '', entityType: AuthoringEntityKind.Position, category: null, editorialStatus: null, lifecycleStatus: 'ACTIVE', limit: 100, offset: 0,
  })
  const variables = {
    workspaceId: workspace.id, expectedRevision: workspace.revision, rootStateId: state.id,
    mode: WorkspaceGraphMode.Candidate, direction: WorkspaceGraphDirection.Both,
    expandedStateIds: [state.id], maxDepth: 2, nodeLimit: 50, transitionLimit: 100,
  }
  const emptyExpansionVariables = { ...variables, expandedStateIds: [] }
  const compareVariables = { ...variables, mode: WorkspaceGraphMode.Comparison }
  const emptyComparisonVariables = { ...compareVariables, expandedStateIds: [] }
  const comparison = { ...projection, mode: 'COMPARISON' }
  return [
    states,
    positions,
    response(WORKSPACE_GRAPH, { workspaceGraphNeighborhood: projection }, emptyExpansionVariables),
    response(WORKSPACE_GRAPH, { workspaceGraphNeighborhood: projection }, variables),
    response(WORKSPACE_GRAPH, { workspaceGraphNeighborhood: comparison }, emptyComparisonVariables),
    response(WORKSPACE_GRAPH, { workspaceGraphNeighborhood: comparison }, compareVariables),
  ]
}

function renderExplorer() {
  return render(<MockedProvider mocks={mocks()} addTypename={false}><MemoryRouter initialEntries={['/authoring/draft-graph']}><Routes><Route path="/authoring/draft-graph" element={<DraftGraphExplorer workspace={workspace} refresh={async () => undefined} />} /></Routes></MemoryRouter></MockedProvider>)
}

afterEach(() => cleanup())

describe('Draft Graph Explorer', () => {
  it('shows the stored stale baseline, candidate revision and backend validation marker', async () => {
    renderExplorer()
    expect(await screen.findByRole('heading', { name: 'Draft Graph' })).toBeTruthy()
    expect(screen.getByText('Stale workspace baseline')).toBeTruthy()
    expect(screen.getByText('Canonical version curriculum-v1')).toBeTruthy()
    fireEvent.click(await screen.findByRole('button', { name: 'Select state Root state' }))
    expect(await screen.findByRole('heading', { name: 'Root state' })).toBeTruthy()
    expect(await screen.findByText('No saved outgoing transition.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Open state editor' })).toBeTruthy()
  })

  it('changes to comparison mode and keeps the graph revision explicit', async () => {
    renderExplorer()
    const selector = await screen.findByLabelText('Graph representation')
    fireEvent.change(selector, { target: { value: 'COMPARISON' } })
    expect(await screen.findByText(/Historical baseline relationships and proposed candidate relationships/)).toBeTruthy()
    expect(screen.getByText(/revision r4/)).toBeTruthy()
  })
})
