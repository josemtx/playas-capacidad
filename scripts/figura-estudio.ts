// Recuentos completos del estudio para las figuras del artículo (ADR-025): cuántas personas eligieron cada
// nivel de saturación y de comodidad en cada unidad y franja, sin el mínimo de 10 del resto de la web.
// Nada más sale de los datos del piloto, que están fuera del repositorio. Escribe datos/articulo/confital.json.
//
// Uso: node scripts/figura-estudio.ts
import { readFileSync, writeFileSync } from "node:fs";
import { codigoDe, pregunta } from "../src/nucleo/cuestionario.ts";
import type { CampanaFigura } from "../src/paginas/panel/articulo.ts";
import { CAMPANA, DATOS_PILOTO, UNIDAD, VERSION } from "./migracion/estudio-tfm.ts";
import { leerCuestionario } from "./playas.ts";

// En el artículo, la unidad E se llama como en la encuesta («Depósitos sedimentarios costeros»): sus
// respuestas van a ella. En el resto de la web siguen sin zona, a la espera de Adrián.
const UNIDADES: Record<string, string | null> = { ...UNIDAD, "Depósitos sedimentarios costeros": "E" };

export function figuraEstudio(): CampanaFigura[] {
  const encuestas = JSON.parse(readFileSync(`${DATOS_PILOTO}/encuestas.json`, "utf-8")) as Record<string, string | null>[];
  const cuestionario = leerCuestionario(VERSION), franja = pregunta(cuestionario, "contexto.franja")!;
  const dias = encuestas.map((r) => r.Dia_mes!).sort(), recuentos: CampanaFigura["recuentos"] = {};
  // En el orden de las unidades y del cuestionario, no en el de la hoja de respuestas.
  const unidades = [...new Set(Object.values(UNIDADES).map((u) => u ?? ""))].sort();
  for (const id of ["saturacion", "comodidad"]) {
    const p = pregunta(cuestionario, id)!, cuantas = new Map<string, number>();
    for (const r of encuestas) {
      const valor = r[p.columna!];
      if (!valor) continue; // la comodidad no se preguntó los primeros días
      const clave = [UNIDADES[r.Unidad_concreta!] ?? "", codigoDe(franja, r[franja.columna!]!), codigoDe(p, valor)].join("|");
      cuantas.set(clave, (cuantas.get(clave) ?? 0) + 1);
    }
    for (const u of unidades) for (const f of franja.opciones!) for (const o of p.opciones!) {
      const n = cuantas.get([u, f.codigo, o.codigo].join("|"));
      if (n) (((recuentos[id] ??= {})[u] ??= {})[f.codigo] ??= {})[o.codigo] = n;
    }
  }
  return [{ id: CAMPANA, nombre: "Encuesta del estudio", inicio: dias[0], fin: dias.at(-1)!, recuentos }];
}

if (import.meta.main) writeFileSync("datos/articulo/confital.json", `${JSON.stringify(figuraEstudio(), null, 2)}\n`);
