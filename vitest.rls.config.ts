import { defineConfig } from "vitest/config";
import path from "path";

/**
 * Configuration dediee aux tests de securite sur les policies RLS.
 *
 * Ces tests sont separes de la suite unitaire pour trois raisons :
 *   - ils appellent une vraie base Supabase, donc ils sont plus lents ;
 *   - ils exigent des identifiants, absents en integration continue ;
 *   - un echec ici est une faille de securite, pas une regression
 *     fonctionnelle, et merite d'etre lu comme tel.
 */
export default defineConfig({
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
  test: {
    environment: "node",
    include: ["tests/rls/**/*.test.ts"],
    testTimeout: 30_000,
    hookTimeout: 30_000,
    fileParallelism: false,
  },
});
