// Última barrera antes de publicar (ADR-015): TODO lo exportado en datos/agregados/ cumple las
// reglas de publicación, sea cual sea la base de la que salió. La publicación automática ejecuta
// este test sobre lo recién exportado y no publica si falla.
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { leerCuestionario, leerLugares, leerPlaya } from "../scripts/playas.ts";
import { CRUCES, CRUCES_POR_ZONA, claveCruce, type Agregados, type Recuento } from "../src/datos/agregados.ts";

const exportados = readdirSync("datos/agregados").filter((f) => f.endsWith(".json")).map((f) => [f, JSON.parse(readFileSync(`datos/agregados/${f}`, "utf-8")) as Agregados] as const);

describe.each(exportados)("%s", (_archivo, ag) => {
  const config = leerPlaya(ag.playa), cuestionario = leerCuestionario(ag.campana.cuestionario);
  const zonas = new Set([...config.capacidad.unidades.map((u) => u.codigo), "(sin zona)", "(otras zonas)"]);
  // Todos los recuentos del archivo, con la pregunta a la que responden.
  const recuentos: [donde: string, pregunta: string, r: Recuento][] = [
    ...Object.entries(ag.total).map(([p, r]): [string, string, Recuento] => ["total", p, r]),
    ...Object.entries(ag.meses).flatMap(([m, g]) => Object.entries(g).map(([p, r]): [string, string, Recuento] => [`mes ${m}`, p, r])),
    ...Object.entries(ag.zonas).flatMap(([z, g]) => Object.entries(g).map(([p, r]): [string, string, Recuento] => [`zona ${z}`, p, r])),
    ...Object.entries(ag.cruces).flatMap(([c, g]) => Object.entries(g).map(([fila, r]): [string, string, Recuento] => [`cruce ${c}, ${fila}`, c.split("×")[1].split("@")[0], r])),
  ];

  test("ningún grupo publicado tiene menos de 10 respuestas", () => {
    expect(recuentos.filter(([, , r]) => r.n < 10).map(([d, p]) => `${d}: ${p}`)).toEqual([]);
  });

  test("solo hay preguntas del cuestionario, zonas de la playa, meses y cruces de los que publica la web", () => {
    const conocidas = new Set(cuestionario.preguntas.map((p) => p.id));
    expect(recuentos.filter(([, p]) => !conocidas.has(p)).map(([d, p]) => `${d}: ${p}`)).toEqual([]);
    expect(Object.keys(ag.zonas).filter((z) => !zonas.has(z))).toEqual([]);
    expect(Object.keys(ag.meses).filter((m) => !/^\d{4}-\d{2}$/.test(m))).toEqual([]);
    const cruces = new Set([...CRUCES, ...[...zonas].flatMap((zona) => CRUCES_POR_ZONA.map((c) => ({ ...c, zona })))].map(claveCruce));
    expect(Object.keys(ag.cruces).filter((c) => !cruces.has(c))).toEqual([]);
  });

  test("cada respuesta es un código de su pregunta, un número o un lugar: nada de texto libre", () => {
    const malas: string[] = [];
    // Los lugares, de las listas cerradas (config/lugares/) si el cuestionario las usa; en el estudio, ya revisados a mano.
    const listas = Object.values(leerLugares(config.playa)).flat();
    for (const [donde, id, r] of recuentos) {
      const p = cuestionario.preguntas.find((x) => x.id === id);
      if (!p) continue; // ya lo señala el test anterior
      const vale = (k: string) =>
        p.opciones ? p.opciones.some((o) => o.codigo === k)
        : p.tipo === "numero" ? /^\d+$/.test(k)
        : p.tipo === "zona" ? zonas.has(k)
        : p.tipo === "lugar" ? k === "Otro" || !p.segun || listas.includes(k)
        : false;
      for (const k of Object.keys(r.op)) if (!vale(k)) malas.push(`${donde}: ${id} = «${k}»`);
    }
    expect(malas).toEqual([]);
  });

  test("los lugares de procedencia con menos de 5 personas solo aparecen como «Otro»", () => {
    const lugares = recuentos.filter(([, p]) => cuestionario.preguntas.find((x) => x.id === p)?.tipo === "lugar");
    expect(lugares.flatMap(([d, , r]) => Object.entries(r.op).filter(([l, n]) => l !== "Otro" && n < 5).map(([l]) => `${d}: ${l}`))).toEqual([]);
  });

  test("los recuentos cuadran: ninguna opción supera el total de su grupo", () => {
    expect(recuentos.filter(([, , r]) => Object.values(r.op).some((n) => !Number.isInteger(n) || n < 1 || n > r.n)).map(([d, p]) => `${d}: ${p}`)).toEqual([]);
  });
});
