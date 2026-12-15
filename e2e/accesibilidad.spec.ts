// Lo que axe no mira (docs/accesibilidad.md): cada página cabe en 320 px sin moverse de lado
// (WCAG 1.4.10), aguanta texto con más espaciado (1.4.12) y se recorre con el tabulador con el foco
// siempre a la vista: marcado y sin quedar debajo de la cabecera fija (2.1.1, 2.1.2, 2.4.7).
import { expect, test } from "@playwright/test";
import { abrir, anchoDePagina, bajarHastaElFinal, recorrerConTeclado } from "./comun.ts";

const PAGINAS = [
  "/",
  "/proyecto/",
  "/playas/confital/",
  "/playas/confital/estudio/",
  "/playas/confital/datos/",
  "/playas/ejemplo/encuesta/?canal=EJ-A-01-v1",
  "/playas/ejemplo/reportar/",
  "/informe/?playa=confital&mes=2026-04",
  "/gestion/",
];

for (const ruta of PAGINAS) {
  test(`${ruta}: cabe en 320 px, aguanta más espaciado y se recorre con el teclado`, async ({ page }, info) => {
    test.skip(info.project.name !== "escritorio", "las medidas de pantalla las pone la propia prueba");
    test.setTimeout(240_000); // el estudio, con sus mapas, tarda
    // Sin desplazamiento suave: si no, el foco se mide a mitad del movimiento.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 320, height: 640 });
    await abrir(page, ruta);
    await bajarHastaElFinal(page);
    expect(await anchoDePagina(page), "se desplaza de lado a 320 px").toBeLessThanOrEqual(320);

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.addStyleTag({ content: "* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; } p { margin-bottom: 2em !important; }" });
    expect(await anchoDePagina(page), "se desplaza de lado con más espaciado").toBeLessThanOrEqual(1280);

    await page.reload({ waitUntil: "networkidle" });
    await bajarHastaElFinal(page);
    await page.evaluate(() => scrollTo(0, 0));
    expect(await recorrerConTeclado(page)).toEqual([]);
  });
}
