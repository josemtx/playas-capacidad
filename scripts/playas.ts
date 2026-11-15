// Lectura de la configuración de las playas y de los cuestionarios desde disco (Node). La web la importa con Vite.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { ConfigPlaya } from "../src/nucleo/config.ts";
import type { Cuestionario } from "../src/nucleo/cuestionario.ts";

export const RAIZ_PLAYAS = "config/playas";
const RAIZ_CUESTIONARIOS = "config/cuestionarios";
export const idsCuestionarios = () => readdirSync(RAIZ_CUESTIONARIOS).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)).sort();
export const leerCuestionario = (id: string): Cuestionario => JSON.parse(readFileSync(join(RAIZ_CUESTIONARIOS, `${id}.json`), "utf-8"));
const json = (dir: string, archivo: string) => JSON.parse(readFileSync(join(dir, archivo), "utf-8"));

export const idsPlayas = () => readdirSync(RAIZ_PLAYAS, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();

export const leerPlaya = (id: string): ConfigPlaya => {
  const dir = join(RAIZ_PLAYAS, id);
  return { playa: json(dir, "playa.json"), capacidad: json(dir, "capacidad.json"), taxonomia: json(dir, "taxonomia.json"), unidades: json(dir, "unidades.geojson") };
};
