// @vitest-environment happy-dom
// Historia (B-15, fase 2): plantillas seguras, datos públicos de la playa y cifras de la página.
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import type { DatosPlaya } from "../src/datos/agregados.ts";
import { capacidadEfectiva, capacidadFisica, capacidadReal } from "../src/nucleo/capacidad.ts";
import { capacidadZona } from "../src/nucleo/config.ts";
import { html } from "../src/web/comun.ts";
import { leerPlaya } from "../scripts/playas.ts";

const config = leerPlaya("confital");
const datos: DatosPlaya = JSON.parse(readFileSync("datos/playas/confital.json", "utf-8"));

describe("plantillas html``", () => {
  test("escapan todo lo interpolado", () => {
    const malo = '"><img src=x onerror=alert(1)>';
    expect(html`<p title="${malo}">${malo}</p>`.s).toBe("<p title=\"&quot;&gt;&lt;img src=x onerror=alert(1)&gt;\">&quot;&gt;&lt;img src=x onerror=alert(1)&gt;</p>");
    const el = document.createElement("div");
    el.innerHTML = html`<p data-x="${malo}">${malo}</p>`.s;
    expect(el.querySelectorAll("img").length).toBe(0);
  });
  test("no escapan otros fragmentos ni listas de fragmentos", () => {
    expect(html`<ul>${["a", "<b>"].map((x) => html`<li>${x}</li>`)}</ul>`.s).toBe("<ul><li>a</li><li>&lt;b&gt;</li></ul>");
    expect(html`${null}${undefined}${false}${0}`.s).toBe("0");
  });
});

describe("datos públicos de la playa (datos/playas/confital.json)", () => {
  const sensibles = new Set(config.taxonomia.categorias.filter((c) => c.sensible).map((c) => c.codigo));
  test("ningún conflicto de categoría sensible lleva punto ni texto", () => {
    expect(datos.conflictos.filter((k) => sensibles.has(k.categoria))).toEqual([]);
    expect(datos.conflictosPorZona.filter((z) => z.sensible).map((z) => z.categoria).sort()).toEqual(["ANI", "VUL"]);
  });
  test("las citas no llevan sexo, edad ni comillas del original", () => {
    const citas = datos.conflictos.flatMap((k) => k.citas);
    expect(citas.length).toBe(16);
    expect(citas.filter((c) => /\b(hombre|mujer)\b|\d{2}\s*-\s*\d{2}|años|^["“«]/i.test(c))).toEqual([]);
  });
  test("los conteos dan las cifras del estudio (14.334 entradas; reposo: 93 en mayo y 157 en octubre)", () => {
    expect(datos.conteos.filter((c) => c.medida === "entradas").reduce((a, c) => a + c.valor, 0)).toBe(14334);
    const maximo = (periodo: string) => Math.max(...datos.conteos.filter((c) => c.zona === "area_reposo" && c.periodo === periodo && c.tipo_dia === "pico").map((c) => c.valor));
    expect([maximo("Mayo"), maximo("Octubre")]).toEqual([93, 157]);
  });
});

describe("página de la historia del Confital", () => {
  const pagina = readFileSync("config/playas/confital/historia.html", "utf-8"); // el texto de la historia (se edita ahí)
  test("las cifras escritas en la página coinciden con el cálculo (también sin JavaScript)", () => {
    const uso = config.capacidad.unidades.flatMap((u) => u.usos).find((u) => u.id === "D")!;
    const ccf = capacidadFisica(uso.calculo!.superficie, uso.calculo!.espacioPorPersona), ccr = capacidadReal(ccf, uso.calculo!.factores);
    const esperado: Record<string, string> = { superficie: "565", espacio: "2", ccf: String(ccf), ccr: String(ccr), cce: String(capacidadEfectiva(ccr, uso.capacidadManejo)), manejo: "25 %" };
    const escritas = [...pagina.matchAll(/data-embudo="(\w+)">([^<]+)</g)].map(([, k, v]) => [k, v]);
    expect(escritas.length).toBeGreaterThan(6);
    for (const [k, v] of escritas) expect(v, k).toBe(esperado[k]);
    for (const [, v] of pagina.matchAll(/data-capacidad-zona>(\d+)</g)) expect(Number(v)).toBe(capacidadZona(config, "area_reposo"));
  });
  test("no enlaza al formulario antiguo ni promete datos en directo", () => {
    expect(pagina).not.toMatch(/docs\.google\.com|data-solo-en-vivo/);
  });
});
