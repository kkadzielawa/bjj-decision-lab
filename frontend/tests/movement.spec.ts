import { expect, test } from '@playwright/test'

test('movement chain opens from closed guard and can be reset', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Movement Explorer' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Closed guard bottom — neutral posture' })).toBeVisible()
  await page.getByRole('button', { name: /Opponent shifts weight backward/ }).click()
  await page.getByRole('button', { name: /Choose Hip bump sweep/ }).click()
  await expect(page.getByRole('heading', { name: 'Hip bump sweep attempt' })).toBeVisible()
  await page.getByRole('button', { name: /Opponent posts an accessible hand/ }).click()
  await page.getByRole('button', { name: /Choose Kimura/ }).click()
  await expect(page.getByRole('heading', { name: 'Kimura control from bottom' })).toBeVisible()
  await page.getByRole('button', { name: 'Reset' }).click()
  await expect(page.getByRole('heading', { name: 'Closed guard bottom — neutral posture' })).toBeVisible()

  await page.getByRole('button', { name: /Opponent shifts weight backward/ }).click()
  await page.getByRole('button', { name: 'Choose Hip bump sweep, leads to Hip bump sweep attempt' }).click()
  await page.getByRole('button', { name: /Opponent fails to establish an effective post/ }).click()
  await page.getByRole('button', { name: 'Choose Hip bump sweep, leads to Mount top' }).click()
  await expect(page.getByLabel('Position family')).toHaveValue('mount')
  await expect(page.getByLabel('Starting state')).toHaveValue('mount-top')
  await page.getByRole('button', { name: 'Hip bump sweep attempt' }).click()
  await expect(page.getByLabel('Position family')).toHaveValue('closed-guard')
})

test('graph explorer expands outgoing and incoming neighborhoods', async ({ page }) => {
  await page.goto('/graph')
  await expect(page.getByRole('heading', { name: 'Graph Explorer' })).toBeVisible()
  await page.getByLabel('Transition direction').selectOption('BOTH')
  await expect(page.getByText(/states · .* contextual transitions/)).toBeVisible()
  await expect(page.getByTestId('rf__node-closed-guard-bottom')).toBeVisible()
})
