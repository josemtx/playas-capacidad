import { defineConfig } from "vitest/config";

// Rutas relativas: el mismo build sirve en GitHub Pages (/repositorio/) o en un dominio propio.
export default defineConfig({
  base: "./",
  test: { environment: "node", include: ["tests/**/*.test.ts"] },
});
