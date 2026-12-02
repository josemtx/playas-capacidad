// Ficha genérica (#7): una playa sin historia propia (la de ejemplo) muestra sus zonas y sus
// capacidades en el mapa 3D, sin errores y accesible. Sin encuesta ni conteos publicados, esas
// secciones no están en la página. La de conflictos sí, porque admite avisos: enlaza el formulario.
import { expect, test } from "@playwright/test";
import { abrir, axe, bajarHastaElFinal } from "./comun.ts";

test("ficha de la playa de ejemplo (su estudio completo)", async ({ page }) => {
  const r = await abrir(page, "/playas/ejemplo/estudio/");
  await bajarHastaElFinal(page);
  await expect(page.locator("h1")).toHaveText("Playa de ejemplo (ficticia)");
  // Un paso de entrada, uno por zona (Arena y Paseo) y el final con todas
  await expect(page.locator('[data-pasos="unidades"] .paso')).toHaveCount(4);
  await expect(page.locator('[data-pasos="unidades"] .paso h3').nth(1)).toHaveText("Arena");
  await expect(page.locator(".cifra-fila--efectiva b").first()).toHaveText("203");
  await expect(page.locator("canvas.maplibregl-canvas")).toHaveCount(1, { timeout: 30_000 });
  await expect(page.locator("#conteos, #percepcion")).toHaveCount(0);
  await expect(page.locator("#conflictos")).toContainText("Todavía no hay conflictos publicados en esta playa.");
  await expect(page.getByRole("link", { name: "Avisar de un problema" })).toHaveAttribute("href", "../reportar/");
  await expect(page.locator(".conflictos__mapa")).toBeHidden();
  expect(await axe(page)).toEqual([]);
  expect(r.errores).toEqual([]);
  expect(r.externos()).toEqual(["idecan1.grafcan.es"]);
});

test("panel de la playa de ejemplo, todavía sin datos", async ({ page }) => {
  const r = await abrir(page, "/playas/ejemplo/datos/");
  await expect(page.getByText("Todavía no hay datos publicados de esta playa.")).toBeVisible();
  expect(await axe(page)).toEqual([]);
  expect(r.errores).toEqual([]);
  expect(r.externos()).toEqual([]);
});
