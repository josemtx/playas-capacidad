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

// Lo que mide la página de ancho: si pasa del de la pantalla, hay que moverse de lado (WCAG 1.4.10).
export const anchoDePagina = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth);

// Recorre la página con el tabulador y devuelve lo que falla en cada parada: sin foco visible, foco
// tapado (por la cabecera fija o por otro elemento) o foco atrapado (WCAG 2.1.1, 2.1.2, 2.4.7).
export async function recorrerConTeclado(page: Page) {
  const fallos: string[] = [];
  await page.evaluate(() => delete (window as unknown as { __vistos?: unknown }).__vistos);
  for (let i = 0; i < 400; i++) {
    await page.keyboard.press("Tab");
    const f = await page.evaluate(async () => {
      // Se mide tras dibujarse la pantalla: al recibir el foco, un mapa puede recolocar sus puntos.
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      // Volver al primero es una vuelta completa (a veces el navegador salta del último al primero sin
      // pasar por la página); volver a otro ya visto es quedarse atrapado.
      const w = window as unknown as { __vistos?: Element[] };
      const antes = (w.__vistos ??= []).indexOf(el);
      w.__vistos.push(el);
      // Las opciones de la encuesta y de los avisos marcan el foco en su etiqueta, no en el círculo.
      const marcado = el.closest("label") ?? el;
      const marca = (x: Element) => { const cs = getComputedStyle(x); return (cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) >= 2) || cs.boxShadow !== "none"; };
      const foco = marca(el) || marca(marcado);
      const r = el.getBoundingClientRect();
      const x = Math.min(Math.max(r.left + r.width / 2, 0), innerWidth - 1), y = Math.min(Math.max(r.top + Math.min(r.height / 2, 10), 0), innerHeight - 1);
      const encima = document.elementFromPoint(x, y);
      const tapado = !!encima && !el.contains(encima) && !encima.contains(el) && !marcado.contains(encima) ? `${encima.tagName.toLowerCase()}.${[...encima.classList].join(".")}` : "";
      return { antes, que: `${el.tagName.toLowerCase()} «${((el as HTMLElement).innerText || el.getAttribute("aria-label") || "").trim().slice(0, 40)}»`, foco, tapado, fuera: r.bottom < 0 || r.top > innerHeight };
    });
    if (!f || f.antes === 0) break; // vuelta completa
    if (f.antes > 0) return [...fallos, `el foco se queda dando vueltas en: ${f.que}`];
    if (!f.foco) fallos.push(`sin foco visible: ${f.que}`);
    if (f.tapado || f.fuera) fallos.push(`foco tapado${f.tapado ? ` por ${f.tapado}` : " (fuera de la pantalla)"}: ${f.que}`);
  }
  return fallos;
}
