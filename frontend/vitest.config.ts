import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'jsdom',
    include: ['src/**/*.unit.test.ts', 'src/**/*.component.test.tsx'],
    clearMocks: true,
  },
})
