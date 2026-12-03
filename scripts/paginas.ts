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
import { enFrase, type Playa } from "../src/nucleo/config.ts";
import { N_MINIMO } from "../src/nucleo/estadistica.ts";
import type { DatosEncuesta } from "../src/nucleo/encuesta.ts";
import type { DatosReporte } from "../src/nucleo/reporte.ts";
import { isoDe } from "../src/nucleo/lugares.ts";
import { svgZonas } from "./mapa-zonas.ts";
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
export type Web = { lema: string; proyecto: string; encuestaEnlazada: boolean; equipo: string[]; destacada?: string; isla: Encuadre; mapa: Encuadre };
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
  const salida: { valor: string; texto: string; nota: string; detalle?: string }[] = [];
  const simulada = config.playa.pagina?.estado === "demostracion";
  const usos = config.capacidad.unidades.flatMap((u) => u.usos.map((x) => ({ u, x })));
  const elegido = usos.find(({ x }) => x.id === config.playa.pagina?.uso) ?? usos.find(({ x }) => x.cce > 0);
  if (elegido) {
    const { u, x } = elegido;
    salida.push({
      valor: miles(x.cce),
      texto: `personas a la vez caben hoy en ${u.articulo ?? "la"} ${u.nombre.charAt(0).toLowerCase()}${u.nombre.slice(1)}`,
      nota: x.ccr > x.cce ? `Con más servicios, cabrían hasta ${miles(x.ccr)}.` : "",
      detalle: "Es lo que cabe teniendo en cuenta el espacio, lo que lo limita (la lluvia, el viento, el calor…) y los servicios que hay hoy, como el socorrismo, los aseos o los accesos.",
    });
  }
  const dias = new Map<string, number>();
  for (const c of publicos?.conteos ?? []) if (c.medida === "entradas") dias.set(`${c.periodo}|${c.tipo_dia}`, (dias.get(`${c.periodo}|${c.tipo_dia}`) ?? 0) + c.valor);
  if (dias.size) salida.push({ valor: miles(Math.max(...dias.values())), texto: "personas entraron el día con más gente", nota: "Contadas a mano en la entrada de la playa." });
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

const chip = (p: Playa) =>
  p.pagina?.estado === "estudio" ? `<span class="chip chip--estudio">Estudio completo${p.pagina.periodo ? ` · ${esc(p.pagina.periodo)}` : ""}</span>`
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

// Las páginas de la web que no son de una playa: la portada (index.html) y «El proyecto».
function paginasWeb(web: Web, infos: Info[]): Record<string, string> {
  const plantilla = (ruta: string) => leer(join("src/paginas", ruta));
  // En la portada, primero la destacada, después las de estudio y al final las de demostración.
  const orden = (i: Info) => (i.id === web.destacada ? 0 : i.playa.pagina?.estado === "demostracion" ? 2 : 1);
  const raiz = "./", enPortada = infos.filter((i) => i.playa.enPortada !== false).sort((a, b) => orden(a) - orden(b));
  const destacada = infos.find((i) => i.id === web.destacada);
  // La isla, con un punto por municipio con playas, en el centro de las suyas.
  const municipios = [...new Set(enPortada.map((i) => i.playa.municipio))].map((m) => {
    const de = enPortada.filter((i) => i.playa.municipio === m);
    return { m, p: posicion([de.reduce((a, i) => a + i.playa.centro[0], 0) / de.length, de.reduce((a, i) => a + i.playa.centro[1], 0) / de.length], web.isla.bbox) };
  });
  const isla = [
    `          <div class="isla">`,
    `            ${img(raiz, `${RAIZ_WEB}/${web.isla.imagen}`, web.isla.texto, "isla__foto", true)}`,
    ...municipios.flatMap(({ m, p }) => (p ? [`            <span class="isla__punto${p.x > 50 ? " isla__punto--izquierda" : ""}" style="left: ${p.x}%; top: ${p.y}%">${esc(m)}</span>`] : [])),
    `          </div>`,
  ].join("\n");
  const pines = enPortada.flatMap((i, k) => {
    const p = posicion(i.playa.centro, web.mapa.bbox);
    return p ? [`              <a class="pin-playa" href="playas/${i.id}/" style="left: ${p.x}%; top: ${p.y}%"><b>${k + 1}</b><span>${esc(i.playa.nombre)}</span></a>`] : [];
  });
  const fichas = enPortada.map((i, k) => {
    const foto = imagenDe(i.id, "cabecera");
    return [
      `              <a class="ficha-playa" href="playas/${i.id}/">`,
      ...(foto ? [`                ${img(raiz, foto, "", "ficha-playa__foto")}`] : []),
      `                <div>`,
      `                  ${chip(i.playa)}`,
      `                  <h3>${k + 1}&nbsp;·&nbsp;${esc(i.playa.nombre)}</h3>`,
      `                  <p>${esc(i.playa.pagina?.resumen ?? i.playa.municipio)}</p>`,
      `                </div>`,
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
    `          <ol class="cuatro">`,
    ...APARTADOS.map((a, k) => {
      const foto = destacada && imagenDe(destacada.id, a.id), destino = destacada?.enlaces[a.id];
      return [
        `            <li class="promesa">`,
        ...(foto ? [`              ${img(raiz, foto, "", `promesa__foto${a.id === "opina" ? " promesa__foto--grafico" : ""}`)}`] : []),
        `              <div class="promesa__texto">`,
        `                <span class="num" aria-hidden="true">${k + 1}</span>`,
        `                <h3>${a.titulo}</h3>`,
        `                <p>${a.texto}</p>`,
        ...(destacada && destino ? [`                <a class="enlace" href="playas/${destacada.id}/${destino}">Verlo en ${esc(destacada.el)}<span aria-hidden="true"> →</span></a>`] : []),
        `              </div>`,
        `            </li>`,
      ].join("\n");
    }),
    `          </ol>`,
  ].join("\n");
  return {
    "index.html": rellenar(plantilla("portada/pagina.html"), {
      raiz, web: `${raiz}${RAIZ_WEB}/`, proyecto: web.proyecto,
      obtiene: `Cuatro respuestas, con datos y en lenguaje claro.${destacada ? ` Así se ven en ${destacada.el}.` : ""}`,
    }, { cabecera: cabecera(raiz, "inicio", "#playas"), isla, playas, cuatro, pie: pie(web, raiz) }),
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
  const cifrasHtml = [...aviso, ...cifras(info).map((c) => [
    `          <div class="cifra">`,
    `            <b>${esc(c.valor)}</b><span>${esc(c.texto)}</span>`,
    ...(c.nota ? [`            <small>${esc(c.nota)}</small>`] : []),
    ...(c.detalle ? [`            <details><summary>¿Qué significa?</summary><p>${esc(c.detalle)}</p></details>`] : []),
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
      ...(destino ? [`                <span class="enlace">${a.ver}<span aria-hidden="true"> →</span></span>`] : []),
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
    lugar: playa.pagina?.lugar ? `${playa.pagina.lugar} · ${playa.municipio}` : playa.municipio,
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
// el texto legal: B-04), solo el panel de gestión lleva la dirección de la base: la encuesta y el
// aviso de problemas se generan, pero no envían nada.
export function paginas(api?: Api, formularios = true): Record<string, string> {
  const plantilla = (ruta: string) => leer(join("src/paginas", ruta));
  const web = leerWeb();
  const infos = idsPlayas().map(infoPlaya);
  const salida: Record<string, string> = paginasWeb(web, infos);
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

    // Su panel de datos (playas/<id>/datos/): el apartado «Qué opina quien la visita».
    salida[`${SALIDA}/${id}/datos/index.html`] = rellenar(plantilla("panel/pagina.html"), { ...datos, raiz }, {
      cabecera: cabecera(raiz, "playas", "../#participa", [{ texto: "Playas", href: `${raiz}#playas` }, { texto: playa.nombre, href: "../" }, { texto: "Qué opina quien la visita" }], aviso),
      pie: pie(web, raiz, info),
    });
  }
  // El panel de gestión (uno para todas las playas): sin datos de ninguna, solo dónde está la base.
  const conApi = api?.url && api.clave ? { url: api.url.replace(/\/$/, ""), clave: api.clave } : null;
  salida["gestion/index.html"] = rellenar(plantilla("gestion/pagina.html"), { raiz: "../", api: conApi ? new URL(conApi.url).origin : "" }, {
    api_json: JSON.stringify(conApi).replace(/</g, "\\u003c"),
    planos: idsPlayas().map((id) => `<template data-plano="${id}">${svgZonas(leerPlaya(id))}</template>`).join("\n    "),
  });
  return salida;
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
