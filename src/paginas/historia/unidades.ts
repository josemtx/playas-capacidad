// Las unidades ambientales «como capas de la tierra»: al hacer scroll, cada unidad se eleva en 3D
// sobre la ortofoto, del mar a la ladera, y su ficha muestra cuánta gente cabe.
// Unidades, colores y capacidades: configuración (unidades.geojson y capacidad.json); el orden y
// los textos de cada paso: historia.json o, en la ficha genérica, una unidad por paso con su nota.
import type { Unidad } from "../../nucleo/config.ts";
import { alAcercarse, animar, esMovil, html, numeroES, pasos, poner, type Html } from "../../web/comun.ts";
import { cajaDe, cargarMapa, coordenadas, type Caja } from "../../web/mapa.ts";
import { PALETA } from "../../web/paleta.ts";
import type { Contexto } from "./contexto.ts";

const fila = (etiqueta: string, valor: number, max: number, efectiva = false) => {
  const ancho = `${((100 * valor) / max).toFixed(1)}%`;
  return html`<div class="cifra-fila${efectiva ? " cifra-fila--efectiva" : ""}"><span>${etiqueta}</span><b>${numeroES(valor)}</b><div class="barra" style="color:${efectiva ? "var(--azul)" : "var(--linea)"}"><i style="width:${ancho}"></i></div></div>`;
};

// «C.1 · Plataforma de madera…» para las partes de una unidad; «Uso: bicicleta» para sus usos.
const etiquetaUso = (u: Unidad, id: string, nombre: string) =>
  u.usos.length < 2 ? null : /^[A-Z]\d?\.\d+$/.test(id) ? `${id} · ${nombre}` : `Uso: ${nombre.toLowerCase()}`;

const ficha = (unidades: Unidad[], varias: boolean): Html =>
  html`${unidades.map(
    (u) => html`<div class="cifras-unidad"><span class="chip-unidad" style="--c:${u.color}"><i></i>${varias ? u.nombre : `Zona ${u.codigo}`}</span>${
      u.usos.length
        ? u.usos.map((x) => {
            const etq = etiquetaUso(u, x.id, x.nombre);
            return html`${etq ? html`<p class="cifras-unidad__uso">${etq}</p>` : ""}${fila("Por espacio", x.ccf, x.ccf)}${fila("Con el tiempo y el terreno", x.ccr, x.ccf)}${fila("Con los servicios de hoy", x.cce, x.ccf, true)}`;
          })
        : html`<p class="nota">${u.nota ?? "Sin cálculo"}</p>`
    }</div>`,
  )}`;

export function unidades({ config, historia }: Contexto) {
  const cont = document.getElementById("mapa-unidades");
  const pasosEl = document.querySelector('[data-pasos="unidades"]');
  if (!cont || !pasosEl) return;
  const porCodigo = new Map(config.capacidad.unidades.map((u) => [u.codigo, u]));
  const PASOS =
    historia?.unidades ?? config.capacidad.unidades.map((u) => ({ codigos: [u.codigo], titulo: u.nombre, texto: u.nota ?? `Usos: ${u.usos.map((x) => x.nombre.toLowerCase()).join(", ")}.` }));
  const de = (cods: string[]) => cods.map((c) => porCodigo.get(c)).filter((u): u is Unidad => !!u);
  // Altura en el mapa (m): escalonada en el orden del recorrido, del mar a la ladera, como estratos.
  const ALTURA: Record<string, number> = Object.fromEntries(PASOS.flatMap((p) => p.codigos).map((c, i) => [c, 4 + 5 * i]));
  const COLOR: Record<string, string> = Object.fromEntries(config.capacidad.unidades.map((u) => [u.codigo, u.color]));

  poner(
    pasosEl,
    html`<article class="paso"><p class="paso__fase">Las zonas</p><h3>${config.unidades.features.length} zonas</h3><p>Cada zona agrupa una porción de ${config.playa.nombre} con características y usos parecidos. ${historia ? "Vamos a recorrerlas del mar a la ladera." : "Vamos a recorrerlas una a una."}</p></article>${PASOS.map(
      (p) => html`<article class="paso"><p class="paso__fase">Zona ${p.codigos.join(" y ")}</p><h3>${p.titulo}</h3><p>${p.texto}</p>${ficha(de(p.codigos), p.codigos.length > 1)}</article>`,
    )}<article class="paso"><p class="paso__fase">Todas juntas</p><h3>${config.playa.nombre}, pieza a pieza</h3><p>Ahora puedes tocar cualquier zona del mapa para ver su ficha.</p><div data-ficha-libre><p class="nota">Toca una zona del mapa.</p></div></article>`,
  );

  const zonas = config.unidades;
  const cajas: Record<string, Caja> = {};
  zonas.features.forEach((f) => (cajas[f.properties.codigo] = cajaDe(coordenadas(f.geometry))));
  const unir = (cods: string[]): Caja => cajaDe(cods.flatMap((c) => [[cajas[c][0], cajas[c][1]], [cajas[c][2], cajas[c][3]]]));
  const todas = Object.keys(cajas);

  alAcercarse(cont, async () => {
    const { MapaGL, estiloOrto, vigilarOrto } = await cargarMapa();
    type Expr = import("../../web/mapa-gl.ts").ExpressionSpecification;
    const mapa = new MapaGL({ container: cont, style: estiloOrto(), locale: { "Map.Title": "Mapa de las zonas" }, bounds: unir(todas), fitBoundsOptions: { padding: 40 }, pitch: 55, bearing: 40, attributionControl: false, fadeDuration: 0 });
    vigilarOrto(mapa);
    // Sin gestos (el scroll es de la página), pero con clics para la ficha final.
    mapa.scrollZoom.disable();
    mapa.dragPan.disable();
    mapa.dragRotate.disable();
    mapa.touchZoomRotate.disable();
    mapa.doubleClickZoom.disable();
    mapa.keyboard.disable();

    const alturas: Record<string, number> = Object.fromEntries(todas.map((c) => [c, 0]));
    let visibles: string[] = [];
    let activas: string[] = [];
    const expr = (valores: Record<string, number | string>, defecto: number | string) => ["match", ["get", "codigo"], ...Object.entries(valores).flat(), defecto] as unknown as Expr;
    const pintar = () => {
      if (!mapa.getLayer("unidades-3d")) return;
      mapa.setPaintProperty("unidades-3d", "fill-extrusion-height", expr(alturas, 0));
      mapa.setFilter("unidades-3d", ["in", ["get", "codigo"], ["literal", visibles]]);
      mapa.setFilter("unidades-borde", ["in", ["get", "codigo"], ["literal", activas]]);
    };
    mapa.on("load", () => {
      mapa.addSource("zonas", { type: "geojson", data: zonas as never });
      mapa.addLayer({ id: "unidades-3d", type: "fill-extrusion", source: "zonas", paint: { "fill-extrusion-color": expr(COLOR, PALETA.linea), "fill-extrusion-height": 0, "fill-extrusion-opacity": 0.92 } });
      mapa.addLayer({ id: "unidades-borde", type: "line", source: "zonas", paint: { "line-color": "#ffffff", "line-width": 3 }, filter: ["in", ["get", "codigo"], ["literal", []]] });
      pintar();
    });

    let cancelar = () => {};
    const ir = (cods: string[], suben: string[]) => {
      activas = cods;
      visibles = [...new Set([...visibles, ...suben])];
      const desde = { ...alturas };
      cancelar();
      cancelar = animar(1200, (t) => {
        suben.forEach((c) => (alturas[c] = desde[c] + ((ALTURA[c] ?? 10) - desde[c]) * t));
        pintar();
      });
      mapa.fitBounds(unir(cods.length ? cods : todas), { padding: esMovil() ? 30 : 80, pitch: cods.length ? 55 : 45, bearing: 40, duration: 1600, maxZoom: 16.6 });
    };
    pasos(pasosEl, (i) => {
      if (i === 0) ir([], []);
      else if (i <= PASOS.length) ir(PASOS[i - 1].codigos, PASOS.slice(0, i).flatMap((p) => p.codigos));
      else ir([], todas);
    });

    const libre = pasosEl.querySelector("[data-ficha-libre]");
    mapa.on("click", "unidades-3d", (e) => {
      const cod = (e.features?.[0]?.properties as { codigo?: string } | undefined)?.codigo;
      if (!cod || !libre) return;
      const paso = PASOS.find((p) => p.codigos.includes(cod));
      poner(libre, html`<h3 class="ficha-libre__titulo">${paso?.titulo ?? cod}</h3>${ficha(de([cod]), false)}`);
      activas = [cod];
      pintar();
    });
    mapa.on("mouseenter", "unidades-3d", () => (mapa.getCanvas().style.cursor = "pointer"));
    mapa.on("mouseleave", "unidades-3d", () => (mapa.getCanvas().style.cursor = ""));
  });
}
