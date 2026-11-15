// La configuración de cada playa es válida, y el validador detecta los errores típicos.
import { describe, expect, test } from "vitest";
import { capacidadZona, validarPlaya } from "../src/nucleo/config.ts";
import { idsPlayas, leerPlaya } from "../scripts/playas.ts";

describe("configuración de las playas", () => {
  test.each(idsPlayas())("%s: sin errores", (id) => expect(validarPlaya(leerPlaya(id)).errores).toEqual([]));

  test("Confital: área de reposo = plataforma (11) + depósitos hialoclastíticos (72) = 83", () =>
    expect(capacidadZona(leerPlaya("confital"), "area_reposo")).toBe(83));

  test("Confital: la única CCE que no cuadra con CCR × capacidad de manejo es E/Solárium (pendiente de validar con Adrián)", () => {
    const avisos = validarPlaya(leerPlaya("confital")).avisos.filter((a) => a.includes("CCE publicada"));
    expect(avisos).toHaveLength(1);
    expect(avisos[0]).toContain("E/Solárium");
  });

  test("Confital: las categorías sensibles con fotos se avisan", () => {
    const avisos = validarPlaya(leerPlaya("confital")).avisos.filter((a) => a.includes("sensible"));
    expect(avisos.map((a) => a.split(" ")[1])).toEqual(["p5", "z3"]);
  });

  test("detecta errores típicos", () => {
    const c = structuredClone(leerPlaya("ejemplo"));
    c.playa.id = "Mi Playa";
    c.capacidad.unidades[0].usos[0].ccr = 9999; // CCR > CCF y no cuadra con su cálculo
    c.capacidad.unidades[1].color = "rojo";
    c.unidades.features.pop(); // unidad sin geometría
    const { errores } = validarPlaya(c);
    expect(errores.some((e) => e.startsWith("playa.id"))).toBe(true);
    expect(errores.some((e) => e.includes("CCF ≥ CCR"))).toBe(true);
    expect(errores.some((e) => e.includes("no coincide con el cálculo"))).toBe(true);
    expect(errores.some((e) => e.includes("color"))).toBe(true);
    expect(errores.some((e) => e.includes("no en unidades.geojson"))).toBe(true);
  });
});
