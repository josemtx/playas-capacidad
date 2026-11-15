import { defineConfig } from "vitest/config";
import { escribirPaginas } from "./scripts/paginas.ts";

// Rutas relativas: el mismo build sirve en GitHub Pages (/repositorio/) o en un dominio propio.
// Las páginas de cada playa (playas/<id>/ y playas/<id>/datos/) se generan desde config/playas/
// con scripts/paginas.ts: dar de alta una playa no toca este archivo.
const playas = escribirPaginas();

export default defineConfig({
  base: "./",
  // MapLibre (~1 MB) va en su propio trozo y solo se descarga al acercarse a un mapa.
  build: { chunkSizeWarningLimit: 1200, rolldownOptions: { input: { inicio: "index.html", informe: "informe/index.html", ...playas } } },
  // En desarrollo, las páginas se regeneran al guardar la configuración de una playa o una plantilla.
  plugins: [{ name: "paginas-de-playas", configureServer: (server) => void server.watcher.on("change", (f) => /config[\\/]playas[\\/]|src[\\/]paginas[\\/].*\.html$/.test(f) && escribirPaginas()) }],
  test: { environment: "node", include: ["tests/**/*.test.ts"] },
});
