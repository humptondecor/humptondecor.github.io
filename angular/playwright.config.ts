import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  use: { baseURL: 'http://127.0.0.1:4200', browserName: 'chromium', colorScheme: 'light', channel: process.env.PLAYWRIGHT_CHANNEL ?? (process.platform === 'win32' ? 'msedge' : undefined) },
  webServer: { command: 'npm start -- --port 4200', url: 'http://127.0.0.1:4200', reuseExistingServer: !process.env.CI },
  reporter: 'list'
});