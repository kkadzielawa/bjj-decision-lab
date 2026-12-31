import { MockedProvider, type MockedResponse } from '@apollo/client/testing'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { GraphQLError } from 'graphql'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  AUTHORING_STATUS,
  CHANGE_SET,
  CREATE_WORKSPACE,
  DEPENDENCIES,
  ENTITY,
  ENTITY_PAGE,
  UPDATE_ENTITY,
  VALIDATION,
  WORKSPACE,
  WORKSPACES,
} from './operations'
import { AuthoringStudio } from './AuthoringStudio'
import { getAuthoringToken, setAuthoringToken } from './session'
import { entityKinds, kindEnum, type WorkspaceSummary } from './types'

const workspace: WorkspaceSummary = {
  id: 'ws-test', name: 'Studio test', description: 'Temporary test workspace',
  baseContentVersion: 'v-test', baseFingerprint: `sha256:${'a'.repeat(64)}`,
  revision: 3, createdAt: '2026-12-30T12:00:00Z', modifiedAt: '2026-12-30T12:00:00Z', baseIsCurrent: true,
}

function response(query: unknown, data: unknown, variables?: Record<string, unknown>): MockedResponse {
  return { request: { query: query as never, ...(variables ? { variables } : {}) }, result: { data: data as never } }
}

function studioMocks(section: string, extras: MockedResponse[] = []): MockedResponse[] {
  const base: MockedResponse[] = [
    response(AUTHORING_STATUS, { authoringEnabled: true }),
    response(WORKSPACES, { authoringWorkspaces: [workspace] }, { limit: 100, offset: 0 }),
    response(WORKSPACE, { authoringWorkspace: workspace }, { workspaceId: workspace.id }),
  ]
  if (['positions', 'states', 'reactions', 'techniques', 'transitions', 'prerequisites', 'concepts', 'media', 'sources'].includes(section)) {
    const kind = ({ positions: 'POSITION', states: 'STATE', reactions: 'REACTION', techniques: 'TECHNIQUE', transitions: 'TRANSITION', prerequisites: 'PREREQUISITE', concepts: 'CONCEPT', media: 'MEDIA', sources: 'SOURCE' } as const)[section as 'positions']
    base.push(response(ENTITY_PAGE, { authoringEntityPage: { totalCount: 0, items: [] } }, { workspaceId: workspace.id, query: '', entityType: kindEnum(kind), category: null, editorialStatus: null, lifecycleStatus: null, limit: 20, offset: 0 }))
  }
  return [...base, ...extras]
}

function renderStudio(mocks: MockedResponse[], route = '/authoring/overview') {
  return render(<MockedProvider mocks={mocks} addTypename={false}><MemoryRouter initialEntries={[route]}><Routes><Route path="/authoring/*" element={<AuthoringStudio />} /></Routes></MemoryRouter></MockedProvider>)
}

beforeEach(() => {
  localStorage.clear()
  setAuthoringToken(null)
})

afterEach(() => {
  cleanup()
  setAuthoringToken(null)
  vi.restoreAllMocks()
})

describe('Authoring Studio workflows', () => {
  it('shows disabled authoring state without requesting protected workspace data', async () => {
    renderStudio([response(AUTHORING_STATUS, { authoringEnabled: false })])
    expect(await screen.findByRole('heading', { name: 'Authoring is disabled' })).toBeTruthy()
    expect(screen.queryByLabelText('Authoring token')).toBeNull()
  })

  it('keeps the local bearer token in memory and requires it before loading workspaces', async () => {
    renderStudio([
      response(AUTHORING_STATUS, { authoringEnabled: true }),
      response(WORKSPACES, { authoringWorkspaces: [] }, { limit: 100, offset: 0 }),
    ])
    fireEvent.change(await screen.findByLabelText('Authoring token'), { target: { value: 'local-test-token' } })
    fireEvent.click(screen.getByRole('button', { name: 'Connect' }))
    expect(await screen.findByRole('heading', { name: 'Create workspace' })).toBeTruthy()
    expect(getAuthoringToken()).toBe('local-test-token')
    expect(localStorage.getItem('bjjdl.authoring.token')).toBeNull()
  })

  it('creates and selects a named workspace through the GraphQL mutation', async () => {
    setAuthoringToken('local-test-token')
    const created = { ...workspace, id: 'ws-created', name: 'New curriculum draft', revision: 1 }
    const mocks = [
      response(AUTHORING_STATUS, { authoringEnabled: true }),
      response(WORKSPACES, { authoringWorkspaces: [] }, { limit: 100, offset: 0 }),
      { request: { query: CREATE_WORKSPACE, variables: { name: 'New curriculum draft', description: 'Opening transition work' } }, result: { data: { createAuthoringWorkspace: created } } },
      response(WORKSPACES, { authoringWorkspaces: [created] }, { limit: 100, offset: 0 }),
      response(WORKSPACE, { authoringWorkspace: created }, { workspaceId: created.id }),
      response(WORKSPACE, { authoringWorkspace: created }, { workspaceId: created.id }),
      response(VALIDATION, { validateAuthoringWorkspace: { valid: true, revision: 1, baseContentVersion: 'v-test', baseFingerprint: created.baseFingerprint, findings: [] } }, { workspaceId: created.id }),
      response(CHANGE_SET, { authoringChangeSet: { additions: [], modifications: [], deprecations: [], reactivations: [], unchanged: [] } }, { workspaceId: created.id }),
      ...entityKinds.map((kind) => response(ENTITY_PAGE, { authoringEntityPage: { totalCount: kind === 'STATE' ? 2 : 0, items: [] } }, { workspaceId: created.id, query: '', entityType: kindEnum(kind), category: null, editorialStatus: null, lifecycleStatus: null, limit: 1, offset: 0 })),
    ]
    renderStudio(mocks)
    await screen.findByRole('heading', { name: 'Start with a draft workspace' })
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'New curriculum draft' } })
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Opening transition work' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create workspace' }))
    expect(await screen.findByRole('option', { name: 'New curriculum draft · r1' })).toBeTruthy()
  })

  it('renders the dedicated practitioner-initiated transition workflow with Unknown ratings', async () => {
    setAuthoringToken('local-test-token')
    localStorage.setItem('bjjdl.authoring.workspace', workspace.id)
    renderStudio(studioMocks('transitions'), '/authoring/transitions')
    fireEvent.click(await screen.findByRole('button', { name: 'New transition' }))
    expect(await screen.findByText(/Practitioner-initiated/)).toBeTruthy()
    expect(screen.getByLabelText(/Inversion required/).querySelector('option:checked')?.textContent).toBe('Unknown')
    expect(screen.getByRole('button', { name: 'Search Opponent reaction (optional)' })).toBeTruthy()
    expect(screen.getByLabelText('Identifier').getAttribute('readonly')).toBeNull()
  })

  it('preserves immutable identifiers when editing an existing record', async () => {
    setAuthoringToken('local-test-token')
    localStorage.setItem('bjjdl.authoring.workspace', workspace.id)
    const pageVariables = { workspaceId: workspace.id, query: '', entityType: kindEnum('CONCEPT'), category: null, editorialStatus: null, lifecycleStatus: null, limit: 20, offset: 0 }
    renderStudio([
      ...studioMocks('overview'),
      response(ENTITY_PAGE, { authoringEntityPage: { totalCount: 1, items: [{ entityType: kindEnum('CONCEPT'), id: 'base-concept', record: { id: 'base-concept', name: 'Base concept', description: '', category: 'CONTROL', editorial_status: 'DRAFT', lifecycle_status: 'ACTIVE' } }] } }, pageVariables),
      response(ENTITY, { authoringEntity: { entityType: kindEnum('CONCEPT'), id: 'base-concept', record: { id: 'base-concept', name: 'Base concept', description: '', category: 'CONTROL', editorial_status: 'DRAFT', lifecycle_status: 'ACTIVE' } } }, { workspaceId: workspace.id, entityType: kindEnum('CONCEPT'), entityId: 'base-concept' }),
      response(DEPENDENCIES, { inspectAuthoringDependencies: { dependents: [] } }, { workspaceId: workspace.id, entityType: kindEnum('CONCEPT'), entityId: 'base-concept' }),
    ], '/authoring/concepts')
    fireEvent.click(await screen.findByRole('button', { name: /Base concept/ }))
    const identifier = await screen.findByLabelText(/Identifier/)
    expect((identifier as HTMLInputElement).readOnly).toBe(true)
    expect((identifier as HTMLInputElement).value).toBe('base-concept')
  })

  it('rejects malformed package JSON before preview and does not issue an apply mutation', async () => {
    setAuthoringToken('local-test-token')
    localStorage.setItem('bjjdl.authoring.workspace', workspace.id)
    renderStudio(studioMocks('import-export'), '/authoring/import-export')
    fireEvent.change(await screen.findByLabelText('Or paste package JSON'), { target: { value: '{bad json' } })
    fireEvent.click(screen.getByRole('button', { name: 'Preview package' }))
    expect(await screen.findByText('Enter valid JSON before previewing.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Confirm and apply package' })).toBeNull()
  })

  it('groups backend validation findings and links a finding to its editor', async () => {
    setAuthoringToken('local-test-token')
    localStorage.setItem('bjjdl.authoring.workspace', workspace.id)
    const report = { valid: false, revision: 3, baseContentVersion: 'v-test', baseFingerprint: workspace.baseFingerprint, findings: [{ code: 'MISSING_TECHNIQUE', severity: 'ERROR', entityType: 'TRANSITION', entityId: 'guard-to-mount', fieldPath: 'technique_id', message: 'Select a technique.' }] }
    renderStudio([...studioMocks('validation'), response(VALIDATION, { validateAuthoringWorkspace: report }, { workspaceId: workspace.id })], '/authoring/validation')
    expect(await screen.findByText('Select a technique.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Open record' }).getAttribute('href')).toBe('/authoring/transitions?entity=guard-to-mount')
  })

  it('shows field-level baseline differences and does not expose publication controls', async () => {
    setAuthoringToken('local-test-token')
    localStorage.setItem('bjjdl.authoring.workspace', workspace.id)
    const changes = { workspace_revision: 3, additions: [], modifications: [{ entity_type: 'TECHNIQUE', id: 'hip-bump-sweep', name: 'Hip bump sweep', changed_fields: ['description'], before: { description: 'Old description' }, after: { description: 'Revised description' } }], deprecations: [], reactivations: [], unchanged: [], relationship_changes: [] }
    renderStudio([...studioMocks('change-set'), response(CHANGE_SET, { authoringChangeSet: changes }, { workspaceId: workspace.id })], '/authoring/change-set')
    expect(await screen.findByText('"Old description"')).toBeTruthy()
    expect(screen.getByText('"Revised description"')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /publish/i })).toBeNull()
  })

  it('reports a revision conflict while preserving the form value', async () => {
    setAuthoringToken('local-test-token')
    localStorage.setItem('bjjdl.authoring.workspace', workspace.id)
    const concept = { id: 'base-concept', name: 'Base concept', description: '', category: 'CONTROL', editorial_status: 'DRAFT', lifecycle_status: 'ACTIVE' }
    const conceptRow = response(ENTITY_PAGE, { authoringEntityPage: { totalCount: 1, items: [{ entityType: kindEnum('CONCEPT'), id: concept.id, record: concept }] } }, { workspaceId: workspace.id, query: '', entityType: kindEnum('CONCEPT'), category: null, editorialStatus: null, lifecycleStatus: null, limit: 20, offset: 0 })
    const workspaceRefresh = response(WORKSPACE, { authoringWorkspace: { ...workspace, revision: 4 } }, { workspaceId: workspace.id })
    const listRefresh = response(WORKSPACES, { authoringWorkspaces: [{ ...workspace, revision: 4 }] }, { limit: 100, offset: 0 })
    renderStudio([
      ...studioMocks('overview'), conceptRow, conceptRow,
      response(ENTITY, { authoringEntity: { entityType: kindEnum('CONCEPT'), id: concept.id, record: concept } }, { workspaceId: workspace.id, entityType: kindEnum('CONCEPT'), entityId: concept.id }),
      response(DEPENDENCIES, { inspectAuthoringDependencies: { dependents: [] } }, { workspaceId: workspace.id, entityType: kindEnum('CONCEPT'), entityId: concept.id }),
      { request: { query: UPDATE_ENTITY, variables: { workspaceId: workspace.id, expectedRevision: workspace.revision, entityType: kindEnum('CONCEPT'), entityId: concept.id, record: { ...concept, description: 'Unsaved text' } } }, result: { errors: [new GraphQLError('Workspace revision conflict', { extensions: { code: 'REVISION_CONFLICT' } })] } },
      workspaceRefresh, listRefresh,
    ], '/authoring/concepts')
    fireEvent.click(await screen.findByRole('button', { name: /Base concept/ }))
    fireEvent.change(await screen.findByLabelText('Description'), { target: { value: 'Unsaved text' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText('Workspace revision conflict')).toBeTruthy()
    expect((screen.getByLabelText('Description') as HTMLTextAreaElement).value).toBe('Unsaved text')
    expect(screen.getByRole('button', { name: 'Reload latest' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Confirm retry' })).toBeTruthy()
  })
})
