import { defineConfig, devices } from '@playwright/test';

const porta = Number(process.env['PLAYWRIGHT_PORT'] ?? 4317);
const origem = `http://127.0.0.1:${porta}`;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env['CI']),
  retries: process.env['CI'] ? 1 : 0,
  workers: process.env['CI'] ? 2 : undefined,
  timeout: 30_000,
  expect: {
    timeout: 10_000,
  },
  outputDir: '.test-build/playwright-results',
  reporter: [['list'], ['html', { open: 'never', outputFolder: '.test-build/playwright-report' }]],
  use: {
    baseURL: origem,
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  webServer: {
    command: 'node e2e/servidor-playwright.mjs',
    url: `${origem}/manifest.webmanifest`,
    reuseExistingServer: !process.env['CI'],
    timeout: 30_000,
  },
  projects: [
    {
      name: 'desktop-chromium',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1280, height: 800 },
      },
    },
    {
      name: 'mobile-chrome',
      use: {
        ...devices['Pixel 7'],
      },
    },
    {
      name: 'mobile-safari',
      use: {
        ...devices['iPhone 14'],
      },
    },
  ],
});
