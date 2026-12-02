// Cifras de referencia del estudio del Confital (TFG, TFM y auditoría). Si alguna cambia, algo se ha roto.
import { describe, expect, test } from "vitest";
import { capacidadEfectiva, capacidadFisica, capacidadReal, capacidadRealPasoAPaso, simularServicios } from "../src/nucleo/capacidad.ts";
import { conAviso, diferencia, formatoIntervalo, hayCambio, margenMaximo, publicable, wilson } from "../src/nucleo/estadistica.ts";
import { lonLatDe, xyDe } from "../src/nucleo/reporte.ts";

const PASARELA = [
  { nombre: "Precipitación", conserva: 0.81 },
  { nombre: "Viento fuerte", conserva: 0.61 },
  { nombre: "Recolonización vegetal", conserva: 0.71 },
  { nombre: "Estrés térmico", conserva: 0.95 },
];

describe("capacidad de carga de la pasarela", () => {
  test("física: 565 m / 2 m por persona = 283", () => expect(capacidadFisica(565, 2)).toBe(283));
  test("real: 283 → 229 → 140 → 99 → 94, como en la web", () => expect(capacidadRealPasoAPaso(283, PASARELA)).toEqual([229, 140, 99, 94]));
  test("real: el orden de los factores no cambia el resultado (orden del vídeo)", () => {
    const ordenVideo = [PASARELA[1], PASARELA[3], PASARELA[0], PASARELA[2]];
    expect(capacidadRealPasoAPaso(283, ordenVideo)).toEqual([173, 164, 133, 94]);
    expect(capacidadReal(283, ordenVideo)).toBe(94);
  });
  test("efectiva: 94 × 25 % = 24 (23,5 se redondea hacia arriba)", () => expect(capacidadEfectiva(94, 0.25)).toBe(24));
  test("simulación: con el 100 % de los servicios, 94", () => expect(simularServicios(94, 1)).toBe(94));
  test("rechaza valores imposibles", () => {
    expect(() => capacidadFisica(100, 0)).toThrow();
    expect(() => capacidadEfectiva(94, 1.5)).toThrow();
    expect(() => capacidadReal(283, [{ nombre: "x", conserva: 0 }])).toThrow();
  });
});

describe("intervalos de confianza (Wilson, 95 %)", () => {
  const pct = (x: number) => Math.round(1000 * x) / 10;
  test.each([
    ["lleno no significa incómodo", 52, 54, 87.5, 99.0],
    ["servicios insuficientes", 90, 120, 66.6, 81.9],
    ["espacio amplio o muy amplio", 129, 174, 67.2, 80.1],
    ["no dejaría de venir", 109, 174, 55.3, 69.5],
    ["del mismo municipio", 101, 174, 50.6, 65.1],
  ])("%s: %i/%i → [%f %, %f %]", (_, k, n, inf, sup) => {
    const i = wilson(k, n);
    expect(pct(i.inf)).toBeCloseTo(inf, 1);
    expect(pct(i.sup)).toBeCloseTo(sup, 1);
  });
  test("formato para textos", () => expect(formatoIntervalo(wilson(52, 54))).toBe("96 % (87–99 %)"));
  test("margen máximo con n = 174: ±7,4 puntos", () => expect(pct(margenMaximo(174))).toBeCloseTo(7.4, 1));
  test("umbrales de publicación: n < 10 no, 10–29 con aviso, ≥ 30 sin aviso", () => {
    expect([publicable(9), publicable(10)]).toEqual([false, true]);
    expect([conAviso(10), conAviso(29), conAviso(30)]).toEqual([true, true, false]);
  });
  test("diferencia entre dos mediciones: solo hay cambio si el intervalo no incluye 0", () => {
    expect(hayCambio(diferencia({ exitos: 30, n: 60 }, { exitos: 28, n: 60 }))).toBe(false);
    expect(hayCambio(diferencia({ exitos: 80, n: 100 }, { exitos: 40, n: 100 }))).toBe(true);
  });
  test("rechaza proporciones imposibles", () => expect(() => wilson(5, 4)).toThrow());
});

describe("plano de zonas", () => {
  test("un punto del plano y sus coordenadas van y vuelven", () => {
    const proyeccion = "0.88 -13.6 -28.14 50000 10";
    const [x, y] = xyDe(proyeccion, -15.4289, 28.1305);
    expect(lonLatDe(proyeccion, x, y)).toEqual([-15.4289, 28.1305]);
  });
});
