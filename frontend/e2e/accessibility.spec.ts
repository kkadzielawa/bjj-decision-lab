import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

const viewports = [
  { width: 1440, height: 900 },
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
]

const pages = [
  { path: '/', heading: 'Movement Explorer' },
  { path: '/graph', heading: 'Graph Explorer' },
  { path: '/positions', heading: 'Positions' },
  { path: '/techniques', heading: 'Techniques' },
]

test('core pages have no serious axe findings or horizontal overflow at target viewports', async ({ page }, testInfo) => {
  test.setTimeout(120_000)
  const report: Array<{ path: string; viewport: string; violations: unknown[] }> = []

  for (const viewport of viewports) {
    await page.setViewportSize(viewport)
    for (const route of pages) {
      await page.goto(route.path)
      await expect(page.getByRole('heading', { name: route.heading, level: 1 })).toBeVisible()
      if (route.path === '/graph') {
        await expect(page.getByText(/states · .* contextual transitions/)).toBeVisible()
      }
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)
      expect(overflow, `${route.path} overflows at ${viewport.width}px`).toBe(false)

      const result = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze()
      const violations = result.violations.map((violation) => ({
        id: violation.id,
        impact: violation.impact,
        description: violation.description,
        nodes: violation.nodes.map((node) => ({ target: node.target, summary: node.failureSummary })),
      }))
      report.push({ path: route.path, viewport: `${viewport.width}x${viewport.height}`, violations })
      expect(violations, `${route.path} at ${viewport.width}x${viewport.height}`).toEqual([])
      await testInfo.attach(`${route.heading}-${viewport.width}.png`, {
        body: await page.screenshot({ fullPage: true }),
        contentType: 'image/png',
      })
    }
  }

  await testInfo.attach('axe-report.json', {
    body: JSON.stringify(report, null, 2),
    contentType: 'application/json',
  })
})

test('keyboard navigation reaches labelled navigation and theme controls with visible focus', async ({ page }) => {
  await page.goto('/')
  const movement = page.getByRole('link', { name: 'Movement lab' })
  await page.keyboard.press('Tab')
  await expect(movement).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Graph explorer' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Positions' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Techniques' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Authoring Studio' })).toBeFocused()
  await page.keyboard.press('Tab')
  const theme = page.getByRole('button', { name: 'Switch to dark theme' })
  await expect(theme).toBeFocused()
  await expect(theme).toHaveCSS('outline-style', 'solid')
})
