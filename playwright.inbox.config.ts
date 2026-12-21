import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: 'tests',
  testMatch: 'inbox.live.ts',
  workers: 1,
  retries: 0,
  reporter: 'list',
  timeout: 120000,
  expect: { timeout: 30000 },
  use: {
    baseURL: 'http://127.0.0.1:' + (process.env.PORT || '3000'),
    channel: 'msedge',
    headless: true,
    screenshot: 'off',
    trace: 'off',
    video: 'off',
  },
});
