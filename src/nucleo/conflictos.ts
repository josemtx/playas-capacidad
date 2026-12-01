// Cómo se cuenta cada conflicto en el mapa público (ADR-022), sin DOM: su color, su estado, cuántos
// avisos lo respaldan y sus fechas. Los del estudio dicen «Detectado en el estudio»; los resueltos
// se quedan en el mapa, en gris.
import type { ConflictoPublico } from "../datos/agregados.ts";
import { HEX, type Taxonomia } from "./config.ts";

export const GRIS = "#9ca3af";
const AZUL = "#0038ff";
const ESTADOS: Record<string, string> = { validado: "Validado", asignado: "Asignado", en_actuacion: "En actuación", resuelto: "Resuelto", reabierto: "Reabierto" };

const fecha = (d: string, opciones: Intl.DateTimeFormatOptions) => new Date(`${d}T12:00:00Z`).toLocaleDateString("es-ES", { ...opciones, timeZone: "UTC" });
const dia = (d: string) => fecha(d, { day: "numeric", month: "long", year: "numeric" });
const enDias = (de: string, a: string) => {
  const n = Math.round((Date.parse(a) - Date.parse(de)) / 86_400_000);
  return n <= 0 ? "el mismo día" : n === 1 ? "en 1 día" : `en ${n} días`;
};

export const resuelto = (k: ConflictoPublico) => k.estado === "resuelto";
export const delEstudio = (k: ConflictoPublico, t: Taxonomia) => t.conflictosEstudio?.find((f) => k.fuente === `estudio:${f.id}`);

export function colorDe(k: ConflictoPublico, t: Taxonomia) {
  if (resuelto(k)) return GRIS;
  const c = delEstudio(k, t)?.color ?? t.categorias.find((x) => x.codigo === k.categoria)?.color;
  return c && HEX.test(c) ? c : AZUL;
}

// Dos líneas: qué es y en qué está; y cuándo.
export function estadoDe(k: ConflictoPublico, t: Taxonomia): [string, string] {
  const estudio = !!delEstudio(k, t);
  const avisos = k.reportes === 1 ? "1 aviso" : `${k.reportes} avisos`;
  const que = estudio ? ["Detectado en el estudio", ...(k.estado === "validado" ? [] : [ESTADOS[k.estado]])] : [ESTADOS[k.estado] ?? k.estado, avisos];
  const cuando = [estudio ? `Trabajo de campo de ${fecha(k.abierto, { month: "long", year: "numeric" })}` : `Abierto el ${dia(k.abierto)}`];
  if (k.resuelto) cuando.push(`resuelto el ${dia(k.resuelto)} (${enDias(k.abierto, k.resuelto)})`);
  return [que.join(" · "), cuando.join(" · ")];
}
