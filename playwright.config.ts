import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.PORT || 4173);

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    // Runs first: resets the data and saves a logged-in session for the other projects.
    { name: 'setup', testMatch: /auth\.setup\.ts/ },
    { name: 'ui', testDir: './tests/ui', dependencies: ['setup'], use: { ...devices['Desktop Chrome'], storageState: '.auth/admin.json' } },
    { name: 'api', testDir: './tests/api', dependencies: ['setup'], use: { storageState: '.auth/admin.json' } },
  ],
  webServer: {
    command: 'node server/index.js',
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: !process.env.CI,
  },
});
