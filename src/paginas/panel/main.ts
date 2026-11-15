// Panel de datos de una playa (<body data-playa="…">): cifras clave y un bloque por pestaña.
// Todo el contenido se monta con la API del DOM (textContent), nunca con HTML hecho de datos.
import "../../estilos.css";
import { agregadosPlaya, configPlaya } from "../../datos/playas.ts";
import { conAviso, Z95, margenMaximo } from "../../nucleo/estadistica.ts";
import { definir, type Bloque, type Kpi, type Tarjeta } from "./definicion.ts";

const h = <K extends keyof HTMLElementTagNameMap>(etiqueta: K, clase?: string, texto?: string) => {
  const el = document.createElement(etiqueta);
  if (clase) el.className = clase;
  if (texto !== undefined) el.textContent = texto;
  return el;
};

// «174 respuestas · margen de error de ±7 puntos» (en los cruces, el del grupo más pequeño).
export const lineaN = (n: number, nMin = n) =>
  `${n} respuestas · margen de error ${nMin < n ? "de hasta" : "de"} ±${Math.round(100 * margenMaximo(nMin, Z95))} puntos${conAviso(nMin) ? " · pocas respuestas: tómalo con cautela" : ""}`;

function articulo(t: Tarjeta) {
  const art = h("article", `tarjeta${t.ancha ? " tarjeta--ancha" : ""}`);
  art.dataset.tarjeta = t.id;
  art.append(h("h3", undefined, t.titulo), h("p", "tarjeta__n", lineaN(t.n, t.nMin)), h("p", "tarjeta__destacado", t.destacado), h("div", "grafico__lienzo"));
  if (t.nota) art.append(h("p", "nota", t.nota));
  return art;
}

// Cada gráfico se dibuja (y se anima) al acercarse a la pantalla.
export function dibujarTarjetas(rejilla: Element, tarjetas: Tarjeta[]) {
  for (const t of tarjetas) {
    if (t.especial) {
      t.especial(rejilla);
      continue;
    }
    const art = articulo(t);
    rejilla.append(art);
    const io = new IntersectionObserver((e) => {
      if (!e[0].isIntersecting) return;
      io.disconnect();
      t.dibujar(art.querySelector(".grafico__lienzo")!);
      art.classList.add("visible");
    }, { rootMargin: "200px 0px" });
    io.observe(art);
  }
}

export function dibujarBloque(cont: Element, b: Bloque) {
  const sec = h("div", "panel-bloque");
  sec.id = b.id;
  const c = h("div", "contenedor");
  const rejilla = h("div", "tarjetas");
  c.append(h("p", "sobretitulo", b.sobretitulo), h("h2", "titular titular--bloque", b.titulo), h("p", "entradilla", b.intro), rejilla);
  sec.append(c);
  cont.append(sec);
  dibujarTarjetas(rejilla, b.tarjetas);
}

export function dibujarKpis(el: Element, kpis: Kpi[]) {
  el.replaceChildren(
    ...kpis.map((k) => {
      const d = h("div", "kpi visible");
      d.append(h("b", undefined, k.valor), h("span", undefined, k.texto));
      if (k.ic) {
        const ic = h("small");
        const abbr = h("abbr", undefined, "IC 95 %");
        abbr.title = "intervalo de confianza del 95 %";
        ic.append(abbr, `: ${Math.round(100 * k.ic.inf)}–${Math.round(100 * k.ic.sup)} %`);
        d.append(ic);
      }
      return d;
    }),
  );
}

const mesAnio = (fecha: string) => new Date(`${fecha}T12:00:00`).toLocaleDateString("es-ES", { month: "long", year: "numeric" });

function iniciar() {
  const id = document.body.dataset.playa!;
  const config = configPlaya(id), ag = agregadosPlaya(id);
  const vista = document.querySelector<HTMLElement>("[data-vista]")!, pestanas = document.querySelector<HTMLElement>("[data-pestanas]")!;
  if (!ag) return void vista.append(h("p", "contenedor", "Todavía no hay datos publicados de esta playa."));
  const panel = definir(ag, config);
  dibujarKpis(document.querySelector("[data-kpis]")!, panel.kpis);
  document.querySelector("[data-fuente]")!.append(h("p", "fuente-vivo", `${ag.campana.nombre} · ${mesAnio(ag.campana.inicio)} – ${ag.campana.fin ? mesAnio(ag.campana.fin) : "en curso"}`));

  const botones = [...pestanas.querySelectorAll<HTMLButtonElement>("[data-pestana]")];
  const mostrar = (bid: string) => {
    const b = panel.bloques.find((x) => x.id === bid) ?? panel.bloques[0];
    for (const boton of botones) {
      const elegida = boton.dataset.pestana === b.id;
      boton.setAttribute("aria-selected", String(elegida));
      boton.tabIndex = elegida ? 0 : -1; // patrón ARIA de pestañas: solo la elegida entra en el orden del tabulador
    }
    vista.setAttribute("aria-labelledby", `pestana-${b.id}`);
    document.querySelector("[data-anuncio]")!.textContent = `Mostrando: ${botones.find((x) => x.dataset.pestana === b.id)?.textContent ?? ""}`;
    // En el móvil la fila de pestañas se desliza: se centra la elegida.
    const fila = pestanas.querySelector<HTMLElement>(".pestanas__fila")!, elegida = botones.find((x) => x.dataset.pestana === b.id);
    if (elegida) fila.scrollLeft = elegida.offsetLeft - fila.offsetLeft - (fila.clientWidth - elegida.offsetWidth) / 2;
    vista.replaceChildren();
    dibujarBloque(vista, b);
  };
  const elegir = (b: HTMLButtonElement) => {
    history.replaceState(null, "", `#${b.dataset.pestana}`);
    mostrar(b.dataset.pestana!);
  };
  pestanas.addEventListener("click", (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>("[data-pestana]");
    if (!b) return;
    elegir(b);
    pestanas.scrollIntoView({ behavior: "smooth", block: "start" });
  });
  // Flechas, Inicio y Fin mueven el foco y eligen la pestaña (patrón ARIA de pestañas).
  pestanas.addEventListener("keydown", (e) => {
    const i = botones.indexOf(document.activeElement as HTMLButtonElement);
    const destino = i < 0 ? undefined : { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: botones.length - 1 }[e.key];
    if (destino === undefined) return;
    e.preventDefault();
    const b = botones[(destino + botones.length) % botones.length];
    b.focus();
    elegir(b);
  });
  addEventListener("hashchange", () => mostrar(location.hash.slice(1)));
  mostrar(location.hash.slice(1));
  // Si se llega con un apartado en la dirección (datos/#sensacion), se baja hasta él.
  if (location.hash) pestanas.scrollIntoView({ block: "start" });
}

if (document.body.dataset.playa) iniciar();
