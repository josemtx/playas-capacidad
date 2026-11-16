// Lugares de procedencia (config/lugares/): listas cerradas para que el lugar nunca sea texto libre
// (lo que se guarda en la respuesta acaba en los agregados públicos). Hay una lista común
// (comun.json: islas, comunidades y países) y una por isla (<isla>.json: sus municipios y los
// barrios de cada uno). Lo que no está en la lista se elige como «Otro» y, si la persona lo escribe,
// va a moderación.
import type { Playa } from "./config.ts";

export type Lugar = string | { nombre: string; iso?: string }; // iso: código del país, para mostrarlo en otro idioma
export type LugaresComunes = Record<string, Lugar[] | string>; // por código de respuesta («nota» aparte)
export type LugaresIsla = { isla: string; nota?: string; municipios: Record<string, string[]> };

export const OTRO = "Otro"; // el mismo nombre con el que se publican los lugares con menos de 5 personas
const nombre = (l: Lugar) => (typeof l === "string" ? l : l.nombre);
const listas = (comun: LugaresComunes) => Object.entries(comun).filter((e): e is [string, Lugar[]] => Array.isArray(e[1]));

// Listas de una playa, por código de la respuesta a «¿Dónde vives?» (la pregunta de la que depende
// el lugar): sus barrios, los demás municipios de su isla y las listas comunes sin su propia isla.
export function lugaresDe(playa: Pick<Playa, "municipio" | "isla">, isla: LugaresIsla | undefined, comun: LugaresComunes): Record<string, string[]> {
  return {
    mismo_municipio: isla?.municipios[playa.municipio] ?? [],
    otro_municipio: Object.keys(isla?.municipios ?? {}).filter((m) => m !== playa.municipio),
    ...Object.fromEntries(listas(comun).map(([k, v]) => [k, v.map(nombre).filter((n) => n !== playa.isla)])),
  };
}

// Nombre → código ISO de los países, para mostrarlos en el idioma del formulario.
export const isoDe = (comun: LugaresComunes) => Object.fromEntries(listas(comun).flatMap(([, v]) => v.flatMap((l) => (typeof l !== "string" && l.iso ? [[l.nombre, l.iso]] : []))));

export function validarLugares(listasPorCodigo: Record<string, string[]>): string[] {
  const errores: string[] = [];
  for (const [k, lista] of Object.entries(listasPorCodigo)) {
    const vistos = new Set<string>();
    for (const n of lista) {
      if (typeof n !== "string" || !n.trim() || n !== n.trim() || n.length > 60) errores.push(`Lugares de ${k}: «${n}» no es un nombre válido (texto de hasta 60 caracteres)`);
      if (n === OTRO) errores.push(`Lugares de ${k}: «${OTRO}» está reservado`);
      if (vistos.has(n)) errores.push(`Lugares de ${k}: «${n}» está repetido`);
      vistos.add(n);
    }
  }
  return errores;
}
