import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/mobile-run.spec.js',
  use: { baseURL: 'http://127.0.0.1:4307' },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium', channel: process.env.PLAYWRIGHT_BROWSER_CHANNEL || undefined } },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
  webServer: {
    command: 'node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4307 --strictPort',
    url: 'http://127.0.0.1:4307',
    reuseExistingServer: false,
  },
});

