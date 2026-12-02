// Panel de datos: cifras clave del estudio, pestañas accesibles y ninguna petición fuera del sitio.
import { expect, test } from "@playwright/test";
import { abrir, axe, bajarHastaElFinal } from "./comun.ts";

const PESTANAS = ["quien", "motivos", "habitos", "sensacion", "gestion", "cruces"];

test("panel de datos del Confital", async ({ page }) => {
  const r = await abrir(page, "/playas/confital/datos/");
  await expect(page.locator("[data-kpis] .kpi b")).toHaveText(["174", "58 %", "64 %", "74 %", "75 %"]);
  await expect(page.locator("[data-kpis] .kpi small").first()).toContainText("Con su margen de error: entre");
  for (const id of PESTANAS) {
    await page.click(`[data-pestana="${id}"]`);
    await bajarHastaElFinal(page);
    await expect(page.locator(".vista-datos .tarjeta").first()).toBeVisible();
    expect(await axe(page), `pestaña ${id}`).toEqual([]);
  }
  // Teclado: la flecha derecha desde la última pestaña vuelve a la primera.
  await page.focus('[data-pestana="cruces"]');
  await page.keyboard.press("ArrowRight");
  await expect(page.locator('[role="tab"][aria-selected="true"]')).toHaveAttribute("data-pestana", "quien");
  // Percepción por zona: solo zonas con al menos 10 respuestas; la pista va con las pequeñas en «Otras zonas» (ADR-016)
  await page.click('[data-pestana="sensacion"]');
  await expect(page.locator(".percepcion .chips button")).toHaveText(["Pasarela de madera", "Área de reposo"]);
  expect(r.errores).toEqual([]);
  expect(r.externos()).toEqual([]);
});
