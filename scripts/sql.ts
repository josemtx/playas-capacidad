// Generación de SQL a partir de datos de confianza (configuración del repositorio y datos del estudio).
// Todo valor pasa por lit(): nunca se concatena texto sin escapar.
import type { Campana } from "../src/nucleo/campana.ts";
import { slug, type ConfigPlaya } from "../src/nucleo/config.ts";
import type { Cuestionario } from "../src/nucleo/cuestionario.ts";

export const lit = (v: unknown): string => {
  if (v === null || v === undefined) return "null";
  if (typeof v === "number") {
    if (!Number.isFinite(v)) throw new RangeError(`Número no válido: ${v}`);
    return String(v);
  }
  if (typeof v === "boolean") return v ? "true" : "false";
  if (typeof v === "string") return `'${v.replace(/'/g, "''")}'`;
  return `${lit(JSON.stringify(v))}::jsonb`;
};

export const insertar = (tabla: string, fila: Record<string, unknown>, geo: Record<string, string> = {}) => {
  const cols = [...Object.keys(fila), ...Object.keys(geo)];
  const vals = [...Object.values(fila).map(lit), ...Object.values(geo)];
  return `insert into ${tabla} (${cols.join(", ")}) values (${vals.join(", ")});`;
};

// Inserta o, si ya existe (por su clave), actualiza: el SQL se puede ejecutar más de una vez.
export const upsert = (tabla: string, fila: Record<string, unknown>, clave: string) => {
  const cols = Object.keys(fila);
  const resto = cols.filter((c) => c !== clave).map((c) => `${c} = excluded.${c}`);
  return `insert into ${tabla} (${cols.join(", ")}) values (${Object.values(fila).map(lit).join(", ")}) on conflict (${clave}) do update set ${resto.join(", ")};`;
};

// Geometría GeoJSON → PostGIS (WGS84, en el esquema «extensions»). `multi` convierte un polígono en multipolígono.
export const geom = (g: unknown, multi = false) => {
  const s = `extensions.st_setsrid(extensions.st_geomfromgeojson(${lit(JSON.stringify(g))}), 4326)`;
  return multi ? `extensions.st_multi(${s})` : s;
};

// Alta de una playa en la base de datos a partir de config/playas/<id>/.
export function sqlPlaya({ playa, capacidad, taxonomia, unidades }: ConfigPlaya) {
  const municipioId = slug(playa.municipio);
  const lineas = [
    `insert into municipio (id, nombre, isla) values (${lit(municipioId)}, ${lit(playa.municipio)}, ${lit(playa.isla)}) on conflict (id) do nothing;`,
    insertar("playa", { id: playa.id, municipio_id: municipioId, nombre: playa.nombre, config: playa }, { centro: `extensions.st_setsrid(extensions.st_point(${lit(playa.centro[0])}, ${lit(playa.centro[1])}), 4326)` }),
    ...unidades.features.map((f) => insertar("unidad", { playa_id: playa.id, codigo: f.properties.codigo, nombre: f.properties.nombre }, { geom: geom(f.geometry, true) })),
    ...capacidad.unidades.flatMap((u) =>
      u.usos.map((x) =>
        insertar("capacidad", { playa_id: playa.id, uso_id: x.id, unidad_codigo: u.codigo, nombre: x.nombre, ccf: x.ccf, ccr: x.ccr, cce: x.cce, capacidad_manejo: x.capacidadManejo, calculo: x.calculo ?? null }),
      ),
    ),
    ...taxonomia.categorias.map((c) => insertar("categoria", { playa_id: playa.id, codigo: c.codigo, nombre: c.nombre, responsable: c.responsable, sensible: !!c.sensible })),
  ];
  return lineas.join("\n") + "\n";
}

// Una campaña en la base de datos, desde config/playas/<id>/campanas/<campaña>.json: su cuestionario
// (con el que responder() comprueba cada respuesta), sus lugares de procedencia y sus canales. Se
// puede volver a ejecutar tras cambiar la configuración (cerrarla, añadir un cartel…). También pone
// al día la configuración de la playa en la base (sus módulos deciden qué preguntas se hacen).
export function sqlCampana({ playa }: ConfigPlaya, c: Campana, cuestionario: Cuestionario, lugares: Record<string, string[]>) {
  return [
    "begin;",
    `update playa set config = ${lit(playa)} where id = ${lit(playa.id)};`,
    upsert("cuestionario_version", { id: cuestionario.id, preguntas: cuestionario.preguntas, publicada: c.inicio }, "id").replace(", publicada = excluded.publicada", ""),
    upsert("campana", { id: c.id, playa_id: playa.id, version_id: cuestionario.id, nombre: c.nombre, inicio: c.inicio, fin: c.fin ?? null, modo: c.modo, activa: c.activa !== false, tope_diario: c.topeDiario ?? 300, lugares }, "id"),
    ...c.canales.map((k) => upsert("canal", { codigo: k.codigo, playa_id: playa.id, tipo: k.tipo, unidad_codigo: k.unidad ?? null, descripcion: k.descripcion ?? null }, "codigo")),
    "commit;",
  ].join("\n") + "\n";
}

// El canal de quien encuesta en una playa: retira el anterior (deja de valer para responder como
// encuestador, pero las respuestas que llegaron por él lo conservan) y crea uno nuevo.
export const sqlEncuestadores = (playa: string, codigo: string) =>
  [
    "begin;",
    `update canal set tipo = 'otro', descripcion = 'Encuestadores (retirado)' where playa_id = ${lit(playa)} and tipo = 'presencial';`,
    insertar("canal", { codigo, playa_id: playa, tipo: "presencial", descripcion: "Encuestadores" }),
    "commit;",
  ].join("\n") + "\n";
