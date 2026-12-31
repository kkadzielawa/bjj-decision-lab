import { useQuery } from '@apollo/client'
import {
  Background,
  BaseEdge,
  Controls,
  EdgeLabelRenderer,
  MarkerType,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
} from '@xyflow/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  type AuthoringEntityPageQuery,
  type AuthoringEntityPageQueryVariables,
  type WorkspaceGraphNeighborhoodQuery,
  type WorkspaceGraphNeighborhoodQueryVariables,
} from '../../graphql/generated'
import { AuthoringEntityKind, WorkspaceGraphDirection, WorkspaceGraphMode } from '../../graphql/schema-types'
import { ENTITY_PAGE, WORKSPACE_GRAPH } from './operations'
import { isCurrentGraphRevision, returnGraphPath, toggleExpansionBranch, visibleGraphRecords } from './draftGraphModel'
import type { WorkspaceSummary } from './types'
import '@xyflow/react/dist/style.css'

type Projection = WorkspaceGraphNeighborhoodQuery['workspaceGraphNeighborhood']
type GraphState = Projection['states'][number]
type GraphTransition = Projection['transitions'][number]
type Mode = 'BASELINE' | 'CANDIDATE' | 'COMPARISON'
type Direction = 'OUTGOING' | 'INCOMING' | 'BOTH'
type GraphFilters = NonNullable<WorkspaceGraphNeighborhoodQueryVariables['filters']>
type GraphNodeData = { state: GraphState; selected: boolean; expanded: boolean }
type GraphEdgeData = { label: string; category: string; historical: boolean; available: boolean; parallelOffset: number }
type DraftNode = Node<GraphNodeData>
type DraftEdge = Edge<GraphEdgeData, 'draft-transition'>

const directionOptions: Direction[] = ['OUTGOING', 'INCOMING', 'BOTH']
const techniqueCategories = ['SWEEP', 'SUBMISSION', 'TAKEDOWN', 'GUARD_PASS', 'ESCAPE', 'REVERSAL', 'BACK_TAKE', 'POSITIONAL_ADVANCE', 'CONTROL', 'RETENTION', 'RECOVERY', 'RESET']
const categoryColor: Record<string, string> = {
  UNCHANGED: '#84908a', ADDED: '#258458', MODIFIED: '#3977b8', DEPRECATED: '#8d6262',
  REMOVED: '#9a7070', REACTIVATED: '#9a721b',
}

function readable(value: string): string {
  return value.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase())
}

function errorDetails(error: unknown): { message: string; code: string | null } {
  const candidate = error as { graphQLErrors?: { message: string; extensions?: Record<string, unknown> }[] }
  const first = candidate?.graphQLErrors?.[0]
  return {
    message: candidate?.graphQLErrors?.map((item) => item.message).join(' · ') || (error instanceof Error ? error.message : 'The graph request did not complete.'),
    code: typeof first?.extensions?.code === 'string' ? first.extensions.code : null,
  }
}

function ArrowTransitionEdge({ id, sourceX, sourceY, targetX, targetY, data, markerEnd, style, selected }: EdgeProps<DraftEdge>) {
  const offset = data?.parallelOffset ?? 0
  const loop = Math.abs(sourceX - targetX) < 2 && Math.abs(sourceY - targetY) < 2
  const side = targetX >= sourceX ? 1 : -1
  const curve = loop
    ? `M ${sourceX} ${sourceY} C ${sourceX + 78} ${sourceY - 78} ${sourceX - 78} ${sourceY - 78} ${targetX} ${targetY}`
    : `M ${sourceX} ${sourceY} C ${sourceX + (targetX - sourceX) * 0.35 + side * Math.abs(offset) * 0.35} ${sourceY + offset} ${sourceX + (targetX - sourceX) * 0.65 + side * Math.abs(offset) * 0.35} ${targetY + offset} ${targetX} ${targetY}`
  const labelX = (sourceX + targetX) / 2 + (loop ? 0 : side * Math.abs(offset) * 0.2)
  const labelY = (sourceY + targetY) / 2 + (loop ? -76 : offset)
  return <>
    <BaseEdge id={id} path={curve} markerEnd={markerEnd} style={style} />
    <EdgeLabelRenderer>
      <div className={`draft-edge-label${selected ? ' selected' : ''}${data?.historical ? ' historical' : ''}${data?.available === false ? ' unavailable' : ''}`} style={{ transform: `translate(-50%,-50%) translate(${labelX}px,${labelY}px)` }}>
        <span aria-hidden="true">{data?.historical ? '◌ ' : data?.category === 'ADDED' ? '+ ' : ''}</span>{data?.label}{data?.available === false ? ' · Unavailable' : ''}
      </div>
    </EdgeLabelRenderer>
  </>
}

const edgeTypes = { 'draft-transition': ArrowTransitionEdge }

function projectEdges(transitions: GraphTransition[]): DraftEdge[] {
  const groups = new Map<string, GraphTransition[]>()
  for (const transition of transitions) {
    const key = `${transition.sourceStateId}\u0000${transition.destinationStateId}`
    const group = groups.get(key) ?? []
    group.push(transition)
    groups.set(key, group)
  }
  return [...groups.values()].flatMap((group) => {
    const sorted = [...group].sort((left, right) => left.instanceId.localeCompare(right.instanceId))
    return sorted.map((transition, index) => {
      const offset = (index - (sorted.length - 1) / 2) * 42
      const color = transition.historical ? '#8b7777' : categoryColor[transition.changeCategory] ?? '#75877f'
      return {
        id: transition.instanceId,
        source: transition.sourceStateId,
        target: transition.destinationStateId,
        type: 'draft-transition' as const,
        data: {
          label: `${transition.techniqueName} · ${transition.id}${transition.historical ? ' · Historical' : ''}`,
          category: transition.changeCategory,
          historical: transition.historical,
          available: transition.available,
          parallelOffset: offset,
        },
        markerEnd: { type: MarkerType.ArrowClosed, color },
        style: { stroke: color, strokeWidth: 2, strokeDasharray: transition.historical || !transition.available ? '7 5' : undefined },
      }
    })
  }).sort((left, right) => left.id.localeCompare(right.id))
}

function DraftStateNode({ data }: NodeProps<DraftNode>) {
  const { state, selected, expanded } = data
  const category = state.changeCategory
  return <div className={`draft-graph-node ${state.perspective.toLowerCase()} change-${category.toLowerCase()}${selected ? ' is-selected' : ''}`}>
    <div className="draft-graph-node-main nodrag">
      <strong>{state.name}</strong><span>{state.perspective} · {readable(state.category)}</span>
      <span className="draft-node-identifier">{state.id}</span>
      <span className="draft-node-badges"><small>{readable(category)}</small>{state.findings.length > 0 && <small>! {state.findings.length} validation {state.findings.length === 1 ? 'finding' : 'findings'}</small>}{state.terminal && <small>Terminal</small>}{!state.available && <small>Unavailable</small>}{expanded && <small>Expanded</small>}</span>
    </div>
  </div>
}

const nodeTypes = { 'draft-state': DraftStateNode }

function GraphCanvas({ nodes, edges, onNodeSelect, onEdgeSelect, onNodeExpand }: {
  nodes: DraftNode[]
  edges: DraftEdge[]
  onNodeSelect: (id: string) => void
  onEdgeSelect: (id: string) => void
  onNodeExpand: (id: string) => void
}) {
  return <div className="draft-graph-canvas" role="region" aria-label="Interactive saved workspace graph canvas">
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      onNodeClick={(_, node) => onNodeSelect(node.id)}
      onNodeDoubleClick={(_, node) => onNodeExpand(node.id)}
      onEdgeClick={(_, edge) => onEdgeSelect(edge.id)}
      nodesDraggable={false}
      nodesConnectable={false}
      elementsSelectable
      fitView
      fitViewOptions={{ padding: 0.2, minZoom: 0.25, maxZoom: 1.1 }}
      minZoom={0.12}
      maxZoom={1.6}
    >
      <Background color="#b8c3bd" gap={22} />
      <MiniMap pannable zoomable nodeColor={(node) => categoryColor[(node.data as GraphNodeData).state.changeCategory] ?? '#8fa09a'} />
      <Controls showInteractive={false} aria-label="Graph zoom and fit controls" />
    </ReactFlow>
  </div>
}

function DraftGraphInner({ workspace, refresh }: { workspace: WorkspaceSummary; refresh: () => Promise<unknown> }) {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const requestedRoot = searchParams.get('root') ?? ''
  const [rootId, setRootId] = useState(requestedRoot)
  const [stateSearch, setStateSearch] = useState(requestedRoot)
  const [mode, setMode] = useState<Mode>((searchParams.get('mode') as Mode) || 'CANDIDATE')
  const [direction, setDirection] = useState<Direction>((searchParams.get('direction') as Direction) || 'BOTH')
  const requestedDepth = Number(searchParams.get('depth'))
  const [depth, setDepth] = useState(Number.isInteger(requestedDepth) && requestedDepth >= 1 && requestedDepth <= 4 ? requestedDepth : 2)
  const [selectedStateId, setSelectedStateId] = useState(requestedRoot)
  const [selectedTransitionId, setSelectedTransitionId] = useState('')
  const [expandedIds, setExpandedIds] = useState<string[]>(() => [...new Set([requestedRoot, ...searchParams.getAll('expand')].filter(Boolean))])
  const [focusId] = useState(searchParams.get('focus') ?? '')
  const [positionId, setPositionId] = useState('')
  const [perspective, setPerspective] = useState('')
  const [techniqueCategory, setTechniqueCategory] = useState('')
  const [editorialStatus, setEditorialStatus] = useState('')
  const [lifecycleStatus, setLifecycleStatus] = useState('')
  const [changeCategory, setChangeCategory] = useState('')
  const [initiation, setInitiation] = useState('')
  const [scrambleIntensity, setScrambleIntensity] = useState('')
  const [inversion, setInversion] = useState('')
  const [technicalDifficulty, setTechnicalDifficulty] = useState('')
  const [showUnchanged, setShowUnchanged] = useState(true)

  const stateOptionsQuery = useQuery<AuthoringEntityPageQuery, AuthoringEntityPageQueryVariables>(ENTITY_PAGE, {
    variables: { workspaceId: workspace.id, query: stateSearch, entityType: AuthoringEntityKind.State, category: null, editorialStatus: null, lifecycleStatus: null, limit: 30, offset: 0 },
    fetchPolicy: 'cache-and-network',
  })
  const positionOptionsQuery = useQuery<AuthoringEntityPageQuery, AuthoringEntityPageQueryVariables>(ENTITY_PAGE, {
    variables: { workspaceId: workspace.id, query: '', entityType: AuthoringEntityKind.Position, category: null, editorialStatus: null, lifecycleStatus: 'ACTIVE', limit: 100, offset: 0 },
    fetchPolicy: 'cache-and-network',
  })
  const stateOptions = stateOptionsQuery.data?.authoringEntityPage.items ?? []
  const positionOptions = positionOptionsQuery.data?.authoringEntityPage.items ?? []

  const filters = useMemo<GraphFilters>(() => ({
    ...(positionId ? { positionId } : {}),
    ...(perspective ? { perspective } : {}),
    ...(techniqueCategory ? { techniqueCategory } : {}),
    ...(editorialStatus ? { editorialStatus } : {}),
    ...(lifecycleStatus ? { lifecycleStatus } : {}),
    ...(changeCategory ? { changeCategory } : {}),
    ...(initiation ? { practitionerInitiated: initiation === 'INITIATED' } : {}),
    ...(scrambleIntensity ? { scrambleIntensity: Number(scrambleIntensity) } : {}),
    ...(inversion ? { inversionRequired: inversion } : {}),
    ...(technicalDifficulty ? { technicalDifficulty: Number(technicalDifficulty) } : {}),
  }), [positionId, perspective, techniqueCategory, editorialStatus, lifecycleStatus, changeCategory, initiation, scrambleIntensity, inversion, technicalDifficulty])
  const filterKey = JSON.stringify(filters)
  const graphConfigKey = `${workspace.revision}|${rootId}|${mode}|${direction}|${depth}|${filterKey}`
  const previousConfigKey = useRef(graphConfigKey)

  useEffect(() => {
    if (!rootId && stateOptions.length > 0) {
      const first = stateOptions[0]
      setRootId(first.id)
      setSelectedStateId(first.id)
      setExpandedIds([first.id])
      setStateSearch('')
    }
  }, [rootId, stateOptions])

  useEffect(() => {
    if (previousConfigKey.current === graphConfigKey) return
    previousConfigKey.current = graphConfigKey
    setExpandedIds(rootId ? [rootId] : [])
    setSelectedStateId(rootId)
    setSelectedTransitionId('')
  }, [graphConfigKey, rootId])

  useEffect(() => {
    const next = new URLSearchParams(searchParams)
    if (rootId) next.set('root', rootId)
    next.set('mode', mode)
    next.set('direction', direction)
    next.set('depth', String(depth))
    next.delete('focus')
    if (next.toString() !== searchParams.toString()) setSearchParams(next, { replace: true })
  }, [rootId, mode, direction, depth])

  const variables: WorkspaceGraphNeighborhoodQueryVariables = {
    workspaceId: workspace.id,
    expectedRevision: workspace.revision,
    rootStateId: rootId,
    mode: mode as WorkspaceGraphMode,
    direction: direction as WorkspaceGraphDirection,
    expandedStateIds: expandedIds,
    maxDepth: depth,
    nodeLimit: 50,
    transitionLimit: 100,
    filters: Object.keys(filters).length ? filters : undefined,
  }
  const graphQuery = useQuery<WorkspaceGraphNeighborhoodQuery, WorkspaceGraphNeighborhoodQueryVariables>(WORKSPACE_GRAPH, {
    variables,
    skip: !rootId,
    fetchPolicy: 'network-only',
    notifyOnNetworkStatusChange: true,
  })
  const rawProjection = graphQuery.data?.workspaceGraphNeighborhood
  const currentConfig = isCurrentGraphRevision(rawProjection, workspace.revision)
  const projection = currentConfig ? rawProjection : undefined
  const visibleGraph = visibleGraphRecords(projection?.states ?? [], projection?.transitions ?? [], rootId, showUnchanged)
  const visibleTransitions = visibleGraph.transitions
  const visibleStates = visibleGraph.states
  const layoutEdges = visibleTransitions.map((item) => ({ id: item.instanceId, source: { id: item.sourceStateId }, destination: { id: item.destinationStateId } }))
  const layoutPositions = useMemo(() => {
    const map = new Map<string, { x: number; y: number }>()
    const byId = new Map(visibleStates.map((item) => [item.id, item]))
    const neighbors = new Map(visibleStates.map((item) => [item.id, new Set<string>()]))
    for (const edge of layoutEdges) {
      if (!byId.has(edge.source.id) || !byId.has(edge.destination.id)) continue
      neighbors.get(edge.source.id)?.add(edge.destination.id)
      neighbors.get(edge.destination.id)?.add(edge.source.id)
    }
    const layers = new Map<string, number>()
    if (byId.has(rootId)) {
      layers.set(rootId, 0)
      const queue = [rootId]
      for (let cursor = 0; cursor < queue.length; cursor += 1) {
        const current = queue[cursor]
        for (const neighbor of [...(neighbors.get(current) ?? [])].sort()) {
          if (layers.has(neighbor)) continue
          layers.set(neighbor, (layers.get(current) ?? 0) + 1)
          queue.push(neighbor)
        }
      }
    }
    for (const id of [...byId.keys()].sort()) if (!layers.has(id)) layers.set(id, 1)
    const buckets = new Map<number, GraphState[]>()
    for (const state of visibleStates) {
      const level = layers.get(state.id) ?? 0
      const bucket = buckets.get(level) ?? []
      bucket.push(state)
      buckets.set(level, bucket)
    }
    for (const [level, bucket] of buckets) {
      bucket.sort((a, b) => a.perspective.localeCompare(b.perspective) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
      bucket.forEach((state, index) => map.set(state.id, { x: 50 + level * 285, y: 45 + index * 145 }))
    }
    return map
  }, [visibleStates, layoutEdges, rootId])
  const nodes = useMemo<DraftNode[]>(() => visibleStates.map((state) => ({
    id: state.id,
    type: 'draft-state',
    position: layoutPositions.get(state.id) ?? { x: 40, y: 40 },
    data: { state, selected: !selectedTransitionId && selectedStateId === state.id, expanded: expandedIds.includes(state.id) },
    style: { width: 220, padding: 0, border: 0, background: 'transparent' },
  })), [visibleStates, layoutPositions, selectedStateId, selectedTransitionId, expandedIds])
  const edges = useMemo(() => projectEdges(visibleTransitions).map((edge) => ({
    ...edge,
    selected: selectedTransitionId === edge.id,
    style: { ...edge.style, strokeWidth: selectedTransitionId === edge.id ? 3 : 2 },
  })), [visibleTransitions, selectedTransitionId])
  const selectedState = projection?.states.find((item) => item.id === selectedStateId)
  const selectedTransition = projection?.transitions.find((item) => item.instanceId === selectedTransitionId)

  useEffect(() => {
    if (!focusId || !projection) return
    const focusedState = projection.states.find((item) => item.id === focusId)
    if (focusedState) setSelectedStateId(focusedState.id)
    const focused = projection.transitions.find((item) => item.id === focusId || item.instanceId === focusId)
    if (focused) {
      setSelectedTransitionId(focused.instanceId)
      setSelectedStateId(focused.sourceStateId)
    }
  }, [focusId, projection])

  useEffect(() => {
    if (errorDetails(graphQuery.error).code === 'REVISION_CONFLICT') void refresh()
  }, [graphQuery.error])

  function selectRoot(id: string) {
    setRootId(id)
    setStateSearch(id)
    setSelectedStateId(id)
    setSelectedTransitionId('')
    setExpandedIds([id])
  }

  function selectState(id: string) {
    setSelectedStateId(id)
    setSelectedTransitionId('')
  }

  function toggleSelectedBranch() {
    if (!projection || !selectedStateId) return
    setExpandedIds((current) => toggleExpansionBranch(rootId, selectedStateId, current, projection.states))
  }

  function openEditor(kind: 'states' | 'transitions' | 'techniques' | 'reactions', id: string) {
    const returnTo = returnGraphPath({ rootId, mode, direction, depth, focusId: id, expandedIds })
    const params = new URLSearchParams({ entity: id, returnTo })
    navigate(`/authoring/${kind}?${params.toString()}`)
  }

  function openTransitionForm(values: { sourceStateId?: string; destinationStateId?: string }) {
    const formStateId = values.sourceStateId ?? values.destinationStateId
    const returnTo = returnGraphPath({ rootId, mode, direction, depth, expandedIds: formStateId ? [...expandedIds, formStateId] : expandedIds })
    const params = new URLSearchParams({ create: 'true', returnTo })
    if (values.sourceStateId) params.set('sourceStateId', values.sourceStateId)
    if (values.destinationStateId) params.set('destinationStateId', values.destinationStateId)
    navigate(`/authoring/transitions?${params.toString()}`)
  }

  function clearFilters() {
    setPositionId(''); setPerspective(''); setTechniqueCategory(''); setEditorialStatus(''); setLifecycleStatus('')
    setChangeCategory(''); setInitiation(''); setScrambleIntensity(''); setInversion(''); setTechnicalDifficulty('')
  }

  const queryError = graphQuery.error ? errorDetails(graphQuery.error) : null

  return <div className="draft-graph-page">
    <div className="page-heading draft-graph-heading">
      <div><div className="eyebrow">WORKSPACE MOVEMENT MAP · DRAFT ONLY</div><h2>Draft Graph</h2><p className="subtitle">Explore and compare saved workspace relationships. Nothing here changes the active runtime graph.</p></div>
      <div className="draft-graph-heading-meta"><span className="revision-pill">{workspace.name} · r{workspace.revision}</span><Link className="button secondary" to="/authoring/overview">Workspace dashboard</Link></div>
    </div>
    <div className="draft-graph-baseline" role={workspace.baseIsCurrent ? 'status' : 'alert'}>
      <strong>{workspace.baseIsCurrent ? 'Workspace baseline snapshot' : 'Stale workspace baseline'}</strong>
      <span>Canonical version {workspace.baseContentVersion}</span><code>{workspace.baseFingerprint}</code>
      {!workspace.baseIsCurrent && <span>This graph still uses the stored snapshot captured when the workspace was created. It is not a claim about the latest published runtime graph.</span>}
    </div>

    <section className="panel draft-graph-controls" aria-label="Draft graph controls">
      <div className="draft-graph-control-grid">
        <label className="field"><span>Find starting state</span><input aria-label="Search starting state" value={stateSearch} onChange={(event) => setStateSearch(event.target.value)} placeholder="Name or identifier" /></label>
        <label className="field"><span>Starting state</span><select aria-label="Starting state" value={rootId} onChange={(event) => selectRoot(event.target.value)}>
          {rootId && !stateOptions.some((item) => item.id === rootId) && <option value={rootId}>{projection?.states.find((item) => item.id === rootId)?.name ?? rootId} · {rootId}</option>}
          {stateOptions.map((item) => <option key={item.id} value={item.id}>{String((item.record as Record<string, unknown>).name ?? item.id)} · {item.id}</option>)}
        </select></label>
        <label className="field"><span>Graph representation</span><select aria-label="Graph representation" value={mode} onChange={(event) => setMode(event.target.value as Mode)}>
          <option value="BASELINE">Workspace baseline snapshot</option><option value="CANDIDATE">Saved draft candidate</option><option value="COMPARISON">Baseline and candidate comparison</option>
        </select></label>
        <label className="field"><span>Traversal direction</span><select aria-label="Traversal direction" value={direction} onChange={(event) => setDirection(event.target.value as Direction)}>
          {directionOptions.map((item) => <option key={item} value={item}>{readable(item)}</option>)}
        </select></label>
        <label className="field"><span>Movement depth</span><select aria-label="Movement depth" value={depth} onChange={(event) => setDepth(Number(event.target.value))}>
          {[1, 2, 3, 4].map((item) => <option key={item} value={item}>{item} {item === 1 ? 'step' : 'steps'}</option>)}
        </select></label>
      </div>
      <details className="draft-graph-filters"><summary>Graph filters <span>{Object.keys(filters).length ? `${Object.keys(filters).length} active` : 'none active'}</span></summary>
        <p>Filters constrain traversal. The returned edges remain a valid neighborhood in the filtered graph.</p>
        <div className="draft-graph-control-grid">
          <label className="field"><span>Positional family</span><select aria-label="Filter positional family" value={positionId} onChange={(event) => setPositionId(event.target.value)}><option value="">All positions</option>{positionOptions.map((item) => <option key={item.id} value={item.id}>{String((item.record as Record<string, unknown>).name ?? item.id)}</option>)}</select></label>
          <label className="field"><span>Perspective</span><select aria-label="Filter perspective" value={perspective} onChange={(event) => setPerspective(event.target.value)}><option value="">All perspectives</option>{['TOP', 'BOTTOM', 'ATTACKER', 'DEFENDER', 'NEUTRAL'].map((item) => <option key={item}>{readable(item)}</option>)}</select></label>
          <label className="field"><span>Technique category</span><select aria-label="Filter technique category" value={techniqueCategory} onChange={(event) => setTechniqueCategory(event.target.value)}><option value="">All categories</option>{techniqueCategories.map((item) => <option key={item} value={item}>{readable(item)}</option>)}</select></label>
          <label className="field"><span>Editorial status</span><select aria-label="Filter editorial status" value={editorialStatus} onChange={(event) => setEditorialStatus(event.target.value)}><option value="">All editorial statuses</option>{['DRAFT', 'REVIEWED', 'VERIFIED'].map((item) => <option key={item}>{item}</option>)}</select></label>
          <label className="field"><span>Lifecycle</span><select aria-label="Filter lifecycle status" value={lifecycleStatus} onChange={(event) => setLifecycleStatus(event.target.value)}><option value="">All lifecycle statuses</option><option>ACTIVE</option><option>DEPRECATED</option></select></label>
          <label className="field"><span>Change category</span><select aria-label="Filter change category" value={changeCategory} onChange={(event) => setChangeCategory(event.target.value)}><option value="">All changes</option>{['UNCHANGED', 'ADDED', 'MODIFIED', 'DEPRECATED', 'REMOVED', 'REACTIVATED'].map((item) => <option key={item}>{item}</option>)}</select></label>
          <label className="field"><span>Transition initiation</span><select aria-label="Filter transition initiation" value={initiation} onChange={(event) => setInitiation(event.target.value)}><option value="">All transitions</option><option value="INITIATED">Practitioner initiated</option><option value="REACTION">Opponent reaction dependent</option></select></label>
          <label className="field"><span>Scramble intensity</span><select aria-label="Filter scramble intensity" value={scrambleIntensity} onChange={(event) => setScrambleIntensity(event.target.value)}><option value="">All values, including Unknown</option>{[1, 2, 3, 4, 5].map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
          <label className="field"><span>Inversion required</span><select aria-label="Filter inversion requirement" value={inversion} onChange={(event) => setInversion(event.target.value)}><option value="">All values</option><option value="UNKNOWN">Unknown</option><option value="YES">Yes</option><option value="NO">No</option></select></label>
          <label className="field"><span>Technical difficulty</span><select aria-label="Filter technical difficulty" value={technicalDifficulty} onChange={(event) => setTechnicalDifficulty(event.target.value)}><option value="">All values, including Unknown</option>{[1, 2, 3, 4, 5].map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
        </div>
        <button className="text-button" type="button" onClick={clearFilters}>Clear filters</button>
      </details>
    </section>

    <div className="draft-graph-mode-note" role="status">
      {mode === 'BASELINE' && <>Showing the immutable workspace baseline captured from canonical version <strong>{workspace.baseContentVersion}</strong>.</>}
      {mode === 'CANDIDATE' && <>Showing saved candidate revision <strong>r{workspace.revision}</strong>. Deprecations and inactive dependencies cannot be traversed.</>}
      {mode === 'COMPARISON' && <>Historical baseline relationships and proposed candidate relationships are marked separately. Historical edges are unavailable candidate paths.</>}
    </div>

    <div className="draft-graph-layout">
      <section className="panel draft-graph-visual" aria-label="Graph visualization and accessible record list">
        <div className="panel-head"><div><h3>Saved workspace graph</h3><p>{projection ? `${projection.states.length} states · ${visibleTransitions.length} transitions · revision r${projection.workspaceRevision}` : `Revision r${workspace.revision}`}</p></div>
          <div className="draft-graph-actions"><button className="button secondary" type="button" onClick={() => { setExpandedIds(rootId ? [rootId] : []); setSelectedStateId(rootId); setSelectedTransitionId('') }}>Reset branches</button><label className="draft-graph-check"><input type="checkbox" checked={showUnchanged} onChange={(event) => setShowUnchanged(event.target.checked)} />Show unchanged</label></div>
        </div>
        {projection?.truncated && <div className="draft-graph-truncated" role="status">Neighborhood truncated by the {readable(projection.truncationReason ?? 'limit')} limit. Expand a visible state or narrow the traversal filters.</div>}
        {graphQuery.loading && <div className="loading" role="status">Loading revision-consistent graph neighborhood…</div>}
        {queryError && <div className="error-banner" role="alert">{queryError.code === 'REVISION_CONFLICT' ? 'The workspace changed in another session. Refreshing this graph against the newest saved revision.' : `Could not load the draft graph: ${queryError.message}`}{queryError.code === 'REVISION_CONFLICT' && <button className="text-button" onClick={() => void refresh()}>Reload workspace</button>}</div>}
        {!rootId && !stateOptionsQuery.loading && <p className="empty">No states are available in this workspace. Add a state in the States editor to begin a graph.</p>}
        {!projection && !graphQuery.loading && !queryError && rootId && <p className="empty">The graph for this revision is not available yet.</p>}
        {projection && currentConfig && <GraphCanvas
          nodes={nodes}
          edges={edges}
          onNodeSelect={selectState}
          onEdgeSelect={(id) => { setSelectedTransitionId(id); const row = projection.transitions.find((item) => item.instanceId === id); if (row) setSelectedStateId(row.sourceStateId) }}
          onNodeExpand={(id) => { setSelectedStateId(id); setSelectedTransitionId(''); setExpandedIds((current) => toggleExpansionBranch(rootId, id, current, projection.states)) }}
        />}
        <section className="draft-graph-legend" aria-label="Graph change legend"><strong>Change legend</strong>{['UNCHANGED', 'ADDED', 'MODIFIED', 'DEPRECATED', 'REMOVED', 'REACTIVATED'].map((item) => <span key={item} className={`change-key change-${item.toLowerCase()}`}><i aria-hidden="true">{item === 'ADDED' ? '+' : item === 'REMOVED' ? '−' : item === 'DEPRECATED' ? '◌' : item === 'REACTIVATED' ? '↻' : item === 'MODIFIED' ? '✎' : '•'}</i>{readable(item)}</span>)}<span className="change-key"><i aria-hidden="true">⇢</i>Historical edge is dashed and unavailable</span></section>
        <details className="draft-graph-record-list" open><summary>Accessible state and transition list <span>{visibleStates.length} states · {visibleTransitions.length} transitions</span></summary>
          <div className="draft-graph-table-wrap"><table><caption>Visible records in the selected workspace graph revision</caption><thead><tr><th scope="col">Record</th><th scope="col">Movement or context</th><th scope="col">Change</th><th scope="col">Action</th></tr></thead><tbody>
            {visibleStates.map((state) => <tr key={`state-${state.id}`} data-graph-state-id={state.id}><th scope="row">State: {state.name}<small>{state.id}</small></th><td>{state.perspective} · {readable(state.category)} · {state.positionName}{state.terminal ? ' · Terminal' : ''}</td><td>{readable(state.changeCategory)}{!state.available ? ' · unavailable' : ''}</td><td><button className="text-button" onClick={() => selectState(state.id)}>Inspect</button></td></tr>)}
            {visibleTransitions.map((transition) => <tr key={`transition-${transition.instanceId}`} data-graph-transition-id={transition.id} data-graph-instance-id={transition.instanceId}><th scope="row">Transition: {transition.id}<small>{transition.historical ? 'Historical relationship' : 'Saved relationship'}</small></th><td>{transition.sourceStateName} → {transition.reactionName ?? 'Practitioner initiated'} → {transition.techniqueName} → {transition.destinationStateName}</td><td>{readable(transition.changeCategory)}{transition.historical ? ' · historical' : ''}{!transition.available ? ' · unavailable' : ''}</td><td><button className="text-button" onClick={() => { setSelectedTransitionId(transition.instanceId); setSelectedStateId(transition.sourceStateId) }}>Inspect</button></td></tr>)}
            {!visibleStates.length && !visibleTransitions.length && <tr><td colSpan={4}>No graph records match these filters.</td></tr>}
          </tbody></table></div>
        </details>
      </section>

      <aside className="panel draft-graph-inspector" aria-label="Selected graph record details">
        <div className="panel-head"><div><h3>{selectedTransition ? 'Transition details' : 'State details'}</h3><span className="step-label">{projection ? `SAVED r${projection.workspaceRevision}` : 'SAVED DRAFT'}</span></div></div>
        {selectedTransition ? <TransitionDetails
          item={selectedTransition}
          visibleTransitions={visibleTransitions}
          onEdit={() => openEditor('transitions', selectedTransition.id)}
          onEditRelated={(kind, id) => openEditor(kind, id)}
          onInspectTransition={(id) => { setSelectedTransitionId(id); const row = projection?.transitions.find((item) => item.instanceId === id); if (row) setSelectedStateId(row.sourceStateId) }}
          onCreateIncoming={() => openTransitionForm({ destinationStateId: selectedTransition.destinationStateId })}
        /> : selectedState ? <StateDetails
          item={selectedState}
          visibleTransitions={visibleTransitions}
          expanded={expandedIds.includes(selectedState.id)}
          onToggle={toggleSelectedBranch}
          onEdit={() => openEditor('states', selectedState.id)}
          onCreateOutgoing={() => openTransitionForm({ sourceStateId: selectedState.id })}
          onCreateIncoming={() => openTransitionForm({ destinationStateId: selectedState.id })}
          onInspectTransition={(id) => { setSelectedTransitionId(id); setSelectedStateId(selectedState.id) }}
        /> : <p className="empty">Select a state or transition in the graph or accessible list.</p>}
      </aside>
    </div>
  </div>
}

function StateDetails({ item, visibleTransitions, expanded, onToggle, onEdit, onCreateOutgoing, onCreateIncoming, onInspectTransition }: {
  item: GraphState
  visibleTransitions: GraphTransition[]
  expanded: boolean
  onToggle: () => void
  onEdit: () => void
  onCreateOutgoing: () => void
  onCreateIncoming: () => void
  onInspectTransition: (id: string) => void
}) {
  const incoming = visibleTransitions.filter((edge) => edge.destinationStateId === item.id)
  const outgoing = visibleTransitions.filter((edge) => edge.sourceStateId === item.id)
  return <div className="draft-graph-detail-body">
    <div className={`draft-detail-status change-${item.changeCategory.toLowerCase()}`}>{readable(item.changeCategory)} · {item.lifecycleStatus}{item.available ? '' : ' · unavailable'}</div>
    <h4>{item.name}</h4><code>{item.id}</code>
    <dl className="detail-list"><div><dt>Positional family</dt><dd>{item.positionName} ({item.positionId})</dd></div><div><dt>Perspective</dt><dd>{readable(item.perspective)}</dd></div><div><dt>State category</dt><dd>{readable(item.category)}</dd></div><div><dt>Control objective</dt><dd>{item.controlObjective || 'Not recorded'}</dd></div><div><dt>Editorial status</dt><dd>{item.editorialStatus}</dd></div><div><dt>Lifecycle status</dt><dd>{item.lifecycleStatus}</dd></div><div><dt>Terminal state</dt><dd>{item.terminal ? 'Yes · no outgoing movement' : 'No'}</dd></div></dl>
    <TextList title="Recognition cues" values={item.recognitionCues} />
    {item.findings.length > 0 && <FindingPanel findings={item.findings} />}
    <div className="draft-graph-detail-actions"><button className="button secondary" onClick={onEdit}>Open state editor</button><button className="button primary" disabled={item.terminal || !item.available} onClick={onCreateOutgoing}>Create outgoing transition</button><button className="button secondary" onClick={onCreateIncoming}>Create incoming transition</button><button className="button secondary" onClick={onToggle}>{expanded ? 'Collapse branch' : 'Expand branch'}</button><Link className="text-button" to="/authoring/validation">Review validation findings</Link></div>
    <TransitionGroup title={`Incoming transitions (${incoming.length})`} transitions={incoming} onInspect={onInspectTransition} />
    <TransitionGroup title={`Outgoing transitions (${outgoing.length})`} transitions={outgoing} onInspect={onInspectTransition} />
  </div>
}

function TransitionDetails({ item, visibleTransitions, onEdit, onEditRelated, onInspectTransition, onCreateIncoming }: {
  item: GraphTransition
  visibleTransitions: GraphTransition[]
  onEdit: () => void
  onEditRelated: (kind: 'states' | 'techniques' | 'reactions', id: string) => void
  onInspectTransition: (id: string) => void
  onCreateIncoming: () => void
}) {
  const competitors = visibleTransitions.filter((edge) => edge.sourceStateId === item.sourceStateId && edge.instanceId !== item.instanceId)
  const followups = visibleTransitions.filter((edge) => edge.sourceStateId === item.destinationStateId)
  const before = item.baselineRecord && typeof item.baselineRecord === 'object' ? item.baselineRecord as Record<string, unknown> : null
  const after = item.candidateRecord && typeof item.candidateRecord === 'object' ? item.candidateRecord as Record<string, unknown> : null
  return <div className="draft-graph-detail-body">
    <div className={`draft-detail-status change-${item.changeCategory.toLowerCase()}`}>{readable(item.changeCategory)} · {item.lifecycleStatus}{item.historical ? ' · historical relationship' : ''}{item.available ? '' : ' · unavailable in candidate'}</div>
    <h4>{item.techniqueName}</h4><code>{item.id}</code>
    <div className="transition-summary draft-saved-summary"><strong>{item.sourceStateName} <span>→</span> {item.reactionName ?? 'Practitioner initiated'} <span>→</span> {item.techniqueName} <span>→</span> {item.destinationStateName}</strong><small>Saved graph revision {item.id.includes(':') ? 'comparison' : 'current workspace'}</small></div>
    {item.historical && <p className="draft-graph-truncated">This dashed edge is a historical workspace-baseline relationship. The candidate relationship, if present, is shown separately and is the only proposed movement.</p>}
    {item.changeCategory === 'MODIFIED' && before && after && <details open className="draft-transition-diff"><summary>Previous and proposed values</summary><dl className="detail-list"><div><dt>Previous destination</dt><dd>{String(before.destination_state_id ?? 'Not recorded')}</dd></div><div><dt>Proposed destination</dt><dd>{String(after.destination_state_id ?? 'Not recorded')}</dd></div><div><dt>Previous source</dt><dd>{String(before.source_state_id ?? 'Not recorded')}</dd></div><div><dt>Proposed source</dt><dd>{String(after.source_state_id ?? 'Not recorded')}</dd></div></dl></details>}
    <dl className="detail-list"><div><dt>Source state</dt><dd><button className="text-button" onClick={() => onEditRelated('states', item.sourceStateId)}>{item.sourceStateName} · {item.sourceStateId}</button></dd></div><div><dt>Opponent reaction</dt><dd>{item.reactionId ? <button className="text-button" onClick={() => onEditRelated('reactions', item.reactionId!)}>{item.reactionName} · {item.reactionId}</button> : 'Practitioner initiated'}</dd></div><div><dt>Technique</dt><dd><button className="text-button" onClick={() => onEditRelated('techniques', item.techniqueId)}>{item.techniqueName} · {item.techniqueId}</button></dd></div><div><dt>Conditional destination</dt><dd><button className="text-button" onClick={() => onEditRelated('states', item.destinationStateId)}>{item.destinationStateName} · {item.destinationStateId}</button></dd></div><div><dt>Editorial status</dt><dd>{item.editorialStatus}</dd></div><div><dt>Lifecycle status</dt><dd>{item.lifecycleStatus}</dd></div><div><dt>Change category</dt><dd>{readable(item.changeCategory)}</dd></div></dl>
    <TextList title="Prerequisites" values={item.prerequisiteIds} /><TextList title="Recognition cues" values={item.recognitionCues} />
    <TextList title="Execution notes" values={item.executionNotes ? [item.executionNotes] : []} /><TextList title="Expected outcome" values={item.expectedOutcome ? [item.expectedOutcome] : []} /><TextList title="Failure considerations" values={item.failureConsiderations ? [item.failureConsiderations] : []} />
    <dl className="detail-list"><div><dt>Scramble intensity</dt><dd>{item.scrambleIntensity ?? 'Unknown'}</dd></div><div><dt>Energy demand</dt><dd>{item.energyDemand ?? 'Unknown'}</dd></div><div><dt>Technical difficulty</dt><dd>{item.technicalDifficulty ?? 'Unknown'}</dd></div><div><dt>Flexibility demand</dt><dd>{item.flexibilityDemand ?? 'Unknown'}</dd></div><div><dt>Inversion required</dt><dd>{item.inversionRequired === null ? 'Unknown' : item.inversionRequired ? 'Yes' : 'No'}</dd></div><div><dt>Spinal loading</dt><dd>{item.spinalLoading ?? 'Unknown'}</dd></div><div><dt>Positional commitment</dt><dd>{item.positionalCommitment ?? 'Unknown'}</dd></div></dl>
    {item.findings.length > 0 && <FindingPanel findings={item.findings} />}
    <div className="draft-graph-detail-actions"><button className="button primary" onClick={onEdit}>Open transition editor</button><button className="button secondary" onClick={onCreateIncoming}>Create incoming transition</button><Link className="text-button" to="/authoring/validation">Review validation findings</Link></div>
    <TransitionGroup title={`Other actions from source (${competitors.length})`} transitions={competitors} onInspect={onInspectTransition} />
    <TransitionGroup title={`Saved follow-ups from destination (${followups.length})`} transitions={followups} onInspect={onInspectTransition} />
  </div>
}

function TextList({ title, values }: { title: string; values: string[] }) {
  return <section className="draft-detail-list"><h5>{title}</h5>{values.length ? <ul>{values.map((item, index) => <li key={`${item}-${index}`}>{item}</li>)}</ul> : <p>Not recorded</p>}</section>
}

function FindingPanel({ findings }: { findings: GraphState['findings'] }) {
  return <section className="draft-graph-findings"><h5>Validation findings at this revision</h5>{findings.map((finding, index) => <article key={`${finding.code}-${index}`}><strong>{finding.severity} · {readable(finding.code)}</strong><p>{finding.message}</p><small>{finding.fieldPath}</small></article>)}</section>
}

function TransitionGroup({ title, transitions, onInspect }: { title: string; transitions: GraphTransition[]; onInspect: (id: string) => void }) {
  return <details className="draft-related-transitions"><summary>{title}</summary>{transitions.length ? <ul>{transitions.map((item) => <li key={item.instanceId}><button className="text-button" type="button" onClick={() => onInspect(item.instanceId)}>{item.techniqueName} · {item.id}{item.historical ? ' · Historical' : ''}</button></li>)}</ul> : <p>No visible transitions.</p>}</details>
}

export function DraftGraphExplorer(props: { workspace: WorkspaceSummary; refresh: () => Promise<unknown> }) {
  return <ReactFlowProvider><DraftGraphInner {...props} /></ReactFlowProvider>
}
