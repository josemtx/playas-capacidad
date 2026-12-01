// Páginas generadas de cada playa (#6 del handoff): cada carpeta de config/playas/ da su página y su
// panel, sin tocar src/ ni vite.config.ts, y ningún texto de la configuración entra como HTML.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, test } from "vitest";
import { conBloques, paginas, rellenar, seccionesFicha } from "../scripts/paginas.ts";
import { idsCampanas, idsPlayas, leerPlaya } from "../scripts/playas.ts";

const generadas = paginas();

describe("páginas de cada playa", () => {
  test("cada playa configurada tiene su página y su panel; con una campaña, también su encuesta", () => {
    expect(Object.keys(generadas).sort()).toEqual([...idsPlayas().flatMap((id) => [`playas/${id}/datos/index.html`, `playas/${id}/index.html`, ...(idsCampanas(id).length ? [`playas/${id}/encuesta/index.html`] : []), ...(leerPlaya(id).playa.reportes ? [`playas/${id}/reportar/index.html`] : [])]), "gestion/index.html"].sort());
  });

  test("ninguna página deja huecos de la plantilla sin rellenar", () => {
    for (const [ruta, html] of Object.entries(generadas)) expect(html.match(/\{\{[^}]*\}\}/g), ruta).toBeNull();
  });

  test("el Confital tiene su historia y su menú; el panel enlaza a las secciones de la historia", () => {
    const historia = generadas["playas/confital/index.html"], panel = generadas["playas/confital/datos/index.html"];
    expect(historia).toContain('<body data-playa="confital">');
    expect(historia).toContain("¿Cuánta gente cabe realmente en el Confital?");
    expect(historia).toContain('<a href="#capacidad">Primera investigación</a>');
    expect(panel).toContain('<a href="../#capacidad">Primera investigación</a>');
    expect(panel).toContain('<a href="./" aria-current="page">Panel de datos</a>');
    expect(panel).toContain("<title>Panel de datos · El Confital</title>");
  });

  test("una playa sin historia propia tiene su ficha, solo con las secciones de las que hay datos", () => {
    const ficha = generadas["playas/ejemplo/index.html"];
    expect(ficha).toContain('<h1 class="titular titular--capitulo">Playa de ejemplo (ficticia)</h1>');
    expect(ficha).toContain("/src/paginas/ficha/main.ts");
    expect(ficha).toContain('data-pasos="unidades"');
    // La playa de ejemplo aún no tiene encuesta, conteos ni conflictos publicados; como admite avisos,
    // la sección de conflictos está para enlazar su formulario (ADR-022).
    expect(seccionesFicha("ejemplo", leerPlaya("ejemplo").playa)).toEqual({ conteos: false, percepcion: false, conflictos: true });
    expect(ficha).not.toMatch(/id="(conteos|percepcion)"|<!-- \/?si:/);
    expect(seccionesFicha("ejemplo", { ...leerPlaya("ejemplo").playa, reportes: { abierto: false } }).conflictos).toBe(false);
    expect(ficha).toContain('<a href="#zonas">Zonas y capacidad</a>');
    expect(generadas["playas/ejemplo/datos/index.html"]).toContain('<a href="../#zonas">Zonas y capacidad</a>');
    // Con los datos del Confital, la ficha llevaría todas sus secciones.
    expect(seccionesFicha("confital", leerPlaya("confital").playa)).toEqual({ conteos: true, percepcion: true, conflictos: true });
  });

  test("los bloques opcionales se quitan o se quedan; uno desconocido es un error", () => {
    const p = "<main>\n<!-- si:a -->\n<p>A</p>\n<!-- /si:a -->\n<!-- si:b -->\n<p>B</p>\n<!-- /si:b -->\n</main>";
    expect(conBloques(p, { a: true, b: false })).toBe("<main>\n<p>A</p>\n</main>");
    expect(() => conBloques(p, { a: true })).toThrow(/«b»/);
  });

  test("las imágenes de la carpeta de cada playa existen", () => {
    for (const [ruta, html] of Object.entries(generadas))
      for (const [, src] of html.matchAll(/src="(\.\.\/[^"]*config\/playas\/[^"]+)"/g)) expect(existsSync(resolve(ruta, "..", src)), `${ruta}: ${src}`).toBe(true);
  });

  test("los textos de la configuración se escapan; una clave que no existe es un error", () => {
    expect(rellenar("<h1>{{nombre}}</h1>", { nombre: '<img src=x onerror="alert(1)">' })).toBe("<h1>&lt;img src=x onerror=&quot;alert(1)&quot;&gt;</h1>");
    expect(() => rellenar("<p>{{falta}}</p>", {})).toThrow(/\{\{falta\}\}/);
  });

  test("las plantillas comunes no nombran ninguna playa", () => {
    const plantillas = readdirSync("src/paginas", { recursive: true, encoding: "utf-8" }).filter((f) => f.endsWith(".html"));
    expect(plantillas.length).toBeGreaterThanOrEqual(4);
    for (const f of plantillas) expect(readFileSync(join("src/paginas", f), "utf-8"), f).not.toMatch(/confital/i);
  });
});
