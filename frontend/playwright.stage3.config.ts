import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './e2e-authoring',
  testMatch: ['**/studio.spec.ts', '**/*.stage3.spec.ts'],
  fullyParallel: false,
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 20_000 },
  outputDir: '/tmp/bjjdl-stage3-playwright-results',
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:5183',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
})
