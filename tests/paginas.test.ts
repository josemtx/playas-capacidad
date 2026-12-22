// Páginas generadas (#6 del handoff, ADR-023): la portada y «El proyecto» salen de config/web/, y
// cada carpeta de config/playas/ da su página corta, su estudio completo y su panel, sin tocar src/
// ni vite.config.ts. Ningún texto de la configuración entra como HTML.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, test } from "vitest";
import { cifras, conBloques, infoPlaya, leerWeb, paginas, posicion, rellenar, respuestaCapacidad, seccionesFicha } from "../scripts/paginas.ts";
import { idsCampanas, idsPlayas, leerPlaya } from "../scripts/playas.ts";

const generadas = paginas();

describe("páginas de la web", () => {
  test("la portada, «El proyecto» y, de cada playa, su página, su estudio y su panel; con una campaña, también su encuesta", () => {
    expect(Object.keys(generadas).sort()).toEqual(
      [
        "index.html",
        "proyecto/index.html",
        ...idsPlayas().flatMap((id) => [
          `playas/${id}/index.html`,
          `playas/${id}/estudio/index.html`,
          `playas/${id}/datos/index.html`,
          ...(idsCampanas(id).length ? [`playas/${id}/encuesta/index.html`] : []),
          ...(leerPlaya(id).playa.reportes ? [`playas/${id}/reportar/index.html`] : []),
        ]),
        "gestion/index.html",
      ].sort(),
    );
  });

  test("en la web publicada, la encuesta y el aviso de problemas no llevan la dirección de la base", () => {
    const api = { url: "https://pruebas.supabase.co", clave: "sb_publishable_pruebas" };
    const soloPanel = paginas(api, false), todo = paginas(api);
    expect(soloPanel["gestion/index.html"]).toContain('"url":"https://pruebas.supabase.co"');
    for (const ruta of ["playas/ejemplo/encuesta/index.html", "playas/ejemplo/reportar/index.html"]) {
      expect(soloPanel[ruta], ruta).not.toContain("pruebas.supabase.co");
      expect(todo[ruta], ruta).toContain("pruebas.supabase.co");
    }
    // Las figuras del artículo (ADR-025) sí consultan la base, solo en su playa, y la página dice que son la excepción
    for (const p of [soloPanel, todo]) {
      expect(p["playas/confital/datos/index.html"]).toContain("connect-src 'self' https://pruebas.supabase.co;");
      expect(p["playas/confital/datos/index.html"]).toContain("salvo en las figuras del artículo");
      expect(p["playas/ejemplo/datos/index.html"]).not.toContain("pruebas.supabase.co");
      expect(p["playas/ejemplo/datos/index.html"]).toContain("para que nadie pueda ser reconocido.</p>");
    }
  });

  test("ninguna página deja huecos de la plantilla sin rellenar", () => {
    for (const [ruta, html] of Object.entries(generadas)) expect(html.match(/\{\{[^}]*\}\}/g), ruta).toBeNull();
  });

  test("el menú común tiene cuatro entradas y marca dónde se está", () => {
    const menu = (html: string) => [...html.matchAll(/<nav class="cab__menu"[\s\S]*?<\/nav>/g)][0][0];
    expect(menu(generadas["index.html"]).match(/<a /g)).toHaveLength(4);
    expect(menu(generadas["index.html"])).toContain('<a href="./" aria-current="page">Inicio</a>');
    expect(menu(generadas["proyecto/index.html"])).toContain('<a href="../proyecto/" aria-current="page">El proyecto</a>');
    expect(menu(generadas["playas/confital/index.html"])).toContain('<a href="../../#playas" aria-current="true">Playas</a>');
    expect(menu(generadas["playas/confital/index.html"])).toContain('<a class="cab__participa" href="#participa">Participa</a>');
    // Lo que cuelga de una playa dice dónde se está y vuelve a ella
    expect(generadas["playas/confital/estudio/index.html"]).toContain('<a href="../">El Confital</a> / <span aria-current="page">La investigación completa</span>');
    expect(generadas["playas/confital/datos/index.html"]).toContain('<a href="../">El Confital</a> / <span aria-current="page">Qué opina quien la visita</span>');
  });

  test("la portada lleva a las playas, salvo la ficticia de las pruebas, y enseña los cuatro apartados con la destacada", () => {
    const portada = generadas["index.html"];
    expect(portada).toContain('<a class="pin-playa" href="playas/confital/"');
    expect(portada).toContain('<a class="ficha-playa" href="playas/confital/">');
    expect(portada).toContain('<span class="chip chip--estudio">Estudio completo, 2024–2026</span>');
    expect(portada).not.toContain("playas/ejemplo/");
    // Arriba, la foto aérea de la playa destacada con sus zonas; debajo, su respuesta
    expect(portada).toContain('<div class="escena"');
    expect(portada.match(/<path class="escena__zona"/g)?.length).toBeGreaterThan(3);
    expect(portada).toContain('<p class="destacada__respuesta">Algunos días, en el área de reposo.</p>');
    expect(portada.match(/<li class="promesa">/g)).toHaveLength(4);
    expect(portada).toContain('<a class="enlace" href="playas/confital/estudio/#capacidad">Verlo en el Confital');
    expect(portada).toContain('<a class="enlace" href="playas/confital/datos/">Verlo en el Confital');
    // Los cuatro «Verlo en el Confital» suenan distinto con lector de pantalla
    expect(portada).toContain('Verlo en el Confital<span class="visualmente-oculto">: qué opina quien la visita</span></a>');
    expect(generadas["proyecto/index.html"]).toContain("Adrián Cabrera Sánchez (investigación)<br />José Mataix Pérez");
  });

  test("la página de una playa: sus cifras, sus cuatro apartados y, si no hay nada abierto, sin botones de participar", () => {
    const confital = generadas["playas/confital/index.html"];
    // Primero, la respuesta para la playa entera con sus zonas; después, las demás cifras
    expect(confital).toContain('<h2 class="cifra__pregunta">¿Se supera la capacidad del Confital?</h2>');
    expect([...confital.matchAll(/<span class="zonas-cabe__nombre">([^<]+)<\/span>.*?<b>([^<]+)<\/b>/g)].map((m) => [m[1], m[2]])).toEqual([
      ["Área de reposo", "83"],
      ["Zona de surf intermareal", "34"],
      ["Pasarela de madera", "24"],
    ]);
    expect([...confital.matchAll(/<div class="cifra">\s*<b>([^<]+)<\/b><span>([^<]+)<\/span>/g)].map((m) => [m[1], m[2]])).toEqual([
      ["1.250", "personas entraron el día con más gente, a lo largo de todo el día"],
      ["74 %", "siente que hay espacio de sobra"],
      ["174", "personas han contado cómo la viven"],
    ]);
    expect(confital).toContain("Entre diciembre de 2025 y abril de 2026.");
    for (const [id, href] of [["cabe", "estudio/#capacidad"], ["opina", "datos/"], ["mejorar", "estudio/#conflictos"], ["proponemos", "estudio/#propuesta"]])
      expect(confital).toContain(`<a class="apartado" id="${id}" href="${href}">`);
    expect(confital).toContain("Muy pronto podrás contarnos cómo la ves");
    expect(confital).not.toContain('href="encuesta/"');
    expect(confital).toContain('<a href="../../informe/?playa=confital&amp;mes=2026-04">Informe del último mes</a>');
    // La de ejemplo no tiene encuesta publicada ni propuesta, pero sí admite avisos
    const ejemplo = generadas["playas/ejemplo/index.html"];
    expect(ejemplo).toContain('<a class="apartado" id="cabe" href="estudio/#zonas">');
    expect(ejemplo).toContain('<div class="apartado apartado--sin" id="opina">');
    expect(ejemplo).toContain('<div class="apartado apartado--sin" id="proponemos">');
    expect(ejemplo).toContain('<a class="boton boton--borde" href="reportar/">Avisar de un problema</a>');
    expect(ejemplo).toContain('<span class="chip">En preparación</span>');
  });

  test("una playa de demostración lo dice en su ficha de la portada, en sus cifras y arriba en todas sus páginas", () => {
    const portada = generadas["index.html"];
    // Primero la destacada (estudio real); la de demostración, después
    expect(portada.indexOf('href="playas/confital/"')).toBeLessThan(portada.indexOf('href="playas/alcaravaneras/"'));
    expect(portada).toContain('<span class="chip chip--demo">Demostración · datos simulados</span>');
    const demo = generadas["playas/alcaravaneras/index.html"];
    expect(demo).toContain('<span class="chip chip--demo">Demostración · datos simulados</span>');
    // El aviso de datos simulados, una sola vez encima de las cifras (no repetido en cada una)
    expect(cifras(infoPlaya("alcaravaneras")).every((c) => c.nota === "")).toBe(true);
    expect(demo.split("Dato simulado: esta playa es una demostración.").length - 1).toBe(1);
    for (const pagina of ["estudio", "datos"]) expect(generadas[`playas/alcaravaneras/${pagina}/index.html`]).toMatch(/<p class="contenedor miga">.*<span class="chip chip--demo">Demostración · datos simulados<\/span><\/p>/);
    expect(generadas["playas/confital/datos/index.html"]).not.toContain("chip--demo");
  });

  test("los datos simulados solo existen para playas de demostración y su campaña lo dice en el nombre", () => {
    for (const f of readdirSync("datos/agregados").filter((x) => x.endsWith(".json"))) {
      const ag = JSON.parse(readFileSync(join("datos/agregados", f), "utf-8"));
      const demo = leerPlaya(ag.playa).playa.pagina?.estado === "demostracion";
      expect(ag.campana.nombre.startsWith("Demostración"), f).toBe(demo);
    }
  });

  test("las cifras salen de los datos públicos; la capacidad, de la configuración, también sin datos", () => {
    expect(cifras(infoPlaya("confital")).map((c) => c.valor)).toEqual(["1.250", "74 %", "174"]);
    expect(cifras(infoPlaya("ejemplo"))).toEqual([]);
    // Con respuesta configurada, sus zonas en su orden; sin ella, las tres que más gente acogen
    expect(respuestaCapacidad(infoPlaya("confital")).zonas.map((z) => z.cce)).toEqual([83, 34, 24]);
    const ejemplo = respuestaCapacidad(infoPlaya("ejemplo"));
    expect(ejemplo.pregunta).toBeUndefined();
    expect(ejemplo.zonas.length).toBeGreaterThan(0);
    expect(ejemplo.zonas.length).toBeLessThanOrEqual(3);
    expect(ejemplo.zonas.map((z) => z.cce)).toEqual([...ejemplo.zonas.map((z) => z.cce)].sort((a, b) => b - a));
    // Un uso que ya está en una zona compuesta no sale otra vez suelto
    expect(respuestaCapacidad(infoPlaya("alcaravaneras")).zonas.map((z) => z.nombre)).toEqual(["Arena", "Zona de baño", "Paseo"]);
  });

  test("los puntos de los mapas caen donde dicen sus coordenadas, o no salen", () => {
    const { mapa } = leerWeb();
    expect(posicion(leerPlaya("confital").playa.centro, mapa.bbox)).toEqual({ x: 22.5, y: 26.7 });
    expect(posicion([-15.6, 27.9], mapa.bbox)).toBeNull();
  });

  test("el Confital tiene su historia en estudio/, con los enlaces a su panel un nivel más arriba", () => {
    const historia = generadas["playas/confital/estudio/index.html"];
    expect(historia).toContain('<body data-playa="confital">');
    expect(historia).toContain("¿Cuánta gente cabe realmente en el Confital?");
    expect(historia).toContain('href="../datos/#quien"');
    expect(historia).not.toMatch(/href="datos\//);
    expect(generadas["playas/confital/datos/index.html"]).toContain("<title>Panel de datos · El Confital</title>");
  });

  test("una playa sin historia propia tiene su ficha en estudio/, solo con las secciones de las que hay datos", () => {
    const ficha = generadas["playas/ejemplo/estudio/index.html"];
    expect(ficha).toContain('<h1 class="titular titular--capitulo">Playa de ejemplo (ficticia)</h1>');
    expect(ficha).toContain("/src/paginas/ficha/main.ts");
    expect(ficha).toContain('data-pasos="unidades"');
    // La playa de ejemplo aún no tiene encuesta, conteos ni conflictos publicados; como admite avisos,
    // la sección de conflictos está para enlazar su formulario (ADR-022).
    expect(seccionesFicha("ejemplo", leerPlaya("ejemplo").playa)).toEqual({ conteos: false, percepcion: false, conflictos: true });
    expect(ficha).not.toMatch(/id="(conteos|percepcion)"|<!-- \/?si:/);
    expect(seccionesFicha("ejemplo", { ...leerPlaya("ejemplo").playa, reportes: { abierto: false } }).conflictos).toBe(false);
    // Con los datos del Confital, la ficha llevaría todas sus secciones.
    expect(seccionesFicha("confital", leerPlaya("confital").playa)).toEqual({ conteos: true, percepcion: true, conflictos: true });
  });

  test("los bloques opcionales se quitan o se quedan; uno desconocido es un error", () => {
    const p = "<main>\n<!-- si:a -->\n<p>A</p>\n<!-- /si:a -->\n<!-- si:b -->\n<p>B</p>\n<!-- /si:b -->\n</main>";
    expect(conBloques(p, { a: true, b: false })).toBe("<main>\n<p>A</p>\n</main>");
    expect(() => conBloques(p, { a: true })).toThrow(/«b»/);
  });

  test("las imágenes de la configuración que usan las páginas existen", () => {
    for (const [ruta, html] of Object.entries(generadas))
      for (const [, src] of html.matchAll(/src="((?:\.\.?\/)+config\/[^"]+)"/g)) expect(existsSync(resolve(ruta, "..", src)), `${ruta}: ${src}`).toBe(true);
  });

  test("los textos de la configuración se escapan; una clave que no existe es un error", () => {
    expect(rellenar("<h1>{{nombre}}</h1>", { nombre: '<img src=x onerror="alert(1)">' })).toBe("<h1>&lt;img src=x onerror=&quot;alert(1)&quot;&gt;</h1>");
    expect(() => rellenar("<p>{{falta}}</p>", {})).toThrow(/\{\{falta\}\}/);
  });

  test("las plantillas comunes no nombran ninguna playa", () => {
    const plantillas = readdirSync("src/paginas", { recursive: true, encoding: "utf-8" }).filter((f) => f.endsWith(".html"));
    expect(plantillas.length).toBeGreaterThanOrEqual(8);
    for (const f of plantillas) expect(readFileSync(join("src/paginas", f), "utf-8"), f).not.toMatch(/confital/i);
  });
});
