// Mapa de conflictos (SIG participativo): un punto numerado por conflicto visible; al pulsarlo se
// abre su ficha con su estado, sus fechas, la descripción y las citas publicadas (sin sexo ni edad).
// Los que llegan por avisos sin sitio exacto se dibujan con su zona entera; los resueltos, en gris y
// al final (ADR-022). Si la playa admite avisos, se enlaza su formulario.
// Datos: v_conflictos_publicos y v_citas_publicas (datos/playas/<id>.json). Los conflictos de
// categorías sensibles no tienen punto ni ficha: solo se cuentan por zona (protocolo §1).
// Nombre corto y color de los conflictos del estudio: taxonomia.json (conflictosEstudio).
// [Pendiente B-16] Fotos de campo: se publicarán tras revisar caras y matrículas (protocolo §3).
import type { ConflictoPublico } from "../../datos/agregados.ts";
import { colorDe, delEstudio, estadoDe, resuelto } from "../../nucleo/conflictos.ts";
import { alAcercarse, esMovil, html, poner } from "../../web/comun.ts";
import { cajaDe, cargarMapa, coordenadas, type Caja } from "../../web/mapa.ts";
import { PALETA } from "../../web/paleta.ts";
import type { Contexto } from "./contexto.ts";

type Geometria = { type: string; coordinates?: unknown; geometries?: Geometria[] };
type Tipo = "punto" | "zona" | "linea";
type Grupo = Tipo | "resuelto";
type Conflicto = { id: string; tipo: Tipo; grupo: Grupo; num: number; corto: string; etiqueta: string; estado: [string, string]; texto: string; color: string; citas: string[]; pins: number[][]; partes: Geometria[] };

const GRUPOS: { tipo: Grupo; titulo: string }[] = [
  { tipo: "punto", titulo: "Puntos de conflicto" },
  { tipo: "zona", titulo: "Zonas de conflicto" },
  { tipo: "linea", titulo: "Líneas de conflicto" },
  { tipo: "resuelto", titulo: "Resueltos" },
];
const ETIQUETA: Record<Tipo, string> = { punto: "Punto de conflicto", zona: "Zona de conflicto", linea: "Línea de conflicto" };

// Las geometrías simples de una (MultiPoint → puntos, GeometryCollection → sus partes…).
const partes = (g: Geometria): Geometria[] =>
  g.type === "GeometryCollection"
    ? (g.geometries ?? []).flatMap(partes)
    : g.type.startsWith("Multi")
      ? (g.coordinates as unknown[]).map((c) => ({ type: g.type.slice(5), coordinates: c }))
      : [g];
const tipoDe = (ps: Geometria[]): Tipo => (ps.every((p) => p.type === "Point") ? "punto" : ps.some((p) => p.type === "Polygon") ? "zona" : "linea");
// Centro de un polígono (centroide del anillo exterior mayor) o punto medio de la línea más larga.
const centro = (ps: Geometria[]): number[] => {
  const lineas = ps.filter((p) => p.type === "LineString").map((p) => p.coordinates as number[][]);
  if (lineas.length) {
    const larga = lineas.reduce((a, b) => (b.length > a.length ? b : a));
    return larga[Math.floor(larga.length / 2)];
  }
  const anillo = ps.filter((p) => p.type === "Polygon").map((p) => (p.coordinates as number[][][])[0]).reduce((a, b) => (b.length > a.length ? b : a));
  let [x, y, area] = [0, 0, 0];
  for (let i = 0; i < anillo.length - 1; i++) {
    const [[x0, y0], [x1, y1]] = [anillo[i], anillo[i + 1]];
    const k = x0 * y1 - x1 * y0;
    [x, y, area] = [x + (x0 + x1) * k, y + (y0 + y1) * k, area + k];
  }
  return [x / (3 * area), y / (3 * area)];
};
const claro = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return 0.299 * r + 0.587 * g + 0.114 * b > 150;
};

export function conflictos({ config, datos }: Contexto) {
  const cont = document.getElementById("mapa-conflictos");
  const panel = document.querySelector<HTMLElement>("[data-conflictos]");
  if (!cont || !panel) return;
  // Enlace al formulario de avisos (playas/<id>/reportar/, desde su estudio), solo si la playa los admite.
  const avisar = config.playa.reportes?.abierto ? html`<p><a class="boton boton--primario boton--pequeno" href="../reportar/">Avisar de un problema</a></p>` : "";
  if (!datos.conflictos.length) {
    cont.closest<HTMLElement>(".conflictos__mapa")!.hidden = true;
    return void poner(panel, html`<p class="conflictos__ayuda">Todavía no hay conflictos publicados en esta playa. Si ves un problema, avísanos: una persona del equipo lo revisará.</p>${avisar}`);
  }
  const t = config.taxonomia;
  const fichas = t.conflictosEstudio ?? [];
  const nombreZona = new Map(config.unidades.features.map((f) => [f.properties.codigo, f.properties.nombre]));
  const orden = (k: ConflictoPublico) => {
    const i = fichas.findIndex((f) => k.fuente === `estudio:${f.id}`);
    return i < 0 ? fichas.length + k.id : i;
  };
  const lista: Conflicto[] = [...datos.conflictos]
    .sort((a, b) => orden(a) - orden(b))
    .map((k) => {
      const ps = partes(k.geometria as Geometria), tipo = tipoDe(ps);
      return {
        id: String(k.id), tipo, grupo: resuelto(k) ? "resuelto" : tipo, num: 0, corto: delEstudio(k, t)?.corto ?? k.titulo,
        etiqueta: k.aproximado ? `Sitio: zona ${nombreZona.get(k.unidad ?? "") ?? k.unidad} (sin punto exacto)` : ETIQUETA[tipo],
        estado: estadoDe(k, t), texto: k.descripcion ?? "", citas: k.citas, color: colorDe(k, t), partes: ps,
        pins: tipo === "punto" ? ps.map((p) => p.coordinates as number[]) : [centro(ps)],
      } satisfies Conflicto;
    });
  // Numeración en el orden de la lista: puntos, zonas, líneas y, al final, los resueltos.
  GRUPOS.flatMap((g) => lista.filter((c) => c.grupo === g.tipo)).forEach((c, i) => (c.num = i + 1));
  lista.sort((a, b) => a.num - b.num);
  const porId = new Map(lista.map((c) => [c.id, c]));
  const sensibles = datos.conflictosPorZona.filter((z) => z.sensible);
  const nSensibles = sensibles.reduce((a, z) => a + z.conflictos, 0), uno = nSensibles === 1;
  const pin = (c: Conflicto, extra = "") => html`<span class="pin ${extra}" style="--c:${c.color};--t:${claro(c.color) ? PALETA.tinta : "#fff"}">${c.num}</span>`;

  let elegido: string | null = null;
  let alElegir = (_id: string | null) => {};
  const elegir = (id: string | null) => {
    elegido = id;
    pintarPanel();
    alElegir(id);
  };

  const pintarPanel = () => {
    const c = elegido ? porId.get(elegido) : null;
    if (!c) {
      poner(
        panel,
        html`<p class="conflictos__ayuda">Pulsa un punto del mapa, o un conflicto de la lista, para ver el detalle.</p>${avisar}${GRUPOS.filter((g) => lista.some((x) => x.grupo === g.tipo)).map(
          (g) => html`<h3 class="conflictos__grupo">${g.titulo}</h3><ul class="conflictos__lista">${lista
            .filter((x) => x.grupo === g.tipo)
            .map((x) => html`<li><button type="button" data-id="${x.id}">${pin(x, "pin--mini")}<span>${x.corto}</span></button></li>`)}</ul>`,
        )}${
          sensibles.length
            ? html`<p class="nota">Además, ${uno ? "1 conflicto de una categoría sensible solo se publica" : `${nSensibles} conflictos de categorías sensibles solo se publican`} como recuento por zona, sin punto ni foto: ${sensibles.map((z, i) => html`${i ? "; " : ""}${z.nombre.toLowerCase()} (${nombreZona.get(z.unidad) ?? "sin zona"}: ${z.conflictos})`)}.</p>`
            : ""
        }`,
      );
      return;
    }
    const lugares = c.pins.length > 1 ? ` · en ${c.pins.length} lugares` : "";
    poner(
      panel,
      html`<button type="button" class="conflictos__volver" data-volver>← Todos los conflictos</button>
      <p class="conflictos__tipo">${pin(c, "pin--mini")} ${c.etiqueta}${lugares}</p>
      <h3 class="conflictos__titulo">${c.corto}</h3>
      <p class="conflictos__estado"><strong>${c.estado[0]}</strong><br />${c.estado[1]}</p>
      ${c.texto ? html`<p>${c.texto}</p>` : ""}
      ${c.citas.length ? html`<h4>Lo que dicen quienes la visitan</h4>${c.citas.map((x) => html`<blockquote class="conflictos__cita"><p>«${x}»</p></blockquote>`)}` : ""}`,
    );
  };
  panel.addEventListener("click", (e) => {
    const b = (e.target as Element).closest<HTMLElement>("[data-id], [data-volver]");
    if (!b) return;
    elegir(b.dataset.id ?? null);
    if (esMovil() && b.dataset.id) cont.scrollIntoView({ block: "start" }); // suave o no, según la hoja de estilos (respeta «reducir movimiento»)
  });
  addEventListener("keydown", (e) => e.key === "Escape" && elegido && elegir(null));
  pintarPanel();

  alAcercarse(cont, async () => {
    const { MapaGL, Marker, NavigationControl, estiloOrto, vigilarOrto } = await cargarMapa();
    type Expr = import("../../web/mapa-gl.ts").ExpressionSpecification;
    // Encuadre inicial: los puntos y las zonas (las líneas pueden ocupar toda la ladera y salirse).
    const todo: Caja = cajaDe(lista.flatMap((c) => [...c.pins, ...(c.tipo === "zona" ? c.partes.flatMap((p) => coordenadas(p)) : [])]));
    const margen = () => (esMovil() ? 30 : 60);
    const mapa = new MapaGL({ container: cont, style: estiloOrto(), locale: { "Map.Title": "Mapa interactivo: puntos, líneas y zonas de conflicto" }, bounds: todo, fitBoundsOptions: { padding: margen() }, attributionControl: false, fadeDuration: 0, cooperativeGestures: true, dragRotate: false, pitchWithRotate: false });
    vigilarOrto(mapa);
    mapa.addControl(new NavigationControl({ showCompass: false }), "top-right");
    mapa.touchZoomRotate.disableRotation();

    // Zonas y líneas, siempre visibles en suave; la elegida, intensa.
    const fc = (tipo: Tipo) => ({ type: "FeatureCollection", features: lista.filter((c) => c.tipo === tipo).flatMap((c) => c.partes.filter((p) => p.type !== "Point").map((p) => ({ type: "Feature", properties: { id: c.id, color: c.color }, geometry: p }))) }) as never;
    const segun = (si: number, no: number): Expr => ["case", ["==", ["get", "id"], elegido ?? ""], si, no];
    const pintarCapas = () => {
      if (!mapa.getLayer("zonas-relleno")) return;
      mapa.setPaintProperty("zonas-relleno", "fill-opacity", elegido ? segun(0.6, 0.12) : 0.3);
      mapa.setPaintProperty("zonas-borde", "line-width", segun(3, 1.5));
      mapa.setPaintProperty("lineas", "line-width", segun(4.5, 2.5));
      mapa.setPaintProperty("lineas", "line-opacity", elegido ? segun(1, 0.4) : 0.9);
    };
    mapa.on("load", () => {
      mapa.addSource("zonas", { type: "geojson", data: fc("zona") });
      mapa.addSource("lineas", { type: "geojson", data: fc("linea") });
      mapa.addLayer({ id: "zonas-relleno", type: "fill", source: "zonas", paint: { "fill-color": ["get", "color"], "fill-opacity": 0.3 } });
      mapa.addLayer({ id: "zonas-borde", type: "line", source: "zonas", paint: { "line-color": ["get", "color"], "line-width": 1.5 } });
      mapa.addLayer({ id: "lineas", type: "line", source: "lineas", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": ["get", "color"], "line-width": 2.5, "line-dasharray": [2, 1.2] } });
      pintarCapas();
    });
    mapa.on("click", "zonas-relleno", (e) => {
      const id = e.features?.[0]?.properties?.id as string | undefined;
      if (id) elegir(String(id));
    });
    mapa.on("mouseenter", "zonas-relleno", () => (mapa.getCanvas().style.cursor = "pointer"));
    mapa.on("mouseleave", "zonas-relleno", () => (mapa.getCanvas().style.cursor = ""));

    // Un botón por lugar (los conflictos con varios lugares tienen varios puntos con el mismo número).
    const botones = lista.flatMap((c) =>
      c.pins.map((p) => {
        const el = document.createElement("button");
        el.type = "button";
        el.className = "pin pin--mapa";
        el.style.setProperty("--c", c.color);
        el.style.setProperty("--t", claro(c.color) ? PALETA.tinta : "#fff");
        el.textContent = String(c.num);
        el.setAttribute("aria-label", `${c.num}. ${c.corto}`);
        el.addEventListener("click", (e) => {
          e.stopPropagation();
          elegir(c.id);
        });
        // MapLibre coloca el marcador con `transform`: el botón va dentro para poder agrandarlo.
        const caja = document.createElement("div");
        caja.append(el);
        new Marker({ element: caja }).setLngLat(p as [number, number]).addTo(mapa);
        return { el, caja, id: c.id };
      }),
    );

    alElegir = (id) => {
      botones.forEach((b) => {
        b.el.classList.toggle("pin--activo", b.id === id);
        b.el.classList.toggle("pin--atenuado", !!id && b.id !== id);
        b.caja.style.zIndex = b.id === id ? "2" : "";
      });
      pintarCapas();
      const c = id ? porId.get(id) : null;
      const caja = c ? cajaDe([...c.pins, ...c.partes.flatMap((p) => coordenadas(p))]) : todo;
      mapa.fitBounds(caja, { padding: margen() + 20, maxZoom: 16.5, duration: 1200 });
    };
  });
}
