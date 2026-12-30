import { gql, useQuery } from '@apollo/client'
import { useSearchParams } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { ResponseList } from './ResponseList'
import { appendHistory, resetHistory, startHistory, truncateHistory, type HistoryEntry } from './movementHistory'

const CURRICULUM = gql`query Curriculum { positions { id name category description } states { id name perspective category description controlObjective terminal position{id} } }`
const EXPLORE = gql`query Explore($id: ID!) { state(id:$id) { id name description perspective category controlObjective recognitionCues terminal position{id} transitions { id description executionNotes expectedOutcome failureConsiderations scrambleIntensity energyDemand technique { id name category description executionCues } reaction { id name category visualCues tactileCues } prerequisites { id name description } destination { id name perspective category description controlObjective terminal position{id} } } } }`

type State = { id:string; name:string; perspective:string; category:string; description:string; controlObjective:string; terminal:boolean; position?:{id:string} }
type Position = { id:string; name:string; category:string; description:string }
type Transition = { id:string; description:string; executionNotes:string; expectedOutcome:string; failureConsiderations:string; scrambleIntensity:number|null; energyDemand:number|null; technique:{id:string;name:string;category:string;description:string;executionCues:string[]}; reaction:{id:string;name:string;category:string;visualCues:string[];tactileCues:string[]}|null; prerequisites:{id:string;name:string;description:string}[]; destination:State }
type ExploreResult = { state:(State & {recognitionCues:string[];transitions:Transition[]})|null }
type Curriculum = {positions:Position[];states:State[]}
type History = HistoryEntry<State, Transition>

export function MovementExplorer() {
  const [searchParams] = useSearchParams()
  const requestedStateId = searchParams.get('state')
  const curriculum=useQuery<Curriculum>(CURRICULUM)
  const [selectedPosition,setSelectedPosition]=useState('closed-guard')
  const positionStates=curriculum.data?.states.filter(s=>s.position?.id===selectedPosition) ?? []
  const requestedState=curriculum.data?.states.find(s=>s.id===requestedStateId)
  const initial=requestedState ?? positionStates.find(s=>s.id==='closed-guard-bottom') ?? positionStates[0]
  const [current,setCurrent]=useState<State|undefined>(initial)
  const [history,setHistory]=useState<History[]>(initial?startHistory<State,Transition>(initial):[])
  const [reactionId,setReactionId]=useState<string|null>(null)
  const {data,loading,error}=useQuery<ExploreResult>(EXPLORE,{variables:{id:current?.id ?? initial?.id},skip:!current&&!initial})
  const state=data?.state
  const transitions=state?.transitions ?? []
  const reactions=Array.from(new Map(transitions.filter(t=>t.reaction).map(t=>[t.reaction!.id,t.reaction!])).values())
  const visible=transitions.filter(t=>!reactionId || t.reaction?.id===reactionId)

  useEffect(()=>{if(!current&&initial){setCurrent(initial);setHistory(startHistory<State,Transition>(initial))}},[current,initial])
  useEffect(()=>{
    if(requestedState){setCurrent(requestedState);setHistory(startHistory<State,Transition>(requestedState));setSelectedPosition(requestedState.position?.id??'closed-guard');setReactionId(null)}
  },[requestedState])

  function changePosition(id:string) {
    setSelectedPosition(id)
    const next=curriculum.data?.states.find(s=>s.position?.id===id)
    if(next){setCurrent(next);setHistory(startHistory<State,Transition>(next));setReactionId(null)}
  }
  function choose(t:Transition) {
    setCurrent(t.destination)
    setHistory(items=>appendHistory(items,t))
    if(t.destination.position?.id)setSelectedPosition(t.destination.position.id)
    setReactionId(null)
  }
  function chooseById(id:string) {const transition=transitions.find(item=>item.id===id);if(transition)choose(transition)}
  function goTo(index:number) {const next=truncateHistory(history,index);const state=next.at(-1)?.state;setHistory(next);setCurrent(state);if(state?.position?.id)setSelectedPosition(state.position.id);setReactionId(null)}
  function reset(){const next=resetHistory(history,initial);const first=next[0]?.state;if(first){setCurrent(first);setHistory(next);setReactionId(null)}}
  function copyChain(){const text=history.map((h,i)=>`${i?`${h.transition?.reaction?.name ?? 'Decision'} → ${h.transition?.technique.name} → `:''}${h.state.name}`).join('\n');void navigator.clipboard?.writeText(text)}

  if(curriculum.loading) return <div className="loading">Loading curriculum from the knowledge graph…</div>
  if(curriculum.error) return <div className="page"><div className="error-banner" role="alert">Could not load the graph. Check that the API and Neo4j are ready. {curriculum.error.message}</div></div>

  return <div className="page">
    <div className="page-heading"><div><div className="eyebrow">DECISION PRACTICE · 01</div><h1>Movement Explorer</h1><p className="subtitle">Read the exchange. Choose your response. Follow the position as it changes.</p></div><div className="pill">● &nbsp; GRAPH CONNECTED</div></div>
    <div className="layout">
      <section className="panel start-panel"><div className="panel-head"><h2>Start your round</h2><span className="step-label">SETUP</span></div><div className="panel-body">
        <div className="field-group"><label className="field-label" htmlFor="position">Position family</label><select className="select" id="position" value={selectedPosition} onChange={e=>changePosition(e.target.value)}>{curriculum.data?.positions.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
        <div className="field-group"><label className="field-label" htmlFor="state">Starting state</label><select className="select" id="state" value={current?.id ?? ''} onChange={e=>{const next=curriculum.data?.states.find(s=>s.id===e.target.value);if(next){setCurrent(next);setHistory(startHistory<State,Transition>(next));setReactionId(null)}}}>{positionStates.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select><p className="helper">Choose a clear state and perspective to begin.</p></div>
        <div className="start-card"><small>TRAINING LENS</small><strong>Recognize before reacting</strong><p>Look for weight, posture and control changes before choosing a technique.</p></div>
      </div></section>
      <section className="panel current-panel"><div className="panel-head"><h2>Current state</h2><span className="step-label">{state?.perspective ?? 'POSITION'}</span></div><div className="panel-body">
        {loading&&!state?<div className="loading">Retrieving state…</div>:error?<div className="error-banner" role="alert">State unavailable: {error.message}</div>:state?<>
          <div className="state-title"><div className="state-glyph">⌖</div><div><h2>{state.name}</h2><div className="state-sub">{state.category.replaceAll('_',' ')} · {state.perspective}</div></div></div>
          <p className="state-description">{state.description}</p>
          <div className="objective"><b>CONTROL OBJECTIVE</b>{state.controlObjective || 'Build a stable connection, then read the next response.'}</div>
          {state.recognitionCues.length>0&&<><div className="section-label">RECOGNITION CUES</div><p className="helper">{state.recognitionCues.join(' · ')}</p></>}
          <div className="section-label">WHAT DOES YOUR PARTNER DO?</div>
          {reactions.length>0?<div className="reaction-list"><button className={`reaction-chip ${!reactionId?'selected':''}`} onClick={()=>setReactionId(null)}><span>ANY RESPONSE</span>Show all options</button>{reactions.map(r=><button key={r.id} className={`reaction-chip ${reactionId===r.id?'selected':''}`} onClick={()=>setReactionId(reactionId===r.id?null:r.id)}><span>{r.category.replaceAll('_',' ')}</span>{r.name}</button>)}</div>:<div className="empty">{state.terminal?'Terminal outcome reached.':'No documented transitions from this state yet. This may reflect incomplete curriculum coverage.'}</div>}
        </>:<div className="empty">Choose a starting state to explore.</div>}
      </div></section>
      <section className="panel options-panel"><div className="panel-head"><h2>Available responses</h2><span className="step-label">{visible.length} OPTIONS</span></div><div className="panel-body">
        <ResponseList transitions={transitions} reactionId={reactionId} onChoose={chooseById}/>
      </div></section>
    </div>
    <section className="panel history"><div className="history-label">MOVEMENT CHAIN</div><div className="history-items">{history.map((h,i)=><span key={`${h.state.id}-${i}`} style={{display:'contents'}}>{i>0&&<span className="history-arrow">→</span>}<button className={`history-item ${i===history.length-1?'current':''}`} onClick={()=>goTo(i)} title={h.transition?`${h.transition.reaction?.name ?? 'Decision'} · ${h.transition.technique.name}`:undefined}>{h.state.name}</button></span>)}</div><button className="text-button" onClick={copyChain}>Copy</button><button className="text-button" onClick={reset}>Reset</button></section>
  </div>
}
