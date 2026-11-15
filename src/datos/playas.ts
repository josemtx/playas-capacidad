// Configuración y agregados de cada playa, incluidos en la web al compilar (ADR-008).
// ponytail: se incluyen todas las playas en el mismo paquete; con varias, cargarlas por playa (glob sin eager).
import type { ConfigPlaya } from "../nucleo/config.ts";
import type { Agregados } from "./agregados.ts";

const json = import.meta.glob<unknown>(["../../config/playas/*/playa.json", "../../config/playas/*/capacidad.json", "../../config/playas/*/taxonomia.json"], { eager: true, import: "default" });
const geojson = import.meta.glob<string>("../../config/playas/*/unidades.geojson", { eager: true, query: "?raw", import: "default" });
const agregados = Object.values(import.meta.glob<Agregados>("../../datos/agregados/*.json", { eager: true, import: "default" }));

export function configPlaya(id: string): ConfigPlaya {
  const ruta = `../../config/playas/${id}/`;
  if (!json[`${ruta}playa.json`]) throw new Error(`No hay configuración de la playa «${id}»`);
  return {
    playa: json[`${ruta}playa.json`],
    capacidad: json[`${ruta}capacidad.json`],
    taxonomia: json[`${ruta}taxonomia.json`],
    unidades: JSON.parse(geojson[`${ruta}unidades.geojson`]),
  } as ConfigPlaya;
}

// La campaña más reciente de la playa.
export const agregadosPlaya = (id: string) => agregados.filter((a) => a.playa === id).sort((a, b) => b.campana.inicio.localeCompare(a.campana.inicio))[0];
