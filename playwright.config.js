import { defineConfig } from '@playwright/test'

const url = 'http://127.0.0.1:5195'

export default defineConfig({
  testDir: './browser',
  outputDir: './output/playwright/test-results',
  workers: 2,
  use: { baseURL: url, browserName: 'chromium', viewport: { width: 1440, height: 900 } },
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 5195 --strictPort',
    url,
  },
})
