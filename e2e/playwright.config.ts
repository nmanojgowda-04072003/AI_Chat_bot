import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  timeout: 60_000,
  retries: 0,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:5175', trace: 'retain-on-failure' },
  webServer: [
    { command: 'npm run dev', cwd: '../backend', url: 'http://localhost:4000/health', reuseExistingServer: true, timeout: 60_000 },
    { command: 'npm run dev', cwd: '../frontend', url: 'http://localhost:5175', reuseExistingServer: true, timeout: 60_000 },
  ],
});


