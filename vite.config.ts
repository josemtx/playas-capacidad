import { defineConfig } from "vitest/config";

// Rutas relativas: el mismo build sirve en GitHub Pages (/repositorio/) o en un dominio propio.
// Una página por playa y apartado: la historia (confital/) y el panel de datos (confital/datos/).
export default defineConfig({
  base: "./",
  // MapLibre (~1 MB) va en su propio trozo y solo se descarga al acercarse a un mapa.
  build: { chunkSizeWarningLimit: 1200, rolldownOptions: { input: { inicio: "index.html", confital: "confital/index.html", "confital-datos": "confital/datos/index.html", informe: "informe/index.html" } } },
  test: { environment: "node", include: ["tests/**/*.test.ts"] },
});
