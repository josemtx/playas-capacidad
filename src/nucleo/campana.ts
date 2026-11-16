// Campaña de encuesta de una playa (config/playas/<id>/campanas/<campaña>.json): sus fechas, su
// cuestionario y sus canales. De aquí salen el SQL que la crea en la base, los carteles con QR y lo
// que el formulario necesita saber sin conexión (si está abierta y de qué zona es cada cartel).
import type { ConfigPlaya } from "./config.ts";

// Canal: de dónde llega una respuesta. cartel = QR en una zona de la playa; presencial = quien
// encuesta en la playa; web = enlace desde fuera de la playa.
export type Canal = { codigo: string; tipo: "cartel" | "web" | "presencial" | "otro"; unidad?: string; descripcion?: string };
export type Campana = {
  id: string;
  nombre: string;
  cuestionario: string;
  inicio: string; // AAAA-MM-DD
  fin?: string | null;
  modo: "presencial" | "en_linea" | "mixto";
  activa?: boolean; // false la cierra sin esperar a su fecha de fin
  topeDiario?: number; // respuestas que se aceptan al día (por defecto, 300)
  canales: Canal[];
};

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
export const TIPOS_CANAL = ["cartel", "web", "presencial", "otro"];

export function validarCampana(c: Campana, config: ConfigPlaya, cuestionarios: string[]): string[] {
  const errores: string[] = [];
  const error = (cond: unknown, texto: string) => void (cond || errores.push(texto));
  error(/^[a-z0-9-]+$/.test(c.id ?? ""), `Campaña «${c.id}»: el id solo lleva minúsculas, números y guiones`);
  error(c.nombre?.trim(), `Campaña ${c.id}: sin nombre`);
  error(cuestionarios.includes(c.cuestionario), `Campaña ${c.id}: no existe el cuestionario «${c.cuestionario}»`);
  error(FECHA.test(c.inicio ?? "") && !Number.isNaN(Date.parse(c.inicio)), `Campaña ${c.id}: inicio «${c.inicio}» no es una fecha AAAA-MM-DD`);
  if (c.fin) error(FECHA.test(c.fin) && !Number.isNaN(Date.parse(c.fin)) && c.fin >= c.inicio, `Campaña ${c.id}: fin «${c.fin}» no es una fecha AAAA-MM-DD posterior al inicio`);
  error(["presencial", "en_linea", "mixto"].includes(c.modo), `Campaña ${c.id}: modo «${c.modo}» desconocido (presencial, en_linea o mixto)`);
  error(c.topeDiario === undefined || (Number.isInteger(c.topeDiario) && c.topeDiario > 0), `Campaña ${c.id}: topeDiario debe ser un entero mayor que 0`);
  const unidades = new Set(config.capacidad.unidades.map((u) => u.codigo)), codigos = new Set<string>();
  for (const k of c.canales ?? []) {
    error(/^[A-Za-z0-9-]+$/.test(k.codigo ?? ""), `Canal «${k.codigo}»: solo letras, números y guiones`);
    error(!codigos.has(k.codigo), `Canal ${k.codigo}: repetido`);
    codigos.add(k.codigo);
    error(TIPOS_CANAL.includes(k.tipo), `Canal ${k.codigo}: tipo «${k.tipo}» desconocido (${TIPOS_CANAL.join(", ")})`);
    error(k.unidad === undefined || unidades.has(k.unidad), `Canal ${k.codigo}: la unidad ${k.unidad} no existe en la playa`);
    error(k.tipo !== "cartel" || k.unidad, `Canal ${k.codigo}: un cartel necesita su unidad (la zona donde se coloca)`);
  }
  return errores;
}

// ¿Admite respuestas ese día (AAAA-MM-DD)?
export const abierta = (c: Campana, dia: string) => c.activa !== false && dia >= c.inicio && (!c.fin || dia <= c.fin);

// Canales de una campaña nueva: un cartel por zona, uno para quien encuesta y uno para el enlace web.
// Código: <prefijo de la playa>-<zona>-<número>-v<versión del cartel>, p. ej. CF-D-01-v1.
export function canalesPorDefecto(config: ConfigPlaya): Canal[] {
  const prefijo = config.playa.prefijo;
  if (!prefijo) throw new Error(`La playa ${config.playa.id} no tiene «prefijo» en playa.json (2 a 4 letras, p. ej. "CF")`);
  return [
    ...config.capacidad.unidades.map((u): Canal => ({ codigo: `${prefijo}-${u.codigo}-01-v1`, tipo: "cartel", unidad: u.codigo, descripcion: u.nombre })),
    { codigo: `${prefijo}-ENC-v1`, tipo: "presencial", descripcion: "Encuesta presencial" },
    { codigo: `${prefijo}-WEB-v1`, tipo: "web", descripcion: "Enlace desde la web" },
  ];
}
