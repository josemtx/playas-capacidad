// Contenido de la historia de una playa: textos propios (historia.json), datos públicos exportados
// (datos/playas/<id>.json) y, bajo demanda, la propuesta y las capas de procedencia.
import type { DatosPlaya } from "./agregados.ts";

export type Historia = {
  // Cabecera de su página (scripts/paginas.ts): título, descripción, resumen para compartir y la sección
  // de la historia a la que lleva cada apartado de la página de la playa (ADR-023).
  pagina: { titulo: string; descripcion: string; resumen: string; apartados: { cabe: string; mejorar?: string; proponemos?: string } };
  portada: { desde: { centro: [number, number]; zoom: number }; hasta: { zoom: number; pitch: number; bearing: number } };
  embudo: { uso: string };
  unidades: { codigos: string[]; titulo: string; texto: string }[];
  procedencia: { zona: { nombre: string; titulo: string } };
};
export type Coleccion = { type: "FeatureCollection"; features: { type: "Feature"; properties: { nombre: string }; geometry: { type: string; coordinates: unknown } }[] };

const historias = import.meta.glob<Historia>("../../config/playas/*/historia.json", { eager: true, import: "default" });
const datos = import.meta.glob<DatosPlaya>("../../datos/playas/*.json", { eager: true, import: "default" });
const propuestas = import.meta.glob<unknown>("../../config/playas/*/propuesta.json", { import: "default" });
const capas = import.meta.glob<string>("../../config/playas/*/geo/*.geojson", { query: "?raw", import: "default" });
// Imágenes de la playa (config/playas/<id>/img/): Vite las publica con su huella y devuelve su dirección.
const imagenes = import.meta.glob<string>("../../config/playas/*/img/**/*.webp", { query: "?url", import: "default", eager: true });

export const historiaPlaya = (id: string) => historias[`../../config/playas/${id}/historia.json`];
export const datosPlaya = (id: string) => datos[`../../datos/playas/${id}.json`];
export const propuestaPlaya = (id: string) => propuestas[`../../config/playas/${id}/propuesta.json`]?.();
export const capaPlaya = async (id: string, capa: string): Promise<Coleccion> => JSON.parse(await capas[`../../config/playas/${id}/geo/${capa}.geojson`]());
// «img/propuesta/confi_1.webp» (ruta dentro de la configuración de la playa) → dirección publicada.
export const imagenPlaya = (id: string, ruta: string) => imagenes[`../../config/playas/${id}/${ruta}`] ?? "";
