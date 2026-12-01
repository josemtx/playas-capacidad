// Cómo se cuenta cada conflicto en el mapa público (ADR-022): color, estado, avisos y fechas.
import { expect, test } from "vitest";
import type { ConflictoPublico } from "../src/datos/agregados.ts";
import { colorDe, estadoDe, GRIS } from "../src/nucleo/conflictos.ts";
import type { Taxonomia } from "../src/nucleo/config.ts";

const t: Taxonomia = {
  categorias: [{ codigo: "LIM", nombre: "Basura", responsable: "Limpieza", color: "#7a3b16" }, { codigo: "OTR", nombre: "Otro", responsable: "Moderación" }],
  conflictosEstudio: [{ id: "p1", categoria: "LIM", corto: "Escombros", color: "#111827", fotos: 0 }],
};
const k = (x: Partial<ConflictoPublico>): ConflictoPublico => ({
  id: 1, categoria: "LIM", titulo: "Bolsas", descripcion: null, unidad: "A", estado: "validado", fuente: "reporte",
  reportes: 1, abierto: "2026-12-01", resuelto: null, aproximado: false, citas: [], geometria: { type: "Point", coordinates: [0, 0] }, ...x,
});

test("color: el del conflicto del estudio, si no el de su categoría, si no azul; resuelto, gris", () => {
  expect(colorDe(k({}), t)).toBe("#7a3b16");
  expect(colorDe(k({ fuente: "estudio:p1" }), t)).toBe("#111827");
  expect(colorDe(k({ categoria: "OTR" }), t)).toBe("#0038ff");
  expect(colorDe(k({ estado: "resuelto", resuelto: "2026-12-05" }), t)).toBe(GRIS);
});

test("estado, avisos y fechas", () => {
  expect(estadoDe(k({ estado: "asignado", reportes: 3 }), t)).toEqual(["Asignado · 3 avisos", "Abierto el 1 de diciembre de 2026"]);
  expect(estadoDe(k({ estado: "resuelto", resuelto: "2026-12-05" }), t)).toEqual(["Resuelto · 1 aviso", "Abierto el 1 de diciembre de 2026 · resuelto el 5 de diciembre de 2026 (en 4 días)"]);
  expect(estadoDe(k({ estado: "resuelto", resuelto: "2026-12-01" }), t)[1]).toMatch(/\(el mismo día\)$/);
  expect(estadoDe(k({ fuente: "estudio:p1", abierto: "2026-04-21", reportes: 4 }), t)).toEqual(["Detectado en el estudio", "Trabajo de campo de abril de 2026"]);
  expect(estadoDe(k({ fuente: "estudio:p1", estado: "en_actuacion" }), t)[0]).toBe("Detectado en el estudio · En actuación");
});
