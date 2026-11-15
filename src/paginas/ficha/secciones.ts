// Secciones de la ficha genérica: sus zonas y capacidades en el mapa 3D y, si los hay, los conteos,
// las cifras de la última encuesta y los conflictos. Las secciones sin datos no llegan a la página
// (las quita scripts/paginas.ts al generarla). Reutiliza las piezas de la historia; cada una se
// monta cuando se acerca a la pantalla.
import { datosPlaya } from "../../datos/historia.ts";
import { agregadosPlaya, configPlaya } from "../../datos/playas.ts";
import { alAcercarse } from "../../web/comun.ts";
import type { Contexto } from "../historia/contexto.ts";
import { conflictos } from "../historia/conflictos.ts";
import { conteos } from "../historia/conteos.ts";
import { resultados } from "../historia/resultados.ts";
import { unidades } from "../historia/unidades.ts";

export function iniciar(id: string) {
  const ctx: Contexto = { id, config: configPlaya(id), datos: datosPlaya(id) ?? { playa: id, conteos: [], conflictos: [], conflictosPorZona: [] }, ag: agregadosPlaya(id) };
  const cuando = (selector: string, montar: () => void) => {
    const el = document.querySelector(selector);
    if (el) alAcercarse(el, montar);
  };
  // El mapa de zonas está cerca del principio: si todavía no se ve, se espera a que se empiece a
  // bajar para descargar MapLibre (~1 MB), en lugar de hacerlo mientras carga la página.
  const mapa = document.getElementById("mapa-unidades");
  const zonas = () => cuando('[data-pasos="unidades"]', () => unidades(ctx));
  if (!mapa || mapa.getBoundingClientRect().top < innerHeight) zonas();
  else addEventListener("scroll", zonas, { once: true, passive: true });
  cuando("#grafico-entradas", () => conteos(ctx));
  resultados(ctx);
  cuando("[data-conflictos]", () => conflictos(ctx));
}
