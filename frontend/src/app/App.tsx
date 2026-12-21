import { useEffect, useState } from 'react'
import { NavLink, Route, Routes } from 'react-router-dom'
import { MovementExplorer } from '../features/movement-explorer/MovementExplorer'
import { GraphExplorer } from '../features/graph-explorer/GraphExplorer'
import { PositionLibrary, TechniqueLibrary } from '../pages/LibraryPages'

const nav = [{ to: '/', label: 'Movement lab', icon: '↗' }, { to: '/graph', label: 'Graph explorer', icon: '◉' }, { to: '/positions', label: 'Positions', icon: '▦' }, { to: '/techniques', label: 'Techniques', icon: '⌁' }]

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
      <Routes><Route path="/" element={<MovementExplorer/>}/><Route path="/graph" element={<GraphExplorer/>}/><Route path="/positions" element={<PositionLibrary/>}/><Route path="/techniques" element={<TechniqueLibrary/>}/><Route path="*" element={<MovementExplorer/>}/></Routes>
    </main>
  </div>
}
