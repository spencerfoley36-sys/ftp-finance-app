import { defineConfig, devices } from '@playwright/test';

const PORT = 3100;
export const BASE_URL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: { baseURL: BASE_URL, trace: 'off' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  // Tests run against a production build so CSP, headers and cookies match what users get.
  // Signed-out tests need no database: with no session cookie the app never calls Supabase.
  // Signed-in tests (e2e/auth.spec.ts) run when E2E_AUTH=1 and a local Supabase is up (CI does this).
  webServer: {
    command: `npm run start -- -p ${PORT}`,
    url: `${BASE_URL}/sign-in`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      ...(process.env as Record<string, string>),
      SUPABASE_URL: process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321',
      SUPABASE_PUBLISHABLE_KEY: process.env.SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_signed-out-tests-only',
      APP_ORIGIN: BASE_URL,
    },
  },
});
