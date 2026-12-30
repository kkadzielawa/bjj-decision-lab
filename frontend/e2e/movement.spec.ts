import { expect, test } from '@playwright/test'

test('movement chain opens from closed guard and can be reset', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Movement Explorer' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Closed guard bottom — neutral posture' })).toBeVisible()
  await page.locator('.reaction-list').getByRole('button', { name: /Opponent shifts weight backward/ }).click()
  await page.getByRole('button', { name: /Hip bump sweep/ }).click()
  await expect(page.getByRole('heading', { name: 'Hip bump sweep attempt' })).toBeVisible()
  await page.locator('.reaction-list').getByRole('button', { name: /Opponent posts an accessible hand/ }).click()
  await page.getByRole('button', { name: /Kimura/ }).click()
  await expect(page.getByRole('heading', { name: 'Kimura control from bottom' })).toBeVisible()
  await page.getByRole('button', { name: 'Reset' }).click()
  await expect(page.getByRole('heading', { name: 'Closed guard bottom — neutral posture' })).toBeVisible()

  await page.locator('.reaction-list').getByRole('button', { name: /Opponent shifts weight backward/ }).click()
  await page.getByRole('button', { name: /Hip bump sweep.*Hip bump sweep attempt/ }).click()
  await page.locator('.reaction-list').getByRole('button', { name: /Opponent fails to establish an effective post/ }).click()
  await page.getByRole('button', { name: /Hip bump sweep.*Mount top/ }).click()
  await expect(page.getByLabel('Position family')).toHaveValue('mount')
  await expect(page.getByLabel('Starting state')).toHaveValue('mount-top')
  await page.getByRole('button', { name: 'Hip bump sweep attempt' }).click()
  await expect(page.getByLabel('Position family')).toHaveValue('closed-guard')
})

test('backtracking to a prior state allows choosing a different reaction', async ({ page }) => {
  await page.goto('/')
  await page.locator('.reaction-list').getByRole('button', { name: /Opponent shifts weight backward/ }).click()
  await page.getByRole('button', { name: /Hip bump sweep/ }).click()
  await expect(page.getByRole('heading', { name: 'Hip bump sweep attempt' })).toBeVisible()
  await page.locator('.reaction-list').getByRole('button', { name: /Opponent posts an accessible hand/ }).click()
  await page.getByRole('button', { name: /Kimura/ }).click()
  await expect(page.getByRole('heading', { name: 'Kimura control from bottom' })).toBeVisible()

  await page.locator('.history-items').getByRole('button', { name: 'Hip bump sweep attempt' }).click()
  await expect(page.getByRole('heading', { name: 'Hip bump sweep attempt' })).toBeVisible()
  await page.locator('.reaction-list').getByRole('button', { name: /Opponent drives forward/ }).click()
  await page.getByRole('button', { name: /Recover posture control.*Closed guard bottom/ }).click()
  await expect(page.getByRole('heading', { name: 'Closed guard bottom — neutral posture' })).toBeVisible()
})

test('graph explorer expands outgoing and incoming neighborhoods', async ({ page }) => {
  await page.goto('/graph')
  await expect(page.getByRole('heading', { name: 'Graph Explorer' })).toBeVisible()
  await page.getByLabel('Transition direction').selectOption('BOTH')
  await expect(page.getByText(/states · .* contextual transitions/)).toBeVisible()
  await expect(page.getByTestId('rf__node-closed-guard-bottom')).toBeVisible()
  await page.screenshot({
    path: '../docs/audits/artifacts/remediation/graph-explorer-desktop.png',
    fullPage: true,
  })
})

test('graph transition inspection links back into movement exploration', async ({ page }) => {
  await page.goto('/graph')
  await expect(page.getByRole('heading', { name: 'Graph Explorer' })).toBeVisible()
  await page.getByRole('button', { name: /Edge from closed-guard-bottom to open-guard-bottom/ }).first().click({ force: true })
  await expect(page.getByRole('heading', { name: 'Transition details' })).toBeVisible()
  await expect(page.getByText('EXECUTION NOTES')).toBeVisible()
  await expect(page.getByText(/Scramble unknown/)).toBeVisible()
  await page.getByRole('link', { name: 'Continue in Movement Explorer' }).click()
  await expect(page).toHaveURL(/\/?state=/)
  await expect(page.getByRole('heading', { name: 'Movement Explorer' })).toBeVisible()
})

test('graph branch expansion and collapse preserve the root neighborhood', async ({ page }) => {
  await page.goto('/graph')
  await expect(page.getByTestId('rf__node-closed-guard-bottom')).toBeVisible()
  const branch = await page.getByTestId('rf__node-hip-bump-attempt').boundingBox()
  expect(branch).not.toBeNull()
  await page.mouse.click(branch!.x + branch!.width / 2, branch!.y + branch!.height / 2)
  await expect(page.getByRole('complementary', { name: 'Graph details' })).toContainText(
    'Hip bump sweep attempt',
  )
  await page.getByRole('button', { name: 'Expand this branch' }).click()
  await expect(page.getByRole('button', { name: 'Collapse this branch' })).toBeVisible()
  await expect(page.getByText(/2\/10 branches open/)).toBeVisible()
  await page.getByRole('button', { name: 'Collapse this branch' }).click()
  await expect(page.getByText(/1\/10 branches open/)).toBeVisible()
  await expect(page.getByTestId('rf__node-closed-guard-bottom')).toBeVisible()
  await page.getByLabel('Starting state').selectOption('hip-bump-attempt')
  await page.getByRole('button', { name: 'Collapse this branch' }).click()
  await expect(page.getByText(/0\/10 branches open/)).toBeVisible()
  await expect(page.getByTestId('rf__node-hip-bump-attempt')).toBeVisible()
  await page.getByRole('button', { name: 'Expand this branch' }).click()
  await expect(page.getByText(/1\/10 branches open/)).toBeVisible()
})

test('graph state inspection shows the selected state details', async ({ page }) => {
  await page.goto('/graph')
  await expect(page.getByRole('heading', { name: 'Selected state' })).toBeVisible()
  await expect(page.getByText('CONTROL OBJECTIVE')).toBeVisible()
})

test('graph explorer remains usable at a mobile viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/graph')
  await expect(page.getByRole('heading', { name: 'Graph Explorer' })).toBeVisible()
  await expect(page.getByRole('complementary', { name: 'Graph details' })).toBeVisible()
  const overflows = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
  expect(overflows).toBe(false)
  await page.screenshot({
    path: '../docs/audits/artifacts/remediation/graph-explorer-mobile.png',
    fullPage: true,
  })
})

test('terminal submission outcome is identified in Movement Explorer', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Starting state').selectOption('triangle-submission-outcome')
  await expect(page.getByText('Terminal outcome reached.')).toBeVisible()
})

test('incomplete nonterminal states are labelled honestly', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Position family').selectOption('open-guard')
  await page.getByLabel('Starting state').selectOption('open-guard-bottom')
  await expect(page.getByText(/No documented transitions from this state yet/)).toBeVisible()
})

test('closed guard triangle links to armbar control and a terminal outcome', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Starting state').selectOption('closed-guard-posture-broken')
  await page.locator('.reaction-list').getByRole('button', { name: /Opponent arm crosses the centerline/ }).click()
  await page
    .getByRole('button', { name: /Triangle.*Triangle control from bottom/ })
    .click()
  await expect(page.getByRole('heading', { name: 'Triangle control from bottom' })).toBeVisible()
  await page.locator('.reaction-list').getByRole('button', { name: /Opponent extends the isolated arm/ }).click()
  await page
    .getByRole('button', { name: /Armbar.*Armbar control from bottom/ })
    .click()
  await expect(page.getByRole('heading', { name: 'Armbar control from bottom' })).toBeVisible()
  await page.locator('.reaction-list').getByRole('button', { name: /Opponent extends the isolated arm/ }).click()
  await page
    .getByRole('button', { name: /Armbar.*Armbar submission outcome/ })
    .click()
  await expect(page.getByText('Terminal outcome reached.')).toBeVisible()
})

test('bottom side control and bottom mount offer defensive recovery paths', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Position family').selectOption('side-control')
  await page.getByLabel('Starting state').selectOption('side-control-bottom')
  await page.locator('.reaction-list').getByRole('button', { name: /Opponent frames at the hip/ }).click()
  await page
    .getByRole('button', { name: /Side control escape.*Half guard bottom/ })
    .click()
  await expect(page.getByRole('heading', { name: 'Half guard bottom' })).toBeVisible()

  await page.getByLabel('Position family').selectOption('mount')
  await page.getByLabel('Starting state').selectOption('mount-bottom')
  await page.locator('.reaction-list').getByRole('button', { name: /Opponent isolates an underhook/ }).click()
  await page
    .getByRole('button', { name: /Elbow-knee mount escape.*Half guard bottom/ })
    .click()
  await expect(page.getByRole('heading', { name: 'Half guard bottom' })).toBeVisible()
})

test('top half guard can progress to side control and mount', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Position family').selectOption('half-guard')
  await page.getByLabel('Starting state').selectOption('half-guard-top')
  await page.locator('.reaction-list').getByRole('button', { name: /Opponent clears knee line/ }).click()
  await page
    .getByRole('button', { name: /Knee cut pass.*Side control top/ })
    .click()
  await expect(page.getByRole('heading', { name: 'Side control top' })).toBeVisible()
  await page.locator('.reaction-list').getByRole('button', { name: /Opponent frames at the hip/ }).click()
  await page
    .getByRole('button', { name: /Advance to side control.*Mount top/ })
    .click()
  await expect(page.getByRole('heading', { name: 'Mount top' })).toBeVisible()
})

test('back control retains a cycle, separates choke setup from completion, and offers mount', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Position family').selectOption('back-control')
  await page.getByLabel('Starting state').selectOption('back-control-attacker')
  await page.locator('.reaction-list').getByRole('button', { name: /Opponent hand-fights at neck control/ }).click()
  await page
    .getByRole('button', { name: /Retain back control.*Back control attacker/ })
    .click()
  await expect(page.getByRole('heading', { name: 'Back control attacker' })).toBeVisible()
  await expect(
    page.locator('.history-items').getByRole('button', { name: 'Back control attacker' }),
  ).toHaveCount(2)

  await page.locator('.reaction-list').getByRole('button', { name: /A controlled neck-entry window opens/ }).click()
  await page
    .getByRole('button', { name: /Rear naked choke.*Rear naked choke control/ })
    .click()
  await expect(page.getByRole('heading', { name: 'Rear naked choke control' })).toBeVisible()
  await expect(page.getByText(/nonterminal submission-control state/)).toBeVisible()
  await page.locator('.reaction-list').getByRole('button', { name: /Opponent taps or referee stops the action/ }).click()
  await page
    .getByRole('button', { name: /Rear naked choke.*Rear naked choke submission outcome/ })
    .click()
  await expect(page.getByText('Terminal outcome reached.')).toBeVisible()

  await page.getByRole('button', { name: 'Reset' }).click()
  await page.locator('.reaction-list').getByRole('button', { name: /A controlling hook is cleared/ }).click()
  await page
    .getByRole('button', { name: /Advance to mount.*Mount top/ })
    .click()
  await expect(page.getByRole('heading', { name: 'Mount top' })).toBeVisible()
})

test('back-control defender protects the neck before recovering guard', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Position family').selectOption('back-control')
  await page.getByLabel('Starting state').selectOption('back-control-defender')
  await page.locator('.reaction-list').getByRole('button', { name: /Opponent brings the choking arm toward the neck/ }).click()
  await page
    .getByRole('button', { name: /Protect neck and control choking arm.*Back control neck defense/ })
    .click()
  await expect(page.getByRole('heading', { name: 'Back control neck defense' })).toBeVisible()
  await page.locator('.reaction-list').getByRole('button', { name: /A controlling hook is cleared/ }).click()
  await page
    .getByRole('button', { name: /Recover guard.*Back control escape recovery/ })
    .click()
  await expect(page.getByRole('heading', { name: 'Back control escape recovery' })).toBeVisible()
  await page.locator('.reaction-list').getByRole('button', { name: /Opponent clears a hook/ }).click()
  await page
    .getByRole('button', { name: /Recover guard.*Open guard bottom/ })
    .click()
  await expect(page.getByRole('heading', { name: 'Open guard bottom' })).toBeVisible()
})

test('back-control attacker can reset after chest-to-back connection is lost', async ({ page }) => {
  await page.goto('/?state=back-control-attacker')
  await expect(page.getByRole('heading', { name: 'Back control attacker' })).toBeVisible()
  await page.locator('.reaction-list').getByRole('button', { name: /Chest-to-back connection is lost/ }).click()
  await page.getByRole('button', { name: /Reset after back-control loss.*Neutral reset/ }).click()
  await expect(page.getByRole('heading', { name: 'Neutral reset' })).toBeVisible()
})

test('back-control defender recovers when mount-transition space opens', async ({ page }) => {
  await page.goto('/?state=back-control-defender')
  await expect(page.getByRole('heading', { name: 'Back control defender' })).toBeVisible()
  await page.locator('.reaction-list').getByRole('button', { name: /Opponent turns toward a mount transition/ }).click()
  await page.getByRole('button', { name: /Defend the mount transition.*Back control to mount transition defense/ }).click()
  await expect(page.getByRole('heading', { name: 'Back control to mount transition defense' })).toBeVisible()
  await page.locator('.reaction-list').getByRole('button', { name: /Space opens during the mount transition/ }).click()
  await page.getByRole('button', { name: /Recover guard.*Open guard bottom/ }).click()
  await expect(page.getByRole('heading', { name: 'Open guard bottom' })).toBeVisible()
})

test('graph keeps parallel transitions as distinct edges', async ({ page }) => {
  await page.goto('/graph')
  await page.getByLabel('Transition direction').selectOption('OUTGOING')
  await expect(page.getByTestId('rf__node-open-guard-bottom')).toBeVisible()
  await expect(page.getByTestId('rf__edge-cg-stand-open')).toBeVisible()
  await expect(page.getByTestId('rf__edge-cg-stand-ankle')).toBeVisible()
  await expect(page.getByText(/states · \d+ contextual transitions/)).toBeVisible()
})

test('frontend presents an API failure with an accessible error message', async ({ page }) => {
  await page.route('**/graphql', (route) =>
    route.fulfill({ status: 503, contentType: 'text/plain', body: 'API unavailable for acceptance test' }),
  )
  await page.goto('/')
  await expect(page.getByRole('alert')).toContainText('Could not load the graph')
})
