// Utilidades de las pruebas en el navegador.
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

// Tesela de 1 × 1 px en lugar de la ortofoto de GRAFCAN: las pruebas no dependen de un servicio externo.
const TESELA = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");

// Abre una página y apunta los errores y los dominios externos a los que llama.
export async function abrir(page: Page, ruta: string) {
  const errores: string[] = [];
  const externos = new Set<string>();
  page.on("pageerror", (e) => errores.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errores.push(m.text()));
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (u.hostname !== "localhost" && u.protocol.startsWith("http")) externos.add(u.hostname);
  });
  await page.route("https://idecan1.grafcan.es/**", (r) => r.fulfill({ status: 200, contentType: "image/png", body: TESELA }));
  await page.goto(ruta, { waitUntil: "networkidle" });
  return { errores, externos: () => [...externos].sort() };
}

// Baja hasta el final poco a poco, como una persona: así se dibujan los gráficos y los mapas.
export async function bajarHastaElFinal(page: Page) {
  for (let y = 0; y < (await page.evaluate(() => document.documentElement.scrollHeight)); y += 450) {
    await page.evaluate((y) => scrollTo(0, y), y);
    await page.waitForTimeout(80);
  }
  await page.waitForTimeout(1500);
}

// Incumplimientos de WCAG 2.1 A y AA (y buenas prácticas) según axe.
export async function axe(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"]).analyze();
  return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`);
}
