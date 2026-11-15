// Pruebas en el navegador (B-15, fase 3): las páginas compiladas, en escritorio y en móvil, con axe.
// Usan el Chrome instalado (también en la CI de GitHub), sin descargar navegadores.
import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  timeout: 180_000,
  retries: process.env.CI ? 1 : 0,
  // Dos a la vez: los mapas se dibujan por CPU (sin tarjeta gráfica) y más en paralelo los ralentiza.
  workers: 2,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: "http://localhost:4173",
    channel: "chrome",
    // WebGL sin tarjeta gráfica (CI): MapLibre necesita SwiftShader.
    launchOptions: { args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] },
  },
  projects: [
    { name: "escritorio", use: { viewport: { width: 1366, height: 900 } } },
    { name: "movil", use: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } },
  ],
  webServer: { command: "npx vite preview --port 4173 --strictPort", url: "http://localhost:4173/", reuseExistingServer: !process.env.CI },
});
