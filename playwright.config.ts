import { defineConfig, devices } from "@playwright/test";

/**
 * Configuration des tests end-to-end.
 *
 * Les tests s'executent sur le build de production servi par vite preview,
 * et non sur le serveur de developpement. C'est le code reellement livre qui
 * doit etre valide.
 *
 * Aucune cle Supabase n'est necessaire : l'application bascule en mode
 * simulation quand les variables d'environnement sont absentes, ce qui rend
 * la suite executable en integration continue sans secret.
 */
export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI
    ? [["list"], ["html", { open: "never" }]]
    : [["list"], ["html", { open: "never" }]],
  timeout: 30_000,
  expect: { timeout: 5_000 },

  use: {
    baseURL: "http://localhost:4173",
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
    locale: "fr-FR",
    timezoneId: "Europe/Paris",
  },

  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],

  webServer: {
    command: "npm run build && npm run preview -- --port 4173",
    url: "http://localhost:4173",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
