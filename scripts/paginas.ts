// Páginas de la web (#6 del handoff, ADR-023). Al arrancar Vite (desarrollo y compilación) se generan
// desde la configuración (config/web/ y config/playas/<id>/) y las plantillas comunes de src/paginas/,
// fuera de git. Añadir una playa = crear su carpeta de configuración: no se toca src/ ni vite.config.ts.
//   index.html                        la portada: presenta el proyecto y lleva a cada playa
//   proyecto/index.html               «El proyecto»: de dónde viene, cómo se hace, privacidad y equipo
//   playas/<id>/index.html            la página corta de la playa: cifras, cuatro apartados y participar
//   playas/<id>/estudio/index.html    su estudio completo: su historia (si tiene historia.html) o su ficha
//   playas/<id>/datos/index.html      su panel de datos («Qué opina quien la visita»)
//   playas/<id>/encuesta/index.html   su formulario de encuesta, si tiene una campaña (campanas/)
//   playas/<id>/reportar/index.html   su formulario para avisar de un problema, si tiene «reportes» en playa.json
//   gestion/index.html                el panel de gestión del personal técnico (uno para todas)
// La ficha (src/paginas/ficha/) solo lleva las secciones de las que la playa tiene datos públicos.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Agregados, DatosPlaya } from "../src/datos/agregados.ts";
import type { Historia } from "../src/datos/historia.ts";
import { enFrase, zonaCapacidad, type Playa } from "../src/nucleo/config.ts";
import { N_MINIMO, wilson } from "../src/nucleo/estadistica.ts";
import type { DatosEncuesta } from "../src/nucleo/encuesta.ts";
import { xyDe, type DatosReporte } from "../src/nucleo/reporte.ts";
import { isoDe } from "../src/nucleo/lugares.ts";
import { area, simplificarAnillo, svgZonas } from "./mapa-zonas.ts";
import { idsCampanas, idsPlayas, leerCampana, leerCuestionario, leerLugares, leerPlaya, RAIZ_PLAYAS } from "./playas.ts";

export const SALIDA = "playas";
const leer = (ruta: string) => readFileSync(ruta, "utf-8");
const sinComentarioInicial = (s: string) => s.replace(/^<!--[\s\S]*?-->\r?\n/, "");
const ESCAPE: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ESCAPE[c]);

// {{clave}}: un texto de la configuración, siempre escapado (nunca se interpreta como HTML).
// {{{clave}}}: HTML que arma este generador. Una clave que no existe es un error, no un hueco.
export function rellenar(plantilla: string, texto: Record<string, string>, html: Record<string, string> = {}) {
  return plantilla.replace(/\{\{\{(\w+)\}\}\}|\{\{(\w+)\}\}/g, (_, crudo: string | undefined, clave: string | undefined) => {
    const v = crudo ? html[crudo] : texto[clave!];
    if (v === undefined) throw new Error(`La plantilla usa {{${crudo ?? clave}}}, que no existe`);
    return crudo ? v : esc(v);
  });
}

// <!-- si:clave --> … <!-- /si:clave -->: el bloque se queda solo si `si[clave]`.
export function conBloques(plantilla: string, si: Record<string, boolean>) {
  return plantilla.replace(/<!-- si:(\w+) -->\r?\n([\s\S]*?)<!-- \/si:\1 -->\r?\n/g, (_, clave: string, bloque: string) => {
    if (si[clave] === undefined) throw new Error(`La plantilla usa el bloque «${clave}», que no existe`);
    return si[clave] ? bloque : "";
  });
}

// Secciones de la ficha de una playa según sus datos públicos (datos/agregados y datos/playas).
export function seccionesFicha(id: string, playa: Playa) {
  const encuesta = readdirSync("datos/agregados").some((f) => f.endsWith(".json") && (JSON.parse(leer(join("datos/agregados", f))) as Agregados).playa === id);
  const publicos: DatosPlaya | undefined = existsSync(`datos/playas/${id}.json`) ? JSON.parse(leer(`datos/playas/${id}.json`)) : undefined;
  return { conteos: !!(playa.conteos && playa.zonasCompuestas?.length && publicos?.conteos.length), percepcion: encuesta, conflictos: !!publicos?.conflictos.length || !!playa.reportes?.abierto }; // con avisos abiertos, la sección enlaza el formulario
}

// La API a la que el formulario envía las respuestas: dirección y clave pública (la que puede ver
// cualquiera). Llegan de las variables de entorno al compilar (vite.config.ts).
export type Api = { url: string; clave: string };

// La campaña que anuncia el formulario de una playa: la más reciente que no esté cerrada a mano.
// Si ha terminado o aún no ha empezado, el formulario lo dice (lo comprueba al abrirse).
const campanaVigente = (id: string) =>
  idsCampanas(id).map((c) => leerCampana(id, c)).filter((c) => c.activa !== false).sort((a, b) => b.inicio.localeCompare(a.inicio))[0];

// Los datos del formulario, dentro de la propia página: se escapa «<» para que nada cierre el bloque.
export function datosEncuesta(id: string, api?: Api): DatosEncuesta | undefined {
  const campana = campanaVigente(id);
  if (!campana) return undefined;
  const { playa, capacidad } = leerPlaya(id);
  const { id: version, preguntas, formulario } = leerCuestionario(campana.cuestionario);
  return {
    playa: { id, nombre: playa.nombre, municipio: playa.municipio, isla: playa.isla, modulos: playa.modulos, idiomas: playa.idiomas },
    unidades: capacidad.unidades.map(({ codigo, nombre, color }) => ({ codigo, nombre, color })),
    campana,
    cuestionario: { id: version, preguntas, formulario },
    lugares: leerLugares(playa),
    iso: isoDe(JSON.parse(leer("config/lugares/comun.json"))),
    api: api?.url && api.clave ? { url: api.url.replace(/\/$/, ""), clave: api.clave } : null,
  };
}

// Los datos del formulario de reporte de una playa (si tiene «reportes» en playa.json).
export function datosReporte(id: string, api?: Api): DatosReporte | undefined {
  const { playa, capacidad, taxonomia } = leerPlaya(id);
  if (!playa.reportes) return undefined;
  return {
    playa: { id, nombre: playa.nombre, municipio: playa.municipio, isla: playa.isla },
    abierto: playa.reportes.abierto,
    avisos: playa.reportes.avisos ?? null,
    categorias: taxonomia.categorias.map(({ codigo, nombre, sensible }) => ({ codigo, nombre, sensible: !!sensible })),
    unidades: capacidad.unidades.map(({ codigo, nombre, color }) => ({ codigo, nombre, color })),
    api: api?.url && api.clave ? { url: api.url.replace(/\/$/, ""), clave: api.clave } : null,
  };
}

// --- La web (config/web/) y las páginas públicas (ADR-023) -------------------------------------
// La portada presenta el proyecto y cada playa es el proyecto funcionando: la portada promete cuatro
// cosas y cada página de playa las cumple con los mismos nombres y en el mismo orden.
export const RAIZ_WEB = "config/web";
type Encuadre = { imagen: string; texto: string; bbox: [number, number, number, number] }; // bbox: oeste, sur, este, norte (EPSG:4326)
// «sumar»: el texto alternativo de las imágenes de «Cómo se suma una playa»; «foto»: la del bloque del
// proyecto (ruta en public/) con su pie.
export type Web = {
  lema: string; proyecto: string; encuestaEnlazada: boolean; equipo: string[]; destacada?: string; mapa: Encuadre;
  sumar: { medimos: string; publica: string }; foto: { imagen: string; texto: string; pie: string };
};
export const leerWeb = (): Web => JSON.parse(leer(join(RAIZ_WEB, "web.json")));

// Dónde cae un punto (lon, lat) en una imagen pedida al WMS en EPSG:4326 con ese bbox, en % de su
// ancho y su alto; null si cae fuera.
export function posicion([lon, lat]: [number, number], [o, s, e, n]: Encuadre["bbox"]) {
  const x = (100 * (lon - o)) / (e - o), y = (100 * (n - lat)) / (n - s);
  return x >= 0 && x <= 100 && y >= 0 && y <= 100 ? { x: +x.toFixed(1), y: +y.toFixed(1) } : null;
}

// Las cuatro promesas, en su orden. «sin»: lo que dice la tarjeta de una playa que aún no lo tiene.
export const APARTADOS = [
  { id: "cabe", titulo: "Cuánta gente cabe", texto: "Dividimos la playa en zonas y calculamos cuántas personas caben a la vez en cada una.", ver: "Ver las zonas", sin: "" },
  { id: "opina", titulo: "Qué opina quien la visita", texto: "Una encuesta de unos minutos desde el móvil, con un código QR en cada zona.", ver: "Ver la encuesta", sin: "La encuesta todavía no tiene respuestas publicadas." },
  { id: "mejorar", titulo: "Qué se puede mejorar", texto: "Quien la visita avisa de lo que falla. El equipo técnico lo revisa y lo sigue hasta resolverlo.", ver: "Ver el mapa", sin: "Todavía no hay puntos de mejora publicados." },
  { id: "proponemos", titulo: "Qué proponemos", texto: "Rutas, usos de cada zona y carteles, a partir de todo lo anterior.", ver: "Ver la propuesta", sin: "La propuesta llegará cuando termine el estudio." },
] as const;
type Apartado = (typeof APARTADOS)[number]["id"];

const miles = (n: number) => n.toLocaleString("es-ES", { useGrouping: "always" });
const mesAnio = (fecha: string) => new Date(`${fecha}T12:00:00`).toLocaleDateString("es-ES", { month: "long", year: "numeric" });
const imagenDe = (id: string, nombre: string) => (existsSync(join(RAIZ_PLAYAS, id, "img/pagina", `${nombre}.webp`)) ? `${RAIZ_PLAYAS}/${id}/img/pagina/${nombre}.webp` : undefined);
const agregadosDe = (id: string) =>
  readdirSync("datos/agregados").filter((f) => f.endsWith(".json")).map((f) => JSON.parse(leer(join("datos/agregados", f))) as Agregados).filter((a) => a.playa === id).sort((a, b) => b.campana.inicio.localeCompare(a.campana.inicio))[0];

// Lo que la web necesita de cada playa: su configuración, sus datos públicos y adónde lleva cada apartado.
export function infoPlaya(id: string) {
  const config = leerPlaya(id), { playa } = config, dir = join(RAIZ_PLAYAS, id);
  const historia: Historia | undefined = existsSync(join(dir, "historia.html")) ? JSON.parse(leer(join(dir, "historia.json"))) : undefined;
  const publicos: DatosPlaya | undefined = existsSync(`datos/playas/${id}.json`) ? JSON.parse(leer(`datos/playas/${id}.json`)) : undefined;
  const ag = agregadosDe(id), si = historia ? null : seccionesFicha(id, playa);
  const ancla = (a: string | undefined) => (a ? `estudio/#${a}` : undefined);
  // Adónde lleva cada apartado, desde la página de la playa (playas/<id>/); sin destino, la tarjeta lo dice.
  const enlaces: Record<Apartado, string | undefined> = {
    cabe: ancla(historia ? historia.pagina.apartados.cabe : "zonas"),
    opina: ag ? "datos/" : undefined,
    mejorar: ancla(historia ? historia.pagina.apartados.mejorar : si?.conflictos ? "conflictos" : undefined),
    proponemos: ancla(historia?.pagina.apartados.proponemos),
  };
  return { id, config, playa, historia, publicos, ag, si, enlaces, ...enFrase(playa.nombre) };
}
type Info = ReturnType<typeof infoPlaya>;

// Las cifras de la cabecera de una playa, todas calculadas con su configuración y sus datos públicos.
// Solo salen las que tienen datos. En azul y sin semáforo: lo técnico va en «¿Qué significa?».
export const AVISO_SIMULADO = "Dato simulado: esta playa es una demostración.";
export function cifras({ config, publicos, ag }: Info) {
  const salida: { valor: string; texto: string; nota: string }[] = [];
  const simulada = config.playa.pagina?.estado === "demostracion";
  const dias = new Map<string, number>();
  for (const c of publicos?.conteos ?? []) if (c.medida === "entradas") dias.set(`${c.periodo}|${c.tipo_dia}`, (dias.get(`${c.periodo}|${c.tipo_dia}`) ?? 0) + c.valor);
  if (dias.size) salida.push({ valor: miles(Math.max(...dias.values())), texto: "personas entraron el día con más gente, a lo largo de todo el día", nota: "Contadas a mano en la entrada de la playa." });
  const espacio = ag?.total.espacio;
  if (espacio && espacio.n >= N_MINIMO) {
    const sobra = (espacio.op.muy_amplio ?? 0) + (espacio.op.amplio ?? 0);
    salida.push({ valor: `${Math.round((100 * sobra) / espacio.n)} %`, texto: "siente que hay espacio de sobra", nota: "De las personas que respondieron la encuesta." });
  }
  const n = ag?.total["contexto.modo"]?.n ?? 0;
  if (ag && n) salida.push({ valor: miles(n), texto: "personas han contado cómo la viven", nota: ag.campana.fin ? `Entre ${mesAnio(ag.campana.inicio)} y ${mesAnio(ag.campana.fin)}.` : `Desde ${mesAnio(ag.campana.inicio)}.` });
  // En una playa de demostración las notas de origen no valen: el aviso va una sola vez, encima (AVISO_SIMULADO).
  return simulada ? salida.map((c) => ({ ...c, nota: "" })) : salida;
}

// La respuesta para la playa entera (auditoría A1): su pregunta y su respuesta, si la configuración las
// tiene, y debajo las zonas, cada una con su nombre delante. No hay un total de la playa: los usos de una
// misma zona se solapan. Sin respuesta configurada, las tres zonas que más gente acogen.
export const DETALLE_CAPACIDAD = "Es lo que cabe teniendo en cuenta el espacio, lo que lo limita (la lluvia, el viento, el calor…) y los servicios que hay hoy, como el socorrismo, los aseos o los accesos.";
export function respuestaCapacidad({ config }: Info) {
  const r = config.playa.pagina?.capacidad;
  const compuestas = config.playa.zonasCompuestas ?? [];
  const candidatas = [
    ...compuestas.map((z) => z.id),
    ...config.capacidad.unidades.filter((u) => u.usos.length === 1 && !compuestas.some((z) => z.usos.includes(u.usos[0].id))).map((u) => u.usos[0].id),
  ];
  const zonas = r ? r.zonas.map((id) => zonaCapacidad(config, id))
    : candidatas.map((id) => zonaCapacidad(config, id)).filter((z) => z.cce > 0).sort((a, b) => b.cce - a.cce).slice(0, 3);
  return { pregunta: r?.pregunta, respuesta: r?.respuesta, texto: r?.texto, zonas };
}
// Las zonas como barras, en el color de cada una en el mapa (el número va siempre escrito al lado).
const barrasZonas = (zonas: ReturnType<typeof respuestaCapacidad>["zonas"], colores: Map<string, string>, sangria: string) => {
  const mayor = Math.max(...zonas.map((z) => z.cce), 1);
  return [
    `${sangria}<ul class="zonas-cabe">`,
    ...zonas.map((z) => `${sangria}  <li><span class="zonas-cabe__nombre">${esc(z.nombre)}</span><span class="zonas-cabe__barra" style="--ancho: ${((100 * z.cce) / mayor).toFixed(1)}%; --color: ${colores.get(z.codigos[0]) ?? "#dbe0e8"}"></span><b>${miles(z.cce)}</b><span class="zonas-cabe__unidad">a la vez</span></li>`),
    `${sangria}</ul>`,
  ].join("\n");
};

// La foto aérea de una playa con sus zonas dibujadas encima (la portada de la web). La foto y las zonas
// comparten lienzo: el SVG usa los píxeles de la foto, así que coinciden a cualquier tamaño. Las zonas
// se dibujan una vez al cargar (CSS; nada con movimiento reducido) y las etiquetas dicen cuánta gente cabe.
type Punto = [number, number];
const R_TIERRA = 6378137;
const mercator = ([lon, lat]: Punto): Punto => [(R_TIERRA * lon * Math.PI) / 180, R_TIERRA * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))];
// De dónde sale la guía de una etiqueta: el punto de dentro de la zona más cercano a la etiqueta (el
// medio de cada tramo interior, en 24 horizontales; el centro de una zona alargada puede caer fuera).
function puntoDentro(anillo: Punto[], [ex, ey]: Punto): Punto {
  const ys = anillo.map((p) => p[1]), [y0, y1] = [Math.min(...ys), Math.max(...ys)];
  let mejor: Punto = anillo[0], cerca = Infinity;
  for (let k = 1; k < 24; k++) {
    const y = y0 + ((y1 - y0) * k) / 24;
    const cortes = anillo.flatMap((a, i) => {
      const b = anillo[(i + 1) % anillo.length];
      return (a[1] <= y) !== (b[1] <= y) ? [a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0])] : [];
    }).sort((p, q) => p - q);
    for (let i = 0; i + 1 < cortes.length; i += 2) {
      const x = (cortes[i] + cortes[i + 1]) / 2, d = Math.hypot(x - ex, y - ey);
      if (cortes[i + 1] - cortes[i] > 12 && d < cerca) [cerca, mejor] = [d, [x, y]];
    }
  }
  return mejor;
}
export function escena(info: Info, raiz: string) {
  const { config, id } = info, a = config.playa.aerea;
  if (!a) return "";
  const ruta = `${RAIZ_PLAYAS}/${id}/${a.imagen}`, versiones = (a.versiones ?? []).map((v) => `${RAIZ_PLAYAS}/${id}/${v}`);
  const [W, H] = tamWebp(ruta)!;
  const [o, s, e, n] = a.bbox;
  const px = (p: Punto): Punto => {
    const [x, y] = mercator(p);
    return [((x - o) / (e - o)) * W, ((n - y) / (n - s)) * H];
  };
  const r1 = (v: number) => String(Math.round(v));
  const colores = new Map(config.capacidad.unidades.map((u) => [u.codigo, u.color]));
  const zonas = config.unidades.features.map((f) => {
    const poligonos = (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates) as Punto[][][];
    const anillos = poligonos.map((p) => simplificarAnillo(p[0].map(px), 1.5)).filter((x) => x.length > 3);
    return { codigo: f.properties.codigo, anillos, area: anillos.reduce((t, x) => t + area(x), 0) };
  }).filter((z) => z.anillos.length).sort((p, q) => q.area - p.area); // las pequeñas, encima
  const etiquetas = (a.etiquetas ?? []).map((et, k) => {
    const z = zonaCapacidad(config, et.zona);
    const mayor = zonas.filter((x) => z.codigos.includes(x.codigo)).flatMap((x) => x.anillos).sort((p, q) => area(q) - area(p))[0];
    const hasta: Punto = [(et.x / 100) * W, (et.y / 100) * H];
    return { ...et, k, z, desde: puntoDentro(mayor, hasta), hasta };
  });
  const srcset = versiones.length ? ` srcset="${[...versiones, ruta].map((v) => `${esc(raiz + v)} ${tamWebp(v)![0]}w`).join(", ")}" sizes="(max-width: 860px) min(max(142vw, 534px), 854px), 100vw"` : "";
  return [
    `      <div class="escena" style="--ar: ${(W / H).toFixed(4)}">`,
    `        <div class="escena__lienzo">`,
    `          <img class="escena__foto" src="${esc(raiz + ruta)}"${srcset} alt="${esc(a.texto)}" width="${W}" height="${H}" fetchpriority="high" />`,
    `          <svg class="escena__zonas" viewBox="0 0 ${W} ${H}" aria-hidden="true" focusable="false">`,
    ...zonas.map((z, k) => `            <path class="escena__zona" style="--i: ${k}" fill="${colores.get(z.codigo) ?? "#dbe0e8"}" pathLength="1" d="${z.anillos.map((x) => `M${x.map((p) => `${r1(p[0])} ${r1(p[1])}`).join("L")}Z`).join("")}" />`),
    ...etiquetas.map((et) => `            <path class="escena__guia" style="--i: ${et.k}" pathLength="1" d="M${r1(et.desde[0])} ${r1(et.desde[1])}L${r1(et.hasta[0])} ${r1(et.hasta[1])}" /><circle class="escena__punto" style="--i: ${et.k}" cx="${r1(et.desde[0])}" cy="${r1(et.desde[1])}" r="7" />`),
    `          </svg>`,
    ...etiquetas.map((et) => `          <p class="escena__etiqueta" style="left: ${et.x}%; top: ${et.y}%; --i: ${et.k}"><span>${esc(et.z.nombre)}</span><b>${miles(et.z.cce)} a la vez</b></p>`),
    `        </div>`,
    `      </div>`,
  ].join("\n");
}

const chip = (p: Playa) =>
  p.pagina?.estado === "estudio" ? `<span class="chip chip--estudio">Estudio completo${p.pagina.periodo ? `, ${esc(p.pagina.periodo)}` : ""}</span>`
  : p.pagina?.estado === "demostracion" ? `<span class="chip chip--demo">Demostración · datos simulados</span>`
  : `<span class="chip">En preparación</span>`;
// Ancho y alto de una imagen WebP, leídos de su cabecera: con ellos la página no salta al cargarla.
function tamWebp(ruta: string): [number, number] | undefined {
  const b = readFileSync(ruta);
  const tipo = b.toString("ascii", 12, 16);
  if (tipo === "VP8 ") return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  if (tipo === "VP8L") { const n = b.readUInt32LE(21); return [(n & 0x3fff) + 1, ((n >>> 14) & 0x3fff) + 1]; }
  if (tipo === "VP8X") return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
}
// «ruta»: desde la raíz del proyecto. Las principales (la primera imagen grande de la página) se piden
// enseguida y con prioridad; el resto, al acercarse.
const img = (raiz: string, ruta: string, alt: string, clase: string, principal = false) => {
  const t = ruta.endsWith(".webp") ? tamWebp(ruta) : undefined;
  return `<img class="${clase}" src="${esc(raiz + ruta)}" alt="${esc(alt)}"${t ? ` width="${t[0]}" height="${t[1]}"` : ""}${principal ? ` fetchpriority="high"` : ` loading="lazy"`} />`;
};

// Cabecera común: marca y cuatro entradas. «actual»: la entrada de la página (o de su sección).
// «miga»: dónde se está, en las páginas que cuelgan de una playa.
type Entrada = "inicio" | "playas" | "proyecto";
function cabecera(raiz: string, actual: Entrada, participa: string, miga: { texto: string; href?: string }[] = [], aviso = "") {
  const entradas: [Entrada, string, string][] = [["inicio", "Inicio", raiz], ["playas", "Playas", `${raiz}#playas`], ["proyecto", "El proyecto", `${raiz}proyecto/`]];
  const menu = [
    ...entradas.map(([e, texto, href]) => `          <a href="${esc(href)}"${e === actual ? ` aria-current="${e === "playas" ? "true" : "page"}"` : ""}>${texto}</a>`),
    `          <a class="cab__participa" href="${esc(participa)}">Participa</a>`,
  ].join("\n");
  const barra = miga.length
    ? `\n    <nav class="miga-barra" aria-label="Dónde estás">\n      <p class="contenedor miga">${miga.map((m) => (m.href ? `<a href="${esc(m.href)}">${esc(m.texto)}</a>` : `<span aria-current="page">${esc(m.texto)}</span>`)).join(" / ")}${aviso}</p>\n    </nav>`
    : "";
  return rellenar(sinComentarioInicial(leer("src/paginas/cabecera.html")).trimEnd(), { raiz, inicio: raiz }, { menu }) + barra;
}

function pie(web: Web, raiz: string, info?: Info) {
  const ultimoMes = info?.ag ? Object.keys(info.ag.meses).sort().at(-1) : undefined;
  return rellenar(sinComentarioInicial(leer("src/paginas/pie.html")).trimEnd(), { lema: web.lema }, {
    equipo: web.equipo.map(esc).join("<br />"),
    licencias: [
      ...(info?.playa.pie?.fuentes ? [info.playa.pie.fuentes] : []),
      "Solo se publican resultados de conjunto.",
      "Ortofoto: GRAFCAN – Gobierno de Canarias (CC BY 4.0).",
      "Tipografía Source Sans 3 (SIL OFL).",
    ].map(esc).join("<br />"),
    tecnico: [
      `<a href="${raiz}gestion/">Panel de gestión</a>`,
      ...(info && ultimoMes ? [`<a href="${esc(`${raiz}informe/?playa=${info.id}&mes=${ultimoMes}`)}">Informe del último mes</a>`] : []),
    ].join(" · "),
  });
}

// La playa destacada, en la portada: la respuesta para toda la playa con sus zonas (auditoría A1) y dos
// cifras de lo que dice la gente y de cuánta entra, con el enlace a su historia.
function bandaDestacada(info: Info) {
  const r = respuestaCapacidad(info), colores = new Map(info.config.capacidad.unidades.map((u) => [u.codigo, u.color]));
  const estudio = `playas/${info.id}/estudio/`, zonas = info.enlaces.cabe && `playas/${info.id}/${info.enlaces.cabe}`;
  const espacio = info.ag?.total.espacio, datos: string[] = [];
  if (espacio && espacio.n >= N_MINIMO) {
    const ic = wilson((espacio.op.muy_amplio ?? 0) + (espacio.op.amplio ?? 0), espacio.n);
    datos.push(dato(`${Math.round(100 * ic.p)} %`, "siente que hay espacio de sobra", `${miles(espacio.n)} respuestas; con su margen de error, entre el ${Math.round(100 * ic.inf)} y el ${Math.round(100 * ic.sup)} %.`));
  }
  const entradas = cifras(info).find((c) => c.texto.startsWith("personas entraron"));
  if (entradas) datos.push(dato(entradas.valor, entradas.texto, entradas.nota));
  return [
    `      <section class="destacada" aria-labelledby="titulo-destacada">`,
    `        <div class="contenedor destacada__rejilla">`,
    `          <div>`,
    `            <h2 class="destacada__pregunta" id="titulo-destacada">${esc(r.pregunta ?? `¿Cuánta gente cabe en ${info.el}?`)}</h2>`,
    ...(r.respuesta ? [`            <p class="destacada__respuesta">${esc(r.respuesta)}</p>`] : []),
    ...(r.texto ? [`            <p class="destacada__texto">${esc(r.texto)}</p>`] : []),
    barrasZonas(r.zonas, colores, "            "),
    ...(zonas ? [`            <a class="enlace" href="${esc(zonas)}">Ver las ${enLetra(info.config.capacidad.unidades.length)} zonas</a>`] : []),
    `          </div>`,
    `          <div class="destacada__datos">`,
    ...datos,
    `            <div><a class="boton boton--blanco" href="${esc(estudio)}">${info.historia ? `Leer la historia ${esc(info.del)}` : "Ver todo el detalle"}</a></div>`,
    `          </div>`,
    `        </div>`,
    `      </section>`,
  ].join("\n");
}
const enLetra = (n: number) => ["dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez"][n - 2] ?? miles(n);
const dato = (valor: string, texto: string, nota: string) =>
  [`            <p class="dato"><b>${esc(valor)}</b><span>${esc(texto)}</span>`, ...(nota ? [`<small>${esc(nota)}</small>`] : []), `</p>`].join("");

// Las páginas de la web que no son de una playa: la portada (index.html) y «El proyecto».
function paginasWeb(web: Web, infos: Info[]): Record<string, string> {
  const plantilla = (ruta: string) => leer(join("src/paginas", ruta));
  // En la portada, primero la destacada, después las de estudio y al final las de demostración.
  const orden = (i: Info) => (i.id === web.destacada ? 0 : i.playa.pagina?.estado === "demostracion" ? 2 : 1);
  const raiz = "./", enPortada = infos.filter((i) => i.playa.enPortada !== false).sort((a, b) => orden(a) - orden(b));
  const destacada = infos.find((i) => i.id === web.destacada);
  const pines = enPortada.flatMap((i, k) => {
    const p = posicion(i.playa.centro, web.mapa.bbox);
    return p ? [`              <a class="pin-playa" href="playas/${i.id}/" style="left: ${p.x}%; top: ${p.y}%"><b>${k + 1}</b><span>${esc(i.playa.nombre)}</span></a>`] : [];
  });
  const fichas = enPortada.map((i) => {
    const foto = imagenDe(i.id, "cabecera");
    return [
      `              <a class="ficha-playa" href="playas/${i.id}/">`,
      ...(foto ? [`                ${img(raiz, foto, "", "ficha-playa__foto")}`] : []),
      `                <div>`,
      `                  <h3>${esc(i.playa.nombre)}</h3>`,
      `                  <p>${esc(i.playa.pagina?.resumen ?? i.playa.municipio)}</p>`,
      `                </div>`,
      `                ${chip(i.playa)}`,
      `              </a>`,
    ].join("\n");
  });
  const playas = [
    `          <div class="playas">`,
    `            <div class="mapa-playas">`,
    `              ${img(raiz, `${RAIZ_WEB}/${web.mapa.imagen}`, web.mapa.texto, "mapa-playas__foto")}`,
    ...pines,
    `            </div>`,
    `            <div class="lista-playas">`,
    ...fichas,
    `              <div class="ficha-playa ficha-playa--nueva">`,
    `                <div>`,
    `                  <h3>La próxima playa</h3>`,
    `                  <p>Con unos días de trabajo de campo, cualquier playa puede sumarse. <a href="#sumar">Cómo se suma una playa</a></p>`,
    `                </div>`,
    `              </div>`,
    `            </div>`,
    `          </div>`,
  ].join("\n");
  const cuatro = [
    `          <ul class="cuatro">`,
    ...APARTADOS.map((a) => {
      const foto = destacada && imagenDe(destacada.id, a.id), destino = destacada?.enlaces[a.id];
      return [
        `            <li class="promesa">`,
        ...(foto ? [`              ${img(raiz, foto, "", `promesa__foto${a.id === "opina" ? " promesa__foto--grafico" : ""}`)}`] : []),
        `              <div class="promesa__texto">`,
        `                <h3>${a.titulo}</h3>`,
        `                <p>${a.texto}</p>`,
        ...(destacada && destino ? [`                <a class="enlace" href="playas/${destacada.id}/${destino}">Verlo en ${esc(destacada.el)}<span class="visualmente-oculto">: ${a.titulo.toLowerCase()}</span></a>`] : []),
        `              </div>`,
        `            </li>`,
      ].join("\n");
    }),
    `          </ul>`,
  ].join("\n");
  return {
    "index.html": rellenar(plantilla("portada/pagina.html"), {
      raiz, web: `${raiz}${RAIZ_WEB}/`, proyecto: web.proyecto, medimosTexto: web.sumar.medimos, publicaTexto: web.sumar.publica,
      obtiene: `Cuatro respuestas, con datos y en lenguaje claro.${destacada ? ` Así se ven en ${destacada.el}.` : ""}`,
    }, {
      cabecera: cabecera(raiz, "inicio", "#playas"),
      escena: destacada ? escena(destacada, raiz) : "",
      pieHeroe: destacada?.playa.aerea ? `        <p class="heroe__pie"><b>${esc(destacada.playa.nombre)}</b>${destacada.playa.pagina?.lugar ? `, en ${esc(destacada.playa.pagina.lugar)}` : ""}. Ortofoto: GRAFCAN – Gobierno de Canarias (CC BY 4.0)</p>` : "",
      destacada: destacada ? bandaDestacada(destacada) : "",
      playas, cuatro,
      proyectoFoto: [
        `          <figure>`,
        `            <img src="${esc(raiz + web.foto.imagen)}" alt="${esc(web.foto.texto)}"${((t) => (t ? ` width="${t[0]}" height="${t[1]}"` : ""))(tamWebp(join("public", web.foto.imagen)))} loading="lazy" />`,
        `            <figcaption>${esc(web.foto.pie)}</figcaption>`,
        `          </figure>`,
      ].join("\n"),
      pie: pie(web, raiz),
    }),
    "proyecto/index.html": rellenar(plantilla("proyecto/pagina.html"), { raiz: "../" }, {
      cabecera: cabecera("../", "proyecto", "../#playas"),
      contenido: rellenar(sinComentarioInicial(leer(join(RAIZ_WEB, "proyecto.html"))).trimEnd(), { raiz: "../" }, { equipo: web.equipo.map(esc).join("<br />") }),
      pie: pie(web, "../"),
    }),
  };
}

// La página corta de una playa (playas/<id>/): sus cifras, sus cuatro apartados, cómo participar
// y el enlace a su estudio completo.
function paginaPlaya(web: Web, info: Info, encuesta: boolean) {
  const { id, playa, historia, enlaces } = info, raiz = "../../";
  const foto = (nombre: string, alt: string, clase: string, principal = false) => ((f) => (f ? `          ${img(raiz, f, alt, clase, principal)}` : ""))(imagenDe(id, nombre));
  const aviso = playa.pagina?.estado === "demostracion" ? [`          <p class="cifras__aviso">${esc(AVISO_SIMULADO)}</p>`] : [];
  const rc = respuestaCapacidad(info);
  const capacidadHtml = [
    `          <div class="cifra cifra--capacidad">`,
    `            <div>`,
    `              <h2 class="cifra__pregunta">${esc(rc.pregunta ?? "Cuánta gente cabe")}</h2>`,
    ...(rc.respuesta ? [`              <p class="cifra__respuesta">${esc(rc.respuesta)}</p>`] : []),
    `              <details><summary>¿Qué significa?</summary><p>${esc(DETALLE_CAPACIDAD)}</p></details>`,
    `            </div>`,
    barrasZonas(rc.zonas, new Map(info.config.capacidad.unidades.map((u) => [u.codigo, u.color])), "            "),
    `          </div>`,
  ].join("\n");
  const cifrasHtml = [...aviso, capacidadHtml, ...cifras(info).map((c) => [
    `          <div class="cifra">`,
    `            <b>${esc(c.valor)}</b><span>${esc(c.texto)}</span>`,
    ...(c.nota ? [`            <small>${esc(c.nota)}</small>`] : []),
    `          </div>`,
  ].join("\n"))].join("\n");
  const apartados = APARTADOS.map((a, k) => {
    const destino = enlaces[a.id], f = imagenDe(id, a.id);
    const texto = destino ? (playa.pagina?.apartados?.[a.id] ?? a.texto) : a.sin || a.texto;
    const dentro = [
      ...(f ? [`              ${img(raiz, f, "", `apartado__foto${a.id === "opina" ? " apartado__foto--grafico" : ""}`)}`] : []),
      `              <div class="apartado__texto">`,
      `                <span class="num" aria-hidden="true">${k + 1}</span>`,
      `                <h3>${a.titulo}</h3>`,
      `                <p>${esc(texto)}</p>`,
      ...(destino ? [`                <span class="enlace">${a.ver}</span>`] : []),
      `              </div>`,
    ];
    return destino
      ? [`            <a class="apartado" id="${a.id}" href="${destino}">`, ...dentro, `            </a>`].join("\n")
      : [`            <div class="apartado apartado--sin" id="${a.id}">`, ...dentro, `            </div>`].join("\n");
  }).join("\n");
  const avisos = !!playa.reportes?.abierto;
  const botones = [
    ...(encuesta ? [`<a class="boton boton--blanco" href="encuesta/">Responder la encuesta</a>`] : []),
    ...(avisos ? [`<a class="boton boton--borde" href="reportar/">Avisar de un problema</a>`] : []),
  ];
  const participa = encuesta && avisos ? "Cuéntanos cómo la ves, en unos minutos, o avísanos de algo que falle. No pedimos nombre ni correo."
    : encuesta ? "Cuéntanos cómo la ves, en unos minutos. No pedimos nombre ni correo."
    : avisos ? "Avísanos de algo que falle. No pedimos nombre ni correo."
    : "Muy pronto podrás contarnos cómo la ves, desde aquí o con los códigos QR de la playa.";
  return rellenar(leer("src/paginas/playa/pagina.html"), {
    id, raiz, nombre: playa.nombre, municipio: playa.municipio, isla: playa.isla, el: info.el, del: info.del,
    lugar: playa.pagina?.lugar ? `${playa.pagina.lugar}, ${playa.municipio}` : playa.municipio,
    entrada: playa.pagina?.entrada ?? `Playa de ${playa.municipio} (${playa.isla}).`,
    participa,
    estudioTitulo: historia ? "La investigación completa" : "Todo el detalle",
    estudioTexto: playa.pagina?.estudio ?? (historia ? "El estudio entero, contado paso a paso." : "Las zonas en el mapa, con lo que cabe en cada una, y el resto de lo que se sabe de la playa."),
    estudioBoton: historia ? "Leer la historia completa" : "Ver todo el detalle",
  }, {
    cabecera: cabecera(raiz, "playas", "#participa"),
    chip: `            ${chip(playa)}`,
    foto: foto("cabecera", `${playa.nombre} desde el aire`, "cabeza__foto", true),
    cifras: cifrasHtml,
    apartados,
    botones: botones.length ? `          <div class="botones">${botones.join("")}</div>` : "",
    estudioFoto: foto("estudio", "", "completa__foto"),
    pie: pie(web, raiz, info),
  });
}

// Ruta de cada página generada → su HTML. Con «formularios» a false (la web publicada, hasta validar
// el texto legal: B-04), la encuesta y el aviso de problemas se generan sin la dirección de la base y no
// envían nada: solo la llevan el panel de gestión y la página con las figuras del artículo (ADR-025).
export function paginas(api?: Api, formularios = true): Record<string, string> {
  const plantilla = (ruta: string) => leer(join("src/paginas", ruta));
  const web = leerWeb();
  const infos = idsPlayas().map(infoPlaya);
  const salida: Record<string, string> = paginasWeb(web, infos);
  const conApi = api?.url && api.clave ? { url: api.url.replace(/\/$/, ""), clave: api.clave } : null;
  const huecosApi = (a: Api | null) => ({ api: a ? new URL(a.url).origin : "", api_json: JSON.stringify(a).replace(/</g, "\\u003c") });
  for (const info of infos) {
    const { id, playa, historia, si } = info;
    const corto = playa.nombre.replace(/^(El|La|Los|Las) /, "");
    const datos = { id, nombre: playa.nombre, municipio: playa.municipio, isla: playa.isla, corto, marca: `GeoLab ${corto}`, el: info.el, del: info.del, zona: playa.zonasCompuestas?.[0]?.nombre ?? "" };
    const encuesta = datosEncuesta(id, formularios ? api : undefined);

    // La página de la playa (playas/<id>/).
    salida[`${SALIDA}/${id}/index.html`] = paginaPlaya(web, info, !!encuesta && web.encuestaEnlazada);

    // Su estudio completo (playas/<id>/estudio/): su historia o, si no tiene, su ficha.
    const raiz = "../../../"; // de playas/<id>/estudio/ a la raíz de la web (img/…)
    // Las páginas de una playa de demostración lo dicen arriba, en todas (ADR-024).
    const aviso = playa.pagina?.estado === "demostracion" ? ` ${chip(playa)}` : "";
    const migaEstudio = [{ texto: "Playas", href: `${raiz}#playas` }, { texto: playa.nombre, href: "../" }, { texto: historia ? "La investigación completa" : "Todo el detalle" }];
    salida[`${SALIDA}/${id}/estudio/index.html`] = historia
      ? rellenar(plantilla("historia/pagina.html"), { ...datos, raiz, titulo: historia.pagina.titulo, descripcion: historia.pagina.descripcion, resumen: historia.pagina.resumen }, {
          cabecera: cabecera(raiz, "playas", "../#participa", migaEstudio, aviso),
          // El texto de la historia lo escribe el equipo (no son datos de usuarios): va tal cual.
          contenido: rellenar(sinComentarioInicial(leer(join(RAIZ_PLAYAS, id, "historia.html"))), { raiz, config: `${raiz}${RAIZ_PLAYAS}/${id}/` }),
          pie: pie(web, raiz, info),
        })
      : rellenar(conBloques(plantilla("ficha/pagina.html"), si!), { ...datos, raiz }, {
          cabecera: cabecera(raiz, "playas", "../#participa", migaEstudio, aviso),
          pie: pie(web, raiz, info),
        });

    // Su formulario de encuesta (playas/<id>/encuesta/), si tiene una campaña. Solo se enlaza desde
    // su página con «encuestaEnlazada» en config/web/web.json (cuando el texto legal esté validado, B-04).
    if (encuesta)
      salida[`${SALIDA}/${id}/encuesta/index.html`] = rellenar(plantilla("encuesta/pagina.html"), { ...datos, raiz: "../../../", api: encuesta.api ? new URL(encuesta.api.url).origin : "" }, {
        datos: JSON.stringify(encuesta).replace(/</g, "\\u003c"),
        plano: svgZonas(info.config),
      });

    // Su formulario para avisar de un problema (playas/<id>/reportar/). Lo enlazan su página y el mapa
    // de conflictos cuando está abierto («reportes.abierto», que no se activa hasta tener el texto legal, B-04).
    const reporte = datosReporte(id, formularios ? api : undefined);
    if (reporte)
      salida[`${SALIDA}/${id}/reportar/index.html`] = rellenar(plantilla("reportar/pagina.html"), { ...datos, raiz: "../../../", api: reporte.api ? new URL(reporte.api.url).origin : "" }, {
        datos: JSON.stringify(reporte).replace(/</g, "\\u003c"),
        plano: svgZonas(info.config),
      });

    // Su panel de datos (playas/<id>/datos/): el apartado «Qué opina quien la visita». Si la playa tiene las
    // figuras del artículo, lleva la dirección de la base, para pedirle las últimas respuestas al descargarlas
    // (también en la web publicada: solo lee), y dice que no siguen el mínimo de 10 (ADR-025).
    const conArticulo = existsSync(join(RAIZ_PLAYAS, id, "articulo.json")), deArticulo = huecosApi(conArticulo ? conApi : null);
    const salvedad = conArticulo ? ", salvo en las figuras del artículo, que solo cuentan cómo de llena y de cómoda veían cada zona" : "";
    salida[`${SALIDA}/${id}/datos/index.html`] = rellenar(plantilla("panel/pagina.html"), { ...datos, raiz, salvedad, api: deArticulo.api }, {
      api_json: deArticulo.api_json,
      cabecera: cabecera(raiz, "playas", "../#participa", [{ texto: "Playas", href: `${raiz}#playas` }, { texto: playa.nombre, href: "../" }, { texto: "Qué opina quien la visita" }], aviso),
      pie: pie(web, raiz, info),
    });
  }
  // El panel de gestión (uno para todas las playas): sin datos de ninguna, solo dónde está la base.
  const deGestion = huecosApi(conApi);
  salida["gestion/index.html"] = rellenar(plantilla("gestion/pagina.html"), { raiz: "../", api: deGestion.api }, {
    api_json: deGestion.api_json,
    planos: idsPlayas().map((id) => `<template data-plano="${id}">${planoGestion(id, "../")}</template>`).join("\n    "),
  });
  return salida;
}

// El plano de zonas del panel de gestión: el del formulario, con la foto aérea de la playa debajo (si la
// tiene) y algo de aire alrededor. El plano es proporcional a lon y lat, y la foto a los metros de
// Mercator: en lo que mide una playa coinciden, así que basta con colocar sus dos esquinas.
export function planoGestion(id: string, raiz: string) {
  const config = leerPlaya(id), svg = svgZonas(config), a = config.playa.aerea;
  if (!a) return svg;
  const lonLat = (x: number, y: number): Punto => [(x / R_TIERRA) * (180 / Math.PI), (2 * Math.atan(Math.exp(y / R_TIERRA)) - Math.PI / 2) * (180 / Math.PI)];
  const proyeccion = svg.match(/data-proyeccion="([^"]+)"/)![1];
  const [x0, y0] = xyDe(proyeccion, ...lonLat(a.bbox[0], a.bbox[3])), [x1, y1] = xyDe(proyeccion, ...lonLat(a.bbox[2], a.bbox[1]));
  const [ancho, alto] = svg.match(/viewBox="0 0 (\d+) (\d+)"/)!.slice(1).map(Number);
  // Algo de aire y la misma forma (5:4) en todas las playas, sin salirse de la foto.
  const w = Math.min(Math.max(ancho * 1.15, alto * 1.15 * 1.25), x1 - x0, (y1 - y0) * 1.25), h = w / 1.25;
  const ox = Math.min(Math.max((ancho - w) / 2, x0), x1 - w), oy = Math.min(Math.max((alto - h) / 2, y0), y1 - h);
  const r1 = (v: number) => v.toFixed(1);
  const imagen = `${raiz}${RAIZ_PLAYAS}/${id}/${a.versiones?.at(-1) ?? a.imagen}`;
  return svg
    .replace(/viewBox="[^"]+" width="\d+" height="\d+"/, `viewBox="${[ox, oy, w, h].map(r1).join(" ")}"`)
    .replace(">", `><image href="${esc(imagen)}" x="${r1(x0)}" y="${r1(y0)}" width="${r1(x1 - x0)}" height="${r1(y1 - y0)}" preserveAspectRatio="none" />`);
}

// Escribe las páginas (solo las que cambian) y devuelve las entradas de Vite:
// { confital: "playas/confital/index.html", "confital-datos": "playas/confital/datos/index.html", … }.
export function escribirPaginas(api?: Api, formularios = true) {
  const entradas: Record<string, string> = {};
  for (const [ruta, html] of Object.entries(paginas(api, formularios))) {
    mkdirSync(dirname(ruta), { recursive: true });
    if (!existsSync(ruta) || leer(ruta) !== html) writeFileSync(ruta, html);
    entradas[ruta === "index.html" ? "inicio" : ruta.startsWith(`${SALIDA}/`) ? ruta.slice(SALIDA.length + 1, -"/index.html".length).replace("/", "-") : ruta.split("/")[0]] = ruta;
  }
  return entradas;
}
