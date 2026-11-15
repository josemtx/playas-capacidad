// Generación de SQL a partir de datos de confianza (configuración del repositorio y datos del estudio).
// Todo valor pasa por lit(): nunca se concatena texto sin escapar.
import type { ConfigPlaya } from "../src/nucleo/config.ts";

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

// Geometría GeoJSON → PostGIS (WGS84, en el esquema «extensions»). `multi` convierte un polígono en multipolígono.
export const geom = (g: unknown, multi = false) => {
  const s = `extensions.st_setsrid(extensions.st_geomfromgeojson(${lit(JSON.stringify(g))}), 4326)`;
  return multi ? `extensions.st_multi(${s})` : s;
};

export const slug = (t: string) =>
  t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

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
