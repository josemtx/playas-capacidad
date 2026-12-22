// Las figuras del artículo (ADR-025): todas las unidades y todas las respuestas, qué se publica de ellas,
// qué se pide a la base y qué lleva el PDF.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { afterEach, describe, expect, test, vi } from "vitest";
import { figuraEstudio } from "../scripts/figura-estudio.ts";
import { DATOS_PILOTO } from "../scripts/migracion/estudio-tfm.ts";
import { idsCampanas, leerCampana, leerCuestionario, leerPlaya } from "../scripts/playas.ts";
import { filas, LAMINAS, reunir, ultimas, type Articulo, type CampanaFigura } from "../src/paginas/panel/articulo.ts";
import { dibujar } from "../src/paginas/panel/figura.ts";

const leer = <T>(f: string) => JSON.parse(readFileSync(f, "utf-8")) as T;
const playas = readdirSync("datos/articulo").map((f) => f.replace(".json", ""));
const estudio = leer<CampanaFigura[]>("datos/articulo/confital.json"), articulo = leer<Articulo>("config/playas/confital/articulo.json");
const FRANJAS = ["manana", "mediodia", "tarde"], NIVELES: Record<string, string[]> = { saturacion: ["muy_bajo", "bajo", "adecuado", "alto", "muy_alto"], comodidad: ["muy_comodo", "comodo", "adecuado", "incomodo", "muy_incomodo"] };
const resumen = (campanas: CampanaFigura[], pregunta: string) => Object.fromEntries(filas(campanas, articulo.unidades, FRANJAS, [pregunta]).map((f) => [f.unidad?.codigo ?? "sin unidad", f.celdas.map(([c]) => c?.n ?? 0)]));
const nueva: CampanaFigura = { id: "nueva", nombre: "Nueva", inicio: "2026-11-16", fin: null, recuentos: { saturacion: { B: { tarde: { alto: 1 } }, D: { tarde: { bajo: 2 } } }, comodidad: { "": { manana: { comodo: 1 } } } } };

afterEach(() => vi.unstubAllGlobals());

describe("celdas de la figura", () => {
  test("salen las 8 unidades y todas las respuestas del estudio (174 y 115), por pocas que sean", () => {
    expect(resumen(estudio, "saturacion")).toEqual({ A1: [0, 3, 0, 3], A2: [0, 0, 0, 0], B: [0, 0, 0, 0], C: [25, 19, 26, 70], D: [53, 9, 17, 79], E: [2, 1, 0, 3], F: [8, 2, 8, 18], G: [1, 0, 0, 1] });
    expect(resumen(estudio, "comodidad")).toEqual({ A1: [0, 1, 0, 1], A2: [0, 0, 0, 0], B: [0, 0, 0, 0], C: [15, 13, 22, 50], D: [29, 5, 12, 46], E: [2, 1, 0, 3], F: [7, 0, 7, 14], G: [1, 0, 0, 1] });
    expect(["saturacion", "comodidad"].map((p) => Object.values(resumen(estudio, p)).reduce((a, f) => a + f[3], 0))).toEqual([174, 115]);
  });
  test("lo de una campaña nueva se suma, y quien no dijo su zona no se pierde", () => {
    expect(resumen([...estudio, nueva], "saturacion")).toMatchObject({ B: [0, 0, 1, 1], D: [53, 9, 19, 81] });
    expect(resumen([...estudio, nueva], "comodidad")["sin unidad"]).toEqual([1, 0, 0, 1]);
  });
});

describe("lo que se publica para la figura", () => {
  test.each(playas)("%s: solo personas por unidad, franja y nivel de saturación o de comodidad, con las unidades de la playa", (id) => {
    const enMapa = [...new Set(leerPlaya(id).unidades.features.map((f) => f.properties.codigo))].sort();
    expect(leer<Articulo>(`config/playas/${id}/articulo.json`).unidades.map((u) => u.codigo).sort()).toEqual(enMapa);
    for (const c of leer<CampanaFigura[]>(`datos/articulo/${id}.json`)) {
      expect(Object.keys(c).sort()).toEqual(["fin", "id", "inicio", "nombre", "recuentos"]);
      expect(Object.keys(c.recuentos).filter((p) => !NIVELES[p])).toEqual([]);
      for (const [pregunta, unidades] of Object.entries(c.recuentos)) {
        expect(Object.keys(unidades).filter((u) => u && !enMapa.includes(u))).toEqual([]);
        const porUnidad = Object.values(unidades), repartos = porUnidad.flatMap((r) => Object.values(r));
        expect(porUnidad.flatMap((r) => Object.keys(r)).filter((f) => !FRANJAS.includes(f))).toEqual([]);
        expect(repartos.flatMap((r) => Object.keys(r)).filter((s) => !NIVELES[pregunta].includes(s))).toEqual([]);
        expect(repartos.flatMap((r) => Object.values(r)).every((n) => Number.isInteger(n) && n > 0)).toBe(true);
      }
    }
    // Todas las campañas de la playa se pueden sumar: mismas franjas y mismos niveles
    for (const v of ["estudio-tfm-2025", ...idsCampanas(id).map((c) => leerCampana(id, c).cuestionario)]) {
      const codigos = (p: string) => leerCuestionario(v).preguntas.find((x) => x.id === p)!.opciones!.map((o) => o.codigo);
      expect([codigos("contexto.franja"), codigos("saturacion"), codigos("comodidad")], v).toEqual([FRANJAS, NIVELES.saturacion, NIVELES.comodidad]);
    }
  });
  test.skipIf(!existsSync(`${DATOS_PILOTO}/encuestas.json`))("las del estudio son las de la hoja de respuestas (si falla: node scripts/figura-estudio.ts)", () => {
    expect(figuraEstudio()).toEqual(estudio);
  });
});

describe("últimas respuestas", () => {
  test("se piden a figura_articulo, con la clave pública, y se agrupan por campaña", async () => {
    const pedir = vi.fn(async (_url: string, _init: RequestInit) => {
      const c = { id: "nueva", nombre: "Nueva", inicio: "2026-11-16", fin: null };
      return new Response(JSON.stringify([{ ...c, pregunta: "comodidad", unidad: "", franja: "manana", opcion: "comodo", n: 1 }, { ...c, pregunta: "saturacion", unidad: "B", franja: "tarde", opcion: "alto", n: 1 }, { ...c, pregunta: "saturacion", unidad: "D", franja: "tarde", opcion: "bajo", n: 2 }]));
    });
    vi.stubGlobal("fetch", pedir);
    expect(await ultimas({ url: "https://pruebas.supabase.co", clave: "publica" }, "confital")).toEqual([nueva]);
    expect(pedir.mock.calls.map(([u, i]) => [u, i.body, (i.headers as Record<string, string>).apikey])).toEqual([["https://pruebas.supabase.co/rest/v1/rpc/figura_articulo", '{"playa":"confital"}', "publica"]]);
  });
  test("el estudio, ya cerrado, no se cuenta dos veces si también está en la base", () => {
    expect(reunir(estudio, [nueva, { ...estudio[0], recuentos: {} }])).toEqual([...estudio, nueva]);
  });
});

test.each(LAMINAS)("$boton: una página A4 apaisada, y un nombre de campaña con caracteres raros no la rompe", async ({ preguntas }) => {
  const { PDFDocument } = await import("pdf-lib");
  const pdf = await PDFDocument.load(await dibujar(articulo, leerPlaya("confital"), leerCuestionario("estudio-tfm-2025"), [...estudio, { ...nueva, nombre: "Otoño 🏖 2026" }], "2026-12-22", preguntas), { updateMetadata: false });
  expect(pdf.getPages().map((p) => [Math.round(p.getWidth()), Math.round(p.getHeight())])).toEqual([[842, 595]]);
  expect(pdf.getTitle()).toBe(`${preguntas.length > 1 ? "Saturación y comodidad percibidas" : "Saturación percibida"} por unidad ambiental y franja del día. El Confital, a 22 de diciembre de 2026`);
});
