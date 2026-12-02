import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";
import { escribirPaginas } from "./scripts/paginas.ts";

// Rutas relativas: el mismo build sirve en GitHub Pages (/repositorio/) o en un dominio propio.
// La portada, «El proyecto» y las páginas de cada playa se generan desde config/web/ y config/playas/
// con scripts/paginas.ts: dar de alta una playa no toca este archivo.
// El formulario de cada playa envía a la API de la base: su dirección y su clave pública llegan del
// entorno (plataforma/.env en local; secretos en la CI) y van dentro de la página, como en cualquier
// web que use Supabase. Solo se leen estas dos variables.
const { SUPABASE_URL: url = "", SUPABASE_CLAVE_PUBLICA: clave = "" } = loadEnv("", process.cwd(), "SUPABASE_");
const paginas = escribirPaginas({ url, clave });

export default defineConfig({
  base: "./",
  // MapLibre (~1 MB) va en su propio trozo y solo se descarga al acercarse a un mapa.
  build: { chunkSizeWarningLimit: 1200, rolldownOptions: { input: { informe: "informe/index.html", ...paginas } } },
  // En desarrollo, las páginas se regeneran al guardar la configuración de una playa o una plantilla.
  plugins: [{ name: "paginas-de-playas", configureServer: (server) => void server.watcher.on("change", (f) => /config[\\/]|src[\\/]paginas[\\/].*\.html$/.test(f) && escribirPaginas({ url, clave })) }],
  test: { environment: "node", include: ["tests/**/*.test.ts"] },
});
