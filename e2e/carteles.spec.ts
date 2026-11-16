// Carteles con QR (#5): el PDF que imprime Chrome tiene una página por cartel, en A4, etiquetado,
// con idioma y título, las fuentes incrustadas y el QR con su texto alternativo.
import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { PDFDict, PDFDocument, PDFName, PDFStream } from "pdf-lib";
import { generarCarteles } from "../scripts/carteles.ts";

test("PDF de los carteles de la playa de ejemplo", async ({}, info) => {
  test.skip(info.project.name !== "escritorio", "basta con generarlo una vez");
  const r = await generarCarteles("ejemplo", "ejemplo-prueba", "https://playas.ejemplo.org/");
  expect(r.carteles.map((c) => c.canal.codigo)).toEqual(["EJ-A-01-v1", "EJ-B-01-v1"]);
  const doc = await PDFDocument.load(readFileSync(r.archivo), { updateMetadata: false });
  expect(doc.getPageCount()).toBe(2);
  const { width, height } = doc.getPage(0).getSize();
  expect([Math.round(width), Math.round(height)]).toEqual([595, 842]); // A4 en puntos
  const cat = doc.catalog;
  expect(cat.lookup(PDFName.of("MarkInfo"), PDFDict).get(PDFName.of("Marked"))?.toString()).toBe("true");
  expect(cat.get(PDFName.of("Lang"))?.toString()).toContain("es-ES");
  expect(doc.getTitle()).toBe("Carteles de la encuesta · Playa de ejemplo (ficticia) · PRUEBA · Demostración con respuestas ficticias");
  const objetos = doc.context.enumerateIndirectObjects().map(([, o]) => (o instanceof PDFStream ? o.dict : o)).filter((o): o is PDFDict => o instanceof PDFDict);
  const es = (o: PDFDict, clave: string, valor: string) => o.get(PDFName.of(clave))?.toString() === `/${valor}`;
  expect(objetos.filter((o) => es(o, "Subtype", "Type3"))).toHaveLength(0);
  const figuras = objetos.filter((o) => es(o, "Type", "StructElem") && es(o, "S", "Figure"));
  expect(figuras).toHaveLength(2); // un QR por cartel
  expect(figuras.filter((o) => !o.has(PDFName.of("Alt")))).toHaveLength(0);
});
