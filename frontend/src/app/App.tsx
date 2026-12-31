import { lazy, Suspense, useEffect, useState } from 'react'
import { NavLink, Route, Routes } from 'react-router-dom'
const MovementExplorer = lazy(() =>
  import('../features/movement-explorer/MovementExplorer').then((module) => ({
    default: module.MovementExplorer,
  })),
)
const GraphExplorer = lazy(() =>
  import('../features/graph-explorer/GraphExplorer').then((module) => ({
    default: module.GraphExplorer,
  })),
)
const PositionLibrary = lazy(() =>
  import('../pages/LibraryPages').then((module) => ({ default: module.PositionLibrary })),
)
const TechniqueLibrary = lazy(() =>
  import('../pages/LibraryPages').then((module) => ({ default: module.TechniqueLibrary })),
)
const AuthoringStudio = lazy(() =>
  import('../features/authoring/AuthoringStudio').then((module) => ({ default: module.AuthoringStudio })),
)

const nav = [{ to: '/', label: 'Movement lab', icon: '↗' }, { to: '/graph', label: 'Graph explorer', icon: '◉' }, { to: '/positions', label: 'Positions', icon: '▦' }, { to: '/techniques', label: 'Techniques', icon: '⌁' }, { to: '/authoring/overview', label: 'Authoring Studio', icon: '✎' }]

export default function App() {
  const [dark,setDark]=useState(false)
  useEffect(()=>{document.documentElement.dataset.theme=dark?'dark':'light'},[dark])
  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark">B<span>·</span></div><div><strong>Decision Lab</strong><small>GRAPPLING SYSTEMS</small></div></div>
      <div className="workspace-label">WORKSPACE</div>
      <nav>{nav.map(item => <NavLink key={item.to} to={item.to} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}><span className="nav-icon">{item.icon}</span>{item.label}</NavLink>)}</nav>
      <div className="sidebar-bottom"><div className="status-dot"/> CURRICULUM · DRAFT<br/><small>v0.1 · NO-GI FOCUS</small></div>
    </aside>
    <main className="main-area">
      <header className="topbar"><div className="crumb"><span>LAB</span><b>/</b><strong>Explore</strong></div><div className="top-actions"><span className="desktop-only">INTERMEDIATE CURRICULUM</span><button className="theme-toggle" aria-label={dark?'Switch to light theme':'Switch to dark theme'} onClick={()=>setDark(value=>!value)}>{dark?'☼':'◐'}</button><div className="avatar">K</div></div></header>
      <Suspense fallback={<div className="page loading" role="status">Loading view…</div>}>
        <Routes>
          <Route path="/" element={<MovementExplorer />} />
          <Route path="/graph" element={<GraphExplorer />} />
          <Route path="/positions" element={<PositionLibrary />} />
          <Route path="/techniques" element={<TechniqueLibrary />} />
          <Route path="/authoring/*" element={<AuthoringStudio />} />
          <Route path="*" element={<MovementExplorer />} />
        </Routes>
      </Suspense>
    </main>
  </div>
}
