// Todo lo que va por debajo de la portada: se descarga después de pintarla (main.ts), con los
// datos de la playa y el código del panel. Cada sección se monta cuando se acerca a la pantalla.
import { datosPlaya, historiaPlaya } from "../../datos/historia.ts";
import { alAcercarse } from "../../web/comun.ts";
import { agregadosPlaya, configPlaya, cuestionario } from "../../datos/playas.ts";
import { definir } from "../panel/definicion.ts";
import { dibujarKpis, dibujarTarjetas, h } from "../panel/dibujo.ts";
import { conflictos } from "./conflictos.ts";
import { conteos } from "./conteos.ts";
import type { Contexto } from "./contexto.ts";
import { embudo } from "./embudo.ts";
import { portada } from "./portada.ts";
import { procedencia } from "./procedencia.ts";
import { propuesta } from "./propuesta.ts";
import { unidades } from "./unidades.ts";

const DESTACADOS = ["percepcion-zonas", "que-es-lo-que-mas-valoran", "como-valoran-cada-servicio"];
const mesAnio = (fecha: string) => new Date(`${fecha}T12:00:00`).toLocaleDateString("es-ES", { month: "long", year: "numeric" });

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
  const ag = ctx.ag;
  if (ag) {
    let panel: ReturnType<typeof definir> | null = null;
    const elPanel = () => (panel ??= definir(ag, ctx.config, cuestionario(ag.campana.cuestionario)));
    cuando("[data-kpis]", () => {
      dibujarKpis(document.querySelector("[data-kpis]")!, elPanel().kpis);
      document.querySelector("[data-fuente]")?.append(h("p", "fuente-vivo", `${ag.campana.nombre} · ${mesAnio(ag.campana.inicio)} – ${ag.campana.fin ? mesAnio(ag.campana.fin) : "en curso"}`));
    });
    cuando("[data-destacados]", () => {
      const todas = elPanel().bloques.flatMap((b) => b.tarjetas);
      dibujarTarjetas(document.querySelector("[data-destacados]")!, DESTACADOS.map((t) => todas.find((x) => x.id === t)).filter((t) => !!t));
    });
  }
  cuando('[data-pasos="procedencia"]', () => procedencia(ctx));
  cuando("[data-conflictos]", () => conflictos(ctx));
  cuando('[data-pasos="propuesta"]', () => propuesta(ctx));
}
