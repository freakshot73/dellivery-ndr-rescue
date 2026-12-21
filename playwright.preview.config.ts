import { defineConfig } from '@playwright/test';
const baseURL = 'http://127.0.0.1:3197';
export default defineConfig({
  testDir: 'tests',
  testMatch: 'preview.live.ts',
  workers: 1,
  retries: 0,
  reporter: 'list',
  expect: { timeout: 125000 },
  use: {
    baseURL,
    channel: 'msedge',
    headless: true,
    trace: 'off',
    screenshot: 'off',
    video: 'off',
  },
  webServer: {
    command: 'node scripts/serve.mjs',
    url: baseURL,
    reuseExistingServer: false,
    timeout: 60000,
  },
});
