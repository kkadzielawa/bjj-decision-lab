import { gql, useApolloClient, useQuery } from '@apollo/client'
import {
  Background,
  BaseEdge,
  Controls,
  EdgeLabelRenderer,
  MarkerType,
  MiniMap,
  ReactFlow,
  type Edge,
  type EdgeProps,
  type Node,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { buildTransitionEdgeDetails, mergeGraphNeighborhoods } from './graphModel'
import { layoutGraph } from './graphLayout'

const DATA = gql`
  query GraphNeighborhood($id: ID!, $depth: Int!, $category: String, $direction: String!) {
    graphNeighborhood(stateId: $id, depth: $depth, category: $category, direction: $direction) {
      truncated
      states {
        id name description perspective category controlObjective recognitionCues terminal
        editorialStatus lifecycleStatus position { id name }
      }
      transitions {
        transition {
          id description recognitionCues executionNotes expectedOutcome failureConsiderations
          scrambleIntensity energyDemand technicalDifficulty inversionRequired editorialStatus lifecycleStatus
          source { id name }
          destination { id name perspective category description controlObjective terminal position { id name } }
          technique { id name category description executionCues }
          reaction { id name category description visualCues tactileCues }
          prerequisites { id name description }
        }
      }
    }
  }
`

const CURRICULUM = gql`
  query GraphStarts {
    states { id name perspective category }
  }
`

type State = {
  id: string
  name: string
  description: string
  perspective: string
  category: string
  controlObjective: string
  recognitionCues: string[]
  terminal: boolean
  editorialStatus: string
  lifecycleStatus: string
  position: { id: string; name: string } | null
}
type Technique = {
  id: string
  name: string
  category: string
  description: string
  executionCues: string[]
}
type Reaction = {
  id: string
  name: string
  category: string
  description: string
  visualCues: string[]
  tactileCues: string[]
}
type Transition = {
  id: string
  description: string
  recognitionCues: string[]
  executionNotes: string
  expectedOutcome: string
  failureConsiderations: string
  scrambleIntensity: number | null
  energyDemand: number | null
  technicalDifficulty: number | null
  inversionRequired: boolean | null
  editorialStatus: string
  lifecycleStatus: string
  source: { id: string; name: string }
  destination: State
  technique: Technique
  reaction: Reaction | null
  prerequisites: { id: string; name: string; description: string }[]
}
type Neighborhood = { truncated: boolean; states: State[]; transitions: { transition: Transition }[] }
type GraphData = { graphNeighborhood: Neighborhood }
type EdgeData = { parallelOffset: number; shortLabel: string; labelVisible: boolean }
type GraphEdge = Edge<EdgeData, 'parallel-transition'>
type GraphNodeData = { label: ReactNode; expanded: boolean }

function ParallelTransitionEdge(props: EdgeProps<GraphEdge>) {
  const { id, sourceX, sourceY, targetX, targetY, data, markerEnd, style, selected } = props
  const offset = data?.parallelOffset ?? 0
  const samePoint = Math.abs(sourceX - targetX) < 2 && Math.abs(sourceY - targetY) < 2
  const sweep = samePoint ? 65 : offset
  const side = targetX >= sourceX ? 1 : -1
  const path = samePoint
    ? `M ${sourceX} ${sourceY} C ${sourceX + 75} ${sourceY - 70} ${sourceX - 75} ${sourceY - 70} ${targetX} ${targetY}`
    : `M ${sourceX} ${sourceY} C ${sourceX + (targetX - sourceX) * 0.35 + side * Math.abs(sweep) * 0.35} ${sourceY + sweep} ${sourceX + (targetX - sourceX) * 0.65 + side * Math.abs(sweep) * 0.35} ${targetY + sweep} ${targetX} ${targetY}`
  const labelX = (sourceX + targetX) / 2 + (samePoint ? 0 : side * Math.abs(sweep) * 0.2)
  const labelY = (sourceY + targetY) / 2 + (samePoint ? -75 : sweep)
  const labelVisible = data?.labelVisible || selected

  return (
    <>
      <BaseEdge id={id} path={path} markerEnd={markerEnd} style={style} />
      {labelVisible && (
        <EdgeLabelRenderer>
          <div
            className="graph-edge-label nodrag nopan"
            style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)` }}
          >
            {data?.shortLabel}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  )
}

const edgeTypes = { 'parallel-transition': ParallelTransitionEdge }
const MAX_EXPANDED_BRANCHES = 10

export function GraphExplorer() {
  const client = useApolloClient()
  const curriculum = useQuery<{ states: Pick<State, 'id' | 'name' | 'perspective' | 'category'>[] }>(CURRICULUM)
  const [start, setStart] = useState('closed-guard-bottom')
  const [depth, setDepth] = useState(2)
  const [category, setCategory] = useState('')
  const [direction, setDirection] = useState('OUTGOING')
  const [expandedStates, setExpandedStates] = useState<Set<string>>(() => new Set(['closed-guard-bottom']))
  const [selectedState, setSelectedState] = useState('closed-guard-bottom')
  const [selectedTransitionId, setSelectedTransitionId] = useState<string | null>(null)
  const [neighborhood, setNeighborhood] = useState<Neighborhood>({ states: [], transitions: [], truncated: false })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const expandedKey = [...expandedStates].sort().join('|')
  useEffect(() => {
    let current = true
    const branchIds = expandedKey ? expandedKey.split('|') : []
    if (branchIds.length === 0) {
      setSelectedState(start)
      setNeighborhood((current) => {
        const root = current.states.find((state) => state.id === start)
        return { states: root ? [root] : [], transitions: [], truncated: false }
      })
      setLoading(false)
      return () => { current = false }
    }
    setLoading(true)
    setError(null)
    Promise.all(
      branchIds.map((id) =>
        client.query<GraphData>({
          query: DATA,
          variables: { id, depth: id === start ? depth : 1, category: category || null, direction },
          fetchPolicy: 'network-only',
        }),
      ),
    )
      .then((results) => {
        if (!current) return
        setNeighborhood(mergeGraphNeighborhoods(results.map((result) => result.data.graphNeighborhood)))
      })
      .catch((reason: unknown) => {
        if (current) setError(reason instanceof Error ? reason.message : String(reason))
      })
      .finally(() => { if (current) setLoading(false) })
    return () => { current = false }
  }, [client, expandedKey, start, depth, category, direction])

  const states = neighborhood.states
  const transitions = neighborhood.transitions.map((item) => item.transition)
  const selectedTransition = transitions.find((item) => item.id === selectedTransitionId)
  const positions = useMemo(() => layoutGraph(states, transitions, start), [states, transitions, start])
  const nodes = useMemo<Node<GraphNodeData>[]>(
    () => states.map((state) => ({
      id: state.id,
      position: positions.get(state.id) ?? { x: 45, y: 55 },
      data: {
        expanded: expandedStates.has(state.id),
        label: (
          <div
            className={`graph-state ${state.perspective.toLowerCase()} ${state.category.includes('ATTACK') || state.category.includes('TRANSITION') ? 'attack' : ''} ${state.category.includes('RECOVERY') ? 'defense' : ''}`}
            onClick={() => { setSelectedState(state.id); setSelectedTransitionId(null) }}
          >
            <strong>{state.name}</strong>
            <span>{state.perspective} · {state.category.replaceAll('_', ' ')}</span>
          </div>
        ),
      },
      type: 'default',
      style: { width: 190, padding: 0, border: 0, background: 'transparent' },
    })),
    [states, positions, expandedStates],
  )
  const edges = useMemo<GraphEdge[]>(() => {
    return buildTransitionEdgeDetails(transitions).map((detail) => ({
      ...detail,
      type: 'parallel-transition',
      data: {
        parallelOffset: detail.parallelOffset,
        shortLabel: detail.shortLabel,
        labelVisible: detail.labelVisible,
      },
      markerEnd: {
        type: MarkerType.ArrowClosed,
        color: selectedTransitionId === detail.id ? '#537f25' : '#83917f',
      },
      style: {
        stroke: selectedTransitionId === detail.id ? '#537f25' : '#83917f',
        strokeWidth: selectedTransitionId === detail.id ? 2.8 : 1.6,
      },
    }))
  }, [transitions, selectedTransitionId])

  function changeStart(stateId: string) {
    setStart(stateId)
    setSelectedState(stateId)
    setSelectedTransitionId(null)
    setExpandedStates(new Set([stateId]))
  }

  function toggleBranch() {
    setExpandedStates((current) => {
      const next = new Set(current)
      if (next.has(selectedState)) next.delete(selectedState)
      else if (next.size < MAX_EXPANDED_BRANCHES) next.add(selectedState)
      return next
    })
    setSelectedTransitionId(null)
  }

  const selectedStateData = states.find((state) => state.id === selectedState)
  const branchExpanded = expandedStates.has(selectedState)

  return (
    <div className="page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">KNOWLEDGE MAP · 02</div>
          <h1>Graph Explorer</h1>
          <p className="subtitle">Expand a bounded neighborhood to see how states connect through reactions and techniques.</p>
        </div>
        <div className="legend"><span><i style={{ background: '#75a7d5' }} />TOP</span><span><i style={{ background: '#80b878' }} />BOTTOM</span><span><i style={{ background: '#a588ca' }} />TRANSITION</span></div>
      </div>
      <section className="panel">
        <div className="panel-head graph-head">
          <h2>State neighborhood</h2>
          <div className="graph-toolbar">
            <select className="select" aria-label="Starting state" style={{ width: 240 }} value={start} onChange={(event) => changeStart(event.target.value)}>
              {curriculum.data?.states.map((state) => <option key={state.id} value={state.id}>{state.name}</option>)}
            </select>
            <select className="select" style={{ width: 120 }} aria-label="Transition direction" value={direction} onChange={(event) => setDirection(event.target.value)}>
              <option value="OUTGOING">Outgoing</option><option value="INCOMING">Incoming</option><option value="BOTH">Both directions</option>
            </select>
            <select className="select" aria-label="Neighborhood depth" style={{ width: 100 }} value={depth} onChange={(event) => setDepth(Number(event.target.value))}>
              <option value={1}>1 step</option><option value={2}>2 steps</option><option value={3}>3 steps</option><option value={4}>4 steps</option>
            </select>
            <select className="select" aria-label="Technique category" style={{ width: 145 }} value={category} onChange={(event) => setCategory(event.target.value)}>
              <option value="">All techniques</option>
              {['SWEEP', 'SUBMISSION', 'BACK_TAKE', 'ESCAPE', 'RECOVERY', 'GUARD_PASS', 'POSITIONAL_ADVANCE'].map((value) => <option key={value} value={value}>{value.replaceAll('_', ' ')}</option>)}
            </select>
          </div>
        </div>
        <div className="graph-layout">
          <div className="graph-workspace">
            {loading ? <div className="loading">Expanding graph neighborhood…</div> : error ? <div className="error-banner" role="alert">Graph query failed: {error}</div> : (
              <ReactFlow
                nodes={nodes}
                edges={edges}
                edgeTypes={edgeTypes}
                fitView
                fitViewOptions={{ padding: 0.2 }}
                nodesDraggable
                nodesConnectable={false}
                onNodeClick={(_, node) => { setSelectedState(node.id); setSelectedTransitionId(null) }}
                onEdgeClick={(_, edge) => setSelectedTransitionId(edge.id)}
                proOptions={{ hideAttribution: true }}
              >
                <Background color="#dce3de" gap={20} />
                <Controls showFitView />
                <MiniMap pannable zoomable nodeColor={(node) => String((node.data.label as { props?: { className?: string } })?.props?.className ?? '').includes('top') ? '#75a7d5' : '#80b878'} />
              </ReactFlow>
            )}
          </div>
          <aside className="panel graph-inspector" aria-label="Graph details">
            <div className="panel-head"><h2>{selectedTransition ? 'Transition details' : 'Selected state'}</h2></div>
            <div className="panel-body">
              {selectedTransition ? (
                <>
                  <div className="inspector-route"><b>FROM</b><Link to={`/?state=${selectedTransition.source.id}`}>{selectedTransition.source.name}</Link></div>
                  {selectedTransition.reaction && <div className="inspector-block"><b>PARTNER RESPONSE</b><strong>{selectedTransition.reaction.name}</strong><p>{selectedTransition.reaction.description}</p>{selectedTransition.reaction.visualCues.length > 0 && <p>{selectedTransition.reaction.visualCues.join(' · ')}</p>}</div>}
                  <div className="inspector-block"><b>TECHNIQUE</b><Link to={`/techniques?technique=${selectedTransition.technique.id}`}>{selectedTransition.technique.name}</Link><p>{selectedTransition.technique.description}</p></div>
                  <div className="inspector-block"><b>TO</b><Link to={`/?state=${selectedTransition.destination.id}`}>{selectedTransition.destination.name}</Link></div>
                  {selectedTransition.prerequisites.length > 0 && <div className="inspector-block"><b>PREREQUISITES</b><p>{selectedTransition.prerequisites.map((item) => item.name).join(', ')}</p></div>}
                  {selectedTransition.recognitionCues.length > 0 && <div className="inspector-block"><b>RECOGNITION CUES</b><p>{selectedTransition.recognitionCues.join(' · ')}</p></div>}
                  <div className="inspector-block"><b>EXECUTION NOTES</b><p>{selectedTransition.executionNotes || 'No execution notes documented.'}</p></div>
                  <div className="inspector-block"><b>FAILURE CONSIDERATIONS</b><p>{selectedTransition.failureConsiderations || 'No failure considerations documented.'}</p></div>
                  <div className="inspector-block"><b>MOVEMENT CHARACTERISTICS</b><p>Scramble {selectedTransition.scrambleIntensity ?? 'unknown'} · Energy {selectedTransition.energyDemand ?? 'unknown'} · Difficulty {selectedTransition.technicalDifficulty ?? 'unknown'} · Inversion {selectedTransition.inversionRequired === null ? 'unknown' : selectedTransition.inversionRequired ? 'required' : 'not required'}</p></div>
                  <div className="inspector-status">{selectedTransition.editorialStatus} · {selectedTransition.lifecycleStatus} · <code>{selectedTransition.id}</code></div>
                  <Link className="button-link" to={`/?state=${selectedTransition.destination.id}`}>Continue in Movement Explorer</Link>
                </>
              ) : selectedStateData ? (
                <>
                  <div className="inspector-block"><b>STATE</b><strong>{selectedStateData.name}</strong><p>{selectedStateData.description}</p></div>
                  <div className="inspector-block"><b>CONTROL OBJECTIVE</b><p>{selectedStateData.controlObjective || 'Not documented.'}</p></div>
                  <div className="inspector-status">{selectedStateData.editorialStatus} · {selectedStateData.lifecycleStatus}{selectedStateData.terminal ? ' · TERMINAL' : ''}</div>
                  <button className="text-button graph-branch-button" onClick={toggleBranch} disabled={!branchExpanded && expandedStates.size >= MAX_EXPANDED_BRANCHES}>
                    {branchExpanded ? 'Collapse this branch' : 'Expand this branch'}
                  </button>
                  <div className="helper">{expandedStates.size}/{MAX_EXPANDED_BRANCHES} branches open. Shared states stay visible while another open branch reaches them.</div>
                </>
              ) : <div className="empty">Select a state or transition to inspect graph content.</div>}
            </div>
          </aside>
        </div>
        <div className="panel-body graph-help">
          {states.length} states · {transitions.length} contextual transitions{neighborhood.truncated ? ' · neighborhood capped' : ''} · Select nodes to inspect and open branches.
        </div>
      </section>
    </div>
  )
}
