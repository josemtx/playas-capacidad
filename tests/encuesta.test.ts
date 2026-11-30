// Formulario de encuesta (B-13), sin navegador: qué se pregunta a quién, qué sale del reloj, qué se
// envía, y la configuración de la que sale (cuestionario, campañas, lugares y plano de zonas).
import { describe, expect, test } from "vitest";
import { campanaLista } from "../scripts/playas.ts";
import { svgZonas } from "../scripts/mapa-zonas.ts";
import { datosEncuesta, paginas } from "../scripts/paginas.ts";
import { idsCampanas, idsCuestionarios, idsPlayas, leerCampana, leerCuestionario, leerLugares, leerPlaya } from "../scripts/playas.ts";
import { abierta, canalDe, canalesPorDefecto, CODIGO_ENCUESTADORES, codigoEncuestadores, validarCampana } from "../src/nucleo/campana.ts";
import { validarCuestionario, type Cuestionario } from "../src/nucleo/cuestionario.ts";
import { delReloj, envioDe, faltan, modoDe, pantallasDe, pasosDe, situacionDe, type Valores } from "../src/nucleo/encuesta.ts";
import { validarLugares } from "../src/nucleo/lugares.ts";

const troncal = leerCuestionario("troncal-1.0");
const EJ = campanaLista("ejemplo", "ejemplo-prueba"), CF = campanaLista("confital", "confital-2026");
const ENC = "EJ-ENC-PRUEBA2345"; // código de quien encuesta (en la realidad, secreto y solo en la base)
const canal = (k: typeof EJ, codigo: string) => canalDe(k.campana, codigo, codigo === ENC ? "presencial" : null)!;
const ids = (k: typeof EJ, codigo?: string) => {
  const c = codigo ? canal(k, codigo) : undefined;
  return pasosDe(k.cuestionario, modoDe(c), k.config.playa.modulos, situacionDe(c)).flatMap((x) => x.preguntas.map((p) => p.id));
};

describe("qué se pregunta a quién", () => {
  test("con el QR de un cartel no se pregunta ni el día ni la hora: salen del reloj", () => {
    expect(ids(EJ, "EJ-A-01-v1")).not.toContain("contexto.tipo_dia");
    expect(ids(EJ, "EJ-A-01-v1")).not.toContain("contexto.franja");
    for (const sin of [ids(EJ, "EJ-WEB-v1"), ids(EJ)]) expect(sin).toEqual(expect.arrayContaining(["contexto.tipo_dia", "contexto.franja"]));
  });
  test("lo que apunta quien encuesta solo sale en el canal presencial", () => {
    expect(ids(EJ, ENC)).toEqual(expect.arrayContaining(["contexto.personas_estimadas", "contexto.personas_contadas"]));
    expect(ids(EJ, "EJ-A-01-v1").filter((x) => x.includes("personas"))).toEqual([]);
  });
  test("el cierre al baño y a los vehículos solo se pregunta en las playas con ese módulo", () => {
    expect(ids(CF, "CF-D-01-v1")).toEqual(expect.arrayContaining(["condicionante.cierre_bano", "condicionante.cierre_trafico"]));
    expect(ids(EJ, "EJ-A-01-v1").filter((x) => x.startsWith("condicionante"))).toEqual([]);
  });
  test("una pregunta por pantalla; van juntos el lugar con dónde vive, y los servicios opcionales", () => {
    const c = canal(CF, "CF-D-01-v1");
    const pantallas = pantallasDe(pasosDe(CF.cuestionario, modoDe(c), CF.config.playa.modulos, situacionDe(c))).map((x) => x.preguntas.map((p) => p.id));
    expect(pantallas).toHaveLength(23);
    expect(pantallas[0]).toEqual(["contexto.zona"]);
    expect(pantallas.at(-1)).toEqual(["perfil.procedencia", "perfil.lugar"]); // el perfil, al final
    expect(pantallas.filter((x) => x.length > 1)).toEqual([expect.arrayContaining(["servicio.socorrismo", "servicio.senalizacion"]), ["perfil.procedencia", "perfil.lugar"]]);
  });
});

describe("lo que se envía", () => {
  const pregunta = (id: string) => troncal.preguntas.find((p) => p.id === id)!;
  test("la franja y el tipo de día, según el reloj de quien responde", () => {
    const franja = pregunta("contexto.franja"), tipo = pregunta("contexto.tipo_dia");
    const a = (hora: string) => new Date(`2026-11-${hora}`); // 14 de noviembre de 2026: sábado
    expect(["14T08:30", "14T11:59", "14T12:00", "14T15:59", "14T16:00", "14T21:00"].map((h) => delReloj(franja, a(h)))).toEqual(["manana", "manana", "mediodia", "mediodia", "tarde", "tarde"]);
    expect(["14T10:00", "15T10:00", "16T10:00", "20T10:00"].map((h) => delReloj(tipo, a(h)))).toEqual(["pico", "pico", "valle", "valle"]);
  });

  test("por un cartel: su zona, su canal, el día y la franja; nunca la hora", () => {
    const valores: Valores = { "contexto.zona": "A", espacio: "amplio", "perfil.procedencia": "mismo_municipio", "perfil.lugar": "Otro", "contexto.personas_contadas": "40" };
    const e = envioDe({ campana: EJ.campana, cuestionario: troncal, canal: canal(EJ, "EJ-A-01-v1"), modulos: [], valores, lugarOtro: "  Mi caserío ", cuando: new Date("2026-11-14T17:45:12"), envio: "e1" });
    expect(e).toEqual({
      campana: "ejemplo-prueba", canal: "EJ-A-01-v1", unidad: "A", dia: "2026-11-14", franja: "tarde", modo: "en_linea",
      respuestas: { espacio: "amplio", "perfil.procedencia": "mismo_municipio", "perfil.lugar": "Otro", "contexto.tipo_dia": "pico" }, // sin las personas contadas: no es presencial
      envio: "e1", lugar_otro: "Mi caserío",
    });
    expect(JSON.stringify(e)).not.toMatch(/17|45/);
  });

  test("por un enlace, el día y la franja habituales son los que dice la persona; presencial, los números van como números", () => {
    const web = envioDe({ campana: EJ.campana, cuestionario: troncal, canal: canal(EJ, "EJ-WEB-v1"), modulos: [], valores: { "contexto.franja": "manana", "contexto.tipo_dia": "valle" }, cuando: new Date("2026-11-14T17:45"), envio: "e2" });
    expect([web.franja, web.respuestas["contexto.tipo_dia"], web.unidad, web.lugar_otro]).toEqual(["manana", "valle", null, null]);
    const presencial = envioDe({ campana: EJ.campana, cuestionario: troncal, canal: canal(EJ, ENC), modulos: [], valores: { "contexto.personas_contadas": "40" }, lugarOtro: "no cuenta sin «Otro»", cuando: new Date("2026-11-16T09:00"), envio: "e3" });
    expect([presencial.modo, presencial.franja, presencial.respuestas["contexto.personas_contadas"], presencial.lugar_otro]).toEqual(["presencial", "manana", 40, null]);
  });

  test("faltan: las obligatorias sin respuesta y los números fuera de su rango", () => {
    const lista = ["espacio", "servicio.limpieza", "contexto.personas_contadas"].map(pregunta);
    expect(faltan(lista, {}).map((p) => p.id)).toEqual(["espacio", "contexto.personas_contadas"]);
    expect(faltan(lista, { espacio: "amplio", "contexto.personas_contadas": "12" })).toEqual([]);
    for (const mal of ["-1", "12.5", "doce", "5001"]) expect(faltan(lista, { espacio: "amplio", "contexto.personas_contadas": mal }).map((p) => p.id)).toEqual(["contexto.personas_contadas"]);
  });
});

describe("configuración del formulario", () => {
  test("el troncal tiene enunciado en español y en inglés para todo lo que se pregunta, y cada pregunta está en un paso", () => {
    expect(validarCuestionario(troncal)).toEqual([]);
    const sinEnunciado = (c: Cuestionario) => validarCuestionario({ ...c, preguntas: c.preguntas.map((p) => (p.id === "espacio" ? { ...p, enunciado: undefined } : p)) });
    expect(sinEnunciado(troncal)).toEqual(["Pregunta espacio: está en el formulario y no tiene enunciado"]);
    const sinPaso = validarCuestionario({ ...troncal, formulario: { pasos: troncal.formulario!.pasos.slice(1) } });
    expect(sinPaso).toContain("Pregunta espacio: no está en ningún paso del formulario");
  });
  test("el validador avisa de un reloj mal repartido, un módulo raro y un «segun» que no es de un lugar", () => {
    const con = (id: string, cambio: object) => validarCuestionario({ ...troncal, preguntas: troncal.preguntas.map((p) => (p.id === id ? { ...p, ...cambio } : p)) });
    expect(con("contexto.tipo_dia", { opciones: troncal.preguntas.find((p) => p.id === "contexto.tipo_dia")!.opciones!.map((o) => ({ ...o, dias: [0] })) })[0]).toMatch(/se reparten los días/);
    expect(con("espacio", { modulo: "Baño cerrado" })[0]).toMatch(/módulo/);
    expect(con("espacio", { segun: "perfil.procedencia" })[0]).toMatch(/solo para lugares/);
    expect(con("contexto.personas_contadas", { min: 10, max: 5 })[0]).toMatch(/min ≤ max/);
  });

  test("las campañas de la configuración son válidas, y sus canales no se repiten entre playas", () => {
    const canales: string[] = [];
    for (const playa of idsPlayas())
      for (const id of idsCampanas(playa)) {
        const c = leerCampana(playa, id);
        expect(validarCampana(c, leerPlaya(playa), idsCuestionarios()), id).toEqual([]);
        expect(c.id).toBe(id);
        canales.push(...c.canales.map((k) => k.codigo));
      }
    expect(new Set(canales).size).toBe(canales.length);
    expect(canalesPorDefecto(CF.config).map((k) => k.codigo)).toEqual(["CF-A1-01-v1", "CF-A2-01-v1", "CF-B-01-v1", "CF-C-01-v1", "CF-D-01-v1", "CF-E-01-v1", "CF-F-01-v1", "CF-G-01-v1", "CF-WEB-v1"]);
  });
  test("el canal de quien encuesta: código secreto que no está en la configuración ni en la página", () => {
    const codigos = new Set(Array.from({ length: 50 }, () => codigoEncuestadores("CF")));
    expect(codigos.size).toBe(50);
    for (const c of codigos) expect(c).toMatch(CODIGO_ENCUESTADORES);
    // Solo con «modo=presencial» y con la forma de un código de encuestador; si no, como sin canal.
    expect(canalDe(EJ.campana, ENC, "presencial")).toEqual({ codigo: ENC, tipo: "presencial" });
    expect([canalDe(EJ.campana, ENC, null), canalDe(EJ.campana, "<script>", "presencial"), canalDe(EJ.campana, "EJ-A-01-v1", "presencial")?.tipo]).toEqual([undefined, undefined, "cartel"]);
    expect(validarCampana({ ...EJ.campana, canales: [...EJ.campana.canales, { codigo: ENC, tipo: "presencial" }] }, EJ.config, idsCuestionarios())).toEqual([`Canal ${ENC}: el de quien encuesta no va en la configuración (sería público); se crea con npm run campana:encuestadores`]);
    expect(JSON.stringify(datosEncuesta("ejemplo"))).not.toMatch(/-ENC-/);
  });

  test("una campaña mal escrita no pasa", () => {
    const mala = { ...EJ.campana, id: "Con Espacios", cuestionario: "no-existe", fin: "2026-01-01", canales: [{ codigo: "EJ A", tipo: "cartel" as const }, { codigo: "EJ-Z", tipo: "cartel" as const, unidad: "Z9" }] };
    expect(validarCampana(mala, EJ.config, idsCuestionarios())).toHaveLength(6); // id, cuestionario, fin, código del canal, cartel sin zona y zona que no existe
    expect([abierta(EJ.campana, "2026-10-31"), abierta(EJ.campana, "2026-11-16"), abierta({ ...EJ.campana, fin: "2026-11-10" }, "2026-11-16"), abierta({ ...EJ.campana, activa: false }, "2026-11-16")]).toEqual([false, true, false, false]);
  });

  test("lugares de procedencia: listas cerradas, sin la propia isla ni el propio municipio, y con los nombres del estudio", () => {
    const cf = leerLugares(CF.config.playa);
    expect(validarLugares(cf)).toEqual([]);
    expect(cf.mismo_municipio).toEqual(expect.arrayContaining(["La Isleta", "Guanarteme", "Canalejas", "San Lázaro", "Santa Catalina - Las Canteras"]));
    expect(cf.otro_municipio).toHaveLength(20);
    expect(cf.otro_municipio).toEqual(expect.arrayContaining(["Telde", "Arucas", "Santa Brígida"]));
    expect(cf.otro_municipio).not.toContain("Las Palmas de Gran Canaria");
    expect(cf.otra_isla).toHaveLength(7);
    expect(cf.otra_isla).not.toContain("Gran Canaria");
    expect(cf.turismo_internacional).toContain("Alemania");
    expect(validarLugares({ x: ["Otro", "A", "A", " B"] })).toHaveLength(3);
    // Una playa cuya isla no tiene lista: no hay barrios ni municipios, pero sí lo común.
    expect(leerLugares({ ...CF.config.playa, isla: "Isla sin lista" })).toMatchObject({ mismo_municipio: [], otro_municipio: [] });
  });

  test("el plano de zonas dibuja todas las unidades con su código y pesa poco", () => {
    for (const k of [CF, EJ]) {
      const svg = svgZonas(k.config);
      for (const u of k.config.capacidad.unidades) expect(svg, u.codigo).toContain(`<path data-zona="${u.codigo}" d="M`);
      expect(svg.length).toBeLessThan(20_000);
      expect(svg).not.toMatch(/NaN|Infinity|undefined/);
    }
  });

  test("la página de la encuesta lleva sus datos, solo se conecta con la base y no se enlaza desde las demás", () => {
    const api = { url: "https://pruebas.supabase.co/", clave: "sb_publishable_pruebas" };
    const generadas = paginas(api), html = generadas["playas/ejemplo/encuesta/index.html"];
    expect(html).toContain("connect-src 'self' https://pruebas.supabase.co;");
    expect(html).toContain('<meta name="robots" content="noindex" />');
    const datos = JSON.parse(html.match(/<script type="application\/json" data-datos>(.*)<\/script>/)![1]);
    expect(datos).toEqual(JSON.parse(JSON.stringify(datosEncuesta("ejemplo", api))));
    expect(datos.api).toEqual({ url: "https://pruebas.supabase.co", clave: "sb_publishable_pruebas" });
    expect(datos.campana.id).toBe("ejemplo-prueba");
    for (const [ruta, otra] of Object.entries(generadas)) if (!ruta.includes("/encuesta/")) expect(otra, ruta).not.toContain("encuesta/");
    // Sin la dirección de la base (p. ej. en una prueba), el formulario no puede enviar y lo dice.
    expect(datosEncuesta("ejemplo")!.api).toBeNull();
    // Un texto de la configuración con «<» no puede cerrar el bloque de datos.
    expect(html.match(/<script type="application\/json" data-datos>(.*)<\/script>/)![1]).not.toContain("<");
  });
});
