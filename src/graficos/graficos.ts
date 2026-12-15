// Gráficos SVG con D3, portados de la web del piloto (web/src/graficos.ts) con dos cambios:
// 1. Los nodos se crean con la API del DOM (createElementNS, setAttribute, textContent): ningún dato
//    de usuario se interpreta nunca como HTML (auditoría H-06).
// 2. Cada gráfico lleva al lado una tabla equivalente, oculta a la vista, para lectores de pantalla (WCAG 1.1.1).
// Cada tipo tiene una función pura `construirX(datos, ancho, compacto)` que devuelve el <svg> (se prueba
// sin navegador) y la función de siempre, que lo coloca en su contenedor y lo redibuja al cambiar el ancho.
// El color nunca va solo: cada valor lleva su cifra o su etiqueta.
import { hierarchy, treemap, treemapSquarify } from "d3-hierarchy";
import { scaleBand, scaleLinear } from "d3-scale";
import { arc, pie } from "d3-shape";
import { PALETA } from "../web/paleta.ts";

// `clave`: el código de la respuesta (el texto que se ve es `etiqueta`).
export type Cat = { clave?: string; etiqueta: string; n: number; color: string; icono?: string };
export type Grupo = { clave?: string; grupo: string; cats: Cat[] };

export const pct = (n: number, total: number) => (total ? (100 * n) / total : 0);
export const fmtPct = (n: number, total: number) => `${Math.round(pct(n, total))} %`;
const total = (cs: Cat[]) => cs.reduce((a, c) => a + c.n, 0);

// --- Construcción segura de nodos ------------------------------------------------------------
const SVG = "http://www.w3.org/2000/svg";
type Hijo = Node | string | number | null | undefined | false;
type Atributos = Record<string, string | number | undefined>;

// Elemento SVG: los atributos con setAttribute y los textos como nodos de texto (nunca HTML).
export function s(etiqueta: string, atributos: Atributos = {}, ...hijos: Hijo[]): SVGElement {
  const el = document.createElementNS(SVG, etiqueta);
  for (const [k, v] of Object.entries(atributos)) if (v !== undefined) el.setAttribute(k, String(v));
  for (const h of hijos) if (h !== null && h !== undefined && h !== false) el.append(typeof h === "string" || typeof h === "number" ? String(h) : h);
  return el;
}
const h = <K extends keyof HTMLElementTagNameMap>(etiqueta: K, clase?: string, texto?: string) => {
  const el = document.createElement(etiqueta);
  if (clase) el.className = clase;
  if (texto !== undefined) el.textContent = texto;
  return el;
};

// ¿Fondo claro? Es decir, ¿contrasta más el texto oscuro (--tinta) que el blanco? (WCAG 1.4.3)
// Con la arena #e5b46e, por ejemplo, el blanco solo llega a 1,9:1 y la tinta, a 9,6:1.
const luminancia = (n: number) =>
  [n >> 16, (n >> 8) & 255, n & 255].map((c) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
const claro = (hex: string) => {
  const l = luminancia(parseInt(hex.slice(1), 16));
  return (l + 0.05) / (luminancia(parseInt(PALETA.tinta.slice(1), 16)) + 0.05) > 1.05 / (l + 0.05);
};
// Solo colores #rrggbb o variables CSS: un color raro no puede inyectar nada en fill="…".
const color = (c: string) => (/^#[0-9a-f]{6}$/i.test(c) || /^var\(--[a-z0-9-]+\)$/i.test(c) ? c : PALETA.gris);

// Escala de un tono de la identidad: el más oscuro para la categoría con más respuestas.
export const escalaTono = (k: number, n: number, desde: string = PALETA.azulOscuro, hasta: string = PALETA.azulClaro) => {
  const a = parseInt(desde.slice(1), 16), b = parseInt(hasta.slice(1), 16);
  const t = n <= 1 ? 0 : k / (n - 1);
  const c = [16, 8, 0].map((sh) => Math.round(((a >> sh) & 255) + (((b >> sh) & 255) - ((a >> sh) & 255)) * t));
  return `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
};

// Recorta una etiqueta a lo que cabe en `ancho` px (≈ 6,9 px por carácter a 13–14 px), contando grafemas
// (un emoji de familia son varios caracteres internos pero un solo dibujo).
const grafemas = (t: string) => [...new Intl.Segmenter("es", { granularity: "grapheme" }).segment(t)].map((x) => x.segment);
const cabe = (t: string, ancho: number) => {
  const max = Math.max(4, Math.floor(ancho / 6.9));
  const g = grafemas(t);
  return g.length > max ? `${g.slice(0, max - 1).join("").trimEnd()}…` : t;
};

// Una etiqueta en dos líneas (dos <tspan>) si no cabe en su columna.
const dosLineas = (t: string, ancho: number, cx: number): Hijo[] => {
  if (t.length * 6.6 <= ancho + 16 || !t.includes(" ")) return [t];
  const palabras = t.split(" ");
  let mejor = 1;
  palabras.forEach((_, i) => {
    const a = palabras.slice(0, i).join(" ").length, b = palabras.slice(i).join(" ").length;
    if (i && Math.abs(a - b) < Math.abs(palabras.slice(0, mejor).join(" ").length - palabras.slice(mejor).join(" ").length)) mejor = i;
  });
  return [s("tspan", { x: cx }, palabras.slice(0, mejor).join(" ")), s("tspan", { x: cx, dy: 15 }, palabras.slice(mejor).join(" "))];
};

const lienzo = (w: number, alto: number, titulo: string, ...cuerpo: Hijo[]) =>
  s("svg", { viewBox: `0 0 ${w} ${alto}`, width: w, height: alto, role: "img", "aria-label": titulo }, ...cuerpo) as SVGSVGElement;

// --- Colocación: contenedor, ficha flotante, leyenda y tabla accesible ----------------------
const compacto = (el: HTMLElement) => !!el.closest("#informe"); // el informe en PDF dibuja más compacto

function responsivo(el: HTMLElement, dibujar: (w: number) => void) {
  let ancho = 0;
  const pintar = () => {
    const w = el.clientWidth;
    if (w && w !== ancho) {
      ancho = w;
      dibujar(w);
    }
  };
  new ResizeObserver(pintar).observe(el);
  pintar();
}

// Ficha flotante al pasar el cursor (o tocar) por un elemento con data-info.
function fichas(el: HTMLElement) {
  if (!el.querySelector(".tooltip")) el.append(h("div", "tooltip"));
  if (el.dataset.fichas) return; // los eventos, una sola vez
  el.dataset.fichas = "1";
  el.addEventListener("pointermove", (e) => {
    const tip = el.querySelector<HTMLElement>(".tooltip");
    const t = (e.target as Element).closest("[data-info]");
    if (!tip) return;
    if (!t) return void (tip.style.opacity = "0");
    const r = el.getBoundingClientRect();
    tip.textContent = t.getAttribute("data-info");
    tip.style.left = `${e.clientX - r.left}px`;
    tip.style.top = `${e.clientY - r.top}px`;
    tip.style.opacity = "1";
  });
  const ocultar = () => {
    const tip = el.querySelector<HTMLElement>(".tooltip");
    if (tip) tip.style.opacity = "0";
  };
  el.addEventListener("pointerleave", ocultar);
  // Esc la cierra sin mover el puntero (WCAG 1.4.13).
  addEventListener("keydown", (e) => e.key === "Escape" && ocultar());
}

export function leyenda(cats: Cat[]) {
  const ul = h("ul", "leyenda leyenda--fija");
  for (const c of cats) {
    const li = h("li");
    const muestra = h("span", "muestra");
    muestra.style.setProperty("--c", color(c.color));
    li.append(muestra, c.etiqueta);
    ul.append(li);
  }
  return ul;
}

// Tabla con los mismos datos, para lectores de pantalla. Va dentro de un bloque oculto (y no se oculta
// la tabla misma) porque una tabla no se deja encoger a 1 px y ensancharía la página.
export function tablaAccesible(titulo: string, cabeceras: string[], filas: (string | number)[][]) {
  const oculta = h("div", "visualmente-oculto");
  const tabla = h("table");
  oculta.append(tabla);
  tabla.append(h("caption", undefined, titulo));
  const cab = h("tr");
  for (const c of cabeceras) {
    const th = h("th", undefined, c);
    th.scope = "col";
    cab.append(th);
  }
  tabla.append(cab);
  for (const f of filas) {
    const tr = h("tr");
    f.forEach((v, i) => {
      const celda = i === 0 ? h("th", undefined, String(v)) : h("td", undefined, String(v));
      if (i === 0) (celda as HTMLTableCellElement).scope = "row";
      tr.append(celda);
    });
    tabla.append(tr);
  }
  return oculta;
}

const filasCats = (cats: Cat[]) => {
  const T = total(cats);
  return cats.map((c) => [c.etiqueta, c.n, fmtPct(c.n, T)]);
};

function colocar(el: HTMLElement, svg: SVGSVGElement, ...extra: HTMLElement[]) {
  el.replaceChildren(svg, ...extra);
  fichas(el);
}

// --- Barras horizontales (o verticales si caben) ---------------------------------------------
export type OpcionesBarras = { titulo: string; vertical?: boolean; sinPct?: boolean };

export function construirBarras(cats: Cat[], o: OpcionesBarras, w: number, comp = false) {
  const T = total(cats);
  const max = Math.max(...cats.map((c) => c.n), 1);
  const valor = (c: Cat) => (o.sinPct ? `${c.n}` : fmtPct(c.n, T));
  if (o.vertical && w >= 640) {
    const H = comp ? 230 : 300, m = { t: 26, b: 92, l: 8, r: 8 };
    const x = scaleBand(cats.map((c) => c.etiqueta), [m.l, w - m.r]).padding(0.22);
    const y = scaleLinear([0, max], [H - m.b, m.t]);
    return lienzo(
      w,
      H,
      o.titulo,
      ...cats.map((c) => {
        const cx = x(c.etiqueta)! + x.bandwidth() / 2;
        return s(
          "g",
          { "data-info": `${c.etiqueta}: ${c.n} (${fmtPct(c.n, T)})` },
          s("rect", { x: x(c.etiqueta), y: y(c.n), width: x.bandwidth(), height: y(0) - y(c.n), rx: 4, fill: color(c.color) }),
          s("text", { x: cx, y: y(c.n) - 7, "text-anchor": "middle", "font-size": 13, "font-weight": 650, fill: "var(--tinta)" }, valor(c)),
          s("text", { x: cx, y: H - m.b + 14, "text-anchor": "end", "font-size": 12.5, fill: "var(--gris)", transform: `rotate(-40 ${cx} ${H - m.b + 14})` }, c.etiqueta),
        );
      }),
    );
  }
  const fila = comp ? 26 : 34, letra = 14, etq = Math.min(260, w * 0.42), valW = 56;
  const x = scaleLinear([0, max], [0, w - etq - valW - 12]);
  return lienzo(
    w,
    cats.length * fila,
    o.titulo,
    ...cats.map((c, i) => {
      const y = i * fila, largo = Math.max(2, x(c.n));
      return s(
        "g",
        { "data-info": `${c.etiqueta}: ${c.n} respuestas (${fmtPct(c.n, T)})` },
        s("text", { x: etq - 10, y: y + fila / 2 + 4, "text-anchor": "end", "font-size": letra, fill: "var(--tinta)" }, cabe(c.icono ? `${c.icono} ${c.etiqueta}` : c.etiqueta, etq - 14)),
        s("rect", { x: etq, y: y + fila * 0.2, width: largo, height: fila * 0.6, rx: 4, fill: color(c.color) }),
        s("text", { x: etq + largo + 8, y: y + fila / 2 + 4, "font-size": letra, "font-weight": 650, fill: "var(--tinta)" }, valor(c)),
      );
    }),
  );
}

export function barras(el: HTMLElement, cats: Cat[], o: OpcionesBarras) {
  responsivo(el, (w) => colocar(el, construirBarras(cats, o, w, compacto(el)), tablaAccesible(o.titulo, ["Respuesta", "Personas", "Porcentaje"], filasCats(cats))));
}

// --- Anillo con la cifra principal en el centro ---------------------------------------------
export type OpcionesAnillo = { titulo: string; centro: Cat; centroTexto?: string };

export function construirAnillo(cats: Cat[], o: OpcionesAnillo, w: number, comp = false) {
  const T = total(cats);
  // La leyenda va a la derecha: en un móvil estrecho, el anillo encoge para que quepa (WCAG 1.4.10),
  // sin bajar de lo que ocupa la leyenda a lo alto. 6,8 px por letra: lo que mide la letra a 14 px.
  const leyendaW = 22 + Math.max(...cats.map((c) => `${c.etiqueta} ${fmtPct(c.n, T)} (${c.n})`.length)) * 6.8;
  const r = Math.max(40, (cats.length * 30 - 12) / 2, Math.min(comp ? 66 : 110, w / 4.2, (w - 36 - leyendaW) / 2)), cx = r + 6, H = 2 * r + 12;
  const arcos = pie<Cat>().value((c) => c.n).sort(null).padAngle(0.012)(cats);
  const a = arc<(typeof arcos)[number]>().innerRadius(r * 0.64).outerRadius(r).cornerRadius(3);
  const lx = 2 * r + 36;
  return lienzo(
    w,
    H,
    o.titulo,
    ...arcos.map((sec) => s("path", { d: a(sec) ?? "", fill: color(sec.data.color), transform: `translate(${cx},${r + 6})`, "data-info": `${sec.data.etiqueta}: ${sec.data.n} (${fmtPct(sec.data.n, T)})` })),
    s("text", { x: cx, y: r + 10, "text-anchor": "middle", "font-size": r * 0.36, "font-weight": 780, fill: color(o.centro.color), "letter-spacing": -1 }, fmtPct(o.centro.n, T)),
    s("text", { x: cx, y: r + 10 + r * 0.24, "text-anchor": "middle", "font-size": r < 90 ? 11.5 : 13, fill: "var(--gris)" }, ...dosLineas(o.centroTexto ?? o.centro.etiqueta.toLowerCase(), r * 0.9, cx)),
    ...cats.map((c, i) =>
      s(
        "g",
        { "data-info": `${c.etiqueta}: ${c.n}` },
        s("rect", { x: lx, y: r - cats.length * 15 + i * 30, width: 14, height: 14, rx: 4, fill: color(c.color) }),
        s(
          "text",
          { x: lx + 22, y: r - cats.length * 15 + i * 30 + 12, "font-size": 14, fill: "var(--tinta)" },
          `${c.etiqueta} `,
          s("tspan", { "font-weight": 700 }, fmtPct(c.n, T)),
          " ",
          s("tspan", { fill: "var(--gris)" }, `(${c.n})`),
        ),
      ),
    ),
  );
}

export function anillo(el: HTMLElement, cats: Cat[], o: OpcionesAnillo) {
  responsivo(el, (w) => colocar(el, construirAnillo(cats, o, w, compacto(el)), tablaAccesible(o.titulo, ["Respuesta", "Personas", "Porcentaje"], filasCats(cats))));
}

// --- Barras apiladas al 100 % (verticales en pantalla ancha, horizontales en el móvil) --------
export type OpcionesApiladas = { titulo: string; horizontal?: boolean; leyenda: Cat[] };

export function construirApiladas(grupos: Grupo[], o: OpcionesApiladas, w: number, comp = false) {
  const horizontal = o.horizontal || w < 640;
  const etiquetaSeg = (c: Cat, t: number, tam: number) => (pct(c.n, t) >= 9 && tam > 24 ? `${Math.round(pct(c.n, t))} %` : "");
  const tinta = (c: Cat) => (claro(color(c.color)) ? PALETA.tinta : "#fff");
  if (horizontal) {
    const fila = comp ? 34 : 46, etq = Math.min(190, w * 0.36);
    const x = scaleLinear([0, 100], [etq, w - 4]);
    return lienzo(
      w,
      grupos.length * fila,
      o.titulo,
      ...grupos.flatMap((g, i) => {
        const t = total(g.cats);
        let acc = 0;
        const y = i * fila;
        return [
          s("text", { x: etq - 10, y: y + 20, "text-anchor": "end", "font-size": 13.5, fill: "var(--tinta)" }, cabe(g.grupo, etq - 14)),
          s("text", { x: etq - 10, y: y + 36, "text-anchor": "end", "font-size": 11.5, fill: "var(--gris)" }, `n = ${t}`),
          ...g.cats.map((c) => {
            const x0 = x(acc), ancho = x(acc + pct(c.n, t)) - x0;
            acc += pct(c.n, t);
            return s(
              "g",
              { "data-info": `${g.grupo} · ${c.etiqueta}: ${c.n} (${fmtPct(c.n, t)})` },
              s("rect", { x: x0, y: y + 6, width: Math.max(0, ancho - 1.5), height: fila - 14, fill: color(c.color) }),
              s("text", { x: x0 + ancho / 2, y: y + fila / 2 + 3, "text-anchor": "middle", "font-size": 12, "font-weight": 650, fill: tinta(c) }, etiquetaSeg(c, t, ancho)),
            );
          }),
        ];
      }),
    );
  }
  const H = comp ? 250 : 356, m = { t: 8, b: 72, l: 8, r: 8 };
  const x = scaleBand(grupos.map((g) => g.grupo), [m.l, w - m.r]).padding(0.25);
  const y = scaleLinear([0, 100], [H - m.b, m.t]);
  return lienzo(
    w,
    H,
    o.titulo,
    ...grupos.flatMap((g) => {
      const t = total(g.cats);
      let acc = 0;
      const cx = x(g.grupo)! + x.bandwidth() / 2;
      return [
        ...g.cats.map((c) => {
          const y1 = y(acc), y0 = y(acc + pct(c.n, t));
          acc += pct(c.n, t);
          return s(
            "g",
            { "data-info": `${g.grupo} · ${c.etiqueta}: ${c.n} (${fmtPct(c.n, t)})` },
            s("rect", { x: x(g.grupo), y: y0, width: x.bandwidth(), height: Math.max(0, y1 - y0 - 1.5), fill: color(c.color) }),
            s("text", { x: cx, y: (y0 + y1) / 2 + 4, "text-anchor": "middle", "font-size": 12, "font-weight": 650, fill: tinta(c) }, etiquetaSeg(c, t, y1 - y0)),
          );
        }),
        s("text", { x: cx, y: H - m.b + 20, "text-anchor": "middle", "font-size": 13, fill: "var(--tinta)" }, ...dosLineas(g.grupo, x.bandwidth(), cx)),
        s("text", { x: cx, y: H - m.b + (g.grupo.length * 6.6 > x.bandwidth() + 16 ? 52 : 37), "text-anchor": "middle", "font-size": 11.5, fill: "var(--gris)" }, `n = ${t}`),
      ];
    }),
  );
}

export function apiladas(el: HTMLElement, grupos: Grupo[], o: OpcionesApiladas) {
  const cats = o.leyenda.map((c) => c.etiqueta);
  const filas = grupos.map((g) => {
    const t = total(g.cats);
    return [g.grupo, t, ...cats.map((e) => fmtPct(g.cats.find((c) => c.etiqueta === e)?.n ?? 0, t))];
  });
  responsivo(el, (w) => colocar(el, construirApiladas(grupos, o, w, compacto(el)), leyenda(o.leyenda), tablaAccesible(o.titulo, ["Grupo", "n", ...cats], filas)));
}

// --- Mosaico: cada caja, proporcional a sus respuestas, con su icono --------------------------
export function construirMosaico(cats: Cat[], o: { titulo: string }, w: number, comp = false) {
  const T = total(cats);
  const H = comp ? 250 : w < 640 ? 420 : 380;
  const raiz = hierarchy<{ hijos?: Cat[] } & Partial<Cat>>({ hijos: cats }, (d) => d.hijos).sum((d) => d.n ?? 0);
  const hojas = treemap<{ hijos?: Cat[] } & Partial<Cat>>().size([w, H]).paddingInner(3).tile(treemapSquarify.ratio(1.2))(raiz).leaves();
  return lienzo(
    w,
    H,
    o.titulo,
    ...hojas.map((hoja) => {
      const c = hoja.data as Cat, bw = hoja.x1 - hoja.x0, bh = hoja.y1 - hoja.y0;
      const tinta = claro(color(c.color)) ? PALETA.tinta : "#fff";
      const grande = bw > 120 && bh > 70, medio = bw > 54 && bh > 40;
      const tamIcono = Math.min(72, Math.max(18, Math.min(bw, bh) * 0.42));
      const corta = c.etiqueta.length * 7.5 > bw - 16 ? c.etiqueta.slice(0, Math.floor((bw - 16) / 7.5)) + "…" : c.etiqueta;
      return s(
        "g",
        { "data-info": `${c.etiqueta}: ${c.n} (${fmtPct(c.n, T)})` },
        s("rect", { x: hoja.x0, y: hoja.y0, width: bw, height: bh, rx: 8, fill: color(c.color) }),
        medio && s("text", { x: (hoja.x0 + hoja.x1) / 2, y: (hoja.y0 + hoja.y1) / 2 - (grande ? 14 : 4), "font-size": tamIcono, "text-anchor": "middle", "dominant-baseline": "middle" }, c.icono ?? ""),
        grande && s("text", { x: hoja.x0 + 10, y: hoja.y1 - 30, "font-size": 14, "font-weight": 650, fill: tinta }, corta),
        medio && s("text", { x: hoja.x0 + 10, y: hoja.y1 - 10, "font-size": grande ? 22 : 13, "font-weight": 780, fill: tinta }, fmtPct(c.n, T)),
      );
    }),
  );
}

export function mosaico(el: HTMLElement, cats: Cat[], o: { titulo: string }) {
  const T = total(cats);
  responsivo(el, (w) =>
    colocar(
      el,
      construirMosaico(cats, o, w, compacto(el)),
      leyenda(cats.map((c) => ({ ...c, etiqueta: `${c.icono ?? ""} ${c.etiqueta} · ${fmtPct(c.n, T)}` }))),
      tablaAccesible(o.titulo, ["Respuesta", "Personas", "Porcentaje"], filasCats(cats)),
    ),
  );
}
