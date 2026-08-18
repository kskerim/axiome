import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
  test: {
    environment: "jsdom",
    globals: true,
    include: ["tests/integration/**/*.test.tsx"],
    setupFiles: ["tests/integration/setup.ts"],
    // Les tests d'integration montent l'application entiere dans jsdom et
    // simulent des frappes clavier reelles. Sur une machine rapide ils passent
    // en deux secondes, sur une machine lente ou sur un agent d'integration
    // continue partage, la modale d'ajout peut demander plus de dix secondes a
    // s'ouvrir. Le delai par defaut de vitest est de cinq secondes : un test
    // qui reussit chez le developpeur echoue alors en CI, sans qu'aucun code
    // n'ait change. Un echec de test doit signaler une regression, pas la
    // charge de la machine.
    testTimeout: 30000,
    hookTimeout: 30000,
  },
});
