import { useApolloClient, useMutation, useQuery } from '@apollo/client'
import type { ApolloError } from '@apollo/client'
import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import {
  type ApplyKnowledgePackageMutation,
  type ApplyKnowledgePackageMutationVariables,
  type AuthoringChangeSetQuery,
  type AuthoringDependenciesQuery,
  type AuthoringEntityPageQuery,
  type AuthoringEntityPageQueryVariables,
  type AuthoringEntityQuery,
  type AuthoringEntityQueryVariables,
  type AuthoringValidationQuery,
  type AuthoringWorkspaceQuery,
  type AuthoringWorkspaceQueryVariables,
  type AuthoringWorkspacesQuery,
  type AuthoringWorkspacesQueryVariables,
  type CreateAuthoringEntityMutation,
  type CreateAuthoringEntityMutationVariables,
  type CreateAuthoringWorkspaceMutation,
  type CreateAuthoringWorkspaceMutationVariables,
  type PreviewKnowledgePackageMutation,
  type PreviewKnowledgePackageMutationVariables,
  type SetAuthoringEntityLifecycleMutation,
  type SetAuthoringEntityLifecycleMutationVariables,
  type UpdateAuthoringEntityMutation,
  type UpdateAuthoringEntityMutationVariables,
  type UpdateAuthoringWorkspaceMutation,
  type UpdateAuthoringWorkspaceMutationVariables,
  type WorkspaceGraphNeighborhoodQuery,
  type WorkspaceGraphNeighborhoodQueryVariables,
} from '../../graphql/generated'
import { WorkspaceGraphDirection, WorkspaceGraphMode } from '../../graphql/schema-types'
import {
  APPLY_PACKAGE,
  AUTHORING_STATUS,
  CHANGE_SET,
  CREATE_ENTITY,
  CREATE_WORKSPACE,
  DEPENDENCIES,
  DISCARD_WORKSPACE,
  ENTITY,
  ENTITY_PAGE,
  EXPORT_CANDIDATE,
  PREVIEW_PACKAGE,
  SET_ENTITY_LIFECYCLE,
  UPDATE_ENTITY,
  UPDATE_WORKSPACE,
  VALIDATION,
  WORKSPACE,
  WORKSPACE_GRAPH,
  WORKSPACES,
} from './operations'
import { getAuthoringToken, setAuthoringToken, subscribeToAuthoringToken } from './session'
import { DraftGraphExplorer } from './DraftGraphExplorer'
import { CoverageDashboard } from './CoverageDashboard'
import {
  categories,
  entityKinds,
  kindEnum,
  type EntityKindName,
  type EntityRecord,
  type Finding,
  type WorkspaceSummary,
  recordFromUnknown,
  recordTitle,
} from './types'

const workspaceStorageKey = 'bjjdl.authoring.workspace'
const pageSize = 20
const packageSizeLimit = 1_048_576

export function sectionPath(kind: EntityKindName): string {
  const paths: Record<EntityKindName, string> = {
    POSITION: 'positions', STATE: 'states', REACTION: 'reactions', TECHNIQUE: 'techniques',
    TRANSITION: 'transitions', PREREQUISITE: 'prerequisites', CONCEPT: 'concepts', MEDIA: 'media', SOURCE: 'sources',
  }
  return `/authoring/${paths[kind]}`
}

const sections: { id: string; label: string; kind?: EntityKindName }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'draft-graph', label: 'Draft Graph' },
  { id: 'coverage', label: 'Coverage' },
  { id: 'positions', label: 'Positions', kind: 'POSITION' },
  { id: 'states', label: 'States', kind: 'STATE' },
  { id: 'reactions', label: 'Reactions', kind: 'REACTION' },
  { id: 'techniques', label: 'Techniques', kind: 'TECHNIQUE' },
  { id: 'transitions', label: 'Transitions', kind: 'TRANSITION' },
  { id: 'prerequisites', label: 'Prerequisites', kind: 'PREREQUISITE' },
  { id: 'concepts', label: 'Concepts', kind: 'CONCEPT' },
  { id: 'media', label: 'Media', kind: 'MEDIA' },
  { id: 'sources', label: 'Sources', kind: 'SOURCE' },
  { id: 'import-export', label: 'Import and Export' },
  { id: 'validation', label: 'Validation' },
  { id: 'change-set', label: 'Change Set' },
]

function errorCode(error: unknown): string | null {
  const graphErrors = (error as ApolloError | undefined)?.graphQLErrors
  return graphErrors?.[0]?.extensions?.code?.toString() ?? null
}

function errorMessage(error: unknown): string {
  const graphErrors = (error as ApolloError | undefined)?.graphQLErrors
  if (graphErrors?.length) return graphErrors.map((item) => item.message).join(' · ')
  return error instanceof Error ? error.message : 'The request did not complete.'
}

function safeObject(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null
}

function safeList(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.map(safeObject).filter((item): item is Record<string, unknown> => item !== null) : []
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
}

function relationshipLabels(ids: unknown, labels: unknown): string[] {
  const idRows = stringList(ids)
  const names = stringList(labels)
  return idRows.map((id, index) => names[index] && names[index] !== id ? `${names[index]} (${id})` : id)
}

function readable(value: string): string {
  return value.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase())
}

function dateLabel(value: string): string {
  const parsed = new Date(value)
  return Number.isNaN(parsed.valueOf()) ? value : parsed.toLocaleString()
}

export function mapFindings(value: unknown): Finding[] {
  return safeList(value).map((item) => ({
    code: String(item.code ?? 'UNKNOWN'),
    severity: String(item.severity ?? 'INFO'),
    entityType: String(item.entityType ?? 'Dataset'),
    entityId: typeof item.entityId === 'string' ? item.entityId : null,
    fieldPath: String(item.fieldPath ?? ''),
    message: String(item.message ?? ''),
  }))
}

export function makeBlankRecord(kind: EntityKindName): Record<string, unknown> {
  const base = { id: '', name: '', description: '', editorial_status: 'DRAFT', lifecycle_status: 'ACTIVE' }
  const fields: Record<EntityKindName, Record<string, unknown>> = {
    POSITION: { category: categories.POSITION?.[0] ?? '', aliases: [], applicability: ['NO_GI', 'GI'], learning_priority: null },
    STATE: { position_id: '', perspective: 'NEUTRAL', category: categories.STATE?.[0] ?? '', control_objective: '', recognition_cues: [], control_points: [], common_mistakes: [], media_ids: [], terminal: false },
    REACTION: { category: categories.REACTION?.[0] ?? '', visual_cues: [], tactile_cues: [], aliases: [] },
    TECHNIQUE: { category: categories.TECHNIQUE?.[0] ?? '', aliases: [], applicability: ['NO_GI'], difficulty: null, execution_cues: [], common_mistakes: [], concept_ids: [], media_ids: [], source_ids: [] },
    TRANSITION: { source_state_id: '', destination_state_id: '', technique_id: '', reaction_id: null, prerequisite_ids: [], concept_ids: [], media_ids: [], source_ids: [], description: '', recognition_cues: [], execution_notes: '', expected_outcome: '', failure_considerations: '', scramble_intensity: null, energy_demand: null, technical_difficulty: null, flexibility_demand: null, inversion_required: null, spinal_loading: null, positional_commitment: null, personal_priority: null, rulesets: ['NO_GI'] },
    PREREQUISITE: { category: '' },
    CONCEPT: { category: '' },
    MEDIA: { media_type: '', path_or_url: '', thumbnail_reference: null, alt_text: '', creator: null, license: null, copyright_attribution: null, verification_status: 'UNVERIFIED', source_id: null },
    SOURCE: { author_or_instructor: null, url: null, source_type: '', publication_date: null, review_notes: '' },
  }
  const result: Record<string, unknown> = { ...base, ...fields[kind] }
  if (kind === 'TRANSITION') delete result.name
  return result
}

export function suggestId(name: string): string {
  return name.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

export function AuthoringStudio() {
  const location = useLocation()
  const sectionId = location.pathname.split('/').filter(Boolean)[1] ?? 'overview'
  const selectedSection = sections.find((section) => section.id === sectionId) ?? sections[0]
  const [token, setToken] = useState(getAuthoringToken() ?? '')
  const [sessionReady, setSessionReady] = useState(Boolean(getAuthoringToken()))
  const [workspaceId, setWorkspaceId] = useState(() => window.localStorage.getItem(workspaceStorageKey) ?? '')
  const [tokenMessage, setTokenMessage] = useState('')

  useEffect(() => subscribeToAuthoringToken((nextToken) => {
    setToken(nextToken ?? '')
    setSessionReady(Boolean(nextToken))
    if (!nextToken) setTokenMessage('The authoring session ended or the API rejected its token. Enter a valid local authoring token to continue.')
    else setTokenMessage('')
  }), [])

  const statusQuery = useQuery<{ authoringEnabled: boolean }>(AUTHORING_STATUS, { fetchPolicy: 'network-only' })
  const enabled = statusQuery.data?.authoringEnabled === true
  const workspaceList = useQuery<AuthoringWorkspacesQuery, AuthoringWorkspacesQueryVariables>(WORKSPACES, {
    variables: { limit: 100, offset: 0 }, skip: !enabled || !sessionReady, fetchPolicy: 'cache-and-network',
  })
  const workspaceQuery = useQuery<AuthoringWorkspaceQuery, AuthoringWorkspaceQueryVariables>(WORKSPACE, {
    variables: { workspaceId }, skip: !enabled || !sessionReady || !workspaceId, fetchPolicy: 'cache-and-network',
    pollInterval: selectedSection.id === 'draft-graph' ? 4000 : 0,
  })
  const workspace = workspaceQuery.data?.authoringWorkspace as WorkspaceSummary | undefined

  useEffect(() => {
    if (!workspaceId) return
    window.localStorage.setItem(workspaceStorageKey, workspaceId)
  }, [workspaceId])

  useEffect(() => {
    const rows = workspaceList.data?.authoringWorkspaces
    if (!rows) return
    if (!workspaceId && rows[0]) setWorkspaceId(rows[0].id)
    else if (workspaceId && rows.length > 0 && !rows.some((row) => row.id === workspaceId)) setWorkspaceId(rows[0].id)
    else if (workspaceId && rows.length === 0) setWorkspaceId('')
  }, [workspaceId, workspaceList.data])

  useEffect(() => {
    if (errorCode(workspaceList.error) === 'UNAUTHENTICATED' || errorCode(workspaceQuery.error) === 'UNAUTHENTICATED') {
      setAuthoringToken(null)
      setToken('')
      setSessionReady(false)
      setTokenMessage('The saved session token was rejected. Enter a valid local authoring token.')
    }
  }, [workspaceList.error, workspaceQuery.error])

  function startSession(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!token.trim()) {
      setTokenMessage('Enter the local authoring token to continue.')
      return
    }
    setAuthoringToken(token)
    setSessionReady(true)
    setTokenMessage('')
    void workspaceList.refetch()
  }

  function endSession() {
    setAuthoringToken(null)
    setToken('')
    setSessionReady(false)
    setTokenMessage('')
    setWorkspaceId('')
    window.localStorage.removeItem(workspaceStorageKey)
    void workspaceList.client.clearStore()
  }

  return <div className="authoring-shell">
    <div className="authoring-heading">
      <div>
        <div className="eyebrow">KNOWLEDGE AUTHORING · DRAFT ONLY</div>
        <h1>Authoring Studio</h1>
        <p className="subtitle">Edit a persistent candidate workspace. Changes here do not affect the active Movement Explorer.</p>
      </div>
      {sessionReady && enabled && <button className="button secondary" type="button" onClick={endSession}>End local session</button>}
    </div>

    {!statusQuery.loading && !enabled ? <section className="panel authoring-state-card">
      <h2>Authoring is disabled</h2><p>Ask the local API operator to enable the authoring service. The runtime graph remains available in Movement Explorer.</p>
    </section> : null}
    {statusQuery.error && <div className="error-banner" role="alert">Could not check authoring availability: {errorMessage(statusQuery.error)}</div>}
    {statusQuery.loading && <div className="loading" role="status">Checking authoring availability…</div>}
    {enabled && !sessionReady && <section className="panel authoring-state-card">
      <div className="eyebrow">LOCAL AUTHORIZATION</div><h2>Connect to the authoring workspace</h2>
      <p>Enter the bearer token configured for the local authoring API. It stays in this page session’s memory and is not written to browser storage.</p>
      <form className="auth-form" onSubmit={startSession}>
        <label className="field"><span>Authoring token</span><input autoComplete="off" type="password" value={token} onChange={(event) => setToken(event.target.value)} /></label>
        <button className="button primary" type="submit">Connect</button>
      </form>
      {tokenMessage && <p className="form-message" role="alert">{tokenMessage}</p>}
      {workspaceList.error && <p className="form-message" role="alert">{errorMessage(workspaceList.error)}</p>}
    </section>}
    {enabled && sessionReady && <>
      {workspaceList.error && <div className="error-banner" role="alert">{errorMessage(workspaceList.error)}{errorCode(workspaceList.error) === 'UNAUTHENTICATED' && <button className="text-button" onClick={endSession}>Clear session token</button>}</div>}
      <div className="authoring-toolbar">
        <label className="field workspace-select"><span>Active draft workspace</span><select aria-label="Active draft workspace" value={workspaceId} onChange={(event) => setWorkspaceId(event.target.value)}>
          <option value="">Choose workspace</option>{workspaceList.data?.authoringWorkspaces.map((row) => <option key={row.id} value={row.id}>{row.name} · r{row.revision}</option>)}
        </select></label>
        {workspace && <span className="revision-pill">REVISION {workspace.revision}</span>}
        {workspace?.baseIsCurrent === false && <span className="stale-pill" role="status">Canonical baseline is stale</span>}
      </div>
      <div className="authoring-layout">
        <nav className="authoring-nav" aria-label="Authoring sections">
          {sections.map((section) => <NavLink key={section.id} to={`/authoring/${section.id}`} className={({ isActive }) => `authoring-nav-link${isActive || selectedSection.id === section.id ? ' active' : ''}`}>
            <span>{section.label}</span>{section.kind && <span className="nav-kind">{section.kind.slice(0, 3)}</span>}
          </NavLink>)}
        </nav>
        <main className="authoring-content">
          {!workspaceId ? <WorkspaceHome rows={workspaceList.data?.authoringWorkspaces ?? []} busy={workspaceList.loading} onOpen={(id) => setWorkspaceId(id)} onCreated={(id) => { setWorkspaceId(id); void workspaceList.refetch() }} /> : workspaceQuery.loading && !workspace ? <div className="loading" role="status">Loading workspace…</div> : workspaceQuery.error ? <div className="error-banner" role="alert">Could not open this workspace: {errorMessage(workspaceQuery.error)}</div> : workspace ? <>
            {selectedSection.id === 'overview' && <Overview key={workspace.id} workspace={workspace} refresh={async () => { await Promise.all([workspaceQuery.refetch(), workspaceList.refetch()]) }} />}
            {selectedSection.id === 'draft-graph' && <DraftGraphExplorer key={workspace.id} workspace={workspace} refresh={async () => { await Promise.all([workspaceQuery.refetch(), workspaceList.refetch()]) }} />}
            {selectedSection.id === 'coverage' && <CoverageDashboard key={workspace.id} workspace={workspace} />}
            {selectedSection.kind && <EntitySection key={`${workspace.id}-${selectedSection.kind}`} workspace={workspace} kind={selectedSection.kind} refresh={async () => { await Promise.all([workspaceQuery.refetch(), workspaceList.refetch()]) }} />}
            {selectedSection.id === 'validation' && <ValidationPage workspace={workspace} />}
            {selectedSection.id === 'change-set' && <ChangeSetPage workspace={workspace} />}
            {selectedSection.id === 'import-export' && <ImportExportPage workspace={workspace} refresh={async () => { await Promise.all([workspaceQuery.refetch(), workspaceList.refetch()]) }} />}
          </> : null}
        </main>
      </div>
    </>}
  </div>
}

function WorkspaceHome({ rows, busy, onOpen, onCreated }: { rows: WorkspaceSummary[]; busy: boolean; onOpen: (id: string) => void; onCreated: (id: string) => void }) {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [message, setMessage] = useState('')
  const [createWorkspace, result] = useMutation<CreateAuthoringWorkspaceMutation, CreateAuthoringWorkspaceMutationVariables>(CREATE_WORKSPACE)
  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    try {
      const response = await createWorkspace({ variables: { name: name.trim(), description } })
      const created = response.data?.createAuthoringWorkspace
      if (!created) throw new Error('The API did not return the new workspace.')
      onCreated(created.id)
      setName('')
      setDescription('')
      setMessage('')
    } catch (error) { setMessage(errorMessage(error)) }
  }
  return <section className="panel workspace-home">
    <div className="panel-head"><div><h2>Start with a draft workspace</h2><p>Each workspace records its canonical baseline and saves changes as a revisioned candidate.</p></div></div>
    <div className="workspace-home-grid">
      <form className="workspace-create" onSubmit={create}>
        <h3>Create workspace</h3>
        <label className="field"><span>Name</span><input required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} /></label>
        <label className="field"><span>Description</span><textarea rows={3} maxLength={4000} value={description} onChange={(event) => setDescription(event.target.value)} /></label>
        <button className="button primary" disabled={result.loading}>Create workspace</button>
        {message && <p className="form-message" role="alert">{message}</p>}
      </form>
      <div>
        <h3>Existing workspaces</h3>
        {busy && <p role="status">Loading workspaces…</p>}
        {!busy && rows.length === 0 && <p className="empty">No draft workspaces yet.</p>}
        <div className="workspace-list">{rows.map((row) => <article className="workspace-list-row" key={row.id}>
          <div><strong>{row.name}</strong><p>{row.description || 'No description'}</p><small>{row.baseContentVersion} · revision {row.revision}</small></div>
          <button className="button secondary" onClick={() => onOpen(row.id)}>Open</button>
        </article>)}</div>
      </div>
    </div>
  </section>
}

function Overview({ workspace, refresh }: { workspace: WorkspaceSummary; refresh: () => Promise<unknown> }) {
  const client = useApolloClient()
  const validation = useQuery<AuthoringValidationQuery>(VALIDATION, { variables: { workspaceId: workspace.id }, fetchPolicy: 'network-only' })
  const changeSet = useQuery<AuthoringChangeSetQuery>(CHANGE_SET, { variables: { workspaceId: workspace.id }, fetchPolicy: 'network-only' })
  const [updateWorkspace, updateResult] = useMutation<UpdateAuthoringWorkspaceMutation, UpdateAuthoringWorkspaceMutationVariables>(UPDATE_WORKSPACE)
  const [discardWorkspace, discardResult] = useMutation(DISCARD_WORKSPACE)
  const [name, setName] = useState(workspace.name)
  const [description, setDescription] = useState(workspace.description)
  const [editing, setEditing] = useState(false)
  const [message, setMessage] = useState('')
  const [conflict, setConflict] = useState(false)

  const changes = safeObject(changeSet.data?.authoringChangeSet)
  const additions = safeList(changes?.additions)
  const modifications = safeList(changes?.modifications)
  const deprecations = safeList(changes?.deprecations)
  const reactivations = safeList(changes?.reactivations)
  const findings = validation.data?.validateAuthoringWorkspace.findings ?? []

  async function saveMetadata(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    try {
      await updateWorkspace({ variables: { workspaceId: workspace.id, expectedRevision: workspace.revision, name: name.trim(), description } })
      setEditing(false); setConflict(false); setMessage('Workspace details saved.'); await refresh()
    } catch (error) {
      if (errorCode(error) === 'REVISION_CONFLICT') { setConflict(true); await refresh() }
      setMessage(errorMessage(error))
    }
  }
  async function reloadLatest() {
    const latest = await client.query<AuthoringWorkspaceQuery, AuthoringWorkspaceQueryVariables>({ query: WORKSPACE, variables: { workspaceId: workspace.id }, fetchPolicy: 'network-only' })
    setName(latest.data.authoringWorkspace.name)
    setDescription(latest.data.authoringWorkspace.description)
    setConflict(false); setEditing(false); setMessage('Latest workspace revision loaded.'); await refresh()
  }
  async function retryLatest() {
    if (!window.confirm('Retry these metadata changes against the latest saved revision?')) return
    try {
      const latest = await client.query<AuthoringWorkspaceQuery, AuthoringWorkspaceQueryVariables>({ query: WORKSPACE, variables: { workspaceId: workspace.id }, fetchPolicy: 'network-only' })
      await updateWorkspace({ variables: { workspaceId: workspace.id, expectedRevision: latest.data.authoringWorkspace.revision, name: name.trim(), description } })
      setConflict(false); setEditing(false); setMessage('Workspace details saved.'); await refresh()
    }
    catch (error) { setConflict(errorCode(error) === 'REVISION_CONFLICT'); setMessage(errorMessage(error)) }
  }
  async function discard() {
    if (!window.confirm(`Discard “${workspace.name}” at revision ${workspace.revision}? This permanently removes its local draft workspace.`)) return
    try { await discardWorkspace({ variables: { workspaceId: workspace.id, expectedRevision: workspace.revision } }); window.localStorage.removeItem(workspaceStorageKey); window.location.assign('/authoring/overview') }
    catch (error) { setConflict(errorCode(error) === 'REVISION_CONFLICT'); setMessage(errorMessage(error)) }
  }

  return <>
    <PageHeading kicker="WORKSPACE DASHBOARD" title={workspace.name} subtitle="A saved draft candidate, isolated from the active runtime graph." />
    {workspace.baseIsCurrent === false && <div className="stale-banner" role="alert"><strong>Canonical baseline changed.</strong> This workspace remains based on {workspace.baseContentVersion} and has not been rebased.</div>}
    {conflict && <ConflictPanel revision={workspace.revision} onReload={reloadLatest} onRetry={retryLatest} />}
    {message && <div className={conflict ? 'error-banner' : 'success-banner'} role={conflict ? 'alert' : 'status'}>{message}</div>}
    <div className="dashboard-grid">
      <section className="panel dashboard-workspace">
        <div className="panel-head"><h2>Workspace details</h2><button className="text-button" onClick={() => setEditing((value) => !value)}>{editing ? 'Cancel edit' : 'Edit details'}</button></div>
        {editing ? <form className="panel-body form-stack" onSubmit={saveMetadata}>
          <label className="field"><span>Name</span><input maxLength={120} required value={name} onChange={(event) => setName(event.target.value)} /></label>
          <label className="field"><span>Description</span><textarea rows={3} maxLength={4000} value={description} onChange={(event) => setDescription(event.target.value)} /></label>
          <button className="button primary" disabled={updateResult.loading}>Save workspace</button>
        </form> : <dl className="detail-list">
          <div><dt>Base content version</dt><dd>{workspace.baseContentVersion}</dd></div><div><dt>Base fingerprint</dt><dd><code>{workspace.baseFingerprint}</code></dd></div>
          <div><dt>Workspace revision</dt><dd>{workspace.revision}</dd></div><div><dt>Created</dt><dd>{dateLabel(workspace.createdAt)}</dd></div><div><dt>Last saved</dt><dd>{dateLabel(workspace.modifiedAt)}</dd></div>
          <div><dt>Baseline</dt><dd>{workspace.baseIsCurrent ? 'Current' : 'Stale'}</dd></div>
        </dl>}
        <div className="panel-foot"><button className="button danger" onClick={discard} disabled={discardResult.loading}>Discard workspace</button></div>
      </section>
      <section className="panel dashboard-status">
        <div className="panel-head"><h2>Validation</h2><Link to="/authoring/validation">Review findings</Link></div>
        <div className="panel-body"><div className={`validation-status ${validation.data?.validateAuthoringWorkspace.valid ? 'valid' : 'invalid'}`}>
          {validation.loading ? 'Checking candidate…' : validation.error ? 'Unavailable' : validation.data?.validateAuthoringWorkspace.valid ? 'Structurally valid' : 'Needs attention'}
          {validation.data && <small>Validated revision {validation.data.validateAuthoringWorkspace.revision}</small>}
        </div><div className="stat-row"><div><strong>{findings.filter((item) => item.severity === 'ERROR').length}</strong><span>Errors</span></div><div><strong>{findings.filter((item) => item.severity === 'WARNING').length}</strong><span>Warnings</span></div><div><strong>{findings.filter((item) => item.severity === 'INFO').length}</strong><span>Info</span></div></div>
        {validation.error && <p className="form-message" role="alert">{errorMessage(validation.error)}</p>}
        {findings.slice(0, 3).map((finding, index) => <FindingRow key={`${finding.code}-${finding.entityId}-${index}`} finding={finding} />)}
        {findings.length === 0 && !validation.loading && <p className="empty">No findings in the latest validation.</p>}
        </div>
      </section>
      <section className="panel dashboard-changes">
        <div className="panel-head"><h2>Change summary</h2><Link to="/authoring/change-set">Open change set</Link></div>
        <div className="stat-row"><div><strong>{additions.length}</strong><span>Added</span></div><div><strong>{modifications.length}</strong><span>Modified</span></div><div><strong>{deprecations.length}</strong><span>Deprecated</span></div><div><strong>{reactivations.length}</strong><span>Reactivated</span></div></div>
        {changeSet.error && <p className="form-message" role="alert">{errorMessage(changeSet.error)}</p>}
      </section>
      <section className="panel dashboard-counts">
        <div className="panel-head"><h2>Candidate entities</h2><span className="step-label">SERVER PAGED</span></div>
        <div className="entity-count-grid">{entityKinds.map((kind) => <EntityCount key={kind} workspaceId={workspace.id} kind={kind} />)}</div>
      </section>
    </div>
  </>
}

function EntityCount({ workspaceId, kind }: { workspaceId: string; kind: EntityKindName }) {
  const query = useQuery<AuthoringEntityPageQuery, AuthoringEntityPageQueryVariables>(ENTITY_PAGE, {
    variables: { workspaceId, query: '', entityType: kindEnum(kind), category: null, editorialStatus: null, lifecycleStatus: null, limit: 1, offset: 0 },
  })
  return <Link to={sectionPath(kind)} className="entity-count"><span>{readable(kind)}</span><strong>{query.data?.authoringEntityPage.totalCount ?? (query.loading ? '…' : '—')}</strong></Link>
}

function EntitySection({ workspace, kind, refresh }: { workspace: WorkspaceSummary; kind: EntityKindName; refresh: () => Promise<unknown> }) {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [editorialStatus, setEditorialStatus] = useState('')
  const [lifecycleStatus, setLifecycleStatus] = useState('')
  const [offset, setOffset] = useState(0)
  const [selectedId, setSelectedId] = useState(() => searchParams.get('entity') ?? '')
  const [creating, setCreating] = useState(() => searchParams.get('create') === 'true')
  const list = useQuery<AuthoringEntityPageQuery, AuthoringEntityPageQueryVariables>(ENTITY_PAGE, {
    variables: { workspaceId: workspace.id, query: search, entityType: kindEnum(kind), category: category || null, editorialStatus: editorialStatus || null, lifecycleStatus: lifecycleStatus || null, limit: pageSize, offset },
    fetchPolicy: 'cache-and-network',
  })
  const label = readable(kind)
  const rows = list.data?.authoringEntityPage.items ?? []
  const total = list.data?.authoringEntityPage.totalCount ?? 0
  const returnTo = searchParams.get('returnTo')
  const initialValues: Record<string, unknown> = {}
  if (kind === 'TRANSITION') {
    const sourceStateId = searchParams.get('sourceStateId')
    const destinationStateId = searchParams.get('destinationStateId')
    if (sourceStateId) initialValues.source_state_id = sourceStateId
    if (destinationStateId) initialValues.destination_state_id = destinationStateId
  }
  function returnAfterSave(entityId: string) {
    if (!returnTo) return
    const destination = new URL(returnTo, window.location.origin)
    destination.searchParams.set('focus', entityId)
    navigate(`${destination.pathname}${destination.search}`)
  }
  return <>
    <PageHeading kicker={`${label.toUpperCase()} · CANDIDATE RECORDS`} title={kind === 'TRANSITION' ? 'Transitions' : `${label}s`} subtitle="Search and edit workspace records. Filters and pages are applied by the authoring API." action={<button className="button primary" onClick={() => { setSelectedId(''); setCreating(true) }}>New {label.toLowerCase()}</button>} />
    <section className="panel entity-browser">
      <div className="entity-filters">
        <label className="field"><span>Search ID, name or alias</span><input aria-label={`Search ${label.toLowerCase()} by identifier, name or alias`} value={search} onChange={(event) => { setSearch(event.target.value); setOffset(0) }} placeholder="Search…" /></label>
        <label className="field"><span>Category</span><select aria-label="Filter by category" value={category} onChange={(event) => { setCategory(event.target.value); setOffset(0) }}><option value="">All categories</option>{(categories[kind] ?? []).map((value) => <option key={value}>{value}</option>)}</select></label>
        <label className="field"><span>Editorial</span><select aria-label="Filter by editorial status" value={editorialStatus} onChange={(event) => { setEditorialStatus(event.target.value); setOffset(0) }}><option value="">All statuses</option><option>DRAFT</option><option>REVIEWED</option><option>VERIFIED</option></select></label>
        <label className="field"><span>Lifecycle</span><select aria-label="Filter by lifecycle" value={lifecycleStatus} onChange={(event) => { setLifecycleStatus(event.target.value); setOffset(0) }}><option value="">All lifecycle states</option><option>ACTIVE</option><option>DEPRECATED</option></select></label>
      </div>
      <div className="entity-browser-grid">
        <div className="entity-list" aria-label={`${label} results`}>
          <div className="entity-list-head"><strong>{list.loading ? 'Loading…' : `${total} records`}</strong><span>{total === 0 ? 'No results' : `Page ${Math.floor(offset / pageSize) + 1}`}</span></div>
          {list.error && <div className="error-banner" role="alert">{errorMessage(list.error)}</div>}
          {!list.loading && rows.length === 0 && <p className="empty">No records match these filters.</p>}
          {rows.map((item) => {
            const record = recordFromUnknown(item.record)
            return <button key={item.id} className={`entity-list-item ${selectedId === item.id && !creating ? 'selected' : ''}`} onClick={() => { setSelectedId(item.id); setSearchParams({ entity: item.id }, { replace: true }); setCreating(false) }}>
              <strong>{record ? recordTitle(record, item.id) : item.id}</strong><span>{item.id}</span><small>{typeof safeObject(item.record)?.category === 'string' ? String(safeObject(item.record)?.category) : readable(item.entityType)}</small>
            </button>
          })}
          <div className="pagination"><button className="button secondary" disabled={offset === 0 || list.loading} onClick={() => setOffset(Math.max(0, offset - pageSize))}>Previous</button><span>{total ? `${offset + 1}–${Math.min(total, offset + rows.length)} of ${total}` : '0 records'}</span><button className="button secondary" disabled={offset + pageSize >= total || list.loading} onClick={() => setOffset(offset + pageSize)}>Next</button></div>
        </div>
        <div className="entity-editor-slot">
          {creating ? <EntityEditor key={`${kind}-new`} workspace={workspace} kind={kind} initialValues={initialValues} refresh={async () => { await refresh(); await list.refetch() }} onClose={() => { setCreating(false); if (!returnTo) setSearchParams({}, { replace: true }) }} onSaved={returnAfterSave} /> : selectedId ? <EntityEditor key={`${kind}-${selectedId}`} workspace={workspace} kind={kind} entityId={selectedId} refresh={async () => { await refresh(); await list.refetch() }} onClose={() => { setSelectedId(''); setSearchParams({}, { replace: true }) }} onSaved={returnTo ? returnAfterSave : undefined} /> : <div className="editor-empty"><span className="empty-icon">▤</span><h3>Select a record</h3><p>Choose a result to inspect its references and edit its candidate fields.</p></div>}
        </div>
      </div>
    </section>
  </>
}

type FieldKind = 'text' | 'textarea' | 'list' | 'number' | 'nullable-number' | 'nullable-bool' | 'bool' | 'enum' | 'nullable-enum' | 'reference' | 'multi-reference'
interface FieldSpec { key: string; label: string; kind: FieldKind; options?: string[]; refKind?: EntityKindName; helper?: string }

const fieldSpecs: Record<EntityKindName, FieldSpec[]> = {
  POSITION: [
    { key: 'category', label: 'Category', kind: 'enum', options: categories.POSITION }, { key: 'aliases', label: 'Aliases', kind: 'list' },
    { key: 'applicability', label: 'Ruleset applicability', kind: 'list' }, { key: 'learning_priority', label: 'Personal curriculum priority', kind: 'nullable-number' },
  ],
  STATE: [
    { key: 'position_id', label: 'Position family', kind: 'reference', refKind: 'POSITION' }, { key: 'perspective', label: 'Perspective', kind: 'enum', options: ['TOP', 'BOTTOM', 'ATTACKER', 'DEFENDER', 'NEUTRAL'] },
    { key: 'category', label: 'Category', kind: 'enum', options: categories.STATE }, { key: 'control_objective', label: 'Control objective', kind: 'textarea' },
    { key: 'recognition_cues', label: 'Recognition cues', kind: 'list' }, { key: 'control_points', label: 'Control points', kind: 'list' }, { key: 'common_mistakes', label: 'Common mistakes', kind: 'list' }, { key: 'media_ids', label: 'Media', kind: 'multi-reference', refKind: 'MEDIA' }, { key: 'terminal', label: 'Terminal outcome', kind: 'bool' },
  ],
  REACTION: [
    { key: 'category', label: 'Category', kind: 'enum', options: categories.REACTION }, { key: 'visual_cues', label: 'Visual cues', kind: 'list' }, { key: 'tactile_cues', label: 'Tactile cues', kind: 'list' }, { key: 'aliases', label: 'Aliases', kind: 'list' },
  ],
  TECHNIQUE: [
    { key: 'category', label: 'Category', kind: 'enum', options: categories.TECHNIQUE }, { key: 'aliases', label: 'Aliases', kind: 'list' }, { key: 'applicability', label: 'Ruleset applicability', kind: 'list' },
    { key: 'difficulty', label: 'Technical difficulty', kind: 'nullable-number' }, { key: 'execution_cues', label: 'Execution cues', kind: 'list' }, { key: 'common_mistakes', label: 'Common mistakes', kind: 'list' },
    { key: 'concept_ids', label: 'Concepts', kind: 'multi-reference', refKind: 'CONCEPT' }, { key: 'media_ids', label: 'Media', kind: 'multi-reference', refKind: 'MEDIA' }, { key: 'source_ids', label: 'Sources', kind: 'multi-reference', refKind: 'SOURCE' },
  ],
  TRANSITION: [
    { key: 'source_state_id', label: 'Source state', kind: 'reference', refKind: 'STATE' }, { key: 'reaction_id', label: 'Opponent reaction (optional)', kind: 'reference', refKind: 'REACTION', helper: 'Leave this blank for an explicitly practitioner-initiated action.' },
    { key: 'technique_id', label: 'Technique', kind: 'reference', refKind: 'TECHNIQUE' }, { key: 'destination_state_id', label: 'Conditional destination state', kind: 'reference', refKind: 'STATE', helper: 'This is an expected destination under resistance, not a guaranteed outcome.' },
    { key: 'prerequisite_ids', label: 'Prerequisites', kind: 'multi-reference', refKind: 'PREREQUISITE' }, { key: 'concept_ids', label: 'Concepts', kind: 'multi-reference', refKind: 'CONCEPT' }, { key: 'media_ids', label: 'Media', kind: 'multi-reference', refKind: 'MEDIA' }, { key: 'source_ids', label: 'Sources', kind: 'multi-reference', refKind: 'SOURCE' },
    { key: 'recognition_cues', label: 'Recognition cues', kind: 'list' }, { key: 'execution_notes', label: 'Execution notes', kind: 'textarea' }, { key: 'expected_outcome', label: 'Expected outcome', kind: 'textarea' }, { key: 'failure_considerations', label: 'Failure considerations', kind: 'textarea' },
    { key: 'scramble_intensity', label: 'Scramble intensity (1–5)', kind: 'nullable-number', helper: 'Subjective tactical characteristic. Leave Unknown if unassessed.' }, { key: 'energy_demand', label: 'Energy demand (1–5)', kind: 'nullable-number', helper: 'Subjective tactical characteristic. Leave Unknown if unassessed.' }, { key: 'technical_difficulty', label: 'Technical difficulty (1–5)', kind: 'nullable-number', helper: 'Subjective tactical characteristic. Leave Unknown if unassessed.' }, { key: 'flexibility_demand', label: 'Flexibility demand (1–5)', kind: 'nullable-number', helper: 'Subjective tactical characteristic. Leave Unknown if unassessed.' },
    { key: 'inversion_required', label: 'Inversion required', kind: 'nullable-bool', helper: 'Unknown is distinct from No.' }, { key: 'spinal_loading', label: 'Spinal loading consideration', kind: 'nullable-enum', options: ['LOW', 'MODERATE', 'HIGH'], helper: 'Unknown is stored as null.' }, { key: 'positional_commitment', label: 'Positional commitment', kind: 'nullable-enum', options: ['LOW', 'MODERATE', 'HIGH'], helper: 'Unknown is stored as null.' }, { key: 'personal_priority', label: 'Personal curriculum priority (1–5)', kind: 'nullable-number' }, { key: 'rulesets', label: 'Ruleset applicability', kind: 'list' },
  ],
  PREREQUISITE: [{ key: 'category', label: 'Category', kind: 'text' }],
  CONCEPT: [{ key: 'category', label: 'Category', kind: 'text' }],
  MEDIA: [
    { key: 'media_type', label: 'Media type', kind: 'text' }, { key: 'path_or_url', label: 'Path or URL', kind: 'text' }, { key: 'thumbnail_reference', label: 'Thumbnail reference', kind: 'text' }, { key: 'alt_text', label: 'Alternative text', kind: 'textarea' }, { key: 'creator', label: 'Creator', kind: 'text' }, { key: 'license', label: 'License', kind: 'text' }, { key: 'copyright_attribution', label: 'Copyright attribution', kind: 'text' }, { key: 'verification_status', label: 'Verification status', kind: 'enum', options: ['UNVERIFIED', 'REVIEWED', 'VERIFIED'] }, { key: 'source_id', label: 'Source', kind: 'reference', refKind: 'SOURCE' },
  ],
  SOURCE: [
    { key: 'author_or_instructor', label: 'Author or instructor', kind: 'text' }, { key: 'url', label: 'URL', kind: 'text' }, { key: 'source_type', label: 'Source type', kind: 'text' }, { key: 'publication_date', label: 'Publication date', kind: 'text' }, { key: 'review_notes', label: 'Review notes', kind: 'textarea' },
  ],
}

function EntityEditor({ workspace, kind, entityId, refresh, onClose, initialValues, onSaved }: { workspace: WorkspaceSummary; kind: EntityKindName; entityId?: string; refresh: () => Promise<unknown>; onClose: () => void; initialValues?: Record<string, unknown>; onSaved?: (entityId: string) => void }) {
  const existingQuery = useQuery<AuthoringEntityQuery, AuthoringEntityQueryVariables>(ENTITY, {
    variables: { workspaceId: workspace.id, entityType: kindEnum(kind), entityId: entityId ?? '' }, skip: !entityId, fetchPolicy: 'network-only',
  })
  const dependencyQuery = useQuery<AuthoringDependenciesQuery>(DEPENDENCIES, {
    variables: { workspaceId: workspace.id, entityType: kindEnum(kind), entityId: entityId ?? '' }, skip: !entityId, fetchPolicy: 'network-only',
  })
  const [createEntity, createResult] = useMutation<CreateAuthoringEntityMutation, CreateAuthoringEntityMutationVariables>(CREATE_ENTITY)
  const [updateEntity, updateResult] = useMutation<UpdateAuthoringEntityMutation, UpdateAuthoringEntityMutationVariables>(UPDATE_ENTITY)
  const [setLifecycle, lifecycleResult] = useMutation<SetAuthoringEntityLifecycleMutation, SetAuthoringEntityLifecycleMutationVariables>(SET_ENTITY_LIFECYCLE)
  const [draft, setDraft] = useState<Record<string, unknown>>(() => ({ ...makeBlankRecord(kind), ...(initialValues ?? {}) }))
  const [dirty, setDirty] = useState(false)
  const [message, setMessage] = useState('')
  const [messageIsError, setMessageIsError] = useState(false)
  const [conflict, setConflict] = useState(false)
  const [savedRevision, setSavedRevision] = useState(workspace.revision)
  const currentRecord = recordFromUnknown(existingQuery.data?.authoringEntity?.record)

  useEffect(() => {
    if (!currentRecord) return
    setDraft({ ...(currentRecord as unknown as Record<string, unknown>) })
    setSavedRevision(workspace.revision)
    setDirty(false)
  }, [existingQuery.data?.authoringEntity?.id, existingQuery.data?.authoringEntity?.record])

  const sourceId = typeof draft.source_state_id === 'string' ? draft.source_state_id : ''
  const techniqueId = typeof draft.technique_id === 'string' ? draft.technique_id : ''
  const destinationId = typeof draft.destination_state_id === 'string' ? draft.destination_state_id : ''
  const reactionId = typeof draft.reaction_id === 'string' ? draft.reaction_id : ''
  const sourceNameQuery = useQuery<AuthoringEntityQuery, AuthoringEntityQueryVariables>(ENTITY, { variables: { workspaceId: workspace.id, entityType: kindEnum('STATE'), entityId: sourceId }, skip: kind !== 'TRANSITION' || !sourceId })
  const techniqueNameQuery = useQuery<AuthoringEntityQuery, AuthoringEntityQueryVariables>(ENTITY, { variables: { workspaceId: workspace.id, entityType: kindEnum('TECHNIQUE'), entityId: techniqueId }, skip: kind !== 'TRANSITION' || !techniqueId })
  const destinationNameQuery = useQuery<AuthoringEntityQuery, AuthoringEntityQueryVariables>(ENTITY, { variables: { workspaceId: workspace.id, entityType: kindEnum('STATE'), entityId: destinationId }, skip: kind !== 'TRANSITION' || !destinationId })
  const reactionNameQuery = useQuery<AuthoringEntityQuery, AuthoringEntityQueryVariables>(ENTITY, { variables: { workspaceId: workspace.id, entityType: kindEnum('REACTION'), entityId: reactionId }, skip: kind !== 'TRANSITION' || !reactionId })
  const outgoingRelated = useQuery<AuthoringDependenciesQuery>(DEPENDENCIES, { variables: { workspaceId: workspace.id, entityType: kindEnum('STATE'), entityId: sourceId }, skip: kind !== 'TRANSITION' || !sourceId })
  const reactionRelated = useQuery<AuthoringDependenciesQuery>(DEPENDENCIES, { variables: { workspaceId: workspace.id, entityType: kindEnum('REACTION'), entityId: reactionId }, skip: kind !== 'TRANSITION' || !reactionId })
  const techniqueRelated = useQuery<AuthoringDependenciesQuery>(DEPENDENCIES, { variables: { workspaceId: workspace.id, entityType: kindEnum('TECHNIQUE'), entityId: techniqueId }, skip: kind !== 'TRANSITION' || !techniqueId })
  const followUpRelated = useQuery<AuthoringDependenciesQuery>(DEPENDENCIES, { variables: { workspaceId: workspace.id, entityType: kindEnum('STATE'), entityId: destinationId }, skip: kind !== 'TRANSITION' || !destinationId })
  const savedGraphPreview = useQuery<WorkspaceGraphNeighborhoodQuery, WorkspaceGraphNeighborhoodQueryVariables>(WORKSPACE_GRAPH, {
    variables: {
      workspaceId: workspace.id,
      expectedRevision: workspace.revision,
      rootStateId: sourceId,
      mode: WorkspaceGraphMode.Candidate,
      direction: WorkspaceGraphDirection.Both,
      expandedStateIds: destinationId ? [sourceId, destinationId] : [sourceId],
      maxDepth: 2,
      nodeLimit: 30,
      transitionLimit: 50,
    },
    skip: kind !== 'TRANSITION' || !sourceId,
    fetchPolicy: 'network-only',
  })

  function change(key: string, value: unknown) { setDraft((current) => ({ ...current, [key]: value })); setDirty(true); setMessage(''); setConflict(false) }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMessage('')
    try {
      const response = entityId
        ? await updateEntity({ variables: { workspaceId: workspace.id, expectedRevision: workspace.revision, entityType: kindEnum(kind), entityId, record: draft } })
        : await createEntity({ variables: { workspaceId: workspace.id, expectedRevision: workspace.revision, entityType: kindEnum(kind), record: draft } })
      const nextRevision = entityId
        ? (response.data as UpdateAuthoringEntityMutation | undefined)?.updateAuthoringEntity.revision
        : (response.data as CreateAuthoringEntityMutation | undefined)?.createAuthoringEntity.revision
      if (nextRevision) setSavedRevision(nextRevision)
      setDirty(false); setConflict(false); setMessage('Changes saved to the draft workspace.'); setMessageIsError(false); await refresh()
      if (!entityId) onClose()
      onSaved?.(entityId ?? String(draft.id ?? ''))
    } catch (error) {
      if (errorCode(error) === 'REVISION_CONFLICT') { setConflict(true); await refresh() }
      setMessage(errorMessage(error)); setMessageIsError(true)
    }
  }
  async function reloadLatest() {
    setConflict(false)
    await existingQuery.refetch()
    setMessage('Latest saved record loaded. Your unsaved edits were replaced after this confirmation.')
    setMessageIsError(false)
  }
  async function retryOnLatest() {
    if (!window.confirm(`Retry saving this form against workspace revision ${workspace.revision}? Your current form values will be preserved.`)) return
    try {
      const response = entityId
        ? await updateEntity({ variables: { workspaceId: workspace.id, expectedRevision: workspace.revision, entityType: kindEnum(kind), entityId, record: draft } })
        : await createEntity({ variables: { workspaceId: workspace.id, expectedRevision: workspace.revision, entityType: kindEnum(kind), record: draft } })
      const nextRevision = entityId
        ? (response.data as UpdateAuthoringEntityMutation | undefined)?.updateAuthoringEntity.revision
        : (response.data as CreateAuthoringEntityMutation | undefined)?.createAuthoringEntity.revision
      if (nextRevision) setSavedRevision(nextRevision)
      setDirty(false); setConflict(false); setMessage('Changes saved to the latest draft revision.'); setMessageIsError(false); await refresh()
      if (!entityId) onClose()
      onSaved?.(entityId ?? String(draft.id ?? ''))
    } catch (error) { setConflict(errorCode(error) === 'REVISION_CONFLICT'); if (errorCode(error) === 'REVISION_CONFLICT') await refresh(); setMessage(errorMessage(error)); setMessageIsError(true) }
  }
  async function setEntityStatus(deprecate: boolean) {
    const dependents = safeList(safeObject(dependencyQuery.data?.inspectAuthoringDependencies)?.dependents)
    if (!window.confirm(`${deprecate ? 'Deprecate' : 'Reactivate'} ${String(draft.name || entityId)}? ${dependents.length} dependent record(s) may be affected. This updates lifecycle eligibility in the candidate.`)) return
    try {
      await setLifecycle({ variables: { workspaceId: workspace.id, expectedRevision: workspace.revision, entityType: kindEnum(kind), entityId: entityId ?? '', deprecate } })
      setMessage(deprecate ? 'Entity deprecated in the draft.' : 'Entity reactivated in the draft.'); setMessageIsError(false); await refresh(); await existingQuery.refetch(); await dependencyQuery.refetch()
    } catch (error) { if (errorCode(error) === 'REVISION_CONFLICT') { setConflict(true); await refresh() } setMessage(errorMessage(error)); setMessageIsError(true) }
  }

  if (existingQuery.loading && entityId && !currentRecord) return <div className="loading" role="status">Loading record…</div>
  if (existingQuery.error) return <div className="error-banner" role="alert">Could not load record: {errorMessage(existingQuery.error)}</div>
  if (entityId && !currentRecord && !existingQuery.loading) return <div className="error-banner" role="alert">This record was not found in the current candidate.</div>
  const currentStatus = String(draft.lifecycle_status ?? 'ACTIVE')
  const dependencies = safeList(safeObject(dependencyQuery.data?.inspectAuthoringDependencies)?.dependents)

  return <section className="editor-card">
    <div className="editor-card-head"><div><div className="eyebrow">{entityId ? `EDIT ${kind}` : `NEW ${kind}`}</div><h2>{entityId ? String(draft.name || draft.id || 'Transition') : `Create ${readable(kind).toLowerCase()}`}</h2></div><button className="icon-button" aria-label="Close editor" onClick={() => { if (dirty && !window.confirm('Discard unsaved form changes?')) return; onClose() }}>×</button></div>
    {conflict && <ConflictPanel revision={workspace.revision} onReload={reloadLatest} onRetry={retryOnLatest} />}
    {message && <div className={messageIsError ? 'error-banner' : 'success-banner'} role={messageIsError ? 'alert' : 'status'}>{message}</div>}
    <form className="entity-form" onSubmit={save}>
      <label className="field"><span>Identifier {entityId && '· immutable'}</span><input required pattern="[a-z0-9]+(?:-[a-z0-9]+)*" value={String(draft.id ?? '')} readOnly={Boolean(entityId)} onChange={(event) => change('id', event.target.value)} placeholder="suggested-kebab-case-id" />{!entityId && <button className="text-button suggest-id" type="button" onClick={() => change('id', suggestId(String(draft.name ?? draft.description ?? '')))}>Suggest from name</button>}</label>
      {kind !== 'TRANSITION' && <label className="field"><span>Name</span><input required value={String(draft.name ?? '')} onChange={(event) => change('name', event.target.value)} /></label>}
      <label className="field"><span>Description</span><textarea rows={3} value={String(draft.description ?? '')} onChange={(event) => change('description', event.target.value)} /></label>
      {kind === 'TRANSITION' && <TransitionSummary
        source={recordFromUnknown(sourceNameQuery.data?.authoringEntity?.record)}
        technique={recordFromUnknown(techniqueNameQuery.data?.authoringEntity?.record)}
        destination={recordFromUnknown(destinationNameQuery.data?.authoringEntity?.record)}
        reaction={recordFromUnknown(reactionNameQuery.data?.authoringEntity?.record)}
        sourceId={sourceId} techniqueId={techniqueId} destinationId={destinationId} reactionId={reactionId}
        prerequisites={Array.isArray(draft.prerequisite_ids) ? draft.prerequisite_ids.map(String) : []}
      />}
      {kind === 'TRANSITION' && <SavedTransitionPreview
        workspaceRevision={workspace.revision}
        loading={savedGraphPreview.loading}
        error={savedGraphPreview.error ? errorMessage(savedGraphPreview.error) : ''}
        graph={savedGraphPreview.data?.workspaceGraphNeighborhood}
        transitionId={entityId}
        sourceId={sourceId}
        destinationId={destinationId}
      />}
      {kind === 'TRANSITION' && <RelatedTransitions currentId={entityId ?? ''} sourceId={sourceId} reactionId={reactionId} techniqueId={techniqueId} destinationId={destinationId} groups={[
        { label: 'Other outgoing transitions from this source', data: outgoingRelated.data?.inspectAuthoringDependencies, field: 'source_state_id', target: sourceId },
        { label: 'Other responses to this reaction', data: reactionRelated.data?.inspectAuthoringDependencies, field: 'reaction_id', target: reactionId },
        { label: 'Other uses of this technique', data: techniqueRelated.data?.inspectAuthoringDependencies, field: 'technique_id', target: techniqueId },
        { label: 'Follow-ups from this destination', data: followUpRelated.data?.inspectAuthoringDependencies, field: 'source_state_id', target: destinationId },
      ]} />}
      {fieldSpecs[kind].map((spec) => <EditorField key={spec.key} workspaceId={workspace.id} spec={spec} value={draft[spec.key]} onChange={(value) => change(spec.key, value)} />)}
      <div className="form-columns">
        <label className="field"><span>Editorial status</span><select value={String(draft.editorial_status ?? 'DRAFT')} onChange={(event) => change('editorial_status', event.target.value)}><option>DRAFT</option><option>REVIEWED</option><option>VERIFIED</option></select><small>Do not mark unreviewed instructional material as reviewed or verified.</small></label>
        <div className="field"><span>Runtime lifecycle</span><div className="readonly-status">{readable(currentStatus)}</div><small>Change lifecycle with the confirmed action below.</small></div>
      </div>
      {entityId && <div className="dependency-box"><div className="dependency-title"><strong>Dependent records</strong><span>{dependencyQuery.loading ? 'Loading…' : dependencies.length}</span></div>{dependencyQuery.error && <p role="alert">{errorMessage(dependencyQuery.error)}</p>}{dependencies.slice(0, 12).map((item, index) => <div className="dependency-row" key={`${String(item.entityType)}-${String(item.entityId)}-${index}`}><span>{readable(String(item.entityType ?? 'ENTITY'))}</span><strong>{String(item.entity_name ?? item.entityId ?? '')}</strong><small>{String(item.entityId ?? '')} · {String(item.field ?? '')}</small></div>)}{dependencies.length > 12 && <p className="helper">Showing 12 of {dependencies.length} dependents.</p>}{dependencies.length === 0 && !dependencyQuery.loading && <p className="empty">No dependent records.</p>}</div>}
      <div className="editor-actions"><span>{dirty ? 'Unsaved edits' : entityId ? `Saved at workspace r${savedRevision}` : 'New record'}</span><button className="button secondary" type="button" onClick={() => { if (dirty && !window.confirm('Discard unsaved form changes?')) return; if (entityId && currentRecord) setDraft({ ...(currentRecord as unknown as Record<string, unknown>) }); else if (!entityId) setDraft(makeBlankRecord(kind)); setDirty(false); setMessage('') }}>Cancel changes</button><button className="button primary" type="submit" disabled={createResult.loading || updateResult.loading}>{entityId ? 'Save changes' : 'Create record'}</button></div>
    </form>
    {entityId && <div className="lifecycle-actions"><span>Explicit lifecycle action</span><button className="button secondary" disabled={lifecycleResult.loading || dependencyQuery.loading} onClick={() => void setEntityStatus(currentStatus !== 'DEPRECATED')}>{currentStatus === 'DEPRECATED' ? 'Reactivate entity' : 'Deprecate entity'}</button></div>}
  </section>
}

function EditorField({ workspaceId, spec, value, onChange }: { workspaceId: string; spec: FieldSpec; value: unknown; onChange: (value: unknown) => void }) {
  if ((spec.kind === 'reference' || spec.kind === 'multi-reference') && spec.refKind) return <ReferencePicker workspaceId={workspaceId} label={spec.label} kind={spec.refKind} value={value} multiple={spec.kind === 'multi-reference'} helper={spec.helper} onChange={onChange} />
  if (spec.kind === 'list') return <label className="field"><span>{spec.label}</span><textarea rows={3} value={Array.isArray(value) ? value.join('\n') : ''} onChange={(event) => onChange(event.target.value.split('\n').map((item) => item.trim()).filter(Boolean))} /><small>One value per line.</small></label>
  if (spec.kind === 'textarea') return <label className="field"><span>{spec.label}</span><textarea rows={4} value={typeof value === 'string' ? value : ''} onChange={(event) => onChange(event.target.value)} />{spec.helper && <small>{spec.helper}</small>}</label>
  if (spec.kind === 'number' || spec.kind === 'nullable-number') return <label className="field"><span>{spec.label}</span><input type="number" min={spec.key.includes('priority') || spec.key.includes('intensity') || spec.key.includes('demand') || spec.key.includes('difficulty') ? 1 : undefined} max={spec.key.includes('priority') || spec.key.includes('intensity') || spec.key.includes('demand') || spec.key.includes('difficulty') ? 5 : undefined} value={value === null || value === undefined ? '' : String(value)} onChange={(event) => onChange(event.target.value === '' ? (spec.kind === 'nullable-number' ? null : 0) : Number(event.target.value))} />{spec.helper && <small>{spec.helper}</small>}</label>
  if (spec.kind === 'bool' || spec.kind === 'nullable-bool') return <label className="field"><span>{spec.label}</span><select value={value === null || value === undefined ? '' : String(value)} onChange={(event) => onChange(event.target.value === '' ? null : event.target.value === 'true')}><option value="">{spec.kind === 'nullable-bool' ? 'Unknown' : 'Choose…'}</option><option value="true">Yes</option><option value="false">No</option></select>{spec.helper && <small>{spec.helper}</small>}</label>
  if (spec.kind === 'enum' || spec.kind === 'nullable-enum') return <label className="field"><span>{spec.label}</span><select value={typeof value === 'string' ? value : ''} onChange={(event) => onChange(event.target.value || null)}><option value="">{spec.kind === 'nullable-enum' ? 'Unknown' : 'Choose…'}</option>{spec.options?.map((option) => <option key={option}>{option}</option>)}</select>{spec.helper && <small>{spec.helper}</small>}</label>
  return <label className="field"><span>{spec.label}</span><input value={typeof value === 'string' ? value : ''} onChange={(event) => onChange(event.target.value || null)} />{spec.helper && <small>{spec.helper}</small>}</label>
}

function ReferencePicker({ workspaceId, label, kind, value, multiple, helper, onChange }: { workspaceId: string; label: string; kind: EntityKindName; value: unknown; multiple: boolean; helper?: string; onChange: (value: unknown) => void }) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const results = useQuery<AuthoringEntityPageQuery, AuthoringEntityPageQueryVariables>(ENTITY_PAGE, {
    variables: { workspaceId, query, entityType: kindEnum(kind), category: null, editorialStatus: null, lifecycleStatus: null, limit: 15, offset: 0 }, skip: !open,
  })
  const positionRows = useQuery<AuthoringEntityPageQuery, AuthoringEntityPageQueryVariables>(ENTITY_PAGE, {
    variables: { workspaceId, query: '', entityType: kindEnum('POSITION'), category: null, editorialStatus: null, lifecycleStatus: null, limit: 100, offset: 0 }, skip: kind !== 'STATE' || !open,
  })
  const selected = multiple ? (Array.isArray(value) ? value.map(String) : []) : typeof value === 'string' && value ? [value] : []
  const items = results.data?.authoringEntityPage.items ?? []
  const positionNames = new Map((positionRows.data?.authoringEntityPage.items ?? []).map((item) => {
    const record = safeObject(item.record)
    return [item.id, String(record?.name ?? item.id)]
  }))
  function choose(id: string) {
    if (multiple) onChange(selected.includes(id) ? selected.filter((item) => item !== id) : [...selected, id])
    else { onChange(id || null); setOpen(false); setQuery('') }
  }
  const triggerLabel = open ? `Close ${label} selector` : multiple ? `Search and add ${label}` : selected.length ? `Change ${label}` : `Search ${label}`
  return <div className="field reference-field">
    <span>{label}</span>
    {selected.length > 0 && <div className="selected-references">{selected.map((id) => {
      const found = items.find((item) => item.id === id)
      const row = safeObject(found?.record)
      const context = kind === 'STATE' && typeof row?.position_id === 'string' ? `${row.perspective ?? ''} · ${positionNames.get(row.position_id) ?? row.position_id}` : row?.perspective
      return <span className="reference-chip" key={id}>{String(row?.name ?? id)}{context ? ` · ${String(context).toLowerCase()}` : ''}<button type="button" aria-label={`Remove ${id}`} onClick={() => choose(id)}>×</button></span>
    })}</div>}
    <button type="button" className="reference-open" aria-label={triggerLabel} aria-expanded={open} onClick={() => setOpen((current) => !current)}>{triggerLabel}</button>
    {open && <div className="reference-menu"><input aria-label={`Search ${label}`} placeholder="Search by name, ID or alias" value={query} onChange={(event) => setQuery(event.target.value)} autoFocus />
      {results.loading && <p role="status">Searching…</p>}{results.error && <p className="form-message" role="alert">{errorMessage(results.error)}</p>}
      {!results.loading && items.length === 0 && <p className="empty">No matching {readable(kind).toLowerCase()} records.</p>}
      {items.map((item) => {
        const row = safeObject(item.record)
        const context = kind === 'STATE' ? `${String(row?.perspective ?? '')} · ${String(positionNames.get(String(row?.position_id ?? '')) ?? row?.position_id ?? '')}` : String(row?.category ?? '')
        return <button type="button" className={`reference-option ${selected.includes(item.id) ? 'selected' : ''}`} key={item.id} onClick={() => choose(item.id)}><strong>{recordTitle(item.record, item.id)}</strong><small>{item.id}{context ? ` · ${context}` : ''}</small>{selected.includes(item.id) && <span aria-label="Selected">✓</span>}</button>
      })}
      {results.data && results.data.authoringEntityPage.totalCount > items.length && <small className="helper">Showing {items.length} of {results.data.authoringEntityPage.totalCount} matches. Add a search term to narrow the list.</small>}
    </div>}
    {helper && <small>{helper}</small>}
  </div>
}

function TransitionSummary({ source, technique, destination, reaction, sourceId, techniqueId, destinationId, reactionId, prerequisites }: { source: EntityRecord | null; technique: EntityRecord | null; destination: EntityRecord | null; reaction: EntityRecord | null; sourceId: string; techniqueId: string; destinationId: string; reactionId: string; prerequisites: string[] }) {
  return <aside className="transition-summary" aria-label="Transition summary"><div className="eyebrow">FORM SUMMARY · CURRENT VALUES</div>
    <strong>{(source ? recordTitle(source, sourceId) : sourceId) || 'Choose source state'} <span>→</span> {reaction ? recordTitle(reaction, reactionId) : reactionId ? reactionId : 'Practitioner-initiated'} <span>→</span> {(technique ? recordTitle(technique, techniqueId) : techniqueId) || 'Choose technique'} <span>→</span> {(destination ? recordTitle(destination, destinationId) : destinationId) || 'Choose destination'}</strong>
    <p>The destination describes a conditional outcome under resistance, not a guaranteed result.</p>
    <small>Prerequisites: {prerequisites.length ? prerequisites.join(', ') : 'None selected'}</small>
    <small>This local form summary is not saved and does not affect the workspace graph.</small>
  </aside>
}

function SavedTransitionPreview({ workspaceRevision, loading, error, graph, transitionId, sourceId, destinationId }: {
  workspaceRevision: number
  loading: boolean
  error: string
  graph?: WorkspaceGraphNeighborhoodQuery['workspaceGraphNeighborhood']
  transitionId?: string
  sourceId: string
  destinationId: string
}) {
  const consistent = graph?.workspaceRevision === workspaceRevision
  const saved = graph?.transitions.find((item) => item.id === transitionId && !item.historical)
  const competitors = graph?.transitions.filter((item) => item.sourceStateId === sourceId && item.id !== transitionId) ?? []
  const followups = graph?.transitions.filter((item) => item.sourceStateId === destinationId) ?? []
  return <section className="saved-transition-preview" aria-label="Saved transition graph preview">
    <div className="eyebrow">SAVED REVISION PREVIEW · r{graph?.workspaceRevision ?? workspaceRevision}</div>
    <p>This context comes from the saved candidate graph. Unsaved form values stay local until you save.</p>
    {loading && <p role="status">Loading saved graph context…</p>}
    {error && <p role="alert">Could not load saved graph context: {error}</p>}
    {!loading && !error && graph && !consistent && <p role="alert">Workspace changed. Refresh the saved graph preview before relying on this context.</p>}
    {consistent && saved && <div className="saved-preview-route"><span>{saved.sourceStateName}</span><b>→</b><span>{saved.reactionName ?? 'Practitioner initiated'}</span><b>→</b><span>{saved.techniqueName}</span><b>→</b><span>{saved.destinationStateName}</span></div>}
    {consistent && !saved && <p>{transitionId ? 'This transition is not available in the saved candidate graph.' : 'This is a new form. The saved graph does not include the unsaved transition.'}</p>}
    {consistent && <div className="saved-preview-context">
      <div><strong>Other saved actions from source</strong>{competitors.length ? <ul>{competitors.map((item) => <li key={item.instanceId}>{item.reactionName ?? 'Practitioner initiated'} → {item.techniqueName} → {item.destinationStateName}</li>)}</ul> : <p>No other saved outgoing transitions in this neighborhood.</p>}</div>
      <div><strong>Saved follow-ups from destination</strong>{followups.length ? <ul>{followups.map((item) => <li key={item.instanceId}>{item.techniqueName} → {item.destinationStateName}</li>)}</ul> : <p>No follow-ups in this neighborhood.</p>}</div>
    </div>}
  </section>
}

function RelatedTransitions({ currentId, sourceId, reactionId, techniqueId, destinationId, groups }: {
  currentId: string
  sourceId: string
  reactionId: string
  techniqueId: string
  destinationId: string
  groups: { label: string; data: unknown; field: string; target: string }[]
}) {
  const related = groups.map((group) => ({
    ...group,
    rows: safeList(safeObject(group.data)?.dependents).filter((item) => item.entityType === 'TRANSITION' && item.field === group.field && item.entityId !== currentId),
  }))
  if (!sourceId && !reactionId && !techniqueId && !destinationId) return null
  return <section className="related-transitions"><div className="eyebrow">RELATED TRANSITIONS · STRUCTURED REFERENCE</div>
    {related.map((group) => group.target && <div className="related-transition-group" key={`${group.label}-${group.target}`}><strong>{group.label}</strong>{group.rows.length ? <ul>{group.rows.map((row) => <li key={`${String(row.entityId)}-${group.field}`}><Link to={`${sectionPath('TRANSITION')}?entity=${encodeURIComponent(String(row.entityId))}`}>{String(row.entity_name ?? row.entityId)}</Link><small>{String(row.entityId)} · {group.field.replaceAll('_', ' ')}</small></li>)}</ul> : <p className="empty">No other matching transition records.</p>}</div>)}
  </section>
}

function ValidationPage({ workspace }: { workspace: WorkspaceSummary }) {
  const query = useQuery<AuthoringValidationQuery>(VALIDATION, { variables: { workspaceId: workspace.id }, fetchPolicy: 'network-only' })
  const report = query.data?.validateAuthoringWorkspace
  const grouped = ['ERROR', 'WARNING', 'INFO'].map((severity) => ({ severity, rows: report?.findings.filter((finding) => finding.severity === severity) ?? [] }))
  return <>
    <PageHeading kicker="STRUCTURAL VALIDATION" title="Validation" subtitle="Findings are generated by the backend domain validator. Structural validity does not mean instructional content has been technically reviewed." action={<button className="button secondary" onClick={() => void query.refetch()}>Run validation</button>} />
    {query.loading && <div className="loading" role="status">Validating workspace revision…</div>}{query.error && <div className="error-banner" role="alert">{errorMessage(query.error)}</div>}
    {report && <><div className={`validation-banner ${report.valid ? 'valid' : 'invalid'}`}><strong>{report.valid ? 'Candidate is structurally valid' : 'Candidate has structural errors'}</strong><span>Validated revision {report.revision} · base {report.baseContentVersion}</span></div>
      {report.revision !== workspace.revision && <div className="stale-banner" role="alert">This report is for revision {report.revision}; the workspace is now revision {workspace.revision}. Run validation again.</div>}
      {grouped.map((group) => <section className="panel findings-panel" key={group.severity}><div className="panel-head"><h2>{readable(group.severity)}</h2><span>{group.rows.length}</span></div><div className="panel-body">{group.rows.length === 0 ? <p className="empty">No {group.severity.toLowerCase()} findings.</p> : group.rows.map((finding, index) => <FindingRow key={`${finding.code}-${finding.entityId}-${index}`} finding={finding} />)}</div></section>)}
    </>}
  </>
}

function FindingRow({ finding }: { finding: Finding }) {
  const findingKind = entityKinds.find((kind) => kind === finding.entityType)
  const entityPath = findingKind ? sectionPath(findingKind) : null
  return <article className={`finding-row severity-${finding.severity.toLowerCase()}`}><div><strong>{finding.message}</strong><p><code>{finding.code}</code> · {finding.entityType}{finding.entityId ? ` · ${finding.entityId}` : ''}{finding.fieldPath ? ` · ${finding.fieldPath}` : ''}</p></div>{entityPath && finding.entityId && <Link to={`${entityPath}?entity=${encodeURIComponent(finding.entityId)}`}>Open record</Link>}</article>
}

function ChangeSetPage({ workspace }: { workspace: WorkspaceSummary }) {
  const query = useQuery<AuthoringChangeSetQuery>(CHANGE_SET, { variables: { workspaceId: workspace.id }, fetchPolicy: 'network-only' })
  const [filterKind, setFilterKind] = useState('')
  const [filterCategory, setFilterCategory] = useState('')
  const data = safeObject(query.data?.authoringChangeSet)
  const groups = ['additions', 'modifications', 'deprecations', 'reactivations', 'unchanged'].map((key) => ({ key, rows: safeList(data?.[key]).filter((row) => (!filterKind || row.entityType === filterKind) && (!filterCategory || key === filterCategory)) }))
  const relationships = safeList(data?.relationship_changes).filter((row) => !filterKind || row.entity_type === filterKind)
  return <>
    <PageHeading kicker="BASELINE COMPARISON" title="Change Set" subtitle="Compare the saved candidate to its canonical baseline. This view has no publication action." />
    {query.loading && <div className="loading" role="status">Building comparison…</div>}{query.error && <div className="error-banner" role="alert">{errorMessage(query.error)}</div>}
    {data && <><div className="change-filters"><label className="field"><span>Entity type</span><select aria-label="Filter change set by entity type" value={filterKind} onChange={(event) => setFilterKind(event.target.value)}><option value="">All entity types</option>{entityKinds.map((kind) => <option key={kind} value={kind}>{readable(kind)}</option>)}</select></label><label className="field"><span>Change category</span><select aria-label="Filter change set by change category" value={filterCategory} onChange={(event) => setFilterCategory(event.target.value)}><option value="">All changes</option>{groups.map((group) => <option key={group.key} value={group.key}>{readable(group.key)}</option>)}</select></label><span>Workspace revision {String(data.workspace_revision ?? workspace.revision)}</span></div>
      <div className="change-group-grid">{groups.filter((group) => !filterCategory || group.key === filterCategory).map((group) => <section className="panel change-group" key={group.key}><div className="panel-head"><h2>{readable(group.key)}</h2><strong>{group.rows.length}</strong></div><div className="panel-body">{group.rows.length === 0 ? <p className="empty">No {readable(group.key).toLowerCase()} records.</p> : group.rows.map((row) => <ChangeRow key={`${group.key}-${String(row.entity_type)}-${String(row.id)}`} row={row} group={group.key} />)}</div></section>)}</div>
      <section className="panel findings-panel"><div className="panel-head"><h2>Relationship changes</h2><span>{relationships.length}</span></div><div className="panel-body">{relationships.length === 0 ? <p className="empty">No relationship changes.</p> : relationships.map((row, index) => <article className="finding-row" key={`${String(row.entity_id)}-${String(row.field)}-${index}`}><div><strong>{String(row.entity_id)} · {readable(String(row.field))}</strong><p>Added: {relationshipLabels(row.added, row.added_labels).join(', ') || 'none'} · Removed: {relationshipLabels(row.removed, row.removed_labels).join(', ') || 'none'}</p></div></article>)}</div></section>
    </>}
  </>
}

function ChangeRow({ row, group }: { row: Record<string, unknown>; group: string }) {
  const type = String(row.entity_type ?? 'CONCEPT') as EntityKindName
  const before = safeObject(row.before)
  const after = safeObject(row.after)
  const changed = Array.isArray(row.changed_fields) ? row.changed_fields.map(String) : []
  return <article className="change-row"><div className="change-title"><strong>{String(row.name ?? row.id)}</strong><Link to={`${sectionPath(type)}?entity=${encodeURIComponent(String(row.id ?? ''))}`}>{String(row.id)}</Link></div>
    {changed.length > 0 && <div className="field-diff-list">{changed.map((field) => <div key={field}><code>{field}</code><del>{before?.[field] === null || before?.[field] === undefined ? '∅' : JSON.stringify(before[field])}</del><span>→</span><ins>{after?.[field] === null || after?.[field] === undefined ? '∅' : JSON.stringify(after[field])}</ins></div>)}</div>}
    {changed.length === 0 && <small>{group === 'additions' ? 'Added to candidate' : group === 'unchanged' ? 'Matches baseline' : readable(group)}</small>}
  </article>
}

function ImportExportPage({ workspace, refresh }: { workspace: WorkspaceSummary; refresh: () => Promise<unknown> }) {
  const [text, setText] = useState('')
  const [packageValue, setPackageValue] = useState<unknown>(null)
  const [previewRevision, setPreviewRevision] = useState<number | null>(null)
  const [message, setMessage] = useState('')
  const [previewPackage, previewResult] = useMutation<PreviewKnowledgePackageMutation, PreviewKnowledgePackageMutationVariables>(PREVIEW_PACKAGE)
  const [applyPackage, applyResult] = useMutation<ApplyKnowledgePackageMutation, ApplyKnowledgePackageMutationVariables>(APPLY_PACKAGE)
  const exportQuery = useQuery<{ exportAuthoringCandidate: string }>(EXPORT_CANDIDATE, { variables: { workspaceId: workspace.id }, skip: true, fetchPolicy: 'network-only' })
  const preview = previewResult.data?.previewKnowledgePackage
  const changes = safeObject(preview?.changeSet)
  const changedRows = ['additions', 'modifications', 'deprecations', 'reactivations', 'unchanged'].map((key) => ({ key, rows: safeList(changes?.[key]) }))
  const findings = mapFindings(preview?.findings)

  async function readFile(file?: File) {
    if (!file) return
    if (file.size > packageSizeLimit) { setMessage('Package file is larger than the 1 MiB authoring request limit.'); return }
    try { setText(await file.text()); setPackageValue(null); setPreviewRevision(null); setMessage('') }
    catch { setMessage('Could not read the selected file.') }
  }
  async function runPreview() {
    setMessage('')
    if (new Blob([text]).size > packageSizeLimit) { setMessage('Package JSON is larger than the 1 MiB authoring request limit.'); return }
    let parsed: unknown
    try { parsed = JSON.parse(text) } catch { setMessage('Enter valid JSON before previewing.'); return }
    if (!safeObject(parsed)) { setMessage('The package root must be a JSON object.'); return }
    try {
      const response = await previewPackage({ variables: { workspaceId: workspace.id, package: parsed } })
      if (!response.data) throw new Error('Preview did not return a result.')
      setPackageValue(parsed); setPreviewRevision(response.data.previewKnowledgePackage.workspaceRevision)
    } catch (error) { setMessage(errorMessage(error)); setPackageValue(null); setPreviewRevision(null) }
  }
  async function apply() {
    if (!packageValue || previewRevision === null || previewRevision !== workspace.revision || preview?.workspaceRevision !== workspace.revision || !preview.valid) return
    if (!window.confirm(`Apply package ${preview.packageId ?? ''} to workspace revision ${workspace.revision}? This saves candidate changes but does not publish them.`)) return
    try { await applyPackage({ variables: { workspaceId: workspace.id, expectedRevision: workspace.revision, package: packageValue } }); setMessage('Package applied to the draft candidate.'); setPreviewRevision(null); await refresh() }
    catch (error) { setMessage(errorMessage(error)) }
  }
  async function downloadExport() {
    try {
      const response = await exportQuery.refetch({ workspaceId: workspace.id })
      const content = response.data?.exportAuthoringCandidate
      if (!content) throw new Error('The API returned no candidate JSON.')
      const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }))
      const anchor = document.createElement('a'); anchor.href = url; anchor.download = `${workspace.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-candidate-r${workspace.revision}.json`; anchor.click(); URL.revokeObjectURL(url)
    } catch (error) { setMessage(errorMessage(error)) }
  }

  return <>
    <PageHeading kicker="INCREMENTAL KNOWLEDGE PACKAGES" title="Import and Export" subtitle="Preview packages without mutation, then explicitly apply valid changes to the current draft revision." />
    <div className="import-export-grid">
      <section className="panel import-panel"><div className="panel-head"><h2>Import incremental package</h2><span className="step-label">MAX 1 MiB</span></div><div className="panel-body form-stack">
        <label className="field"><span>Upload JSON package</span><input type="file" accept="application/json,.json" onChange={(event) => void readFile(event.target.files?.[0])} /></label>
        <label className="field"><span>Or paste package JSON</span><textarea rows={14} spellCheck={false} value={text} onChange={(event) => { setText(event.target.value); setPackageValue(null); setPreviewRevision(null) }} placeholder="Paste the Stage 1 incremental package JSON…" /></label>
        <div className="inline-actions"><button className="button primary" onClick={() => void runPreview()} disabled={!text.trim() || previewResult.loading}>Preview package</button><button className="button secondary" onClick={() => { setText(''); setPackageValue(null); setPreviewRevision(null); setMessage('') }}>Clear</button></div>
        {message && <div className="error-banner" role="alert">{message}</div>}
        {preview && <div className="package-preview" aria-live="polite"><div className={`validation-banner ${preview.valid ? 'valid' : 'invalid'}`}><strong>{preview.valid ? 'Preview is valid' : 'Preview has conflicts or validation errors'}</strong><span>Package {preview.packageId ?? 'unknown'} · workspace revision {preview.workspaceRevision} · current baseline {preview.baseIsCurrent ? 'yes' : 'no'}</span></div>
          {previewRevision !== workspace.revision && <div className="stale-banner" role="alert">Workspace changed after preview. Preview again before applying.</div>}
          <div className="package-change-counts">{changedRows.map((group) => <div key={group.key}><strong>{group.rows.length}</strong><span>{readable(group.key)}</span></div>)}</div>
          {changedRows.filter((group) => group.key !== 'unchanged').map((group) => group.rows.length > 0 && <section key={group.key}><h3>{readable(group.key)}</h3>{group.rows.map((row) => <div className="change-row" key={`${String(row.entity_type)}-${String(row.id)}`}><strong>{String(row.name ?? row.id)}</strong><small>{String(row.entity_type ?? '')} · {String(row.id ?? '')}{Array.isArray(row.changed_fields) && row.changed_fields.length ? ` · ${row.changed_fields.map(String).join(', ')}` : ''}</small></div>)}</section>)}
          <h3>Preview findings</h3>{findings.length === 0 ? <p className="empty">No validation findings.</p> : findings.map((finding, index) => <FindingRow finding={finding} key={`${finding.code}-${finding.entityId}-${index}`} />)}
          <button className="button primary" disabled={!preview.valid || previewRevision !== workspace.revision || applyResult.loading} onClick={() => void apply()}>{applyResult.loading ? 'Applying…' : 'Confirm and apply package'}</button>
        </div>}
      </div></section>
      <section className="panel export-panel"><div className="panel-head"><h2>Export canonical candidate</h2></div><div className="panel-body"><p>Export is allowed only when backend validation passes. This downloads a deterministic JSON candidate and does not publish it.</p><dl className="detail-list"><div><dt>Content version</dt><dd>{workspace.baseContentVersion} + draft changes</dd></div><div><dt>Workspace revision</dt><dd>{workspace.revision}</dd></div><div><dt>Base fingerprint</dt><dd><code>{workspace.baseFingerprint}</code></dd></div><div><dt>Format</dt><dd>Canonical knowledge JSON</dd></div></dl><button className="button primary" onClick={() => void downloadExport()} disabled={exportQuery.loading}>{exportQuery.loading ? 'Preparing export…' : 'Download candidate JSON'}</button><div className="download-links"><a href="/authoring/reference-catalog.json" download>Reference catalog</a><a href="/authoring/incremental-package.schema.json" download>Incremental package schema</a></div><p className="helper">Publication, canonical file promotion and Neo4j reconciliation are separate future workflows.</p></div></section>
    </div>
  </>
}

function ConflictPanel({ revision, onReload, onRetry }: { revision: number; onReload: () => void | Promise<unknown>; onRetry: () => void | Promise<unknown> }) {
  return <section className="conflict-panel" role="alert"><div><strong>Workspace revision conflict</strong><p>Another session saved changes. Your current form values are still here. Reload the latest record or explicitly retry against revision {revision}.</p></div><button className="button secondary" type="button" onClick={() => void onReload()}>Reload latest</button><button className="button primary" type="button" onClick={() => void onRetry()}>Confirm retry</button></section>
}

function PageHeading({ kicker, title, subtitle, action }: { kicker: string; title: string; subtitle: string; action?: React.ReactNode }) {
  return <div className="page-heading"><div><div className="eyebrow">{kicker}</div><h1>{title}</h1><p className="subtitle">{subtitle}</p></div>{action}</div>
}
