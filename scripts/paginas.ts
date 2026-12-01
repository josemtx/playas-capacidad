// Páginas de cada playa (#6 del handoff). Al arrancar Vite (desarrollo y compilación) se generan
// desde la configuración de cada playa (config/playas/<id>/) y las plantillas comunes de
// src/paginas/, en playas/<id>/ (fuera de git). Añadir una playa = crear su carpeta de
// configuración: no se toca src/ ni vite.config.ts.
//   playas/<id>/index.html            su historia (si tiene historia.html) o, si no, su ficha
//   playas/<id>/datos/index.html      su panel de datos
//   playas/<id>/encuesta/index.html   su formulario de encuesta, si tiene una campaña (campanas/)
//   playas/<id>/reportar/index.html   su formulario para avisar de un problema, si tiene «reportes» en playa.json
//   gestion/index.html                el panel de gestión del personal técnico (uno para todas)
// La ficha (src/paginas/ficha/) solo lleva las secciones de las que la playa tiene datos públicos.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Agregados, DatosPlaya } from "../src/datos/agregados.ts";
import type { Historia } from "../src/datos/historia.ts";
import { enFrase, type Playa } from "../src/nucleo/config.ts";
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

// Enlaces del menú, con la sangría de las plantillas.
const menu = (enlaces: { texto: string; href: string; actual?: boolean }[]) =>
  enlaces.map((e) => `        <a href="${esc(e.href)}"${e.actual ? ' aria-current="page"' : ""}>${esc(e.texto)}</a>`).join("\n");

// Ruta de cada página generada → su HTML.
export function paginas(api?: Api): Record<string, string> {
  const plantilla = (ruta: string) => leer(join("src/paginas", ruta));
  const salida: Record<string, string> = {};
  for (const id of idsPlayas()) {
    const dir = join(RAIZ_PLAYAS, id);
    const playa: Playa = JSON.parse(leer(join(dir, "playa.json")));
    const historia: Historia | undefined = existsSync(join(dir, "historia.html")) ? JSON.parse(leer(join(dir, "historia.json"))) : undefined;
    const corto = playa.nombre.replace(/^(El|La|Los|Las) /, "");
    const { el, del } = enFrase(playa.nombre);
    const datos = { id, nombre: playa.nombre, municipio: playa.municipio, isla: playa.isla, corto, marca: `GeoLab ${corto}`, el, del, zona: playa.zonasCompuestas?.[0]?.nombre ?? "" };
    const si = historia ? null : seccionesFicha(id, playa);
    const anclas = historia?.pagina.menu ?? [
      { texto: "Zonas y capacidad", ancla: "zonas" },
      ...(si?.conteos ? [{ texto: "Conteos", ancla: "conteos" }] : []),
      ...(si?.percepcion ? [{ texto: "Lo que dice la gente", ancla: "percepcion" }] : []),
      ...(si?.conflictos ? [{ texto: "Conflictos", ancla: "conflictos" }] : []),
    ];
    const pie = (raiz: string, ortofoto: boolean) =>
      rellenar(sinComentarioInicial(plantilla("pie.html")).trimEnd(), { ...datos, raiz }, {
        equipo: (playa.pie?.equipo ?? playa.informe?.participantes ?? ["GeoLab"]).map(esc).join("<br />"),
        licencias: [
          `${playa.pie?.fuentes ? `${playa.pie.fuentes} ` : ""}Solo se publican recuentos agregados.`,
          ...(ortofoto ? ["Ortofoto: GRAFCAN – Gobierno de Canarias (CC BY 4.0)."] : []),
          "Tipografía Inter (SIL OFL).",
        ].map(esc).join("<br />"),
      });

    // La página de la playa (playas/<id>/): su historia o su ficha.
    const raiz = "../../"; // de playas/<id>/ a la raíz de la web (img/…)
    salida[`${SALIDA}/${id}/index.html`] = historia
      ? rellenar(plantilla("historia/pagina.html"), { ...datos, raiz, titulo: historia.pagina.titulo, descripcion: historia.pagina.descripcion, resumen: historia.pagina.resumen }, {
          menu: menu([...anclas.map((a) => ({ texto: a.texto, href: `#${a.ancla}` })), { texto: "Panel de datos", href: "datos/" }]),
          // El texto de la historia lo escribe el equipo (no son datos de usuarios): va tal cual.
          contenido: rellenar(sinComentarioInicial(leer(join(dir, "historia.html"))), { raiz, config: `../../${RAIZ_PLAYAS}/${id}/` }),
          pie: pie(raiz, true),
        })
      : rellenar(conBloques(plantilla("ficha/pagina.html"), si!), { ...datos, raiz }, {
          menu: menu([...anclas.map((a) => ({ texto: a.texto, href: `#${a.ancla}` })), { texto: "Panel de datos", href: "datos/" }]),
          pie: pie(raiz, true),
        });

    // Su formulario de encuesta (playas/<id>/encuesta/), si tiene una campaña. No se enlaza desde las
    // demás páginas mientras el texto legal esté pendiente de validar.
    const encuesta = datosEncuesta(id, api);
    if (encuesta)
      salida[`${SALIDA}/${id}/encuesta/index.html`] = rellenar(plantilla("encuesta/pagina.html"), { ...datos, raiz: "../../../", api: encuesta.api ? new URL(encuesta.api.url).origin : "" }, {
        datos: JSON.stringify(encuesta).replace(/</g, "\\u003c"),
        plano: svgZonas(leerPlaya(id)),
      });

    // Su formulario para avisar de un problema (playas/<id>/reportar/). Lo enlaza el mapa de conflictos
    // cuando está abierto («reportes.abierto», que no se activa hasta tener el texto legal, B-04).
    const reporte = datosReporte(id, api);
    if (reporte)
      salida[`${SALIDA}/${id}/reportar/index.html`] = rellenar(plantilla("reportar/pagina.html"), { ...datos, raiz: "../../../", api: reporte.api ? new URL(reporte.api.url).origin : "" }, {
        datos: JSON.stringify(reporte).replace(/</g, "\u003c"),
        plano: svgZonas(leerPlaya(id)),
      });

    // Su panel de datos (playas/<id>/datos/).
    salida[`${SALIDA}/${id}/datos/index.html`] = rellenar(plantilla("panel/pagina.html"), { ...datos, raiz: "../../../" }, {
      menu: menu([...anclas.map((a) => ({ texto: a.texto, href: `../#${a.ancla}` })), { texto: "Panel de datos", href: "./", actual: true }]),
      pie: pie("../../../", false),
    });
  }
  // El panel de gestión (uno para todas las playas): sin datos de ninguna, solo dónde está la base.
  const conApi = api?.url && api.clave ? { url: api.url.replace(/\/$/, ""), clave: api.clave } : null;
  salida["gestion/index.html"] = rellenar(plantilla("gestion/pagina.html"), { raiz: "../", api: conApi ? new URL(conApi.url).origin : "" }, {
    api_json: JSON.stringify(conApi).replace(/</g, "\u003c"),
  });
  return salida;
}

// Escribe las páginas (solo las que cambian) y devuelve las entradas de Vite:
// { confital: "playas/confital/index.html", "confital-datos": "playas/confital/datos/index.html", … }.
export function escribirPaginas(api?: Api) {
  const entradas: Record<string, string> = {};
  for (const [ruta, html] of Object.entries(paginas(api))) {
    mkdirSync(dirname(ruta), { recursive: true });
    if (!existsSync(ruta) || leer(ruta) !== html) writeFileSync(ruta, html);
    entradas[ruta.startsWith(`${SALIDA}/`) ? ruta.slice(SALIDA.length + 1, -"/index.html".length).replace("/", "-") : ruta.split("/")[0]] = ruta;
  }
  return entradas;
}
