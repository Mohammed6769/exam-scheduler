import { defineConfig } from '@playwright/test'

const baseURL = process.env['WEB_BASE_URL'] ?? ['http:', '', 'localhost:5173'].join('/')

export default defineConfig({
  testDir: 'e2e',
  use: { baseURL },
  webServer: { command: 'npm run dev', port: 5173, reuseExistingServer: true }
})
