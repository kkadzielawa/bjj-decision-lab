import AxeBuilder from '@axe-core/playwright'
import { createHash } from 'node:crypto'
import { mkdir, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { expect, test, type APIRequestContext, type Page } from '@playwright/test'

const apiUrl = process.env.BJJDL_E2E_API_URL ?? 'http://127.0.0.1:28080/graphql'
const token = process.env.BJJDL_E2E_AUTHORING_TOKEN ?? ''
const canonicalPath = resolve(process.cwd(), '../knowledge/curriculum.json')
const screenshotDirectory = process.env.BJJDL_STAGE3_SCREENSHOT_DIR ?? resolve(process.cwd(), '../docs/authoring/screenshots')
let cleanupWorkspaceId = ''

type GraphState = { id: string; name: string; supportsExpansionIds: string[] }
type GraphTransition = {
  id: string
  instanceId: string
  sourceStateId: string
  destinationStateId: string
  historical: boolean
  available: boolean
  changeCategory: string
}
type GraphProjection = {
  workspaceRevision: number
  mode: string
  truncated: boolean
  states: GraphState[]
  transitions: GraphTransition[]
}
type GraphqlPayload = {
  data?: Record<string, unknown>
  errors?: { message: string; extensions?: { code?: string } }[]
}

test.beforeEach(() => {
  test.skip(!token, 'Set BJJDL_E2E_AUTHORING_TOKEN to run isolated Stage 3 browser acceptance tests.')
})

async function graphql(
  request: APIRequestContext,
  query: string,
  variables: Record<string, unknown> = {},
  bearer = token,
): Promise<GraphqlPayload> {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (bearer) headers.Authorization = `Bearer ${bearer}`
  let lastError: unknown
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await request.post(apiUrl, { headers, data: { query, variables }, timeout: 10_000 })
      expect(response.ok(), `GraphQL HTTP ${response.status()}`).toBe(true)
      return await response.json() as GraphqlPayload
    } catch (error) {
      lastError = error
      await new Promise((resolveAttempt) => setTimeout(resolveAttempt, 250 * (attempt + 1)))
    }
  }
  throw lastError
}

async function connectStudio(page: Page) {
  await page.goto('/authoring/overview')
  await expect(page.getByRole('heading', { name: 'Authoring Studio' })).toBeVisible()
  const tokenField = page.getByLabel('Authoring token')
  if (await tokenField.isVisible().catch(() => false)) {
    await tokenField.fill(token)
    await page.getByRole('button', { name: 'Connect' }).click()
  }
  await expect(page.getByLabel('Active draft workspace')).toBeVisible()
}

async function createWorkspace(page: Page, name: string): Promise<string> {
  await expect(page.getByRole('heading', { name: 'Start with a draft workspace' })).toBeVisible()
  await page.getByLabel('Name').fill(name)
  await page.getByLabel('Description').fill('Disposable Stage 3 graph acceptance workspace.')
  await page.getByRole('button', { name: 'Create workspace' }).click()
  await expect(page.getByRole('heading', { name })).toBeVisible()
  cleanupWorkspaceId = await page.getByLabel('Active draft workspace').inputValue()
  expect(cleanupWorkspaceId).toMatch(/^ws-/)
  return cleanupWorkspaceId
}

async function workspaceRevision(request: APIRequestContext, id: string): Promise<number> {
  const result = await graphql(request, 'query($id: ID!) { authoringWorkspace(workspaceId: $id) { revision } }', { id })
  const workspace = result.data?.authoringWorkspace as { revision: number } | undefined
  if (!workspace) throw new Error(`Workspace query failed: ${JSON.stringify(result.errors)}`)
  return workspace.revision
}

async function graphProjection(
  request: APIRequestContext,
  id: string,
  revision: number,
  root: string,
  mode: 'BASELINE' | 'CANDIDATE' | 'COMPARISON',
  options: { direction?: 'OUTGOING' | 'INCOMING' | 'BOTH'; depth?: number; nodes?: number; edges?: number; expanded?: string[]; filters?: Record<string, unknown> } = {},
): Promise<GraphProjection> {
  const result = await graphql(request, `
    query($id: ID!, $revision: Int!, $root: ID!, $mode: WorkspaceGraphMode!, $direction: WorkspaceGraphDirection!,
      $depth: Int!, $nodes: Int!, $edges: Int!, $expanded: [ID!], $filters: WorkspaceGraphFilters) {
      workspaceGraphNeighborhood(workspaceId: $id, expectedRevision: $revision, rootStateId: $root,
        mode: $mode, direction: $direction, maxDepth: $depth, nodeLimit: $nodes,
        transitionLimit: $edges, expandedStateIds: $expanded, filters: $filters) {
        workspaceRevision mode truncated states { id name supportsExpansionIds }
        transitions { id instanceId sourceStateId destinationStateId historical available changeCategory }
      }
    }
  `, {
    id,
    revision,
    root,
    mode,
    direction: options.direction ?? 'OUTGOING',
    depth: options.depth ?? 2,
    nodes: options.nodes ?? 50,
    edges: options.edges ?? 100,
    expanded: options.expanded ?? [root],
    filters: options.filters ?? null,
  })
  expect(result.errors, `Graph projection errors: ${JSON.stringify(result.errors)}`).toBeUndefined()
  return result.data?.workspaceGraphNeighborhood as GraphProjection
}

async function createEntity(
  request: APIRequestContext,
  id: string,
  revision: number,
  entityType: 'STATE' | 'TRANSITION',
  record: Record<string, unknown>,
): Promise<number> {
  const result = await graphql(request, `
    mutation($id: ID!, $revision: Int!, $type: AuthoringEntityKind!, $record: JSON!) {
      createAuthoringEntity(workspaceId: $id, expectedRevision: $revision,
        entity: { entityType: $type, record: $record }) { id revision }
    }
  `, { id, revision, type: entityType, record })
  expect(result.errors, `Could not create ${entityType}: ${JSON.stringify(result.errors)}`).toBeUndefined()
  const saved = result.data?.createAuthoringEntity as { revision: number } | undefined
  if (!saved) throw new Error(`Create ${entityType} returned no record.`)
  return saved.revision
}

async function chooseReference(page: Page, label: string, name: string) {
  await page.getByRole('button', { name: new RegExp(`^(Search|Change) ${label}`) }).click()
  const search = page.getByRole('textbox', { name: `Search ${label}` })
  await search.fill(name)
  const menu = page.locator('.reference-menu')
  await expect(menu).toBeVisible()
  const option = menu.getByRole('button', { name: new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) }).last()
  await expect(option).toBeVisible()
  await option.click()
}

async function openGraph(page: Page, root: string) {
  await page.getByRole('link', { name: 'Draft Graph' }).click()
  await page.waitForURL(/\/authoring\/draft-graph(?:\?|$)/)
  await expect(page.locator('select[aria-label="Starting state"]')).toBeVisible()
  await page.getByLabel('Search starting state').fill(root)
  await expect(page.locator(`select[aria-label="Starting state"] option[value="${root}"]`)).toHaveCount(1)
  await page.locator('select[aria-label="Starting state"]').selectOption(root)
  await expect(page.getByRole('heading', { name: 'Draft Graph' })).toBeVisible()
  await expect(page.locator('.draft-graph-table-wrap')).toBeVisible()
}

function transitionRow(page: Page, id: string) {
  return page.locator(`.draft-graph-table-wrap tr[data-graph-transition-id="${id}"]`)
}

async function checkAxeAndOverflow(page: Page, label: string) {
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(result.violations.map((item) => ({ id: item.id, impact: item.impact, targets: item.nodes.map((node) => node.target) })), `${label} axe violations`).toEqual([])
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
  expect(overflow, `${label} horizontal page overflow`).toBe(false)
  return result.violations
}

test.afterEach(async ({ request }) => {
  if (!cleanupWorkspaceId) return
  try {
    const revision = await workspaceRevision(request, cleanupWorkspaceId)
    await graphql(request, 'mutation($id: ID!, $revision: Int!) { discardAuthoringWorkspace(workspaceId: $id, expectedRevision: $revision) }', { id: cleanupWorkspaceId, revision })
  } finally {
    cleanupWorkspaceId = ''
  }
})

test('baseline, graph-assisted transition creation, comparison, responsive accessibility and runtime isolation', async ({ page, request }) => {
  await mkdir(screenshotDirectory, { recursive: true })
  const canonicalBefore = createHash('sha256').update(await readFile(canonicalPath)).digest('hex')
  const runtimeQuery = 'query($id: ID!) { outgoingTransitions(stateId: $id) { id } }'
  const runtimeBefore = await graphql(request, runtimeQuery, { id: 'closed-guard-bottom' }, '')
  const runtimeBeforeIds = (runtimeBefore.data?.outgoingTransitions as { id: string }[]).map((item) => item.id).sort()

  await connectStudio(page)
  const id = await createWorkspace(page, `stage3-graph-create-${Date.now()}`)
  await openGraph(page, 'closed-guard-bottom')
  const baseRevision = await workspaceRevision(request, id)
  const baseline = await graphProjection(request, id, baseRevision, 'closed-guard-bottom', 'BASELINE')
  await page.getByLabel('Graph representation').selectOption('BASELINE')
  await expect(page.getByText(/immutable workspace baseline/i)).toBeVisible()

  const desktop = { width: 1440, height: 900 }
  await page.setViewportSize(desktop)
  await checkAxeAndOverflow(page, 'baseline desktop')
  await page.screenshot({ path: resolve(screenshotDirectory, 'stage-3-graph-baseline.png'), fullPage: true })

  const stateId = `stage3-context-${Date.now()}`
  await page.getByRole('link', { name: 'States' }).click()
  await page.getByRole('button', { name: 'New state' }).click()
  await expect(page.locator('.editor-card')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Create record' })).toBeVisible()
  await page.getByRole('textbox', { name: 'Identifier Suggest from name' }).fill(stateId)
  await page.getByLabel('Name', { exact: true }).fill('Stage 3 contextual state')
  await chooseReference(page, 'Position family', 'Closed guard')
  await page.locator('.editor-card').getByLabel('Perspective').selectOption('BOTTOM')
  await page.locator('.editor-card').getByLabel('Category').selectOption('STABLE_POSITION')
  await page.getByRole('button', { name: 'Create record' }).click()
  await expect(page.getByLabel('Active draft workspace')).toContainText('r2')
  await expect(page.locator('.editor-card')).toHaveCount(0)

  await openGraph(page, 'closed-guard-bottom')
  await page.getByRole('button', { name: 'Create outgoing transition' }).click()
  await expect(page.locator('.selected-references')).toContainText('closed-guard-bottom')
  const transitionId = `stage3-contextual-move-${Date.now()}`
  await page.getByRole('textbox', { name: 'Identifier Suggest from name' }).fill(transitionId)
  await chooseReference(page, 'Technique', 'Hip bump sweep')
  await chooseReference(page, 'Conditional destination state', 'Stage 3 contextual state')
  await page.getByLabel('Execution notes').fill('Establish the post, then follow the conditional sweep entry.')
  await expect(page.getByLabel('Transition summary')).toContainText('Stage 3 contextual state')
  await page.getByRole('button', { name: 'Create record' }).click()
  await expect(page.getByRole('heading', { name: 'Draft Graph' })).toBeVisible()
  await expect(page.getByText(`Transition: ${transitionId}`)).toBeVisible()

  const candidateRevision = await workspaceRevision(request, id)
  const baselineAfter = await graphProjection(request, id, candidateRevision, 'closed-guard-bottom', 'BASELINE')
  const candidate = await graphProjection(request, id, candidateRevision, 'closed-guard-bottom', 'CANDIDATE')
  expect(baselineAfter.states.some((item) => item.id === stateId)).toBe(false)
  expect(baselineAfter.transitions.some((item) => item.id === transitionId)).toBe(false)
  expect(candidate.states.some((item) => item.id === stateId)).toBe(true)
  expect(candidate.transitions.some((item) => item.id === transitionId)).toBe(true)
  expect(candidate.workspaceRevision).toBe(candidateRevision)

  await page.setViewportSize(desktop)
  await checkAxeAndOverflow(page, 'candidate desktop')
  await page.screenshot({ path: resolve(screenshotDirectory, 'stage-3-graph-candidate.png'), fullPage: true })
  await page.getByLabel('Graph representation').selectOption('COMPARISON')
  await expect(page.locator(`.draft-graph-table-wrap tr[data-graph-state-id="${stateId}"]`)).toContainText('Added')
  await expect(page.getByText(`Transition: ${transitionId}`)).toBeVisible()
  await checkAxeAndOverflow(page, 'comparison desktop')
  await page.screenshot({ path: resolve(screenshotDirectory, 'stage-3-graph-comparison.png'), fullPage: true })

  const axeMobile: unknown[] = []
  await page.setViewportSize({ width: 390, height: 844 })
  axeMobile.push(...await checkAxeAndOverflow(page, 'comparison mobile'))
  await page.getByLabel('Graph representation').selectOption('BASELINE')
  axeMobile.push(...await checkAxeAndOverflow(page, 'baseline mobile'))
  await page.getByLabel('Graph representation').selectOption('CANDIDATE')
  axeMobile.push(...await checkAxeAndOverflow(page, 'candidate mobile'))
  await test.info().attach('stage-3-graph-axe-report.json', {
    body: JSON.stringify({ mobileScans: 3, violations: axeMobile }, null, 2),
    contentType: 'application/json',
  })

  const runtimeAfter = await graphql(request, runtimeQuery, { id: 'closed-guard-bottom' }, '')
  const runtimeAfterIds = (runtimeAfter.data?.outgoingTransitions as { id: string }[]).map((item) => item.id).sort()
  expect(runtimeAfterIds).toEqual(runtimeBeforeIds)
  expect(createHash('sha256').update(await readFile(canonicalPath)).digest('hex')).toBe(canonicalBefore)
  expect(baseline.transitions.length).toBeGreaterThan(0)
})

test('changed transition endpoints remain separate through comparison and lifecycle changes', async ({ page, request }) => {
  await connectStudio(page)
  const id = await createWorkspace(page, `stage3-graph-edit-${Date.now()}`)
  await openGraph(page, 'closed-guard-bottom')
  const startRevision = await workspaceRevision(request, id)
  const before = await graphProjection(request, id, startRevision, 'closed-guard-bottom', 'CANDIDATE')
  const selected = before.transitions[0]
  expect(selected).toBeTruthy()
  const statesResponse = await graphql(request, `
    query($id: ID!) { authoringEntityPage(workspaceId: $id, entityType: STATE, lifecycleStatus: "ACTIVE", limit: 100) { items { id record } } }
  `, { id })
  const states = (statesResponse.data?.authoringEntityPage as { items: { id: string; record: Record<string, unknown> }[] }).items
  const destination = states.find((item) => item.id !== selected.destinationStateId && item.id !== selected.sourceStateId)
  expect(destination).toBeTruthy()
  const destinationName = String(destination?.record.name)

  const row = transitionRow(page, selected.id)
  await row.getByRole('button', { name: 'Inspect' }).click()
  await page.getByRole('button', { name: 'Open transition editor' }).click()
  await chooseReference(page, 'Conditional destination state', destinationName)
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByRole('heading', { name: 'Draft Graph' })).toBeVisible()
  await page.getByLabel('Graph representation').selectOption('COMPARISON')
  await expect(page.getByText('Previous and proposed values')).toBeVisible()
  const transitionDiff = page.locator('.draft-transition-diff')
  await expect(transitionDiff.getByText(selected.destinationStateId, { exact: true })).toBeVisible()
  await expect(transitionDiff.getByText(destination?.id ?? '', { exact: true })).toBeVisible()

  const changedRevision = await workspaceRevision(request, id)
  const comparison = await graphProjection(request, id, changedRevision, 'closed-guard-bottom', 'COMPARISON')
  const changedRows = comparison.transitions.filter((item) => item.id === selected.id)
  expect(changedRows).toHaveLength(2)
  expect(changedRows.map((item) => [item.instanceId, item.destinationStateId, item.available])).toEqual(expect.arrayContaining([
    [`${selected.id}:baseline`, selected.destinationStateId, false],
    [`${selected.id}:candidate`, destination?.id, true],
  ]))

  await page.getByLabel('Graph representation').selectOption('CANDIDATE')
  const candidateRow = transitionRow(page, selected.id)
  await candidateRow.getByRole('button', { name: 'Inspect' }).click()
  await page.getByRole('button', { name: 'Open transition editor' }).click()
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: 'Deprecate entity' }).click()
  await expect(page.getByRole('button', { name: 'Reactivate entity' })).toBeVisible()
  await page.getByRole('link', { name: 'Draft Graph' }).click()
  await page.getByLabel('Starting state', { exact: true }).selectOption('closed-guard-bottom')
  await page.getByLabel('Graph representation').selectOption('COMPARISON')
  await expect(page.getByText(/Historical relationship/).first()).toBeVisible()
  const deprecatedRevision = await workspaceRevision(request, id)
  const deprecatedCandidate = await graphProjection(request, id, deprecatedRevision, 'closed-guard-bottom', 'CANDIDATE')
  expect(deprecatedCandidate.transitions.some((item) => item.id === selected.id)).toBe(false)

  const historicalRow = page.locator(`.draft-graph-table-wrap tr[data-graph-instance-id="${selected.id}:baseline"]`)
  await expect(historicalRow).toHaveCount(1)
  await historicalRow.getByRole('button', { name: 'Inspect' }).click()
  await page.getByRole('button', { name: 'Open transition editor' }).click()
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: 'Reactivate entity' }).click()
  await expect(page.getByRole('button', { name: 'Deprecate entity' })).toBeVisible()
  await page.getByRole('link', { name: 'Draft Graph' }).click()
  await page.getByLabel('Starting state', { exact: true }).selectOption('closed-guard-bottom')
  const reactivatedRevision = await workspaceRevision(request, id)
  const reactivated = await graphProjection(request, id, reactivatedRevision, 'closed-guard-bottom', 'CANDIDATE')
  expect(reactivated.transitions.some((item) => item.id === selected.id && item.available)).toBe(true)
})

test('cycles, self-loops, parallel transitions, shared descendants and bounded traversal', async ({ page, request }) => {
  await connectStudio(page)
  const id = await createWorkspace(page, `stage3-graph-topology-${Date.now()}`)
  let revision = await workspaceRevision(request, id)
  const stateIds = ['stage3-topology-a', 'stage3-topology-b', 'stage3-topology-c', 'stage3-topology-shared']
  const names = ['Stage 3 Topology A', 'Stage 3 Topology B', 'Stage 3 Topology C', 'Stage 3 Shared Descendant']
  for (let index = 0; index < stateIds.length; index += 1) {
    revision = await createEntity(request, id, revision, 'STATE', {
      id: stateIds[index], name: names[index], position_id: 'closed-guard', perspective: 'NEUTRAL',
      category: 'STABLE_POSITION', terminal: false, lifecycle_status: 'ACTIVE', editorial_status: 'DRAFT',
    })
  }
  const transitions = [
    ['stage3-topology-a-b-one', stateIds[0], stateIds[1], null],
    ['stage3-topology-a-b-two', stateIds[0], stateIds[1], null],
    ['stage3-topology-a-c', stateIds[0], stateIds[2], null],
    ['stage3-topology-b-shared', stateIds[1], stateIds[3], null],
    ['stage3-topology-c-shared', stateIds[2], stateIds[3], null],
    ['stage3-topology-shared-a', stateIds[3], stateIds[0], null],
    ['stage3-topology-b-loop', stateIds[1], stateIds[1], null],
    ['stage3-topology-reaction', stateIds[0], stateIds[2], 'weight-back'],
  ] as const
  for (const [transitionId, source, destination, reaction] of transitions) {
    revision = await createEntity(request, id, revision, 'TRANSITION', {
      id: transitionId, source_state_id: source, destination_state_id: destination,
      technique_id: 'hip-bump-sweep', reaction_id: reaction, prerequisite_ids: [],
      execution_notes: `Fixture relationship ${transitionId}.`, lifecycle_status: 'ACTIVE', editorial_status: 'DRAFT',
    })
  }

  const full = await graphProjection(request, id, revision, stateIds[0], 'CANDIDATE', { direction: 'BOTH', depth: 4, expanded: stateIds })
  expect(full.states.map((item) => item.id).filter((item) => item === stateIds[3])).toHaveLength(1)
  expect(full.transitions.map((item) => item.id)).toEqual(expect.arrayContaining(transitions.map((item) => item[0])))
  expect(full.transitions.filter((item) => item.id.startsWith('stage3-topology-a-b-'))).toHaveLength(2)
  const tiny = await graphProjection(request, id, revision, stateIds[0], 'CANDIDATE', { nodes: 1, depth: 4, expanded: stateIds })
  expect(tiny.states).toHaveLength(1)
  expect(tiny.truncated).toBe(true)
  const unknownUnauthenticated = await graphql(request, `
    query($id: ID!, $revision: Int!, $root: ID!) { workspaceGraphNeighborhood(workspaceId: $id,
      expectedRevision: $revision, rootStateId: $root) { workspaceRevision } }
  `, { id, revision, root: stateIds[0] }, '')
  expect(unknownUnauthenticated.errors?.[0]?.extensions?.code).toBe('UNAUTHENTICATED')
  const tooDeep = await graphql(request, `
    query($id: ID!, $revision: Int!, $root: ID!) { workspaceGraphNeighborhood(workspaceId: $id,
      expectedRevision: $revision, rootStateId: $root, maxDepth: 5) { workspaceRevision } }
  `, { id, revision, root: stateIds[0] })
  expect(tooDeep.errors?.[0]?.extensions?.code).toBe('INVALID_REQUEST')

  await openGraph(page, stateIds[0])
  await page.getByTestId(`rf__node-${stateIds[1]}`).click()
  await page.getByRole('button', { name: 'Expand branch' }).click()
  await page.getByTestId(`rf__node-${stateIds[2]}`).click()
  await page.getByRole('button', { name: 'Expand branch' }).click()
  await expect(page.getByText(`State: ${names[3]}`)).toBeVisible()
  await page.getByTestId(`rf__node-${stateIds[1]}`).click()
  await page.getByRole('button', { name: 'Collapse branch' }).click()
  await expect(page.getByText(`State: ${names[3]}`)).toBeVisible()
  await expect(page.getByText('Transition: stage3-topology-a-b-one')).toBeVisible()
  await expect(page.getByText('Transition: stage3-topology-a-b-two')).toBeVisible()
})

test('two sessions keep graph projections revision-consistent after workspace changes', async ({ page, request }) => {
  await connectStudio(page)
  const id = await createWorkspace(page, `stage3-graph-revision-${Date.now()}`)
  await openGraph(page, 'closed-guard-bottom')
  const oldRevision = await workspaceRevision(request, id)
  const staleBefore = await graphProjection(request, id, oldRevision, 'closed-guard-bottom', 'CANDIDATE')
  expect(staleBefore.workspaceRevision).toBe(oldRevision)

  const otherPage = await page.context().newPage()
  await connectStudio(otherPage)
  await otherPage.getByRole('button', { name: 'Edit details' }).click()
  await otherPage.getByLabel('Name').fill('Stage 3 concurrent revision')
  await otherPage.getByRole('button', { name: 'Save workspace' }).click()
  await expect(otherPage.getByRole('heading', { name: 'Stage 3 concurrent revision' })).toBeVisible()

  const staleRequest = await graphql(request, `
    query($id: ID!, $revision: Int!, $root: ID!) { workspaceGraphNeighborhood(workspaceId: $id,
      expectedRevision: $revision, rootStateId: $root) { workspaceRevision } }
  `, { id, revision: oldRevision, root: 'closed-guard-bottom' })
  expect(staleRequest.errors?.[0]?.extensions?.code).toBe('REVISION_CONFLICT')
  await expect(page.locator('.draft-graph-heading-meta .revision-pill')).toContainText(`r${oldRevision + 1}`, { timeout: 12_000 })
  await expect(page.locator('.draft-graph-visual .panel-head p')).toContainText(`revision r${oldRevision + 1}`)
  await otherPage.close()
})
