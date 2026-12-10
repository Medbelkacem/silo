import { defineConfig, devices } from "@playwright/test";

// Full stack: FastAPI on 8011 against the silo_test database, Next.js production build on 3100.
const WEB = 3100;
const API = 8011;
const TEST_DB = process.env.SILO_TEST_DATABASE_URL ?? "postgresql+psycopg://silo:silo@localhost:5477/silo_test";

export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
  reporter: process.env.CI ? "github" : "list",
  // French unless a test says otherwise (the app follows the browser language on a first visit).
  use: { baseURL: `http://localhost:${WEB}`, trace: "retain-on-failure", locale: "fr-FR" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 860 } } },
    { name: "phone", use: { ...devices["Pixel 7"] }, testMatch: /shell\.spec/ },
  ],
  webServer: [
    {
      command: `cd ../api && uv run alembic upgrade head && uv run uvicorn app.main:app --port ${API}`,
      url: `http://localhost:${API}/api/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: { SILO_DATABASE_URL: TEST_DB, SILO_ADMIN_EMAILS: "e2e-admin@test.silo", SILO_WEB_ORIGIN: `http://localhost:${WEB}` },
    },
    {
      command: `npm run build && npx next start -p ${WEB}`,
      port: WEB,
      reuseExistingServer: !process.env.CI,
      timeout: 300_000,
      env: { API_ORIGIN: `http://localhost:${API}` },
    },
  ],
});
