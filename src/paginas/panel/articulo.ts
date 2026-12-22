// La versión de «Saturación y comodidad» para el artículo científico (ADR-025): una lámina en PDF con el
// mapa de unidades y la saturación percibida en cada unidad y franja del día, con todas las respuestas
// (sin el mínimo de 10 del resto de la web). Al descargarla se piden a la base las últimas; si la página
// no está conectada o la base no responde, se dibuja con las que trae la web (datos/articulo/).
// Solo la ofrecen las playas con articulo.json en su configuración.
import type { ConfigPlaya } from "../../nucleo/config.ts";
import type { Cuestionario } from "../../nucleo/cuestionario.ts";

// config/playas/<id>/articulo.json: nombres y colores de la lámina (los del artículo, que no son los de
// la web), una nota para el pie y el mapa de situación, ya en puntos de PDF.
export type Articulo = {
  unidades: { codigo: string; nombre: string; color: string; trama?: string }[];
  nota?: string;
  situacion: { ancho: number; alto: number; marcos: number[][]; formas: string[]; recuadros: number[][]; union: number[][] };
};
type Reparto = Record<string, number>; // código de la respuesta → personas
// recuentos: unidad («» si no dijo ninguna) → franja → reparto
export type CampanaFigura = { id: string; nombre: string; inicio: string; fin: string | null; recuentos: Record<string, Record<string, Reparto>> };
export type Celda = { n: number; op: Reparto };
export type Fila = { unidad?: Articulo["unidades"][number]; franjas: (Celda | undefined)[]; todo?: Celda }; // sin unidad: quien no dijo ninguna

export const PREGUNTA = "saturacion", FRANJA = "contexto.franja";
const articulos = import.meta.glob<Articulo>("../../../config/playas/*/articulo.json", { import: "default" });
const datos = import.meta.glob<CampanaFigura[]>("../../../datos/articulo/*.json", { import: "default" });

const sumar = (rs: Reparto[]): Celda | undefined => {
  if (!rs.length) return undefined;
  const op: Reparto = {};
  for (const r of rs) for (const [k, n] of Object.entries(r)) op[k] = (op[k] ?? 0) + n;
  return { n: Object.values(op).reduce((a, n) => a + n, 0), op };
};

// Una fila por unidad de la lámina, tenga o no respuestas, sumando las campañas de la playa. Lo que no es
// de ninguna de ellas va en una última fila, solo si hay algo: no se pierde ninguna respuesta.
export function filas(campanas: CampanaFigura[], unidades: Articulo["unidades"], franjas: string[]): Fila[] {
  const fila = (codigos: string[]) => {
    const suyas = campanas.flatMap((c) => codigos.map((u) => c.recuentos[u] ?? {}));
    return { franjas: franjas.map((f) => sumar(suyas.flatMap((r) => (r[f] ? [r[f]] : [])))), todo: sumar(suyas.flatMap((r) => Object.values(r))) };
  };
  const conocidas = new Set(unidades.map((u) => u.codigo));
  const resto = fila([...new Set(campanas.flatMap((c) => Object.keys(c.recuentos)))].filter((u) => !conocidas.has(u)));
  return [...unidades.map((unidad) => ({ unidad, ...fila([unidad.codigo]) })), ...(resto.todo ? [resto] : [])];
}

// Las últimas respuestas de cada campaña de la playa, con la clave pública (figura_articulo, migración 0017).
export async function ultimas(api: { url: string; clave: string }, playa: string): Promise<CampanaFigura[]> {
  const r = await fetch(`${api.url}/rest/v1/rpc/figura_articulo`, { method: "POST", headers: { apikey: api.clave, "content-type": "application/json" }, body: JSON.stringify({ playa }), signal: AbortSignal.timeout(10_000) });
  if (!r.ok) throw new Error(`La base respondió ${r.status}`);
  const campanas = new Map<string, CampanaFigura>();
  for (const { unidad, franja, opcion, n, ...c } of (await r.json()) as (Omit<CampanaFigura, "recuentos"> & { unidad: string; franja: string; opcion: string; n: number })[]) {
    if (!campanas.has(c.id)) campanas.set(c.id, { ...c, recuentos: {} });
    ((campanas.get(c.id)!.recuentos[unidad] ??= {})[franja] ??= {})[opcion] = n;
  }
  return [...campanas.values()];
}

// Las campañas que trae la web están cerradas y mandan sobre las de la base con el mismo id.
export const reunir = (web: CampanaFigura[], base: CampanaFigura[]) => [...web, ...base.filter((b) => !web.some((w) => w.id === b.id))].sort((a, b) => a.inicio.localeCompare(b.inicio));

export const fechaLarga = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" });
const hoy = () => new Date().toLocaleDateString("sv-SE"); // AAAA-MM-DD, en la hora de quien descarga

// El pie de la tarjeta con el botón, o nada si la playa no tiene artículo.
export function descargaArticulo(config: ConfigPlaya, cuestionario: Cuestionario): HTMLElement[] {
  const id = config.playa.id, cargar = articulos[`../../../config/playas/${id}/articulo.json`], cargarDatos = datos[`../../../datos/articulo/${id}.json`];
  if (!cargar || !cargarDatos) return [];
  const pie = document.createElement("div"), nota = document.createElement("p"), boton = document.createElement("button"), estado = document.createElement("p");
  pie.className = "percepcion__articulo";
  nota.textContent = "¿Vienes del artículo científico? Aquí tienes su figura, con las últimas respuestas publicadas. Es una lámina técnica: para ver los resultados, basta con lo de arriba.";
  boton.type = "button";
  boton.className = "boton-descarga";
  boton.textContent = "Descargar la versión del artículo (PDF)";
  estado.setAttribute("role", "status");
  pie.append(nota, boton, estado);

  let ocupado = false;
  boton.addEventListener("click", async () => {
    if (ocupado) return;
    ocupado = true;
    estado.textContent = "Comprobando si hay respuestas nuevas…";
    try {
      const api = JSON.parse(document.querySelector("[data-api]")?.textContent || "null") as { url: string; clave: string } | null;
      const [vivas, web, articulo, { dibujar }] = await Promise.all([api && ultimas(api, id).catch(() => null), cargarDatos(), cargar(), import("./figura.ts")]);
      const campanas = reunir(web, vivas ?? []);
      // Sin haberlo comprobado, la fecha es la de las respuestas que se dibujan, no la de hoy.
      const fecha = vivas ? hoy() : campanas.map((c) => c.fin ?? c.inicio).sort().at(-1)!;
      const pdf = await dibujar(articulo, config, cuestionario, campanas, fecha);
      const enlace = document.createElement("a");
      enlace.href = URL.createObjectURL(new Blob([pdf as BlobPart], { type: "application/pdf" }));
      enlace.download = `saturacion-${id}-${fecha}.pdf`;
      enlace.click();
      setTimeout(() => URL.revokeObjectURL(enlace.href), 60_000);
      estado.textContent = vivas
        ? `Descargado, con las respuestas a ${fechaLarga(fecha)}.`
        : `Descargado, pero no se ha podido comprobar si hay respuestas nuevas: lleva las publicadas hasta el ${fechaLarga(fecha)}.`;
    } catch (e) {
      console.error(e);
      estado.textContent = "No se ha podido crear el PDF. Prueba otra vez dentro de un rato.";
    }
    ocupado = false;
  });
  return [pie];
}
