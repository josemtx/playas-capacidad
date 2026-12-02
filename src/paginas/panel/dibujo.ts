// Dibujo de las cifras clave y las tarjetas del panel (lo usan el panel y la historia).
// Todo el contenido se monta con la API del DOM (textContent), nunca con HTML hecho de datos.
import { conAviso, margenMaximo, Z95 } from "../../nucleo/estadistica.ts";
import type { Bloque, Kpi, Tarjeta } from "./definicion.ts";

export const h = <K extends keyof HTMLElementTagNameMap>(etiqueta: K, clase?: string, texto?: string) => {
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
        // En palabras llanas; el nombre técnico queda en la ayuda emergente.
        ic.title = "Intervalo de confianza del 95 %";
        ic.textContent = `Con su margen de error: entre ${Math.round(100 * k.ic.inf)} y ${Math.round(100 * k.ic.sup)} %`;
        d.append(ic);
      }
      return d;
    }),
  );
}
