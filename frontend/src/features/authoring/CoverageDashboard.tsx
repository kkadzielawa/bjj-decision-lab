import { useLazyQuery, useQuery } from '@apollo/client'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import type {
  CurriculumCoverageDashboardQuery,
  CurriculumCoverageDashboardQueryVariables,
  WorkspaceCoverageComparisonQuery,
  WorkspaceCoverageComparisonQueryVariables,
} from '../../graphql/generated'
import { CoverageDatasetMode, CoverageExportFormat, CoverageFindingCategory, CoverageFindingPriority } from '../../graphql/schema-types'
import { COVERAGE_COMPARISON, COVERAGE_DASHBOARD, COVERAGE_EXPORT } from './operations'
import type { EntityKindName, WorkspaceSummary } from './types'

type DatasetMode = CoverageDatasetMode
type Dashboard = CurriculumCoverageDashboardQuery['curriculumCoverageDashboard']
type Finding = Dashboard['findings']['items'][number]

const pageSize = 25
const entityKinds: Record<string, EntityKindName> = {
  POSITION: 'POSITION', STATE: 'STATE', REACTION: 'REACTION', TECHNIQUE: 'TECHNIQUE',
  TRANSITION: 'TRANSITION', PREREQUISITE: 'PREREQUISITE', CONCEPT: 'CONCEPT', MEDIA: 'MEDIA', SOURCE: 'SOURCE',
}
const entityPaths: Record<EntityKindName, string> = {
  POSITION: 'positions', STATE: 'states', REACTION: 'reactions', TECHNIQUE: 'techniques',
  TRANSITION: 'transitions', PREREQUISITE: 'prerequisites', CONCEPT: 'concepts', MEDIA: 'media', SOURCE: 'sources',
}

function readable(value: string): string {
  return value.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase())
}

function saveDownload(value: string, filename: string, type: string) {
  const url = URL.createObjectURL(new Blob([value], { type }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}

export function CoverageDashboard({ workspace }: { workspace: WorkspaceSummary }) {
  const [datasetMode, setDatasetMode] = useState<DatasetMode>(CoverageDatasetMode.WorkspaceCandidate)
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [priority, setPriority] = useState('')
  const [category, setCategory] = useState('')
  const [family, setFamily] = useState('')
  const [perspective, setPerspective] = useState('')
  const [editorialStatus, setEditorialStatus] = useState('')
  const [offset, setOffset] = useState(0)
  const isCanonical = datasetMode === CoverageDatasetMode.Canonical
  const variables: CurriculumCoverageDashboardQueryVariables = {
    datasetMode,
    profileId: 'controlled-no-gi',
    workspaceId: isCanonical ? null : workspace.id,
    expectedRevision: isCanonical ? null : workspace.revision,
    query: search,
    priority: (priority || null) as CurriculumCoverageDashboardQueryVariables['priority'],
    category: (category || null) as CurriculumCoverageDashboardQueryVariables['category'],
    positionFamilyId: family || null,
    perspective: perspective || null,
    entityType: null,
    editorialStatus: editorialStatus || null,
    limit: pageSize,
    offset,
  }
  const result = useQuery<CurriculumCoverageDashboardQuery, CurriculumCoverageDashboardQueryVariables>(COVERAGE_DASHBOARD, {
    variables,
    fetchPolicy: 'network-only',
  })
  const [compare, comparison] = useLazyQuery<WorkspaceCoverageComparisonQuery, WorkspaceCoverageComparisonQueryVariables>(COVERAGE_COMPARISON, { fetchPolicy: 'network-only' })
  const [exportReport, exportResult] = useLazyQuery(COVERAGE_EXPORT, { fetchPolicy: 'network-only' })
  const dashboard = result.data?.curriculumCoverageDashboard
  const summary = dashboard?.summary
  const findings = dashboard?.findings.items ?? []

  async function download(format: CoverageExportFormat) {
    try {
      const response = await exportReport({ variables: {
        exportFormat: format,
        datasetMode,
        profileId: 'controlled-no-gi',
        workspaceId: isCanonical ? null : workspace.id,
        expectedRevision: isCanonical ? null : workspace.revision,
      } })
      const content = response.data?.curriculumCoverageExport
      if (typeof content !== 'string') throw new Error('The API did not return an export.')
      const extension = format === CoverageExportFormat.Json ? 'json' : 'md'
      saveDownload(content, `curriculum-coverage-${datasetMode.toLowerCase()}-r${workspace.revision}.${extension}`, format === CoverageExportFormat.Json ? 'application/json' : 'text/markdown')
    } catch {
      // The query error is rendered below.
    }
  }

  return <div className="coverage-page">
    <div className="coverage-heading">
      <div><div className="eyebrow">FULL DATASET ANALYSIS · PROFILE {dashboard?.profile.version ?? '1.0.0'}</div><h2>Curriculum coverage</h2><p>Coverage reads the complete selected snapshot. The draft graph remains a bounded navigation view.</p></div>
      <label className="field coverage-mode"><span>Analyze snapshot</span><select aria-label="Analyze snapshot" value={datasetMode} onChange={(event) => { setDatasetMode(event.target.value as DatasetMode); setOffset(0) }}>
        <option value={CoverageDatasetMode.WorkspaceCandidate}>Workspace candidate</option>
        <option value={CoverageDatasetMode.WorkspaceBaseline}>Workspace baseline</option>
        <option value={CoverageDatasetMode.Canonical}>Canonical</option>
      </select></label>
    </div>

    {result.loading && !dashboard && <div className="loading" role="status">Analyzing the selected curriculum snapshot…</div>}
    {result.error && <div className="error-banner" role="alert">Could not analyze curriculum coverage: {result.error.message}</div>}
    {dashboard && <>
      <div className="coverage-meta" role="status">
        <span>{summary?.profileName} · v{summary?.profileVersion}</span>
        <span>{summary?.datasetMode.replaceAll('_', ' ')} · content {summary?.contentVersion}</span>
        <span>{summary?.workspaceRevision ? `Workspace revision ${summary.workspaceRevision}` : 'Canonical snapshot'}</span>
        <span className={summary?.analysisComplete ? 'coverage-complete' : 'coverage-partial'}>{summary?.analysisComplete ? 'Complete analysis' : `Partial analysis · ${summary?.truncationReasons.join(', ')}`}</span>
      </div>

      <section className="coverage-summary-grid" aria-label="Coverage summary">
        <SummaryCard label="Profile families present" value={`${summary?.positionFamilyPresentCount ?? 0} / ${summary?.positionFamilyCount ?? 0}`} detail={`${summary?.positionFamilyMissingCount ?? 0} missing expected families`} />
        <SummaryCard label="Eligible graph" value={`${summary?.eligibleStateCount ?? 0} states`} detail={`${summary?.eligibleTransitionCount ?? 0} transitions`} />
        <SummaryCard label="High priority findings" value={String(summary?.highPriorityFindingCount ?? 0)} detail={`${summary?.integrityErrorCount ?? 0} integrity errors`} />
        <SummaryCard label="Recovery review" value={summary?.analysisComplete ? String(summary.recoveryUnreachableCount ?? 0) : 'Partial'} detail={`${summary?.recoverySourceCount ?? 0} recovery sources`} />
      </section>

      <section className="panel coverage-panel">
        <div className="panel-head"><div><h3>Position family coverage</h3><p>Expected families and perspectives come from the versioned profile.</p></div><span className="step-label">{dashboard.positions.length} FAMILIES</span></div>
        <div className="coverage-family-grid">
          {dashboard.positions.map((position) => <article className={`coverage-family-card${position.present ? '' : ' missing'}`} key={position.familyId}>
            <div className="coverage-family-title"><div><h4>{position.name}</h4><code>{position.familyId}</code></div><span className={`coverage-status ${position.present ? 'present' : 'missing'}`}>{position.present ? 'Present' : 'Missing'}</span></div>
            <p>{position.description}</p>
            <div className="coverage-family-meta"><span>{position.activeStateCount} states</span><span>{position.eligibleTransitionCount} transitions</span><span>{position.editorialReadinessPercent}% documented</span></div>
            <div className="coverage-perspective-grid">
              {position.perspectives.map((row) => <div className="coverage-perspective" key={`${position.familyId}-${row.perspective}`}>
                <div className="coverage-perspective-title"><strong>{readable(row.perspective)}</strong><span className={`coverage-status status-${row.coverageStatus.toLowerCase()}`}>{readable(row.coverageStatus)}</span></div>
                <p>{row.stateCount} contextual states · {row.eligibleOutgoingCount} options · {row.uniqueReactionCount} reactions</p>
                <div className="coverage-metrics">{row.metrics.filter((metric) => metric.applicable).map((metric) => <span className={`coverage-metric metric-${metric.status.toLowerCase()}`} key={metric.dimension} title={metric.evidence.join(' · ')}>{metric.label}: {metric.actual}/{metric.minimum}</span>)}</div>
                {row.missingExpectedReactionIds.length > 0 && <p className="coverage-missing-reactions">Missing profile response IDs: {row.missingExpectedReactionIds.join(', ')}</p>}
                {row.stateIds.length > 0 && <Link to={`/authoring/states?entity=${encodeURIComponent(row.stateIds[0])}`}>Review {row.stateIds.length === 1 ? 'state' : `${row.stateIds.length} states`}</Link>}
                {!row.stateIds.length && row.positionId && <Link to={`/authoring/positions?entity=${encodeURIComponent(row.positionId)}`}>Review position</Link>}
              </div>)}
            </div>
          </article>)}
        </div>
      </section>

      <section className="panel coverage-panel">
        <div className="panel-head"><div><h3>Connectivity overview</h3><p>Directed movement reachability, weak/strong components, and high-degree states.</p></div><span className="step-label">{dashboard.connectivity.weakComponentCount} WEAK COMPONENTS</span></div>
        <div className="coverage-connectivity-grid">
          <div><strong>From profile entries</strong><p>{summary?.statesUnreachableFromEntriesCount ?? 0} eligible states are not reachable from declared entry states.</p><small>Entry IDs: {dashboard.connectivity.entryStateIds.join(', ') || 'none declared'}</small></div>
          <div><strong>Terminal outcomes</strong><p>{dashboard.connectivity.unableToReachGoalIds.length} eligible states cannot reach a declared goal.</p><small>Goal IDs: {dashboard.connectivity.goalStateIds.join(', ') || 'none declared'}</small></div>
          <div><strong>Disconnected states</strong><p>{summary?.isolatedStateCount ?? 0} isolated · {summary?.nonterminalDeadEndCount ?? 0} nonterminal dead ends.</p><small>{dashboard.connectivity.analysisComplete ? `${dashboard.connectivity.strongComponentCount} strongly connected components` : 'Connectivity is partial because an analysis bound was reached.'}</small></div>
        </div>
        <div className="coverage-hubs"><strong>High-degree states</strong>{dashboard.connectivity.hubs.length ? dashboard.connectivity.hubs.map((hub) => <Link key={hub.stateId} to={`/authoring/states?entity=${encodeURIComponent(hub.stateId)}`}><span>{hub.stateName}</span><small>{hub.outgoingTransitionDegree} out · {hub.incomingTransitionDegree} in · {hub.reachablePositionFamilyCount ?? '—'} reachable families</small></Link>) : <p className="empty">No active states in this snapshot.</p>}</div>
      </section>

      <section className="panel coverage-panel">
        <div className="panel-head"><div><h3>Coverage findings</h3><p>Findings explain the evidence and suggested review. They never add or rewrite curriculum content.</p></div><span className="step-label">{dashboard.findings.totalCount} MATCHES</span></div>
        <form className="coverage-filter-grid" onSubmit={(event) => { event.preventDefault(); setSearch(searchInput.trim()); setOffset(0) }}>
          <label className="field"><span>Search</span><input aria-label="Search coverage findings" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="State, ID, evidence, or explanation" /></label>
          <label className="field"><span>Priority</span><select aria-label="Finding priority" value={priority} onChange={(event) => { setPriority(event.target.value); setOffset(0) }}><option value="">All priorities</option>{Object.values(CoverageFindingPriority).map((item) => <option key={item} value={item}>{readable(item)}</option>)}</select></label>
          <label className="field"><span>Category</span><select aria-label="Finding category" value={category} onChange={(event) => { setCategory(event.target.value); setOffset(0) }}><option value="">All categories</option>{Object.values(CoverageFindingCategory).map((item) => <option key={item} value={item}>{readable(item)}</option>)}</select></label>
          <label className="field"><span>Position family</span><select aria-label="Finding position family" value={family} onChange={(event) => { setFamily(event.target.value); setOffset(0) }}><option value="">All families</option>{dashboard.positions.map((item) => <option key={item.familyId} value={item.familyId}>{item.name}</option>)}</select></label>
          <label className="field"><span>Perspective</span><select aria-label="Finding perspective" value={perspective} onChange={(event) => { setPerspective(event.target.value); setOffset(0) }}><option value="">All perspectives</option>{['TOP', 'BOTTOM', 'ATTACKER', 'DEFENDER', 'NEUTRAL'].map((item) => <option key={item} value={item}>{readable(item)}</option>)}</select></label>
          <label className="field"><span>Editorial status</span><select aria-label="Finding editorial status" value={editorialStatus} onChange={(event) => { setEditorialStatus(event.target.value); setOffset(0) }}><option value="">All editorial statuses</option>{['DRAFT', 'REVIEWED', 'VERIFIED'].map((item) => <option key={item} value={item}>{readable(item)}</option>)}</select></label>
          <button className="button secondary coverage-search-button" type="submit">Search findings</button>
        </form>
        {result.error && <div className="error-banner" role="alert">{result.error.message}</div>}
        <div className="coverage-findings-list">{findings.length ? findings.map((finding) => <FindingRow key={finding.id} finding={finding} />) : <p className="empty">No findings match these filters.</p>}</div>
        <div className="coverage-pagination"><span>Showing {dashboard.findings.totalCount ? offset + 1 : 0}–{Math.min(offset + pageSize, dashboard.findings.totalCount)} of {dashboard.findings.totalCount}</span><div><button className="button secondary" disabled={offset === 0 || result.loading} onClick={() => setOffset((value) => Math.max(0, value - pageSize))}>Previous</button><button className="button secondary" disabled={offset + pageSize >= dashboard.findings.totalCount || result.loading} onClick={() => setOffset((value) => value + pageSize)}>Next</button></div></div>
      </section>

      <section className="coverage-actions panel">
        <div><strong>Compare this workspace with its saved baseline</strong><p>Comparison uses the immutable workspace baseline and current revision {workspace.revision}.</p></div>
        <div className="coverage-action-buttons"><button className="button secondary" disabled={isCanonical || comparison.loading} onClick={() => void compare({ variables: { workspaceId: workspace.id, expectedRevision: workspace.revision, profileId: 'controlled-no-gi' } })}>{comparison.loading ? 'Comparing…' : 'Compare baseline and candidate'}</button><button className="button secondary" disabled={exportResult.loading} onClick={() => void download(CoverageExportFormat.Json)}>Download JSON</button><button className="button secondary" disabled={exportResult.loading} onClick={() => void download(CoverageExportFormat.Markdown)}>Download Markdown</button></div>
        {comparison.error && <p className="form-message" role="alert">Could not compare revisions: {comparison.error.message}</p>}
        {exportResult.error && <p className="form-message" role="alert">Could not create export: {exportResult.error.message}</p>}
        {comparison.data?.workspaceCoverageComparison && <ComparisonSummary comparison={comparison.data.workspaceCoverageComparison} />}
      </section>
    </>}
  </div>
}

function SummaryCard({ label, value, detail }: { label: string; value: string; detail: string }) {
  return <article className="coverage-summary-card"><span>{label}</span><strong>{value}</strong><small>{detail}</small></article>
}

function FindingRow({ finding }: { finding: Finding }) {
  const kind = entityKinds[finding.entityType]
  const entityLink = kind && finding.entityId ? `/authoring/${entityPaths[kind]}?entity=${encodeURIComponent(finding.entityId)}` : null
  return <article className={`coverage-finding priority-${finding.priority.toLowerCase()}`}>
    <div className="coverage-finding-head"><div><span className="coverage-finding-code">{finding.code}</span><span className={`coverage-priority priority-${finding.priority.toLowerCase()}`}>{readable(finding.priority)}</span><span className="coverage-category">{readable(finding.category)}</span></div>{entityLink && <Link to={entityLink}>Open {readable(finding.entityType)} · {finding.entityId}</Link>}</div>
    <p>{finding.explanation}</p>
    {finding.expectation && <small className="coverage-expectation">Profile expectation: {finding.expectation}</small>}
    {finding.evidence.length > 0 && <ul>{finding.evidence.slice(0, 4).map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul>}
    <div className="coverage-finding-footer"><span>{finding.affectedEntityCount} affected {finding.affectedEntityCount === 1 ? 'entity' : 'entities'}</span><span>{finding.editorialStatus ? `Editorial status: ${readable(finding.editorialStatus)}` : ''}</span></div>
    <p className="coverage-suggestion">Suggested review: {finding.suggestedAction}</p>
  </article>
}

function ComparisonSummary({ comparison }: { comparison: WorkspaceCoverageComparisonQuery['workspaceCoverageComparison'] }) {
  return <div className="coverage-comparison" role="status">
    <strong>Baseline → candidate · revision {comparison.workspaceRevision}</strong>
    <div><span>{comparison.eligibleTransitionDelta >= 0 ? '+' : ''}{comparison.eligibleTransitionDelta} transitions</span><span>{comparison.positionFamilyPresentDelta >= 0 ? '+' : ''}{comparison.positionFamilyPresentDelta} families present</span><span>{comparison.recoveryUnreachableDelta >= 0 ? '+' : ''}{comparison.recoveryUnreachableDelta} unreachable recovery routes</span></div>
    <small>{comparison.resolvedFindings.length} resolved · {comparison.introducedFindings.length} introduced · {comparison.remainingFindings.length} remaining findings · {comparison.baseIsCurrent ? 'baseline is current' : 'baseline is stale'}</small>
    {comparison.positionDeltas.length > 0 && <ul>{comparison.positionDeltas.filter((row) => row.stateCountDelta !== 0 || row.transitionCountDelta !== 0).slice(0, 8).map((row) => <li key={row.familyId}>{row.name}: {row.stateCountDelta >= 0 ? '+' : ''}{row.stateCountDelta} states, {row.transitionCountDelta >= 0 ? '+' : ''}{row.transitionCountDelta} transitions</li>)}</ul>}
  </div>
}
