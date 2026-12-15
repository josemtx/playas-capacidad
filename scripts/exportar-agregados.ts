// Exporta los agregados públicos de cada campaña a datos/agregados/<campaña>.json, y los conteos y
// conflictos públicos de cada playa a datos/playas/<playa>.json, que la web incluye al compilar (ADR-008).
// Lee COMO EL PÚBLICO: de la base local con el rol anon, o de la API de Supabase con la clave pública
// (ADR-011). Solo puede leer lo mismo que leería cualquiera en internet, así que los archivos no
// pueden llevar microdatos.
//
// Uso:
//   npm run datos:exportar   base local: configuración + migración del estudio (necesita ../fuentes/datos_estudio)
//   npm run datos:nube       base en la nube: SUPABASE_URL y SUPABASE_CLAVE_PUBLICA en .env (docs/nube.md).
//                            Solo escribe lo que hay en la nube: no toca los archivos de las campañas que no están allí.
import type { PGlite } from "@electric-sql/pglite";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { claveCruce, CRUCES, CRUCES_POR_ZONA, type Agregados, type ConflictoPublico, type Conteo, type DatosPlaya, type Recuento } from "../src/datos/agregados.ts";
import { como, crearBase } from "./base.ts";
import { sqlEstudio } from "./migracion/estudio-tfm.ts";
import { idsPlayas, leerPlaya } from "./playas.ts";
import { sqlPlaya } from "./sql.ts";

const SALIDA = new URL("../datos/agregados/", import.meta.url);
const SALIDA_PLAYAS = new URL("../datos/playas/", import.meta.url);

type FilaCruce = { opcion_a: string; opcion_b: string; n: number; n_fila: number };
// Lo único que el exportador hace con la base: pedirle que ponga al día la copia publicada (por
// tandas de 10: ADR-018) y leer filas de una tabla o vista pública (filtros de igualdad; null =
// «está vacío»). Tablas, columnas y orden son constantes del código.
export type Lector = {
  publicar(): Promise<void>;
  filas<T>(vista: string, columnas: string, filtros: Record<string, string | null>, orden: string): Promise<T[]>;
};

// Como la API: fechas como texto («2026-11-15») y enteros grandes como números.
const COMO_LA_API = { parsers: { 1082: (x: string) => x, 20: Number } };

export const lectorLocal = (db: PGlite): Lector => ({
  filas: (vista, columnas, filtros, orden) =>
    como(db, "anon", async () => {
      const valores: string[] = [];
      const donde = Object.entries(filtros).map(([k, v]) => (v === null ? `${k} is null` : `${k} = $${valores.push(v)}`));
      const sql = `select ${columnas} from ${vista}${donde.length ? ` where ${donde.join(" and ")}` : ""}${orden ? ` order by ${orden}` : ""}`;
      return (await db.query<never>(sql, valores, COMO_LA_API)).rows;
    }),
  publicar: () => como(db, "anon", async () => void (await db.query("select publicar()"))),
});

// La API de Supabase con la clave pública (sb_publishable_…), que equivale al rol anon.
export function lectorNube(url: string, clave: string): Lector {
  const pedir = async (ruta: string, init?: RequestInit) => {
    const r = await fetch(`${url.replace(/\/$/, "")}/rest/v1/${ruta}`, { ...init, headers: { apikey: clave, "content-type": "application/json" } });
    const texto = await r.text();
    if (!r.ok) throw new Error(`La API respondió ${r.status} a ${ruta.split("?")[0]}: ${texto}`);
    return texto ? JSON.parse(texto) : null; // publicar() no devuelve nada
  };
  return {
    async filas(vista, columnas, filtros, orden) {
      const q = new URLSearchParams({ select: columnas.replace(/\s/g, "") });
      if (orden) q.set("order", orden.replace(/\s/g, ""));
      for (const [k, v] of Object.entries(filtros)) q.set(k, v === null ? "is.null" : `eq.${v}`);
      // La API devuelve un máximo de filas por petición (1000, ajustable): se piden por tramos hasta que no llega ninguna.
      const todas = [];
      for (;;) {
        q.set("offset", String(todas.length));
        const tramo = await pedir(`${vista}?${q}`);
        if (!tramo.length) return todas;
        todas.push(...tramo);
      }
    },
    publicar: async () => void (await pedir("rpc/publicar", { method: "POST", body: "{}" })),
  };
}

// Antes de exportar: el público no puede leer respuestas, reportes, conflictos sin publicar ni roles.
// En la nube, esto comprueba los permisos reales del proyecto.
export async function comprobarCierre(base: Lector) {
  // Tampoco las cifras en directo: solo la copia publicada por tandas (ADR-018).
  for (const tabla of ["respuesta", "reporte", "conflicto", "usuario_rol", "v_indicador"]) {
    const error = await base.filas(tabla, "*", {}, "").then(() => "", (e: Error) => e.message);
    if (!error.includes("permission denied")) throw new Error(`El público puede leer la tabla ${tabla} (${error || "sin error"}): revisa los permisos antes de exportar nada.`);
  }
}

const anadir = (destino: Record<string, Recuento>, clave: string, opcion: string, n: number, total: number) => {
  destino[clave] ??= { n: total, op: {} };
  destino[clave].op[opcion] = n;
};

type Indicador = { mes: string | null; unidad_codigo: string | null; pregunta: string; opcion: string; n_opcion: number; n_total: number };
const INDICADOR = "mes, unidad_codigo, pregunta, opcion, n_opcion, n_total";

export async function exportar(base: Lector, campana: string): Promise<Agregados> {
  const [c] = await base.filas<{ id: string; playa_id: string; nombre: string; inicio: string; fin: string | null; version_id: string }>(
    "campana", "id, playa_id, nombre, inicio, fin, version_id", { id: campana }, "id");
  if (!c) throw new Error(`No existe la campaña ${campana}`);
  const ag: Agregados = { playa: c.playa_id, campana: { id: c.id, nombre: c.nombre, inicio: c.inicio, fin: c.fin, cuestionario: c.version_id }, total: {}, meses: {}, zonas: {}, cruces: {} };

  for (const f of await base.filas<Indicador>("publicado_indicador", INDICADOR, { campana_id: campana, mes: null }, "unidad_codigo, pregunta, opcion"))
    anadir(f.unidad_codigo === null ? ag.total : (ag.zonas[f.unidad_codigo] ??= {}), f.pregunta, f.opcion, f.n_opcion, f.n_total);
  // Cada mes, en toda la playa (para el informe mensual).
  for (const f of await base.filas<Indicador>("publicado_indicador", INDICADOR, { campana_id: campana, unidad_codigo: null }, "mes, pregunta, opcion"))
    if (f.mes) anadir((ag.meses[f.mes.slice(0, 7)] ??= {}), f.pregunta, f.opcion, f.n_opcion, f.n_total);

  const zonas = (await base.filas<{ codigo: string }>("unidad", "codigo", { playa_id: c.playa_id }, "codigo")).map((z) => z.codigo);
  for (const cruce of [...CRUCES, ...zonas.flatMap((zona) => CRUCES_POR_ZONA.map((x) => ({ ...x, zona })))]) {
    const filas = await base.filas<FilaCruce>("publicado_cruce", "opcion_a, opcion_b, n, n_fila", { campana_id: campana, pregunta_a: cruce.a, pregunta_b: cruce.b, zona: cruce.zona ?? null }, "opcion_a, opcion_b");
    if (!filas.length) continue; // ningún grupo llega a 10 respuestas
    const destino: Record<string, Recuento> = (ag.cruces[claveCruce(cruce)] = {});
    for (const f of filas) anadir(destino, f.opcion_a, f.opcion_b, f.n, f.n_fila);
  }
  return ag;
}

export async function exportarPlaya(base: Lector, playa: string): Promise<DatosPlaya> {
  const conteos = (await base.filas<Omit<Conteo, "valor"> & { valor: number | null }>(
    "v_conteos", "periodo, tipo_dia, franja, zona, medida, valor", { playa_id: playa }, "periodo, tipo_dia, franja, zona, medida"))
    .filter((f): f is Conteo => f.valor !== null);
  type Conflicto = Omit<ConflictoPublico, "unidad" | "citas" | "geometria"> & { unidad_codigo: string | null; geometria: ConflictoPublico["geometria"] | null };
  const visibles = await base.filas<Conflicto>(
    "v_conflictos_publicos", "id, categoria, titulo, descripcion, unidad_codigo, estado, fuente, reportes, abierto, resuelto, aproximado, geometria", { playa_id: playa }, "fuente, id");
  const citas = await base.filas<{ conflicto_id: number; texto: string }>("v_citas_publicas", "conflicto_id, texto", {}, "conflicto_id, texto");
  const conflictos = visibles.flatMap(({ id, categoria, titulo, descripcion, unidad_codigo, estado, fuente, reportes, abierto, resuelto, aproximado, geometria }) =>
    geometria ? [{ id, categoria, titulo, descripcion, unidad: unidad_codigo, estado, fuente, reportes, abierto, resuelto, aproximado, citas: citas.filter((x) => x.conflicto_id === id).map((x) => x.texto), geometria }] : []);
  const porZona = await base.filas<{ categoria: string; categoria_nombre: string; sensible: boolean; unidad_codigo: string; conflictos: number; resueltos: number }>(
    "v_conflictos_por_zona", "categoria, categoria_nombre, sensible, unidad_codigo, conflictos, resueltos", { playa_id: playa }, "categoria, unidad_codigo");
  return {
    playa,
    conteos,
    conflictos,
    conflictosPorZona: porZona.map(({ categoria, categoria_nombre, sensible, unidad_codigo, conflictos, resueltos }) => ({ categoria, nombre: categoria_nombre, sensible, unidad: unidad_codigo, conflictos, resueltos })),
  };
}

// El día en que cambió por última vez alguna cifra publicada de una campaña en curso: si las cifras son
// las mismas que las de la exportación anterior, se queda la fecha de entonces. Las campañas cerradas no
// la llevan: basta su periodo.
export function fechar(ag: Agregados, antes: Agregados | undefined, hoy: string): Agregados {
  const { actualizado: _, ...campana } = ag.campana;
  if (campana.fin && campana.fin < hoy) return { ...ag, campana };
  const cifras = (a: Agregados) => JSON.stringify([a.total, a.meses, a.zonas, a.cruces]);
  return { ...ag, campana: { ...campana, actualizado: antes && cifras(antes) === cifras(ag) ? (antes.campana.actualizado ?? hoy) : hoy } };
}
export const hoy = () => new Date().toLocaleDateString("sv-SE"); // AAAA-MM-DD, en la hora de este ordenador

if (import.meta.main) {
  let base: Lector, db: PGlite | undefined;
  if (process.argv.includes("--nube")) {
    const { SUPABASE_URL: url, SUPABASE_CLAVE_PUBLICA: clave } = process.env;
    if (!url || !clave) {
      console.error("Faltan SUPABASE_URL y SUPABASE_CLAVE_PUBLICA en plataforma/.env (docs/nube.md).");
      process.exit(1);
    }
    base = lectorNube(url, clave);
    console.log(`Leyendo de la nube: ${url}`);
  } else {
    db = await crearBase();
    for (const id of idsPlayas()) await db.exec(sqlPlaya(leerPlaya(id)));
    await db.exec(sqlEstudio());
    base = lectorLocal(db);
  }
  await comprobarCierre(base);
  await base.publicar(); // las cifras que han acumulado 10 respuestas nuevas pasan a la copia publicada
  mkdirSync(SALIDA, { recursive: true });
  mkdirSync(SALIDA_PLAYAS, { recursive: true });
  const playas = await base.filas<{ id: string }>("playa", "id", {}, "id");
  console.log(`Permisos correctos. Playas: ${playas.map((p) => p.id).join(", ") || "ninguna"}.`);
  for (const { id } of playas) {
    const datos = await exportarPlaya(base, id);
    if (!datos.conteos.length && !datos.conflictos.length && !datos.conflictosPorZona.length) continue;
    writeFileSync(new URL(`${id}.json`, SALIDA_PLAYAS), JSON.stringify(datos, null, 1) + "\n");
    console.log(`datos/playas/${id}.json`);
  }
  const campanas = await base.filas<{ id: string }>("campana", "id", {}, "id");
  for (const { id } of campanas) {
    const archivo = new URL(`${id}.json`, SALIDA);
    const antes = existsSync(archivo) ? (JSON.parse(readFileSync(archivo, "utf-8")) as Agregados) : undefined;
    writeFileSync(archivo, JSON.stringify(fechar(await exportar(base, id), antes, hoy()), null, 2) + "\n");
    console.log(`datos/agregados/${id}.json`);
  }
  if (!campanas.length) console.log("Todavía no hay campañas.");
  await db?.close();
}
