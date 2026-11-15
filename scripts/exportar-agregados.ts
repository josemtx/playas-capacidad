// Exporta los agregados públicos de cada campaña a datos/agregados/<campaña>.json, y los conteos y
// conflictos públicos de cada playa a datos/playas/<playa>.json, que la web incluye al compilar (ADR-008).
// Consulta la base COMO EL PÚBLICO (rol anon): solo puede leer lo mismo que leería cualquiera en
// internet, así que los archivos no pueden llevar microdatos.
//
// Uso: node scripts/exportar-agregados.ts
// Hoy la base es local (configuración + migración del estudio, que necesita ../web/public/data);
// cuando exista la base en la nube, se leerán las mismas vistas desde allí.
import type { PGlite } from "@electric-sql/pglite";
import { mkdirSync, writeFileSync } from "node:fs";
import { claveCruce, CRUCES, CRUCES_POR_ZONA, type Agregados, type DatosPlaya, type Recuento } from "../src/datos/agregados.ts";
import { como, crearBase } from "./base.ts";
import { sqlEstudio } from "./migracion/estudio-tfm.ts";
import { idsPlayas, leerPlaya } from "./playas.ts";
import { sqlPlaya } from "./sql.ts";

const SALIDA = new URL("../datos/agregados/", import.meta.url);
const SALIDA_PLAYAS = new URL("../datos/playas/", import.meta.url);

const anadir = (destino: Record<string, Recuento>, clave: string, opcion: string, n: number, total: number) => {
  destino[clave] ??= { n: total, op: {} };
  destino[clave].op[opcion] = n;
};

export async function exportar(db: PGlite, campana: string): Promise<Agregados> {
  return como(db, "anon", async () => {
    const c = (await db.query<{ id: string; playa_id: string; nombre: string; inicio: string; fin: string | null; version_id: string }>(
      "select id, playa_id, nombre, inicio::text, fin::text, version_id from campana where id = $1", [campana])).rows[0];
    if (!c) throw new Error(`No existe la campaña ${campana}`);
    const ag: Agregados = { playa: c.playa_id, campana: { id: c.id, nombre: c.nombre, inicio: c.inicio, fin: c.fin, cuestionario: c.version_id }, total: {}, meses: {}, zonas: {}, cruces: {} };

    const filas = await db.query<{ unidad_codigo: string | null; pregunta: string; opcion: string; n_opcion: number; n_total: number }>(
      "select unidad_codigo, pregunta, opcion, n_opcion, n_total from v_indicador where campana_id = $1 and mes is null order by unidad_codigo nulls first, pregunta, opcion", [campana]);
    for (const f of filas.rows)
      anadir(f.unidad_codigo === null ? ag.total : (ag.zonas[f.unidad_codigo] ??= {}), f.pregunta, f.opcion, f.n_opcion, f.n_total);
    // Cada mes, en toda la playa (para el informe mensual).
    const meses = await db.query<{ mes: string; pregunta: string; opcion: string; n_opcion: number; n_total: number }>(
      "select to_char(mes, 'YYYY-MM') as mes, pregunta, opcion, n_opcion, n_total from v_indicador where campana_id = $1 and mes is not null and unidad_codigo is null order by mes, pregunta, opcion", [campana]);
    for (const f of meses.rows) anadir((ag.meses[f.mes] ??= {}), f.pregunta, f.opcion, f.n_opcion, f.n_total);

    const zonas = (await db.query<{ codigo: string }>("select codigo from unidad where playa_id = $1 order by codigo", [c.playa_id])).rows.map((z) => z.codigo);
    for (const cruce of [...CRUCES, ...zonas.flatMap((zona) => CRUCES_POR_ZONA.map((x) => ({ ...x, zona })))]) {
      const r = await db.query<{ opcion_a: string; opcion_b: string; n: number; n_fila: number }>("select * from app.cruce($1, $2, $3, $4)", [campana, cruce.a, cruce.b, cruce.zona ?? null]);
      if (!r.rows.length) continue; // ningún grupo llega a 10 respuestas
      const destino: Record<string, Recuento> = (ag.cruces[claveCruce(cruce)] = {});
      for (const f of r.rows) anadir(destino, f.opcion_a, f.opcion_b, f.n, f.n_fila);
    }
    return ag;
  });
}

export async function exportarPlaya(db: PGlite, playa: string): Promise<DatosPlaya> {
  return como(db, "anon", async () => {
    const conteos = await db.query<DatosPlaya["conteos"][number]>(
      "select periodo, tipo_dia, franja, zona, medida, valor from v_conteos where playa_id = $1 and valor is not null order by periodo, tipo_dia, franja, zona, medida", [playa]);
    const conflictos = await db.query<DatosPlaya["conflictos"][number]>(
      `select k.id::integer as id, k.categoria, k.titulo, k.descripcion, k.unidad_codigo as unidad, k.estado, k.fuente,
              coalesce((select array_agg(c.texto order by c.texto) from v_citas_publicas c where c.conflicto_id = k.id), '{}') as citas,
              st_asgeojson(k.geom, 6)::json as geometria
       from v_conflictos_publicos k where k.playa_id = $1 and k.geom is not null order by k.fuente nulls last, k.id`, [playa]);
    const porZona = await db.query<DatosPlaya["conflictosPorZona"][number]>(
      "select categoria, categoria_nombre as nombre, sensible, unidad_codigo as unidad, conflictos, resueltos from v_conflictos_por_zona where playa_id = $1 order by categoria, unidad_codigo", [playa]);
    return { playa, conteos: conteos.rows, conflictos: conflictos.rows, conflictosPorZona: porZona.rows };
  });
}

if (import.meta.main) {
  const db = await crearBase();
  for (const id of idsPlayas()) await db.exec(sqlPlaya(leerPlaya(id)));
  await db.exec(sqlEstudio());
  mkdirSync(SALIDA, { recursive: true });
  mkdirSync(SALIDA_PLAYAS, { recursive: true });
  for (const id of idsPlayas()) {
    const datos = await exportarPlaya(db, id);
    if (!datos.conteos.length && !datos.conflictos.length && !datos.conflictosPorZona.length) continue;
    writeFileSync(new URL(`${id}.json`, SALIDA_PLAYAS), JSON.stringify(datos, null, 1) + "\n");
    console.log(`datos/playas/${id}.json`);
  }
  for (const { id } of (await db.query<{ id: string }>("select id from campana order by id")).rows) {
    writeFileSync(new URL(`${id}.json`, SALIDA), JSON.stringify(await exportar(db, id), null, 2) + "\n");
    console.log(`datos/agregados/${id}.json`);
  }
  await db.close();
}
