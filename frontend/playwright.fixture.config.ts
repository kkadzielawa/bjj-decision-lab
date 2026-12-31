import { defineConfig } from '@playwright/test'

const frontendPort = Number(process.env.BJJDL_FIXTURE_FRONTEND_PORT ?? 5173)
const externalBaseURL = process.env.BJJDL_FIXTURE_BASE_URL

export default defineConfig({
  testDir: './e2e-fixture',
  outputDir: '/tmp/bjjdl-fixture-playwright-results',
  use: { baseURL: externalBaseURL ?? `http://localhost:${frontendPort}`, trace: 'retain-on-failure' },
  webServer: externalBaseURL ? undefined : {
    command: `npm run dev -- --host 0.0.0.0 --port ${frontendPort}`,
    url: `http://localhost:${frontendPort}`,
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
})
