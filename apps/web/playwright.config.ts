import { defineConfig } from '@playwright/test'

const origin = (port: number): string => ['http:', '', `localhost:${port}`].join('/')

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  workers: 1,
  use: { baseURL: process.env['WEB_BASE_URL'] ?? origin(5173) },
  webServer: [
    { command: 'npm run dev -w apps/api', cwd: '../..', port: 3000, reuseExistingServer: true, env: { PORT: '3000' } },
    { command: 'npm run dev', port: 5173, reuseExistingServer: true, env: { API_ORIGIN: origin(3000) } }
  ]
})
