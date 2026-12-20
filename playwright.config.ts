import { defineConfig } from '@playwright/test';

// Smoke tests run against the production builds, at the narrowest width we support.
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: {
    browserName: 'chromium',
    viewport: { width: 360, height: 740 },
  },
  projects: [
    { name: 'app', testIgnore: 'web.spec.ts', use: { baseURL: 'http://localhost:4173' } },
    { name: 'web', testMatch: 'web.spec.ts', use: { baseURL: 'http://localhost:4322' } },
  ],
  webServer: [
    {
      command: 'npm run build -w @class-e-ja/app && npm run preview -w @class-e-ja/app',
      // The tests answer this address themselves, so no scan server is needed.
      env: { VITE_API_URL: 'http://localhost:4173/scan-server' },
      url: 'http://localhost:4173',
      reuseExistingServer: false,
    },
    {
      command: 'npm run build -w @class-e-ja/web && npm run preview -w @class-e-ja/web',
      env: { PUBLIC_APP_URL: 'https://app.example' },
      url: 'http://localhost:4322',
      reuseExistingServer: false,
    },
  ],
});
