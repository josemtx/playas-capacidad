// Todo lo que va por debajo de la portada: se descarga después de pintarla (main.ts), con los
// datos de la playa y el código del panel. Cada sección se monta cuando se acerca a la pantalla.
import { datosPlaya, historiaPlaya } from "../../datos/historia.ts";
import { alAcercarse } from "../../web/comun.ts";
import { agregadosPlaya, configPlaya } from "../../datos/playas.ts";
import { conflictos } from "./conflictos.ts";
import { conteos } from "./conteos.ts";
import type { Contexto } from "./contexto.ts";
import { embudo } from "./embudo.ts";
import { portada } from "./portada.ts";
import { procedencia } from "./procedencia.ts";
import { propuesta } from "./propuesta.ts";
import { resultados } from "./resultados.ts";
import { unidades } from "./unidades.ts";

export function iniciar(id: string) {
  const ctx: Contexto = { id, config: configPlaya(id), historia: historiaPlaya(id), datos: datosPlaya(id), ag: agregadosPlaya(id) };
  const cuando = (selector: string, montar: () => void) => {
    const el = document.querySelector(selector);
    if (el) alAcercarse(el, montar);
  };
  portada(ctx);
  cuando("#embudo", () => embudo(ctx));
  cuando('[data-pasos="unidades"]', () => unidades(ctx));
  cuando("#grafico-entradas", () => conteos(ctx));
  // Segunda investigación: cifras clave y destacados, los mismos que en el panel de datos.
  resultados(ctx);
  cuando('[data-pasos="procedencia"]', () => procedencia(ctx));
  cuando("[data-conflictos]", () => conflictos(ctx));
  cuando('[data-pasos="propuesta"]', () => propuesta(ctx));
}
