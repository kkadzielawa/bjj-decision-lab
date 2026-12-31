import AxeBuilder from '@axe-core/playwright'
import { createHash } from 'node:crypto'
import { mkdir, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { expect, test, type APIRequestContext, type Page } from '@playwright/test'

const apiUrl = process.env.BJJDL_E2E_API_URL ?? 'http://localhost:28000/graphql'
const token = process.env.BJJDL_E2E_AUTHORING_TOKEN ?? ''
const canonicalPath = resolve(process.cwd(), '../knowledge/curriculum.json')
const screenshotDirectory = process.env.BJJDL_E2E_SCREENSHOT_DIR ?? resolve(process.cwd(), '../docs/authoring/screenshots')
let cleanupWorkspaceId = ''

test.beforeEach(() => {
  test.skip(!token, 'Set BJJDL_E2E_AUTHORING_TOKEN to run isolated authoring acceptance tests.')
})

async function graphql(request: APIRequestContext, query: string, variables: Record<string, unknown> = {}, bearer = token) {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (bearer) headers.Authorization = `Bearer ${bearer}`
  const response = await request.post(apiUrl, { headers, data: { query, variables } })
  expect(response.ok(), `GraphQL HTTP ${response.status()}`).toBe(true)
  return await response.json() as { data?: Record<string, unknown>; errors?: { message: string; extensions?: Record<string, unknown> }[] }
}

async function connectStudio(page: Page, route = '/authoring/overview') {
  await page.goto(route)
  await expect(page.getByRole('heading', { name: 'Authoring Studio' })).toBeVisible()
  await page.getByLabel('Authoring token').fill(token)
  await page.getByRole('button', { name: 'Connect' }).click()
  await expect(page.getByLabel('Active draft workspace')).toBeVisible()
}

async function createWorkspace(page: Page, name: string) {
  await expect(page.getByRole('heading', { name: 'Start with a draft workspace' })).toBeVisible()
  await page.getByLabel('Name').fill(name)
  await page.getByLabel('Description').fill('Isolated Stage 2 browser acceptance workspace.')
  await page.getByRole('button', { name: 'Create workspace' }).click()
  await expect(page.getByRole('heading', { name })).toBeVisible()
  const id = await page.getByLabel('Active draft workspace').inputValue()
  expect(id).toMatch(/^ws-/)
  cleanupWorkspaceId = id
  return id
}

async function workspaceRevision(request: APIRequestContext, id: string): Promise<number> {
  const result = await graphql(request, 'query($id: ID!) { authoringWorkspace(workspaceId: $id) { revision } }', { id })
  const workspace = result.data?.authoringWorkspace as { revision: number } | undefined
  if (!workspace) throw new Error('Workspace query returned no workspace.')
  return workspace.revision
}

async function runAxe(page: Page, label: string) {
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  const summary = result.violations.map((item) => ({ id: item.id, impact: item.impact, description: item.description, targets: item.nodes.map((node) => node.target) }))
  expect(summary, `${label} accessibility violations`).toEqual([])
  return summary
}

async function chooseReference(page: Page, label: string, name: string) {
  await page.getByRole('button', { name: `Search ${label}` }).click()
  const search = page.getByRole('textbox', { name: `Search ${label}` })
  await search.fill(name)
  const menu = page.locator('.reference-menu')
  await expect(menu).toBeVisible()
  const option = menu.getByRole('button', { name: new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) }).last()
  await expect(option).toBeVisible()
  await option.click()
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

test('A and H: workspace lifecycle, reload persistence, and rejected local credentials', async ({ page, request }) => {
  const anonymous = await graphql(request, '{ authoringWorkspaces { id } }', {}, '')
  expect(anonymous.errors?.[0]?.extensions?.code).toBe('UNAUTHENTICATED')

  await page.goto('/authoring/overview')
  await expect(page.getByLabel('Authoring token')).toBeVisible()
  await page.getByLabel('Authoring token').fill('wrong-local-token')
  await page.getByRole('button', { name: 'Connect' }).click()
  await expect(page.getByText(/valid local authoring token|rejected/i)).toBeVisible()

  await connectStudio(page)
  const id = await createWorkspace(page, `stage2-lifecycle-${Date.now()}`)
  await expect(page.getByText('Base content version')).toBeVisible()
  await expect(page.getByText('Base fingerprint')).toBeVisible()
  await expect(page.getByText('Workspace revision')).toBeVisible()

  await page.reload()
  await page.getByLabel('Authoring token').fill(token)
  await page.getByRole('button', { name: 'Connect' }).click()
  await expect(page.getByLabel('Active draft workspace')).toHaveValue(id)
  await page.getByRole('button', { name: 'Edit details' }).click()
  await page.getByLabel('Name').fill('stage2-lifecycle-renamed')
  await page.getByRole('button', { name: 'Save workspace' }).click()
  await expect(page.getByRole('heading', { name: 'stage2-lifecycle-renamed' })).toBeVisible()
  await expect(page.getByLabel('Active draft workspace')).toContainText('r2')

  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: 'Discard workspace' }).click()
  cleanupWorkspaceId = ''
  await expect(page.getByLabel('Authoring token')).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('bjjdl.authoring.workspace'))).toBeNull()
})

test('B, F and G: create transition, validate/export candidate, and keep runtime graph unchanged', async ({ page, request }) => {
  const canonicalBefore = createHash('sha256').update(await readFile(canonicalPath)).digest('hex')
  const runtimeBefore = await graphql(request, 'query($id: ID!) { outgoingTransitions(stateId: $id) { id } }', { id: 'closed-guard-bottom' }, '')
  const beforeIds = (runtimeBefore.data?.outgoingTransitions as { id: string }[]).map((item) => item.id).sort()

  await connectStudio(page)
  const id = await createWorkspace(page, `stage2-transition-${Date.now()}`)
  const stateId = `stage2-context-${Date.now()}`
  await page.getByRole('link', { name: 'States' }).click()
  await page.getByRole('button', { name: 'New state' }).click()
  await page.getByRole('textbox', { name: 'Identifier Suggest from name' }).fill(stateId)
  await page.getByLabel('Name', { exact: true }).fill('Stage 2 contextual state')
  await chooseReference(page, 'Position family', 'Closed guard')
  await page.getByLabel('Perspective').selectOption('BOTTOM')
  await page.locator('.editor-card').getByLabel('Category').selectOption('STABLE_POSITION')
  await page.getByRole('button', { name: 'Create record' }).click()
  await expect(page.getByLabel('Active draft workspace')).toContainText('r2')
  await page.getByRole('textbox', { name: 'Search state by identifier, name or alias' }).fill(stateId)
  await expect(page.getByRole('button', { name: new RegExp(stateId) })).toBeVisible()

  await page.getByRole('link', { name: 'Transitions' }).click()
  await page.getByRole('button', { name: 'New transition' }).click()
  const transitionId = `stage2-e2e-${Date.now()}`
  await page.getByRole('textbox', { name: 'Identifier Suggest from name' }).fill(transitionId)
  await chooseReference(page, 'Source state', 'Stage 2 contextual state')
  await chooseReference(page, 'Opponent reaction (optional)', 'shifts weight backward')
  await chooseReference(page, 'Technique', 'Hip bump sweep')
  await chooseReference(page, 'Conditional destination state', 'Hip bump sweep attempt')
  await page.getByLabel('Execution notes').fill('Frame the near side, establish the post, then rotate through the conditional sweep entry.')
  await expect(page.getByLabel('Transition summary')).toContainText('Hip bump sweep')
  await expect(page.getByLabel('Transition summary')).toContainText('destination describes a conditional outcome')
  await page.getByRole('button', { name: 'Create record' }).click()
  await expect(page.getByLabel('Active draft workspace')).toContainText('r3')
  await page.getByRole('textbox', { name: 'Search transition by identifier, name or alias' }).fill(transitionId)
  await expect(page.getByRole('button', { name: new RegExp(transitionId) })).toBeVisible()

  await page.getByRole('link', { name: 'Validation' }).click()
  const validationOutcome = page.locator('.validation-banner, .error-banner')
  await expect(validationOutcome).toBeVisible({ timeout: 30_000 })
  const validationText = await validationOutcome.innerText()
  expect(validationText, `Validation should return a valid candidate; got: ${validationText}`).toContain('Candidate is structurally valid')
  await expect(page.getByText('Validated revision 3')).toBeVisible()
  await page.getByRole('link', { name: 'Change Set' }).click()
  await expect(page.getByRole('heading', { name: 'Additions' })).toBeVisible()
  await expect(page.getByRole('link', { name: transitionId })).toBeVisible()

  await page.getByRole('link', { name: 'Import and Export' }).click()
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download candidate JSON' }).click()
  const download = await downloadPromise
  const path = await download.path()
  expect(path).toBeTruthy()
  const candidate = JSON.parse(await readFile(path!, 'utf8')) as { content_version: string; states: { id: string }[]; transitions: { id: string }[] }
  expect(candidate.states.some((item) => item.id === stateId)).toBe(true)
  expect(candidate.transitions.some((item) => item.id === transitionId)).toBe(true)
  expect(candidate.content_version).toBeTruthy()

  const runtimeAfter = await graphql(request, 'query($id: ID!) { outgoingTransitions(stateId: $id) { id } }', { id: 'closed-guard-bottom' }, '')
  const afterIds = (runtimeAfter.data?.outgoingTransitions as { id: string }[]).map((item) => item.id).sort()
  expect(afterIds).toEqual(beforeIds)
  expect(createHash('sha256').update(await readFile(canonicalPath)).digest('hex')).toBe(canonicalBefore)
  expect(id).toBeTruthy()
})

test('C and D: preview and apply valid packages, reject invalid packages without revision changes', async ({ page, request }) => {
  await connectStudio(page)
  const id = await createWorkspace(page, `stage2-package-${Date.now()}`)
  await page.getByRole('link', { name: 'Import and Export' }).click()
  const validPath = resolve(process.cwd(), '../docs/authoring/examples/valid-incremental-package.json')
  await page.locator('input[type="file"]').setInputFiles(validPath)
  await page.getByRole('button', { name: 'Preview package' }).click()
  await expect(page.getByText('Preview is valid')).toBeVisible()
  expect(await workspaceRevision(request, id)).toBe(1)
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: 'Confirm and apply package' }).click()
  await expect(page.getByLabel('Active draft workspace')).toContainText('r2')
  expect(await workspaceRevision(request, id)).toBe(2)

  const invalidPath = resolve(process.cwd(), '../docs/authoring/examples/invalid-incremental-package.json')
  await page.locator('input[type="file"]').setInputFiles(invalidPath)
  await page.getByRole('button', { name: 'Preview package' }).click()
  await expect(page.getByText(/Preview has conflicts or validation errors/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Confirm and apply package' })).toBeDisabled()
  expect(await workspaceRevision(request, id)).toBe(2)
})

test('E: a second browser session creates a stale revision and the first keeps form input for explicit retry', async ({ page }) => {
  await connectStudio(page)
  await createWorkspace(page, `stage2-conflict-${Date.now()}`)
  const secondPage = await page.context().newPage()
  await connectStudio(secondPage)
  await secondPage.getByRole('button', { name: 'Edit details' }).click()
  await secondPage.getByLabel('Name').fill('Concurrent revision')
  await secondPage.getByRole('button', { name: 'Save workspace' }).click()
  await expect(secondPage.getByRole('heading', { name: 'Concurrent revision' })).toBeVisible()

  await page.getByRole('button', { name: 'Edit details' }).click()
  await page.getByLabel('Name').fill('My unsaved retry')
  await page.getByRole('button', { name: 'Save workspace' }).click()
  await expect(page.getByText('Workspace revision conflict')).toBeVisible()
  await expect(page.getByLabel('Name')).toHaveValue('My unsaved retry')
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: 'Confirm retry' }).click()
  await expect(page.getByRole('heading', { name: 'My unsaved retry' })).toBeVisible()
  await expect(page.getByLabel('Active draft workspace')).toContainText('r3')
  await secondPage.close()
})

test('representative Studio screens pass axe at desktop and mobile sizes and save screenshots', async ({ page }) => {
  await mkdir(screenshotDirectory, { recursive: true })
  await connectStudio(page)
  await createWorkspace(page, `stage2-a11y-${Date.now()}`)

  const checks: Array<{ label: string; screenshot: string; prepare?: () => Promise<void> }> = [
    { label: 'overview', screenshot: 'overview', prepare: async () => { await page.getByRole('link', { name: 'Overview' }).click() } },
    { label: 'entity-list', screenshot: 'entity-list', prepare: async () => { await page.locator('.authoring-nav').getByRole('link', { name: /Positions/ }).click() } },
    { label: 'state-editor', screenshot: 'state-editor', prepare: async () => { await page.getByRole('link', { name: 'States' }).click(); await page.getByRole('button', { name: /Closed guard bottom/ }).first().click() } },
    { label: 'transition-editor', screenshot: 'transition-editor', prepare: async () => { await page.getByRole('link', { name: 'Transitions' }).click(); await page.getByRole('button', { name: 'New transition' }).click() } },
    { label: 'import-export', screenshot: 'import-export', prepare: async () => { await page.getByRole('link', { name: 'Import and Export' }).click() } },
    { label: 'validation', screenshot: 'validation', prepare: async () => { await page.getByRole('link', { name: 'Validation' }).click() } },
    { label: 'change-set', screenshot: 'change-set', prepare: async () => { await page.getByRole('link', { name: 'Change Set' }).click() } },
  ]
  const report: { viewport: string; label: string; violations: unknown[] }[] = []
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport)
    for (const item of checks) {
      await item.prepare?.()
      await page.waitForLoadState('networkidle')
      const violations = await runAxe(page, `${item.label} ${viewport.width}px`)
      report.push({ viewport: `${viewport.width}x${viewport.height}`, label: item.label, violations })
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
      if (overflow) {
        const details = await page.evaluate(() => {
          const nav = document.querySelector<HTMLElement>('.authoring-nav')
          const rect = nav?.getBoundingClientRect()
          const outsideNav = Array.from(document.querySelectorAll<HTMLElement>('*')).filter((element) => !element.closest('.authoring-nav')).map((element) => ({ tag: element.tagName, className: element.className, text: element.textContent?.trim().slice(0, 60), href: (element as HTMLAnchorElement).href, parent: element.parentElement?.className, parentStyle: getComputedStyle(element.parentElement ?? element).flexWrap, right: Math.round(element.getBoundingClientRect().right), width: Math.round(element.getBoundingClientRect().width) })).filter((child) => child.right > window.innerWidth + 1).slice(0, 20)
          const boxes = ['.main-area', '.authoring-shell', '.authoring-layout', '.authoring-content', '.dashboard-grid', '.dashboard-workspace'].map((selector) => { const element = document.querySelector<HTMLElement>(selector); const box = element?.getBoundingClientRect(); return { selector, left: box?.left, right: box?.right, width: box?.width, clientWidth: element?.clientWidth, scrollWidth: element?.scrollWidth, minWidth: element && getComputedStyle(element).minWidth, grid: element && getComputedStyle(element).gridTemplateColumns } })
          return { documentWidth: document.documentElement.scrollWidth, mainWidth: document.querySelector('.main-area')?.getBoundingClientRect().width, boxes, nav: nav && { left: rect?.left, right: rect?.right, width: rect?.width, clientWidth: nav.clientWidth, scrollWidth: nav.scrollWidth, overflowX: getComputedStyle(nav).overflowX }, outsideNav }
        })
        console.log(`${item.label} ${viewport.width}px overflow details: ${JSON.stringify(details)}`)
      }
      expect(overflow, `${item.label} horizontal overflow at ${viewport.width}px`).toBe(false)
      if (viewport.width === 1440) await page.screenshot({ path: resolve(screenshotDirectory, `authoring-${item.screenshot}.png`), fullPage: true })
      if (viewport.width === 390 && item.label === 'overview') await page.screenshot({ path: resolve(screenshotDirectory, 'authoring-overview-mobile.png'), fullPage: true })
    }
  }
  const firstDesktopSummary = await graphql(page.request, '{ authoringEnabled }', {})
  expect(firstDesktopSummary.data?.authoringEnabled).toBe(true)
  await test.info().attach('authoring-axe-report.json', { body: JSON.stringify(report, null, 2), contentType: 'application/json' })
})
