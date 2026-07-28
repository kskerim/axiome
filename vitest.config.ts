import { defineConfig } from "vitest/config";
import path from "path";

// Configuration des tests unitaires.
// La couverture porte sur la couche logique : le moteur d'analyse et les calculs.
// Ce sont des fonctions pures, donc testables sans navigateur ni base de donnees.
export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts"],
    reporters: ["default"],
    coverage: {
      provider: "v8",
      reporter: ["text", "html", "lcov"],
      reportsDirectory: "coverage",
      include: ["src/engine/**/*.ts", "src/lib/calculs.ts"],
      thresholds: {
        lines: 90,
        functions: 90,
        branches: 80,
        statements: 90,
      },
    },
  },
});
