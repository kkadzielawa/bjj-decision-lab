import { defineConfig } from '@playwright/test'

const baseURL = process.env.BJJDL_E2E_FRONTEND_URL ?? 'http://127.0.0.1:5174'
const frontendPort = new URL(baseURL).port || '5174'

export default defineConfig({
  testDir: './e2e-authoring',
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  outputDir: '/tmp/bjjdl-stage2-playwright-results',
  reporter: [['list']],
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: `npm run dev -- --host 0.0.0.0 --port ${frontendPort}`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
    env: { VITE_GRAPHQL_URL: process.env.BJJDL_E2E_API_URL ?? (process.env.CI ? 'http://localhost:8000/graphql' : 'http://127.0.0.1:28000/graphql') },
  },
})
