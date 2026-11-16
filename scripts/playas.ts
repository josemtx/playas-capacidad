// Lectura de la configuración de las playas y de los cuestionarios desde disco (Node). La web la importa con Vite.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { validarCampana, type Campana } from "../src/nucleo/campana.ts";
import { slug, type ConfigPlaya, type Playa } from "../src/nucleo/config.ts";
import type { Cuestionario } from "../src/nucleo/cuestionario.ts";
import { lugaresDe, validarLugares } from "../src/nucleo/lugares.ts";

export const RAIZ_PLAYAS = "config/playas";
const RAIZ_CUESTIONARIOS = "config/cuestionarios";
export const idsCuestionarios = () => readdirSync(RAIZ_CUESTIONARIOS).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)).sort();
export const leerCuestionario = (id: string): Cuestionario => JSON.parse(readFileSync(join(RAIZ_CUESTIONARIOS, `${id}.json`), "utf-8"));
const json = (dir: string, archivo: string) => JSON.parse(readFileSync(join(dir, archivo), "utf-8"));

export const idsPlayas = () => readdirSync(RAIZ_PLAYAS, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();

export const leerPlaya = (id: string): ConfigPlaya => {
  const dir = join(RAIZ_PLAYAS, id);
  return { playa: json(dir, "playa.json"), capacidad: json(dir, "capacidad.json"), taxonomia: json(dir, "taxonomia.json"), unidades: json(dir, "unidades.geojson"), panel: existsSync(join(dir, "panel.json")) ? json(dir, "panel.json") : undefined };
};

// Campañas de una playa (config/playas/<id>/campanas/<campaña>.json).
const dirCampanas = (playa: string) => join(RAIZ_PLAYAS, playa, "campanas");
export const idsCampanas = (playa: string) => (existsSync(dirCampanas(playa)) ? readdirSync(dirCampanas(playa)).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)).sort() : []);
export const leerCampana = (playa: string, id: string): Campana => json(dirCampanas(playa), `${id}.json`);

// Lugares de procedencia que admite una playa (config/lugares/): los comunes y los de su isla, si tiene lista.
const RAIZ_LUGARES = "config/lugares";
export const leerLugares = (playa: Playa) => {
  const isla = `${slug(playa.isla)}.json`;
  return lugaresDe(playa, existsSync(join(RAIZ_LUGARES, isla)) ? json(RAIZ_LUGARES, isla) : undefined, json(RAIZ_LUGARES, "comun.json"));
};

// La campaña ya comprobada, con todo lo que hace falta para crearla.
export function campanaLista(playa: string, id: string) {
  const config = leerPlaya(playa), campana = leerCampana(playa, id);
  const lugares = leerLugares(config.playa);
  const errores = [...validarCampana(campana, config, idsCuestionarios()), ...validarLugares(lugares)];
  if (errores.length) throw new Error(`La campaña ${id} tiene errores:\n${errores.join("\n")}`);
  return { config, campana, cuestionario: leerCuestionario(campana.cuestionario), lugares };
}
