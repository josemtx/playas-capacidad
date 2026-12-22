// Percepción por zona (SATURACION_WEB y COMODIDAD_WEB de Adrián), con los agregados públicos:
// se elige una zona en el mapa de la zonificación y se ve cuánta gente sentían y cómo de cómodos
// estaban quienes respondieron allí, en total y por franja del día. Solo aparecen las zonas y las
// franjas con al menos 10 respuestas; el detalle por día del piloto no llega a ese mínimo.
import { claveCruce, type Agregados, type Recuento } from "../../datos/agregados.ts";
import { s, tablaAccesible } from "../../graficos/graficos.ts";
import type { ConfigPlaya } from "../../nucleo/config.ts";
import { pregunta, rellenar, type Cuestionario } from "../../nucleo/cuestionario.ts";
import { PALETA, SEMAFORO } from "../../web/paleta.ts";
import { descargaArticulo } from "./articulo.ts";

const TEXTO = ["#fff", PALETA.tinta, PALETA.tinta, PALETA.tinta, "#fff"]; // el de más contraste con cada color del SEMAFORO (≥ 4,5:1)
// Color de la respuesta i de una escala de n (de lo mejor a lo peor), como en el resto del panel.
const tono = (i: number, n: number) => Math.round((i * 4) / Math.max(1, n - 1));
// Opciones de una pregunta (código y nombre), en su orden: las escalas y las franjas salen del cuestionario.
type Escala = { codigo: string; texto: string }[];

const h = <K extends keyof HTMLElementTagNameMap>(etiqueta: K, clase?: string, texto?: string) => {
  const el = document.createElement(etiqueta);
  if (clase) el.className = clase;
  if (texto !== undefined) el.textContent = texto;
  return el;
};

// Barra de una escala (semáforo) con el recuento de cada respuesta.
const barra = (r: Recuento, escala: Escala) => {
  const div = h("div", "escala");
  escala.forEach((e, i) => {
    const k = r.op[e.codigo];
    if (!k) return;
    const tramo = h("span", undefined, String(k));
    tramo.style.flex = String(k);
    tramo.style.background = SEMAFORO[tono(i, escala.length)];
    tramo.style.color = TEXTO[tono(i, escala.length)];
    tramo.title = `${e.texto}: ${k}`;
    div.append(tramo);
  });
  return div;
};

// Proyección plana (equirrectangular con el coseno de la latitud): a la escala de una playa no se
// distingue de Mercator y evita una dependencia.
export type Geometria = { type: string; coordinates: number[][][] | number[][][][] };
const anillos = (g: Geometria) => (g.type === "Polygon" ? (g.coordinates as number[][][]) : g.type === "MultiPolygon" ? (g.coordinates as number[][][][]).flat() : []);
export function proyeccion(encuadre: Geometria[], ancho: number, alto: number, margen = 10) {
  const puntos = encuadre.flatMap((g) => anillos(g).flat());
  const lat = (puntos.reduce((a, p) => a + p[1], 0) / puntos.length) * (Math.PI / 180), k = Math.cos(lat);
  let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const [lon, lat] of puntos) [x0, x1, y0, y1] = [Math.min(x0, lon * k), Math.max(x1, lon * k), Math.min(y0, -lat), Math.max(y1, -lat)];
  const e = Math.min((ancho - 2 * margen) / (x1 - x0), (alto - 2 * margen) / (y1 - y0));
  const [ox, oy] = [(ancho - e * (x1 - x0)) / 2, (alto - e * (y1 - y0)) / 2];
  const camino = (g: Geometria) =>
    anillos(g).map((a) => `M${a.map(([lon, lat]) => `${(ox + (lon * k - x0) * e).toFixed(1)},${(oy + (-lat - y0) * e).toFixed(1)}`).join("L")}Z`).join("");
  // Un grado de latitud, en metros (elipsoide), para la barra de escala.
  return Object.assign(camino, { porMetro: e / (111133 - 560 * Math.cos(2 * lat)) });
}

export function percepcionPorZona(rejilla: Element, ag: Agregados, config: ConfigPlaya, cuestionario: Cuestionario) {
  const escalaDe = (id: string): Escala => (pregunta(cuestionario, id)?.opciones ?? []).map((o) => ({ codigo: o.codigo, texto: rellenar(o.corto ?? o.es, config.playa) }));
  const SAT = escalaDe("saturacion"), COM = escalaDe("comodidad"), FRANJAS = escalaDe("contexto.franja");
  const features = config.unidades.features as unknown as { properties: { codigo: string; nombre: string }; geometry: Geometria }[];
  const zonas = features.filter((f) => ag.zonas[f.properties.codigo]?.saturacion).map((f) => f.properties);
  if (!zonas.length) return;
  const nZonas = zonas.reduce((a, z) => a + ag.zonas[z.codigo].saturacion.n, 0);

  const art = h("article", "tarjeta tarjeta--ancha percepcion");
  art.dataset.tarjeta = "percepcion-zonas";
  const svg = s("svg", { viewBox: "0 0 400 440", role: "img", "aria-label": "Mapa de las zonas de la playa; las zonas con datos se pueden elegir con los botones" });
  const chips = h("div", "chips");
  chips.setAttribute("role", "group");
  chips.setAttribute("aria-label", "Zona");
  const mapa = h("div", "percepcion__mapa");
  mapa.append(svg, chips);
  const datos = h("div", "percepcion__datos");
  const cuerpo = h("div", "percepcion__cuerpo");
  cuerpo.append(mapa, datos);
  const leyenda = h("ul", "leyenda leyenda--fija");
  SAT.forEach((e, i) => {
    const li = h("li");
    const muestra = h("span", "muestra");
    muestra.style.setProperty("--c", SEMAFORO[tono(i, SAT.length)]);
    li.append(muestra, `${e.texto} / ${COM[i].texto.toLowerCase()}`);
    leyenda.append(li);
  });
  art.append(
    h("h3", undefined, "Saturación y comodidad, zona por zona"),
    h("p", "tarjeta__n", `${nZonas} respuestas en ${zonas.length} zonas · solo se muestran zonas y franjas con al menos 10 respuestas`),
    h("p", "tarjeta__destacado", "Elige una zona. Verás cuánta gente sentían a su alrededor y cómo de cómodos estaban quienes respondieron allí, en todo el día y en cada franja."),
    cuerpo,
    leyenda,
    ...descargaArticulo(config, cuestionario),
  );
  rejilla.append(art);
  requestAnimationFrame(() => art.classList.add("visible"));

  const fuera = new Set(config.playa.encuadreSin ?? []);
  const camino = proyeccion(features.filter((f) => !fuera.has(f.properties.codigo)).map((f) => f.geometry), 400, 440);
  const botones = zonas.map((z, i) => {
    const b = h("button", undefined, z.nombre);
    b.type = "button";
    b.dataset.z = String(i);
    chips.append(b);
    return b;
  });

  // Una escala (saturación o comodidad) de una zona: el día entero y cada franja que se publica.
  const escala = (zona: string, p: "saturacion" | "comodidad", opciones: Escala, titulo: string) => {
    const total = ag.zonas[zona][p];
    if (!total) return [];
    const porFranja = ag.cruces[claveCruce({ a: "contexto.franja", b: p, zona })] ?? {};
    // Las franjas de menos de 10 respuestas llegan juntas en «Otro» (con alguna más si hace falta para llegar a 10).
    const filas: [string, Recuento][] = [["Todo el día", total], ...FRANJAS.filter((f) => porFranja[f.codigo]).map((f): [string, Recuento] => [f.texto, porFranja[f.codigo]]), ...(porFranja.Otro ? [["Otras franjas", porFranja.Otro] as [string, Recuento]] : [])];
    const celdas = h("div", "dia__celdas");
    for (const [momento, r] of filas) {
      const celda = h("div", "celda");
      celda.append(h("p", "celda__franja", momento), h("p", "celda__gente", `${r.n} respuestas`), barra(r, opciones));
      celdas.append(celda);
    }
    const nombre = zonas.find((z) => z.codigo === zona)!.nombre;
    return [
      h("h4", undefined, `${titulo} · ${nombre}`),
      celdas,
      ...(porFranja.Otro ? [h("p", "nota", "Las franjas con menos de 10 respuestas van juntas en «Otras franjas», con alguna más si hace falta para llegar a 10.")] : filas.length - 1 < FRANJAS.length ? [h("p", "nota", "Las franjas con menos de 10 respuestas no se muestran.")] : []),
      tablaAccesible(`${titulo} · ${nombre}`, ["Momento", ...opciones.map((o) => o.texto), "Respuestas"], filas.map(([m, r]) => [m, ...opciones.map((o) => r.op[o.codigo] ?? 0), r.n])),
    ];
  };

  const pintar = (i: number) => {
    const z = zonas[i].codigo;
    svg.replaceChildren(
      ...features
        .filter((f) => !fuera.has(f.properties.codigo))
        .map((f) => {
          const elegible = zonas.findIndex((x) => x.codigo === f.properties.codigo);
          const p = s("path", { d: camino(f.geometry), fill: f.properties.codigo === z ? PALETA.azul : elegible >= 0 ? PALETA.azulClaro : PALETA.linea, stroke: "#fff", "stroke-width": 1.5 }, s("title", {}, f.properties.nombre));
          if (elegible >= 0) {
            p.dataset.z = String(elegible);
            p.style.cursor = "pointer";
          }
          return p;
        }),
    );
    botones.forEach((b, j) => b.setAttribute("aria-pressed", String(j === i)));
    datos.replaceChildren(...escala(z, "saturacion", SAT, "Cuánta gente sentían a su alrededor"), ...escala(z, "comodidad", COM, "Cómo de cómodos estaban"));
  };
  art.addEventListener("click", (e) => {
    const t = (e.target as Element).closest<HTMLElement | SVGElement>("[data-z]");
    if (t) pintar(Number(t.dataset.z));
  });
  pintar(0);
}
