// De dónde viene la gente: al hacer scroll se dibujan líneas de flujo de cada barrio (y luego de
// cada municipio) a la playa, más gruesas cuantas más personas vienen de allí.
// Las cifras salen del cruce publicado procedencia × lugar (agregados): los barrios y municipios
// con menos de 5 personas llegan juntos como «Otro» y no tienen línea propia (protocolo §1).
// De las capas de Adrián solo se usa la geometría (config/playas/<id>/geo/).
import { claveCruce } from "../../datos/agregados.ts";
import { capaPlaya } from "../../datos/historia.ts";
import { tablaAccesible } from "../../graficos/graficos.ts";
import { alAcercarse, animar, esMovil, html, lista, pasos, pct, poner } from "../../web/comun.ts";
import { cajaDe, cargarMapa, coordenadas, type Caja } from "../../web/mapa.ts";
import { PALETA } from "../../web/paleta.ts";
import type { Contexto } from "./contexto.ts";

type Lugar = { nombre: string; n: number };
const normalizar = (s: unknown) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
const personas = (n: number) => `${n} ${n === 1 ? "persona" : "personas"}`;
const MISMO = "mismo_municipio", OTRO = "otro_municipio"; // códigos de la pregunta perfil.procedencia
// Líneas naranjas; barrios y municipios en violeta, más intenso cuantas más personas aportan;
// la zona destacada (la Ciudad Baja), en turquesa. Colores que contrastan entre sí y con la ortofoto.
const FLUJO = PALETA.acento, ZONA_POCA = PALETA.azulClaro, ZONA_MUCHA = PALETA.azul, BAJA = "#ffffff";

// Arco suave del origen a la playa (curva cuadrática, en grados: a esta escala basta).
const arco = (o: number[], d: number[], N = 48) => {
  const [mx, my] = [(o[0] + d[0]) / 2, (o[1] + d[1]) / 2];
  const [dx, dy] = [d[0] - o[0], d[1] - o[1]];
  const c = [mx - dy * 0.22, my + dx * 0.22];
  return Array.from({ length: N + 1 }, (_, i) => {
    const t = i / N;
    return [(1 - t) ** 2 * o[0] + 2 * (1 - t) * t * c[0] + t ** 2 * d[0], (1 - t) ** 2 * o[1] + 2 * (1 - t) * t * c[1] + t ** 2 * d[1]];
  });
};

export function procedencia({ id, config, historia, ag }: Contexto) {
  const cont = document.getElementById("mapa-flujos");
  const pasosEl = document.querySelector<HTMLElement>('[data-pasos="procedencia"]');
  const filas = ag?.cruces[claveCruce({ a: "perfil.procedencia", b: "perfil.lugar" })];
  if (!cont || !pasosEl || !ag || !filas || !historia) return;
  const destino = config.playa.centro;
  const { municipio, isla, nombre: playa } = config.playa;
  const zona = historia.procedencia.zona;
  const lugares = (proc: string): Lugar[] => Object.entries(filas[proc]?.op ?? {}).filter(([l]) => l !== "Otro").map(([nombre, n]) => ({ nombre, n })).sort((a, b) => b.n - a.n);
  const barrios = lugares(MISMO), munis = lugares(OTRO);
  const total = ag.total["perfil.procedencia"];
  const nCiudad = total.op[MISMO] ?? 0, nIsla = total.op[OTRO] ?? 0, fuera = total.n - nCiudad - nIsla;
  const otrosBarrios = filas[MISMO]?.op.Otro ?? 0, otrosMunis = filas[OTRO]?.op.Otro ?? 0;
  const [b1, ...resto] = barrios, siguientes = resto.slice(0, 3);
  // Las capas (≈ 300 KB) se piden cuando el mapa se acerca a la pantalla.
  let pedidas: Promise<Awaited<ReturnType<typeof capaPlaya>>[]> | null = null;
  const capas = () => (pedidas ??= Promise.all(["barrios", "municipios", "ciudad_baja", "flujos_barrios", "flujos_municipios"].map((c) => capaPlaya(id, c))));

  // Pasos: el texto se monta ya; la parte de la zona destacada, cuando llegan sus barrios.
  const PASOS = [
    { fase: "Procedencia", titulo: "Un espacio de la ciudad", texto: html`<strong>${pct(nCiudad, total.n)}</strong> de quienes respondieron vive en el propio municipio de ${municipio}. Cada línea une su barrio con ${playa}: cuanto más gruesa, más personas vienen de allí.` },
    { fase: "El barrio vecino", titulo: b1?.nombre ?? "", texto: html`<strong>${personas(b1?.n ?? 0)}</strong>. Es, con diferencia, el barrio que más visitantes aporta: está a un paseo de la playa.` },
    { fase: "Les siguen", titulo: lista(siguientes.map((b) => b.nombre)), texto: html`${siguientes.map((b, i) => html`${i ? " · " : ""}${b.nombre}: <strong>${personas(b.n)}</strong>`)}` },
    { fase: "Toda la ciudad", titulo: `${barrios.length} barrios, y el resto`, texto: html`Otras <strong>${personas(otrosBarrios)}</strong> vienen de barrios con menos de 5 personas cada uno: para proteger su anonimato no se muestran por separado.` },
    { fase: zona.nombre, titulo: zona.titulo, texto: html`<span data-zona-texto></span>` },
    { fase: isla, titulo: "El resto de la isla", texto: html`<strong>${pct(nIsla, total.n)}</strong> viene de otros municipios de ${isla}. ${lista(munis.slice(0, 3).map((m) => `${m.nombre} (${m.n})`))} encabezan la lista; otras ${personas(otrosMunis)} vienen de municipios con menos de 5.` },
    { fase: "Más allá", titulo: "De fuera de la isla", texto: html`Y <strong>${pct(fuera, total.n)}</strong> viene de fuera de ${isla}: de otras islas, del resto de España o de otros países.` },
  ];
  poner(pasosEl, html`${PASOS.map((p) => html`<article class="paso"><p class="paso__fase">${p.fase}</p><h3>${p.titulo}</h3><p>${p.texto}</p></article>`)}`);
  pasosEl.append(
    tablaAccesible(`Lugares de procedencia (los de menos de 5 personas, como «otros»)`, ["Lugar", "Personas"], [
      ...barrios.map((b) => [`${b.nombre} (${municipio})`, b.n]),
      [`Otros barrios de ${municipio}`, otrosBarrios],
      ...munis.map((m) => [m.nombre, m.n]),
      [`Otros municipios de ${isla}`, otrosMunis],
      [`Fuera de ${isla}`, fuera],
    ]),
  );
  let paso = 0;
  let redibujar = (_cambiaVista: boolean) => {};
  pasos(pasosEl, (i) => {
    const cambiaVista = (paso >= 5) !== (i >= 5);
    paso = i;
    redibujar(cambiaVista);
  });
  alAcercarse(pasosEl, () => capas().then(([, , baja]) => {
    const enZona = new Set(baja.features.map((f) => normalizar(f.properties.nombre)));
    const deZona = barrios.filter((b) => enZona.has(normalizar(b.nombre)));
    const n = deZona.reduce((a, b) => a + b.n, 0);
    const el = pasosEl.querySelector("[data-zona-texto]");
    // «Al menos»: algunos de sus barrios pueden estar dentro de «Otro».
    if (el) poner(el, html`Los barrios de la ${zona.nombre} aportan <strong>al menos ${pct(n, nCiudad)}</strong> de las personas de la ciudad (${n} de ${nCiudad}), quizá por su cercanía y su mejor conexión en transporte público.`);
  }));

  alAcercarse(cont, async () => {
    const [[barriosFC, munisFC, baja, fBarrios, fMunis], gl] = await Promise.all([capas(), cargarMapa()]);
    const { MapaGL, Marker, estiloOrto, vigilarOrto } = gl;
    type Expr = import("../../web/mapa-gl.ts").ExpressionSpecification;
    type Fuente = import("../../web/mapa-gl.ts").GeoJSONSource;
    const mapa = new MapaGL({ container: cont, style: estiloOrto(), locale: { "Map.Title": "Mapa de dónde vienen quienes la visitan" }, bounds: cajaDe(coordenadas({ coordinates: barriosFC.features.map((f) => f.geometry.coordinates) })), fitBoundsOptions: { padding: 40 }, attributionControl: false, fadeDuration: 0, interactive: false });
    vigilarOrto(mapa);
    const vistaCiudad = (): Caja => cajaDe([...coordenadas({ coordinates: fBarrios.features.map((f) => f.geometry.coordinates) }), destino]);
    const vistaIsla = (): Caja => cajaDe([...coordenadas({ coordinates: munisFC.features.map((f) => f.geometry.coordinates) }), destino]);
    // De las dos puntas de cada línea de Adrián, el origen es la más lejana a la playa.
    const origen = (g: { coordinates: unknown }) => {
      const c = coordenadas(g);
      const lejos = (p: number[]) => (p[0] - destino[0]) ** 2 + (p[1] - destino[1]) ** 2;
      return lejos(c[0]) > lejos(c.at(-1)!) ? c[0] : c.at(-1)!;
    };
    const cB = new Map(barrios.map((b) => [normalizar(b.nombre), b.n])), cM = new Map(munis.map((m) => [normalizar(m.nombre), m.n]));
    // Una línea por lugar publicado (barrio o municipio), con su origen y su recuento.
    const lineas = [
      ...fBarrios.features.map((f) => ({ clave: normalizar(f.properties.nombre), escala: "barrio", o: origen(f.geometry) })),
      ...fMunis.features.map((f) => ({ clave: normalizar(f.properties.nombre), escala: "municipio", o: origen(f.geometry) })),
    ].map((l) => ({ ...l, ruta: arco(l.o, destino), n: (l.escala === "barrio" ? cB : cM).get(l.clave) ?? 0, avance: 0, meta: 0 }));
    const datosLineas = () => ({
      type: "FeatureCollection",
      features: lineas
        .filter((l) => l.n && l.avance > 0)
        .sort((a, b) => a.n - b.n)
        .map((l) => ({ type: "Feature", properties: { n: l.n, escala: l.escala }, geometry: { type: "LineString", coordinates: l.ruta.slice(0, Math.max(2, Math.ceil(l.avance * l.ruta.length))) } })),
    });
    const zonas = (fc: typeof barriosFC, encendidas: Set<string>, cuenta: Map<string, number>) => ({
      ...fc,
      features: fc.features.map((f) => ({ ...f, properties: { ...f.properties, n: cuenta.get(normalizar(f.properties.nombre)) ?? 0, on: encendidas.has(normalizar(f.properties.nombre)) ? 1 : 0 } })),
    });

    let marcas: InstanceType<typeof Marker>[] = [];
    // El rótulo va a la derecha del punto, salvo que no quepa (≈ 7,5 px por letra).
    const lado = (lngLat: number[], texto: string) => (mapa.project(lngLat as [number, number]).x + 14 + Math.min(texto.length * 7.5, 150) > cont.clientWidth ? "right" : "left");
    const etiqueta = (lngLat: number[], texto: string, clase = "", anchor: "left" | "right" | "center" = lado(lngLat, texto)) => {
      const el = document.createElement("span");
      el.className = `mapa-etiqueta ${clase}`;
      el.textContent = texto;
      return new Marker({ element: el, anchor, offset: [anchor === "left" ? 10 : anchor === "right" ? -12 : 0, 0] }).setLngLat(lngLat as [number, number]).addTo(mapa);
    };
    const linea = (clave: string) => lineas.find((l) => l.clave === clave);

    let cancelar = () => {};
    const pintar = () => {
      if (!mapa.getSource("flujos")) return;
      const top = [b1, ...siguientes].filter(Boolean).map((b) => normalizar(b.nombre));
      const verB = paso === 0 ? [] : paso === 1 ? top.slice(0, 1) : paso === 2 ? top : [...cB.keys()];
      const verM = paso >= 5 ? [...cM.keys()] : [];
      lineas.forEach((l) => (l.meta = (l.escala === "barrio" ? verB : verM).includes(l.clave) ? 1 : 0));
      (mapa.getSource("barrios") as Fuente).setData(zonas(barriosFC, new Set(verB), cB) as never);
      (mapa.getSource("municipios") as Fuente).setData(zonas(munisFC, new Set(verM), cM) as never);
      for (const capa of ["ciudad-baja", "ciudad-baja-relleno"]) mapa.setLayoutProperty(capa, "visibility", paso === 4 ? "visible" : "none");
      mapa.setPaintProperty("flujos-barrio", "line-opacity", paso >= 5 ? 0.35 : 0.95);
      // Las líneas nuevas se dibujan desde su origen; las que sobran se recogen.
      const desde = lineas.map((l) => l.avance);
      cancelar();
      cancelar = animar(1600, (k) => {
        lineas.forEach((l, i) => (l.avance = desde[i] + (l.meta - desde[i]) * k));
        (mapa.getSource("flujos") as Fuente).setData(datosLineas() as never);
      });
      // Rótulos
      marcas.forEach((m) => m.remove());
      marcas = [etiqueta(destino, playa, "mapa-etiqueta--destino", "right")]; // a su izquierda está el mar
      const nombres = paso === 1 || paso === 2 ? barrios.filter((b) => verB.includes(normalizar(b.nombre))) : paso >= 5 ? munis.slice(0, paso === 5 ? 3 : 0) : [];
      nombres.forEach((x) => {
        const l = linea(normalizar(x.nombre));
        if (l) marcas.push(etiqueta(l.o, `${x.nombre} · ${x.n}`));
      });
      if (paso === 4) {
        const c = cajaDe(coordenadas({ coordinates: baja.features.map((f) => f.geometry.coordinates) }));
        marcas.push(etiqueta([(c[0] + c[2]) / 2, (c[1] + c[3]) / 2], zona.nombre, "mapa-etiqueta--zona", "center"));
      }
    };

    mapa.on("load", () => {
      const vacio = { type: "FeatureCollection", features: [] } as never;
      const encendida: Expr = ["case", ["==", ["get", "on"], 1], 0.72, 0];
      const tono: Expr = ["interpolate", ["linear"], ["get", "n"], 1, ZONA_POCA, 30, ZONA_MUCHA];
      for (const [capa, fc] of [["barrios", barriosFC], ["municipios", munisFC]] as const) {
        mapa.addSource(capa, { type: "geojson", data: fc as never });
        mapa.addLayer({ id: `${capa}-relleno`, type: "fill", source: capa, paint: { "fill-color": tono, "fill-opacity": encendida } });
        mapa.addLayer({ id: `${capa}-borde`, type: "line", source: capa, paint: { "line-color": PALETA.tinta, "line-opacity": 0.55, "line-width": 0.7 } });
      }
      mapa.addSource("ciudad-baja", { type: "geojson", data: baja as never });
      mapa.addLayer({ id: "ciudad-baja-relleno", type: "fill", source: "ciudad-baja", layout: { visibility: "none" }, paint: { "fill-color": BAJA, "fill-opacity": 0.35 } });
      mapa.addLayer({ id: "ciudad-baja", type: "line", source: "ciudad-baja", layout: { visibility: "none", "line-join": "round" }, paint: { "line-color": BAJA, "line-width": 3 } });
      mapa.addSource("flujos", { type: "geojson", data: vacio });
      const ancho: Expr = ["interpolate", ["linear"], ["get", "n"], 1, 1.6, 30, 15];
      for (const escala of ["barrio", "municipio"]) {
        const filtro: Expr = ["==", ["get", "escala"], escala];
        mapa.addLayer({ id: `flujos-${escala}-sombra`, type: "line", source: "flujos", filter: filtro, layout: { "line-cap": "round" }, paint: { "line-color": PALETA.tinta, "line-opacity": 0.55, "line-width": ["+", ancho, 3] } });
        mapa.addLayer({ id: `flujos-${escala}`, type: "line", source: "flujos", filter: filtro, layout: { "line-cap": "round" }, paint: { "line-color": FLUJO, "line-opacity": 0.95, "line-width": ancho } });
      }
      mapa.addSource("destino", { type: "geojson", data: { type: "Point", coordinates: destino } });
      mapa.addLayer({ id: "destino", type: "circle", source: "destino", paint: { "circle-radius": 7, "circle-color": "#ffffff", "circle-stroke-color": PALETA.azul, "circle-stroke-width": 3 } });
      redibujar = (cambiaVista) => {
        pintar();
        if (cambiaVista) mapa.fitBounds(paso >= 5 ? vistaIsla() : vistaCiudad(), { padding: esMovil() ? { top: 30, bottom: 130, left: 12, right: 12 } : 60, duration: 2400 });
      };
      redibujar(paso >= 5);
    });
  });
}
