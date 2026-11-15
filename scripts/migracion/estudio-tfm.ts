// Migración del estudio del Confital (TFM y conteos del TFG) a la base de datos, como campaña de
// línea de base (B-14). Lee los datos ya limpios de la web del piloto (web/public/data), que están FUERA
// de este repositorio, y genera SQL. El resultado contiene microdatos: se escribe en datos_privados/
// (ignorado por git) y nunca se versiona.
//
// Uso: node scripts/migracion/estudio-tfm.ts [carpeta de datos del piloto] > datos_privados/estudio-tfm.sql
//      (por defecto, ../web/public/data)
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { leerPlaya } from "../playas.ts";
import { geom, insertar, lit } from "../sql.ts";

export const DATOS_PILOTO = "../web/public/data";
export const CAMPANA = "confital-estudio-tfm";

type Fila = Record<string, string | number | null>;

// Columna del estudio → pregunta troncal (id estable para comparar con las campañas nuevas).
export const PREGUNTAS: Record<string, string> = {
  Superficie_disponible: "espacio",
  Numero_usuarios_percibido: "saturacion",
  Grado_comodidad: "comodidad",
  Condicionante_mayor_afluencia: "tolerancia.dejaria",
  Que_harias_mas_usuarios: "tolerancia.haria",
  Capacidad_acoger_mas_gente: "tolerancia.acoger",
  Situacion_playa: "situacion",
  Servicios_suficientes: "servicios.suficientes",
  Socorrismo: "servicio.socorrismo",
  Limpieza: "servicio.limpieza",
  Accesibilidad: "servicio.accesibilidad",
  Iluminacion: "servicio.iluminacion",
  Seguridad: "servicio.seguridad",
  Senalizacion: "servicio.senalizacion",
  Franja_edad: "perfil.edad",
  Sexo: "perfil.sexo",
  Estudios: "perfil.estudios",
  Procedencia: "perfil.procedencia",
  Lugar_concreto: "perfil.lugar",
  Frecuencia_visita: "uso.frecuencia",
  Tiempo_estancia: "uso.estancia",
  Actividad_desarrollar: "uso.actividad",
  Medio_llegada: "uso.medio",
  Tipo_compania: "uso.compania",
  Conocimiento_existencia: "motivo.conocimiento",
  Valoras_visita: "motivo.valora",
  Cierre_bano: "condicionante.cierre_bano",
  Cierre_coches: "condicionante.cierre_trafico",
  Tipo_dia: "contexto.tipo_dia",
  Usuarios_totales: "contexto.personas_contadas",
  Numero_usuarios_estimado: "contexto.personas_estimadas",
};

// Zona que eligió quien respondía → unidad de la zonificación nueva.
// [Pendiente de Adrián] «Zona de surf» no distingue A1 y A2 (se asigna A1); «Depósitos sedimentarios
// costeros» no tiene unidad en la zonificación nueva (queda sin zona).
const UNIDAD: Record<string, string | null> = {
  "Pasarela de madera": "D",
  "Área de reposo": "C",
  "Pista de tierra": "F",
  "Zona de surf": "A1",
  "Talud coluvial": "G",
  "Depósitos sedimentarios costeros": null,
};
const FRANJA: Record<string, string> = { Mañana: "manana", Mediodía: "mediodia", Tarde: "tarde" };
const MODO: Record<string, string> = { Presencial: "presencial", Online: "en_linea" };

const leer = <T>(dir: string, archivo: string): T => JSON.parse(readFileSync(join(dir, archivo), "utf-8"));

// «"Texto" (mujer, 31-45)» → «Texto»: las citas se migran sin sexo ni edad (protocolo de anonimización §2).
export const sinAtribucion = (cita: string) => {
  const t = cita.trim().replace(/\s*\((?:hombre|mujer|otro)[^)]*\)\s*$/i, "").replace(/^[«"“]+|[»"”]+$/g, "").trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
};

export function sqlEstudio(dir = DATOS_PILOTO) {
  if (!existsSync(join(dir, "encuestas.json"))) throw new Error(`No están los datos del piloto en ${dir}`);
  const encuestas = leer<Fila[]>(dir, "encuestas.json");
  const conteos = leer<{ periodo: string; tipo_dia: string; franjas: Record<string, string | number | null>[] }[]>(dir, "conteos.json");
  const taxonomia = leerPlaya("confital").taxonomia;
  const dias = encuestas.map((r) => String(r.Dia_mes)).sort();
  const sql: string[] = ["begin;"];

  sql.push(
    insertar("cuestionario_version", {
      id: "estudio-tfm-2025",
      preguntas: Object.entries(PREGUNTAS).map(([columna, id]) => ({ id, columna_estudio: columna })),
      publicada: dias[0],
    }),
    insertar("campana", { id: CAMPANA, playa_id: "confital", version_id: "estudio-tfm-2025", nombre: "Estudio TFM (línea de base)", inicio: dias[0], fin: dias[dias.length - 1], modo: "mixto", activa: false }),
  );

  for (const r of encuestas) {
    const respuestas = Object.fromEntries(Object.entries(PREGUNTAS).flatMap(([col, id]) => (r[col] === null || r[col] === undefined || r[col] === "" ? [] : [[id, r[col]]])));
    const unidad = UNIDAD[String(r.Unidad_concreta)];
    if (unidad === undefined) throw new Error(`Zona sin equivalencia: ${r.Unidad_concreta}`);
    sql.push(insertar("respuesta", { campana_id: CAMPANA, unidad_codigo: unidad, dia: r.Dia_mes, franja: FRANJA[String(r.Franja_horaria)], modo: MODO[String(r.Modalidad)], respuestas }));
  }

  // Conteos en formato largo: entradas y salidas por el acceso; presentes en el área de reposo y en el surf.
  const MEDIDAS: [string, string, string][] = [
    ["entradas", "acceso", "entradas"],
    ["salidas", "acceso", "salidas"],
    ["reposo", "area_reposo", "presentes"],
    ["surf", "surf", "presentes"],
  ];
  for (const d of conteos)
    for (const f of d.franjas)
      for (const [campo, zona, medida] of MEDIDAS)
        if (f[campo] !== null && f[campo] !== undefined)
          sql.push(insertar("conteo", { playa_id: "confital", periodo: d.periodo, tipo_dia: d.tipo_dia.toLowerCase(), franja: f.franja, zona, medida, valor: f[campo], fuente: "manual (estudio)" }));

  // Conflictos del mapa del TFM: uno por conflicto (los puntos repetidos se juntan en una geometría).
  // Sus citas ya se publicaron en la web del piloto: se migran sin atribución y marcadas como citas.
  type Capa = { features: { properties: Record<string, unknown>; geometry: unknown }[] };
  const capas: [string, Capa, (p: Record<string, unknown>) => string][] = [
    ["p", leer<Capa>(dir, "geo/conflicto_puntos.json"), (p) => String(p.punto)],
    ["z", leer<Capa>(dir, "geo/conflicto_zonas.json"), (p) => String(p.poligono)],
    ["l", leer<Capa>(dir, "geo/conflicto_lineas.json"), () => "1"],
  ];
  for (const [prefijo, capa, num] of capas) {
    const grupos = new Map<string, Capa["features"]>();
    for (const f of capa.features) grupos.set(`${prefijo}${num(f.properties)}`, [...(grupos.get(`${prefijo}${num(f.properties)}`) ?? []), f]);
    for (const [id, fs] of grupos) {
      const ficha = taxonomia.conflictosEstudio?.find((k) => k.id === id);
      if (!ficha) throw new Error(`Conflicto del estudio sin ficha en la taxonomía: ${id}`);
      const p = fs[0].properties;
      const geometria = `st_collect(array[${fs.map((f) => geom(f.geometry)).join(", ")}])`;
      sql.push(
        insertar(
          "conflicto",
          { playa_id: "confital", categoria: ficha.categoria, titulo: ficha.corto, descripcion: String(p.Descripci ?? p.des ?? ""), estado: "validado", abierto: dias[dias.length - 1], fuente: `estudio:${id}` },
          { geom: geometria },
        ),
      );
      const citas = fs.flatMap((f) => [f.properties.opiniones, f.properties.opiniones2]).filter((c): c is string => typeof c === "string" && c.trim() !== "");
      for (const c of [...new Set(citas)])
        sql.push(
          `insert into reporte (playa_id, categoria, texto, dia, estado, cita_publica, conflicto_id) select 'confital', ${lit(ficha.categoria)}, ${lit(sinAtribucion(c).slice(0, 280))}, ${lit(dias[dias.length - 1])}, 'validado', true, id from conflicto where fuente = ${lit(`estudio:${id}`)};`,
        );
    }
  }
  // Zona de cada conflicto: la unidad más cercana a un punto de su geometría.
  sql.push(
    "update conflicto k set unidad_codigo = (select u.codigo from unidad u where u.playa_id = k.playa_id order by st_distance(u.geom, st_pointonsurface(k.geom)) limit 1) where k.fuente like 'estudio:%';",
    "commit;",
  );
  return sql.join("\n") + "\n";
}

if (import.meta.main) process.stdout.write(sqlEstudio(process.argv[2] ?? DATOS_PILOTO));
