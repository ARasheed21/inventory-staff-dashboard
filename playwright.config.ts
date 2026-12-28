import { defineConfig, devices } from '@playwright/test';

/**
 * The journeys run against the real backend, which must answer at http://localhost:8080/api with the demo
 * accounts (profiles `dev,local`). See the README.
 */
export default defineConfig({
  testDir: 'e2e',
  // One backend for all, which locks an account after repeated wrong passwords
  workers: 1,
  forbidOnly: !!process.env['CI'],
  reporter: process.env['CI'] ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:3000',
    trace: 'retain-on-failure',
    launchOptions: { executablePath: process.env['CHROMIUM_PATH'] },
  },
  projects: [{ name: 'chromium', use: devices['Desktop Chrome'] }],
  webServer: {
    command: 'npm start',
    url: 'http://localhost:3000',
    reuseExistingServer: !process.env['CI'],
  },
});
