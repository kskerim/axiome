import { defineConfig } from "cypress";

/**
 * Configuration Cypress.
 *
 * Playwright couvre la suite end-to-end complete. Cypress couvre un parcours
 * critique en doublon, volontairement, pour deux raisons : verifier que le
 * comportement ne depend pas d'un moteur d'automatisation particulier, et
 * garder une pratique des deux outils les plus demandes sur le marche.
 */
export default defineConfig({
  e2e: {
    baseUrl: "http://localhost:4173",
    specPattern: "cypress/e2e/**/*.cy.ts",
    supportFile: false,
    fixturesFolder: false,
    video: false,
    screenshotOnRunFailure: true,
    viewportWidth: 1280,
    viewportHeight: 800,
    defaultCommandTimeout: 8000,
  },
});
