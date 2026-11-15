// Informe mensual (B-18): indicadores del mes, avisos y cambios frente al mes anterior.
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import type { Agregados } from "../src/datos/agregados.ts";
import { comparar, medir, mesAnterior, resumenMes, textoEstable } from "../src/nucleo/informe.ts";
import { leerCuestionario } from "../scripts/playas.ts";

const ag: Agregados = JSON.parse(readFileSync("datos/agregados/confital-estudio-tfm.json", "utf-8"));
const { indicadores } = leerCuestionario(ag.campana.cuestionario);
const ind = (id: string) => indicadores.find((i) => i.id === id)!;

describe("informe mensual", () => {
  test("mes anterior natural, también en enero", () => {
    expect(mesAnterior("2026-03")).toBe("2026-02");
    expect(mesAnterior("2026-01")).toBe("2025-12");
  });
  test("los meses suman las respuestas de la campaña (174)", () => {
    expect(Object.values(ag.meses).reduce((a, m) => a + resumenMes(m).n, 0)).toBe(174);
  });
  test("un mes con menos de 30 respuestas lleva aviso (enero: 26; abril: 22)", () => {
    expect([resumenMes(ag.meses["2026-01"]).aviso, resumenMes(ag.meses["2026-04"]).aviso, resumenMes(ag.meses["2026-03"]).aviso]).toEqual([true, true, false]);
  });
  test("sin datos del mes anterior no hay comparación (marzo frente a febrero)", () => {
    const filas = comparar(indicadores, ag.meses["2026-03"], ag.meses[mesAnterior("2026-03")]);
    expect(filas.length).toBeGreaterThan(0);
    expect(filas.every((f) => f.anterior === null && f.diferencia === null && f.cambio === null)).toBe(true);
  });
  test("una pregunta que no se hizo en un mes no se compara (comodidad en diciembre)", () => {
    expect(medir(ag.meses["2025-12"], ind("comodidad"))).toBeNull();
  });
  test("solo hay «cambio» si el intervalo de la diferencia no incluye el cero", () => {
    for (const mes of Object.keys(ag.meses))
      for (const f of comparar(indicadores, ag.meses[mes], ag.meses[mesAnterior(mes)]))
        if (f.diferencia) expect(f.cambio === "sin cambio").toBe(f.diferencia.inf <= 0 && f.diferencia.sup >= 0);
  });
  test("la huella de los datos no depende del orden de las claves", () => {
    expect(textoEstable({ b: 1, a: [2, { d: 3, c: 4 }] })).toBe(textoEstable({ a: [2, { c: 4, d: 3 }], b: 1 }));
  });
});

describe("comparabilidad entre meses", () => {
  test("avisa si el reparto presencial / en línea cambia más de 20 puntos (abril, todo en línea, frente a marzo)", async () => {
    const { repartoDistinto } = await import("../src/nucleo/informe.ts");
    expect(repartoDistinto(ag.meses["2026-04"], ag.meses["2026-03"])).toEqual({ actual: 0, anterior: 61 / 93 });
    expect(repartoDistinto(ag.meses["2026-01"], ag.meses["2025-12"])).toBeNull(); // los dos, presenciales
  });
});
