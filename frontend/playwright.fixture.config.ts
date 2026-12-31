import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './e2e-fixture',
  outputDir: '/tmp/bjjdl-fixture-playwright-results',
  use: { baseURL: 'http://localhost:5173', trace: 'retain-on-failure' },
  webServer: {
    command: 'npm run dev -- --host 0.0.0.0',
    url: 'http://localhost:5173',
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
})
