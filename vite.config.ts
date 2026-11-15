import { defineConfig } from "vitest/config";

// Rutas relativas: el mismo build sirve en GitHub Pages (/repositorio/) o en un dominio propio.
// Una página por playa y apartado (de momento, el panel de datos del Confital).
export default defineConfig({
  base: "./",
  build: { rolldownOptions: { input: { inicio: "index.html", "confital-datos": "confital/datos/index.html" } } },
  test: { environment: "node", include: ["tests/**/*.test.ts"] },
});
