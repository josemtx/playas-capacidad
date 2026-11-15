// Páginas de cada playa (#6 del handoff). Al arrancar Vite (desarrollo y compilación) se generan
// desde la configuración de cada playa (config/playas/<id>/) y las plantillas comunes de
// src/paginas/, en playas/<id>/ (fuera de git). Añadir una playa = crear su carpeta de
// configuración: no se toca src/ ni vite.config.ts.
//   playas/<id>/index.html         su historia (si tiene historia.html) o, si no, su ficha
//   playas/<id>/datos/index.html   su panel de datos
// ponytail: la ficha es provisional (nombre y enlace al panel); el paso 3 (#7) la convierte en la
// ficha genérica con la zonificación y las capacidades.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Historia } from "../src/datos/historia.ts";
import { enFrase, type Playa } from "../src/nucleo/config.ts";
import { idsPlayas, RAIZ_PLAYAS } from "./playas.ts";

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

// Enlaces del menú, con la sangría de las plantillas.
const menu = (enlaces: { texto: string; href: string; actual?: boolean }[]) =>
  enlaces.map((e) => `        <a href="${esc(e.href)}"${e.actual ? ' aria-current="page"' : ""}>${esc(e.texto)}</a>`).join("\n");

// Ruta de cada página generada → su HTML.
export function paginas(): Record<string, string> {
  const plantilla = (ruta: string) => leer(join("src/paginas", ruta));
  const salida: Record<string, string> = {};
  for (const id of idsPlayas()) {
    const dir = join(RAIZ_PLAYAS, id);
    const playa: Playa = JSON.parse(leer(join(dir, "playa.json")));
    const historia: Historia | undefined = existsSync(join(dir, "historia.html")) ? JSON.parse(leer(join(dir, "historia.json"))) : undefined;
    const corto = playa.nombre.replace(/^(El|La|Los|Las) /, "");
    const { el, del } = enFrase(playa.nombre);
    const datos = { id, nombre: playa.nombre, municipio: playa.municipio, isla: playa.isla, corto, marca: `GeoLab ${corto}`, el, del };
    const anclas = historia?.pagina.menu ?? [];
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
      : rellenar(plantilla("ficha/pagina.html"), { ...datos, raiz }, { menu: menu([{ texto: "Panel de datos", href: "datos/" }]), pie: pie(raiz, false) });

    // Su panel de datos (playas/<id>/datos/).
    salida[`${SALIDA}/${id}/datos/index.html`] = rellenar(plantilla("panel/pagina.html"), { ...datos, raiz: "../../../" }, {
      menu: menu([...anclas.map((a) => ({ texto: a.texto, href: `../#${a.ancla}` })), { texto: "Panel de datos", href: "./", actual: true }]),
      pie: pie("../../../", false),
    });
  }
  return salida;
}

// Escribe las páginas (solo las que cambian) y devuelve las entradas de Vite:
// { confital: "playas/confital/index.html", "confital-datos": "playas/confital/datos/index.html", … }.
export function escribirPaginas() {
  const entradas: Record<string, string> = {};
  for (const [ruta, html] of Object.entries(paginas())) {
    mkdirSync(dirname(ruta), { recursive: true });
    if (!existsSync(ruta) || leer(ruta) !== html) writeFileSync(ruta, html);
    entradas[ruta.slice(SALIDA.length + 1, -"/index.html".length).replace("/", "-")] = ruta;
  }
  return entradas;
}
