import { expect, test } from '@playwright/test'

test('imported fixture knowledge appears and a deprecated option disappears', async ({ page }) => {
  await page.goto('/?state=back-control-attacker')
  await expect(page.getByRole('heading', { name: 'Back control attacker' })).toBeVisible()
  await expect(
    page.getByRole('button', { name: /Fixture-only decision.*Back control attacker/ }),
  ).toBeVisible()
  await expect(page.getByRole('button', { name: /Rear naked choke/ })).toHaveCount(0)

  await page.locator('.reaction-list').getByRole('button', { name: /Opponent hand-fights at neck control/ }).click()
  await page
    .getByRole('button', { name: /Fixture-only decision.*Back control attacker/ })
    .click()
  await expect(page.getByRole('heading', { name: 'Back control attacker' })).toBeVisible()
  await expect(
    page.locator('.history-items').getByRole('button', { name: 'Back control attacker' }),
  ).toHaveCount(2)
})
