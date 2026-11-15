// Historia de una playa (<body data-playa="…">): portada, primera investigación (unidades, embudo
// y conteos), segunda investigación (cifras clave, procedencia y destacados), conflictos y propuesta.
// MapLibre solo se descarga cuando un mapa se acerca a la pantalla.
import "../../estilos.css";
import { datosPlaya, historiaPlaya } from "../../datos/historia.ts";
import { agregadosPlaya, configPlaya } from "../../datos/playas.ts";
import { partirPalabras, revelar } from "../../web/comun.ts";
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

function navegacion() {
  // La barra de navegación se vuelve sólida al salir de la portada.
  const nav = document.querySelector("[data-nav]");
  const portadaEl = document.getElementById("inicio");
  if (nav && portadaEl)
    new IntersectionObserver(([e]) => nav.classList.toggle("nav--solida", !e.isIntersecting), { rootMargin: "-80px 0px 0px 0px" }).observe(portadaEl);
  // El menú marca el bloque por el que se va; en el móvil, su nombre aparece junto al logo.
  const enlaces = [...document.querySelectorAll<HTMLAnchorElement>('.nav__enlaces a[href^="#"]')];
  const bloques = enlaces.map((a) => document.querySelector<HTMLElement>(a.hash)).filter((el): el is HTMLElement => !!el);
  const nombreBloque = document.querySelector<HTMLElement>("[data-nav-bloque]");
  let actual = -1;
  const marcar = () => {
    const linea = innerHeight * 0.4;
    const i = bloques.reduce((k, el, j) => (el.getBoundingClientRect().top <= linea ? j : k), -1);
    if (i === actual) return;
    actual = i;
    enlaces.forEach((a, j) => (j === i ? a.setAttribute("aria-current", "location") : a.removeAttribute("aria-current")));
    if (nombreBloque) nombreBloque.textContent = i >= 0 ? enlaces[i].textContent : "";
  };
  addEventListener("scroll", () => requestAnimationFrame(marcar), { passive: true });
  marcar();
  // La línea del tiempo se dibuja según se avanza.
  const tiempo = document.querySelector<HTMLElement>("[data-linea]");
  if (tiempo) {
    const avanzar = () => {
      const r = tiempo.getBoundingClientRect();
      tiempo.style.setProperty("--avance", Math.min(1, Math.max(0, (innerHeight * 0.6 - r.top) / r.height)).toFixed(3));
    };
    addEventListener("scroll", avanzar, { passive: true });
    avanzar();
  }
}

function iniciar() {
  const id = document.body.dataset.playa!;
  const ctx: Contexto = { id, config: configPlaya(id), historia: historiaPlaya(id), datos: datosPlaya(id), ag: agregadosPlaya(id) };
  partirPalabras();
  navegacion();
  portada(ctx);
  embudo(ctx);
  unidades(ctx);
  conteos(ctx);
  // Segunda investigación: cifras clave y destacados, los mismos que en el panel de datos.
  if (ctx.ag) {
    const panel = definir(ctx.ag, ctx.config);
    const kpis = document.querySelector("[data-kpis]"), fuente = document.querySelector("[data-fuente]"), destacados = document.querySelector("[data-destacados]");
    if (kpis) dibujarKpis(kpis, panel.kpis);
    fuente?.append(h("p", "fuente-vivo", `${ctx.ag.campana.nombre} · ${mesAnio(ctx.ag.campana.inicio)} – ${ctx.ag.campana.fin ? mesAnio(ctx.ag.campana.fin) : "en curso"}`));
    const todas = panel.bloques.flatMap((b) => b.tarjetas);
    if (destacados) dibujarTarjetas(destacados, DESTACADOS.map((t) => todas.find((x) => x.id === t)).filter((t) => !!t));
  }
  procedencia(ctx);
  conflictos(ctx);
  propuesta(ctx);
  revelar();
}

if (document.body.dataset.playa) iniciar();
