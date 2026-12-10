import fs from 'node:fs';
import { chromium, defineConfig, devices } from '@playwright/test';

const hasBundledChromium = fs.existsSync(chromium.executablePath());

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/global-setup.ts',
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI
    ? [['list'], ['html', { open: 'never' }], ['junit', { outputFile: 'test-results/e2e-junit.xml' }]]
    : [['list']],
  use: {
    baseURL: 'http://127.0.0.1:4173',
    trace: 'on-first-retry'
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        ...(!process.env.CI && !hasBundledChromium ? { channel: 'chrome' } : {}),
        launchOptions: {
          args: ['--no-proxy-server']
        }
      }
    }
  ]
});
