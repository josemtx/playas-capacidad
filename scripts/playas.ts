// Lectura de la configuración de las playas desde disco (Node). La web la importa con Vite.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { ConfigPlaya } from "../src/nucleo/config.ts";

export const RAIZ_PLAYAS = "config/playas";
const json = (dir: string, archivo: string) => JSON.parse(readFileSync(join(dir, archivo), "utf-8"));

export const idsPlayas = () => readdirSync(RAIZ_PLAYAS, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();

export const leerPlaya = (id: string): ConfigPlaya => {
  const dir = join(RAIZ_PLAYAS, id);
  return { playa: json(dir, "playa.json"), capacidad: json(dir, "capacidad.json"), taxonomia: json(dir, "taxonomia.json"), unidades: json(dir, "unidades.geojson") };
};
