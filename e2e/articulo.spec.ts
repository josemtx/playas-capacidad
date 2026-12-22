// La figura del artículo (ADR-025): al pulsar «Descargar» se consulta la base y baja el PDF; si la
// base no responde, baja igual y lo dice. Hasta que se pulsa, la página no llama a nadie.
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { PDFDocument } from "pdf-lib";
import { abrir, axe } from "./comun.ts";

// La dirección de la base es la de la compilación (otra en la CI): se reconoce por la ruta.
const BASE = "**/rest/v1/**";
const NUEVAS = [{ id: "confital-2026", nombre: "Seguimiento", inicio: "2026-11-16", fin: null, unidad: "B", franja: "tarde", opcion: "alto", n: 1 }];

async function descargar(page: Page) {
  const boton = page.getByRole("button", { name: "Descargar la versión del artículo (PDF)" });
  await boton.focus();
  const [d] = await Promise.all([page.waitForEvent("download"), page.keyboard.press("Enter")]);
  const pdf = await PDFDocument.load(readFileSync(await d.path()), { updateMetadata: false });
  expect(pdf.getPageCount()).toBe(1);
  return { nombre: d.suggestedFilename(), titulo: pdf.getTitle() };
}

test("con la base: pide las últimas respuestas al pulsar y fecha el PDF hoy", async ({ page }) => {
  const pedidas: string[] = [];
  await page.route(BASE, (r) => {
    pedidas.push(new URL(r.request().url()).pathname);
    return r.fulfill({ contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, body: JSON.stringify(NUEVAS) });
  });
  const r = await abrir(page, "/playas/confital/datos/#sensacion");
  expect(r.externos()).toEqual([]);
  const { nombre, titulo } = await descargar(page);
  const hoy = await page.evaluate(() => [new Date().toLocaleDateString("sv-SE"), new Date().toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" })]);
  expect(nombre).toBe(`saturacion-confital-${hoy[0]}.pdf`);
  expect(titulo).toContain(`a ${hoy[1]}`);
  await expect(page.locator(".percepcion__articulo [role=status]")).toHaveText(`Descargado, con las respuestas a ${hoy[1]}.`);
  expect(pedidas).toContain("/rest/v1/rpc/figura_articulo");
  expect(await axe(page)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
  expect(r.errores).toEqual([]);
});

test("sin respuesta de la base: baja con las cifras de la web, con su fecha, y lo dice", async ({ page }) => {
  await page.route(BASE, (r) => r.abort());
  await abrir(page, "/playas/confital/datos/#sensacion");
  expect((await descargar(page)).nombre).toBe("saturacion-confital-2026-04-21.pdf");
  await expect(page.locator(".percepcion__articulo [role=status]")).toContainText("no se ha podido comprobar si hay respuestas nuevas: lleva las publicadas hasta el 21 de abril de 2026");
});

test("las playas sin artículo no ofrecen la figura", async ({ page }) => {
  await abrir(page, "/playas/alcaravaneras/datos/#sensacion");
  await expect(page.locator(".percepcion")).toBeVisible();
  await expect(page.locator(".percepcion__articulo")).toHaveCount(0);
});
