import AxeBuilder from '@axe-core/playwright'
import { mkdir, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { expect, test, type APIRequestContext, type Page } from '@playwright/test'

const apiUrl = process.env.BJJDL_E2E_API_URL ?? 'http://localhost:28000/graphql'
const token = process.env.BJJDL_E2E_AUTHORING_TOKEN ?? ''
const screenshotDirectory = process.env.BJJDL_E2E_SCREENSHOT_DIR ?? resolve(process.cwd(), '../docs/authoring/screenshots')
let cleanupWorkspaceId = ''

test.beforeEach(() => test.skip(!token, 'Set BJJDL_E2E_AUTHORING_TOKEN to run isolated authoring acceptance tests.'))

async function graphql(request: APIRequestContext, query: string, variables: Record<string, unknown> = {}) {
  const response = await request.post(apiUrl, {
    headers: { Authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    data: { query, variables },
  })
  expect(response.ok(), `GraphQL HTTP ${response.status()}`).toBe(true)
  return await response.json() as { data?: Record<string, unknown>; errors?: { message: string; extensions?: Record<string, unknown> }[] }
}

async function connectStudio(page: Page) {
  await page.goto('/authoring/coverage')
  await expect(page.getByRole('heading', { name: 'Authoring Studio' })).toBeVisible()
  await page.getByLabel('Authoring token').fill(token)
  await page.getByRole('button', { name: 'Connect' }).click()
  await expect(page.getByLabel('Active draft workspace')).toBeVisible()
}

async function runAxe(page: Page) {
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  const violations = result.violations.map((item) => ({ id: item.id, impact: item.impact, targets: item.nodes.map((node) => node.target) }))
  expect(violations, 'Coverage dashboard accessibility violations').toEqual([])
}

test.afterEach(async ({ request }) => {
  if (!cleanupWorkspaceId) return
  try {
    const state = await graphql(request, 'query($id: ID!) { authoringWorkspace(workspaceId: $id) { revision } }', { id: cleanupWorkspaceId })
    const revision = (state.data?.authoringWorkspace as { revision: number }).revision
    await graphql(request, 'mutation($id: ID!, $revision: Int!) { discardAuthoringWorkspace(workspaceId: $id, expectedRevision: $revision) }', { id: cleanupWorkspaceId, revision })
  } finally {
    cleanupWorkspaceId = ''
  }
})

test('coverage dashboard reports, filters, compares and exports revisioned snapshots', async ({ page, request }) => {
  const created = await graphql(request, 'mutation($name: String!) { createAuthoringWorkspace(name: $name) { id revision } }', { name: `stage4-coverage-${Date.now()}` })
  expect(created.errors).toBeUndefined()
  cleanupWorkspaceId = (created.data?.createAuthoringWorkspace as { id: string }).id

  await connectStudio(page)
  await expect(page.getByLabel('Active draft workspace')).toHaveValue(cleanupWorkspaceId)
  await expect(page.getByRole('heading', { name: 'Curriculum coverage' })).toBeVisible()
  await expect(page.getByText('9 / 18')).toBeVisible()
  const missingFamily = page.locator('.coverage-family-card').filter({ hasText: 'Knee shield' })
  await expect(missingFamily.locator('.coverage-family-title').getByText('Missing')).toBeVisible()
  await expect(page.getByText('WORKSPACE CANDIDATE · content 2026.12.22')).toBeVisible()

  await page.getByLabel('Analyze snapshot').selectOption('WORKSPACE_BASELINE')
  await expect(page.getByText('WORKSPACE BASELINE · content 2026.12.22')).toBeVisible()
  await page.getByLabel('Search coverage findings').fill('NONTERMINAL_STATE_WITHOUT_EXIT')
  await page.getByRole('button', { name: 'Search findings' }).click()
  await expect(page.getByText('NONTERMINAL_STATE_WITHOUT_EXIT').first()).toBeVisible()

  await page.getByRole('button', { name: 'Compare baseline and candidate' }).click()
  await expect(page.getByText(/Baseline → candidate · revision 1/)).toBeVisible()

  await mkdir(screenshotDirectory, { recursive: true })
  await page.screenshot({ path: resolve(screenshotDirectory, 'stage-4-coverage-desktop.png'), fullPage: true })
  await runAxe(page)

  const downloadEvent = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download JSON' }).click()
  const download = await downloadEvent
  const downloadPath = await download.path()
  expect(download.suggestedFilename()).toContain('curriculum-coverage-workspace_baseline-r1.json')
  expect(downloadPath).toBeTruthy()
  const report = JSON.parse(await readFile(downloadPath!, 'utf-8')) as { summary: { dataset_mode: string; workspace_revision: number }; positions: unknown[] }
  expect(report.summary.dataset_mode).toBe('WORKSPACE_BASELINE')
  expect(report.summary.workspace_revision).toBe(1)
  expect(report.positions.length).toBe(18)

  await page.setViewportSize({ width: 390, height: 844 })
  await runAxe(page)
  await page.screenshot({ path: resolve(screenshotDirectory, 'stage-4-coverage-mobile.png'), fullPage: true })
})
