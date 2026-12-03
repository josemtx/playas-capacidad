// Historia: se carga entera sin errores, con sus mapas, y es accesible. El único servicio externo
// es la ortofoto de GRAFCAN (aquí, sustituida por una tesela local).
import { expect, test } from "@playwright/test";
import { abrir, axe, bajarHastaElFinal } from "./comun.ts";

test("historia del Confital (su estudio completo)", async ({ page, isMobile }) => {
  const r = await abrir(page, "/playas/confital/estudio/");
  await bajarHastaElFinal(page);
  // Cifras calculadas con la configuración y cifras clave de la encuesta
  await expect(page.locator('[data-embudo="ccf"]')).toHaveText("283");
  await expect(page.locator("[data-capacidad-zona]").first()).toHaveText("83");
  // Lo encontrado, nada más empezar; la cronología, con tres hitos a la vista y los 12 plegados
  await expect(page.locator(".hallazgo__cifra")).toHaveText(["83", "74 %", "10"]);
  await expect(page.locator(".linea__hito").first()).toBeHidden();
  await page.getByText("Ver los 12 hitos").click();
  await expect(page.locator(".linea__hito")).toHaveCount(12);
  await expect(page.locator(".linea__hito").first()).toBeVisible();
  await expect(page.locator("[data-kpis] .kpi b")).toHaveText(["174", "58 %", "64 %", "74 %", "75 %"]);
  // Mapas: unidades, procedencia, conflictos y propuesta; en escritorio, también el vuelo de la
  // portada (en el móvil es una imagen fija y no se descarga MapLibre para ella).
  await expect(page.locator("canvas.maplibregl-canvas")).toHaveCount(isMobile ? 4 : 5, { timeout: 30_000 });
  if (isMobile) expect(await page.evaluate(() => getComputedStyle(document.getElementById("mapa-portada")!).backgroundImage)).toContain("portada.webp");
  // Conflictos: 10 visibles; la ficha lleva la cita sin sexo ni edad
  await expect(page.locator("[data-conflictos] button[data-id]")).toHaveCount(10);
  await page.locator("[data-conflictos] button[data-id]").first().click();
  await expect(page.locator(".conflictos__titulo")).toHaveText("Control de accesos fuera de uso");
  await expect(page.locator(".conflictos__cita")).toHaveText(["«Valla de la entrada sin funcionamiento»"]);
  await page.locator("[data-volver]").click();
  // Carteles de la propuesta: se abren en un diálogo
  await page.locator("[data-carteles] button").first().click();
  await expect(page.locator("dialog[open]")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  expect(await axe(page)).toEqual([]);
  expect(r.errores).toEqual([]);
  expect(r.externos()).toEqual(["idecan1.grafcan.es"]);
});
