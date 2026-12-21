import { defineConfig } from '@playwright/test';
const baseURL = 'http://127.0.0.1:3185';
export default defineConfig({
  testDir: 'tests',
  testMatch: 'outcomes.live.ts',
  workers: 1,
  retries: 0,
  timeout: 150000,
  reporter: 'list',
  expect: { timeout: 45000 },
  use: {
    baseURL,
    channel: 'msedge',
    headless: true,
    trace: 'off',
    screenshot: 'off',
    video: 'off',
  },
  webServer: {
    command: 'node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3185',
    url: baseURL,
    reuseExistingServer: false,
  },
});
