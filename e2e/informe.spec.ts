// Informe mensual (B-18): la página es accesible y avisa cuando hay pocas respuestas; el PDF va
// etiquetado, con los metadatos de PDF/UA, fuentes incrustadas y texto alternativo en las figuras.
import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { PDFDict, PDFDocument, PDFName, PDFRawStream, PDFStream } from "pdf-lib";
import { generar } from "../scripts/informe.ts";
import { abrir, axe } from "./comun.ts";

test("página del informe de abril de 2026: aviso de pocas respuestas y de reparto distinto", async ({ page }) => {
  const r = await abrir(page, "/informe/?playa=confital&mes=2026-04");
  await expect(page.locator("body[data-listo]")).toHaveCount(1, { timeout: 30_000 });
  await expect(page.locator(".informe-portada .informe-aviso")).toContainText("Pocas respuestas este mes (22)");
  await expect(page.getByText("Cuidado al comparar")).toBeVisible();
  await expect(page.locator(".informe-tabla tbody tr").first()).toBeVisible();
  expect(await axe(page)).toEqual([]);
  expect(r.errores).toEqual([]);
  expect(r.externos()).toEqual([]);
});

test("un mes sin datos no tiene informe", async ({ page }) => {
  await abrir(page, "/informe/?playa=confital&mes=2026-02");
  await expect(page.locator("body[data-sin-datos]")).toHaveCount(1, { timeout: 30_000 });
});

test("PDF del informe de marzo de 2026", async ({}, info) => {
  test.skip(info.project.name !== "escritorio", "basta con generarlo una vez");
  const r = (await generar("confital", "2026-03"))!;
  const doc = await PDFDocument.load(readFileSync(r.archivo), { updateMetadata: false });
  const cat = doc.catalog;
  const dict = (n: string) => cat.lookup(PDFName.of(n), PDFDict);
  expect(dict("MarkInfo").get(PDFName.of("Marked"))?.toString()).toBe("true");
  expect(cat.has(PDFName.of("StructTreeRoot"))).toBe(true);
  expect(cat.get(PDFName.of("Lang"))?.toString()).toContain("es-ES");
  expect(dict("ViewerPreferences").get(PDFName.of("DisplayDocTitle"))?.toString()).toBe("true");
  expect(doc.getTitle()).toBe("Informe mensual de percepción · El Confital · Marzo de 2026");
  expect(doc.getAuthor()).toBe("GeoLab Confital");
  const xmp = new TextDecoder().decode((cat.lookup(PDFName.of("Metadata")) as PDFRawStream).contents);
  expect(xmp).toContain("<pdfuaid:part>1</pdfuaid:part>");
  // Fuentes incrustadas (ninguna Type 3) y todas las figuras con texto alternativo
  const objetos = doc.context.enumerateIndirectObjects().map(([, o]) => (o instanceof PDFStream ? o.dict : o)).filter((o): o is PDFDict => o instanceof PDFDict);
  const es = (o: PDFDict, clave: string, valor: string) => o.get(PDFName.of(clave))?.toString() === `/${valor}`;
  expect(objetos.filter((o) => es(o, "Subtype", "Type3"))).toHaveLength(0);
  const figuras = objetos.filter((o) => es(o, "Type", "StructElem") && es(o, "S", "Figure"));
  expect(figuras.length).toBeGreaterThan(5);
  expect(figuras.filter((o) => !o.has(PDFName.of("Alt")))).toHaveLength(0);
  expect(doc.getSubject()).toContain(r.huella);
});
