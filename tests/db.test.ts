// Base de datos (B-12 y ADR-012): permisos, la única puerta del público para responder, reglas de
// publicación y alta de una playa y de sus campañas desde la configuración.
import type { PGlite } from "@electric-sql/pglite";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { campanaLista } from "../scripts/playas.ts";
import { leerPlaya } from "../scripts/playas.ts";
import { insertar, sqlCampana, sqlEncuestadores, sqlPlaya } from "../scripts/sql.ts";
import { como, crearBase } from "../scripts/base.ts";
import { CRUCES, CRUCES_POR_ZONA } from "../src/datos/agregados.ts";
import { canalDe } from "../src/nucleo/campana.ts";
import { diaLocal, envioDe, modoDe, pasosDe, situacionDe, type Envio, type Valores } from "../src/nucleo/encuesta.ts";

let db: PGlite;
const TECNICO_A = "11111111-1111-1111-1111-111111111111";
const TECNICO_B = "22222222-2222-2222-2222-222222222222";
// Siembra directa (como dueño de la base, sin pasar por responder): para las reglas de publicación.
const respuesta = (campana: string, canal: string | null, dia: string, respuestas: object, unidad: string | null = "A") =>
  insertar("respuesta", { campana_id: campana, canal_codigo: canal, unidad_codigo: unidad, dia, franja: "manana", modo: "en_linea", respuestas });
const punto = (lon: number, lat: number) => `st_setsrid(st_point(${lon}, ${lat}), 4326)`;

// Campañas de la configuración, como las crea `npm run campana:sql`.
const EJ = campanaLista("ejemplo", "ejemplo-prueba"), CF = campanaLista("confital", "confital-2026");
const ENC = "EJ-ENC-PRUEBA2345"; // el código secreto de quien encuesta en la playa de ejemplo
const hace = (dias: number) => diaLocal(new Date(Date.now() - dias * 86_400_000));

// Una respuesta completa y válida para un canal (o sin canal): la primera opción de cada pregunta que toca.
function completa(k: typeof EJ, canal?: string, cambios: Partial<Envio> = {}): Envio {
  const c = canalDe(k.campana, canal, canal?.includes("-ENC-") ? "presencial" : null);
  const valores: Valores = {};
  for (const { preguntas } of pasosDe(k.cuestionario, modoDe(c), k.config.playa.modulos, situacionDe(c)))
    for (const p of preguntas)
      valores[p.id] = p.tipo === "numero" ? "12" : p.tipo === "zona" ? k.config.capacidad.unidades[0].codigo : p.tipo === "lugar" ? k.lugares[valores[p.segun!]!][0] : p.opciones![0].codigo;
  return { ...envioDe({ campana: k.campana, cuestionario: k.cuestionario, canal: c, modulos: k.config.playa.modulos, valores, cuando: new Date(), envio: randomUUID() }), ...cambios };
}
const con = (e: Envio, respuestas: Record<string, unknown>) => ({ ...e, respuestas: { ...e.respuestas, ...respuestas } as Envio["respuestas"] });
const sin = (e: Envio, pregunta: string) => ({ ...e, respuestas: Object.fromEntries(Object.entries(e.respuestas).filter(([k]) => k !== pregunta)) });
const responder = (e: Envio) =>
  como(db, "anon", () => db.query("select responder($1, $2, $3, $4, $5, $6, $7, $8, $9)", [e.campana, e.canal, e.unidad, e.dia, e.franja, e.modo, e.respuestas, e.envio, e.lugar_otro]));
// Las reglas de publicación (n ≥ 10, «Otro», «(otras zonas)») están en v_indicador y en el cruce, que
// ya no son públicos: los lee publicar() para la copia publicada por tandas (ADR-018).
const enDirecto = <T>(leer: () => Promise<T>) => leer();
const cuantas = async (campana: string) => (await db.query<{ n: number }>("select count(*)::int as n from respuesta where campana_id = $1", [campana])).rows[0].n;

beforeAll(async () => {
  db = await crearBase();
  await db.exec(sqlPlaya(leerPlaya("confital")) + sqlPlaya(leerPlaya("ejemplo")));
  await db.exec(
    [
      insertar("cuestionario_version", { id: "minimo", preguntas: [], publicada: "2026-11-15" }),
      insertar("campana", { id: "ej-2026", playa_id: "ejemplo", version_id: "minimo", nombre: "Campaña de prueba", inicio: "2026-11-01", modo: "en_linea", activa: true }),
      insertar("campana", { id: "cf-2026", playa_id: "confital", version_id: "minimo", nombre: "Confital de prueba", inicio: "2026-11-01", modo: "en_linea", activa: true }),
      insertar("canal", { codigo: "EJ-A01-v1", playa_id: "ejemplo", tipo: "cartel", unidad_codigo: "A" }),
      insertar("usuario_rol", { usuario: TECNICO_A, municipio_id: "municipio-de-ejemplo", rol: "tecnico" }),
      insertar("usuario_rol", { usuario: TECNICO_B, municipio_id: "las-palmas-de-gran-canaria", rol: "tecnico" }),
      insertar("reporte", { playa_id: "ejemplo", categoria: "LIM", unidad_codigo: "A", texto: "Basura junto al paseo", dia: "2026-11-15" }),
    ].join("\n"),
  );
  await db.exec(sqlCampana(EJ.config, EJ.campana, EJ.cuestionario, EJ.lugares) + sqlCampana(CF.config, CF.campana, CF.cuestionario, CF.lugares));
  await db.exec(sqlEncuestadores("ejemplo", "EJ-ENC-RETIRADO22") + sqlEncuestadores("ejemplo", ENC)); // el primero queda retirado
  // Variantes de la campaña de ejemplo: cerrada, que aún no ha empezado y con un tope de 2 respuestas al día.
  for (const cambios of [{ id: "ej-cerrada", activa: false }, { id: "ej-futura", inicio: hace(-30) }, { id: "ej-tope", topeDiario: 2 }])
    await db.exec(sqlCampana(EJ.config, { ...EJ.campana, ...cambios, canales: [] }, EJ.cuestionario, EJ.lugares));
}, 120_000);
afterAll(async () => db?.close());

describe("alta de una playa desde su configuración", () => {
  test("el Confital entra con sus 8 unidades, 9 usos con capacidad y el área de reposo en 83", async () => {
    const r = await db.query<{ unidades: number; usos: number; reposo: number }>(
      "select (select count(*)::int from unidad where playa_id = 'confital') as unidades, (select count(*)::int from capacidad where playa_id = 'confital') as usos, (select sum(cce)::int from capacidad where playa_id = 'confital' and uso_id in ('C.1', 'C.2')) as reposo",
    );
    expect(r.rows[0]).toEqual({ unidades: 8, usos: 9, reposo: 83 });
  });
  test("las geometrías son válidas y caen en Gran Canaria", async () => {
    const r = await db.query<{ invalidas: number; fuera: number }>(
      "select count(*) filter (where not st_isvalid(geom))::int as invalidas, count(*) filter (where not st_intersects(geom, st_makeenvelope(-15.85, 27.7, -15.35, 28.2, 4326)))::int as fuera from unidad where playa_id = 'confital'",
    );
    expect(r.rows[0]).toEqual({ invalidas: 0, fuera: 0 });
  });
  test("una campaña entra con su cuestionario, sus lugares y sus canales, y se puede volver a cargar", async () => {
    await db.exec(sqlCampana(CF.config, CF.campana, CF.cuestionario, CF.lugares));
    const r = await db.query<{ canales: number; barrios: number; modulo: boolean }>(
      "select (select count(*)::int from canal where playa_id = 'confital') as canales, jsonb_array_length(c.lugares -> 'mismo_municipio') as barrios, p.config -> 'modulos' ? 'acceso_rodado_cerrado' as modulo from campana c join playa p on p.id = c.playa_id where c.id = 'confital-2026'",
    );
    expect(r.rows[0]).toEqual({ canales: 9, barrios: CF.lugares.mismo_municipio.length, modulo: true });
  });
});

describe("el público responde solo por responder()", () => {
  test("una respuesta completa entra: por el QR de un cartel, por un enlace, presencial y sin canal", async () => {
    const antes = await cuantas("ejemplo-prueba");
    const cartel = completa(EJ, "EJ-A-01-v1"), enlace = completa(EJ, "EJ-WEB-v1"), presencial = completa(EJ, ENC);
    for (const e of [cartel, enlace, presencial, completa(EJ)]) await responder(e);
    expect(await cuantas("ejemplo-prueba")).toBe(antes + 4);
    // Con el QR, la franja y el tipo de día salen del reloj; quien encuesta apunta además las personas contadas.
    expect(cartel.franja).toMatch(/^(manana|mediodia|tarde)$/);
    expect(cartel.respuestas["contexto.tipo_dia"]).toMatch(/^(pico|valle)$/);
    expect([cartel.modo, presencial.modo, presencial.respuestas["contexto.personas_contadas"], cartel.respuestas["contexto.personas_contadas"]]).toEqual(["en_linea", "presencial", 12, undefined]);
    // El Confital tiene módulos que añaden preguntas (cierre al baño y a los vehículos); la playa de ejemplo, no.
    await responder(completa(CF, "CF-D-01-v1"));
    await expect(responder(sin(completa(CF, "CF-D-01-v1"), "condicionante.cierre_bano"))).rejects.toThrow(/respuesta_no_valida/);
    await expect(responder(con(completa(EJ, "EJ-A-01-v1"), { "condicionante.cierre_bano": "si" }))).rejects.toThrow(/respuesta_no_valida/);
  });

  test("un reintento del mismo envío no guarda la respuesta dos veces", async () => {
    const e = completa(EJ, "EJ-A-01-v1"), antes = await cuantas("ejemplo-prueba");
    await responder(e);
    await responder(e);
    expect(await cuantas("ejemplo-prueba")).toBe(antes + 1);
  });

  test("no entra nada que no sea del cuestionario: ni preguntas ni respuestas inventadas, ni texto libre", async () => {
    const e = () => completa(EJ, ENC), antes = await cuantas("ejemplo-prueba");
    const intentos: Envio[] = [
      con(e(), { inventada: "x" }),
      con(e(), { espacio: "Enorme, de verdad" }), // texto que no es ningún código
      con(e(), { espacio: ["muy_amplio"] }),
      con(e(), { espacio: null }),
      con(e(), { espacio: 3 }),
      con(e(), { "perfil.lugar": "Calle Mayor 3, 2.º B" }), // un lugar fuera de la lista
      con(e(), { "perfil.procedencia": "otro_municipio" }), // el lugar ya no es de la lista de esa respuesta
      con(e(), { "contexto.personas_contadas": "12" }),
      con(e(), { "contexto.personas_contadas": 12.5 }),
      con(e(), { "contexto.personas_contadas": 999_999 }),
      con(e(), { "contexto.zona": "A" }), // la zona y la franja van en su columna, no aquí
      con(e(), { "contexto.franja": "manana" }),
      con(completa(EJ, "EJ-A-01-v1"), { "contexto.personas_contadas": 12 }), // solo la apunta quien encuesta
      sin(e(), "espacio"), // falta una obligatoria
      { ...e(), respuestas: [] as unknown as Envio["respuestas"] },
      { ...e(), franja: "noche" },
      { ...e(), modo: "telepatia" as Envio["modo"] },
      { ...e(), lugar_otro: "Mi pueblo" }, // texto de «Otro» sin haber elegido «Otro»
      { ...e(), envio: null as unknown as string },
    ];
    for (const i of intentos) await expect(responder(i), JSON.stringify(i).slice(0, 200)).rejects.toThrow(/respuesta_no_valida/);
    // La valoración de cada servicio es opcional: sin ella, entra.
    await responder(sin(e(), "servicio.limpieza"));
    expect(await cuantas("ejemplo-prueba")).toBe(antes + 1);
  });

  test("solo quien encuesta (con el código secreto) responde en modo presencial; el código no se ve desde fuera", async () => {
    const presencial = completa(EJ, ENC);
    for (const canal of ["EJ-A-01-v1", "EJ-WEB-v1", null]) await expect(responder({ ...presencial, canal, envio: randomUUID() })).rejects.toThrow(/respuesta_no_valida/);
    await expect(responder({ ...presencial, canal: "EJ-ENC-RETIRADO22", envio: randomUUID() })).rejects.toThrow(/respuesta_no_valida/); // el retirado ya no vale
    await expect(responder({ ...presencial, canal: "EJ-ENC-INVENTADO2", envio: randomUUID() })).rejects.toThrow(/canal_no_valido/);
    await responder(presencial);
    const visibles = (await como(db, "anon", () => db.query<{ codigo: string }>("select codigo from canal where playa_id = 'ejemplo' order by codigo"))).rows.map((x) => x.codigo);
    expect(visibles).toEqual(["EJ-A-01-v1", "EJ-A01-v1", "EJ-B-01-v1", "EJ-ENC-RETIRADO22", "EJ-WEB-v1"]);
  });

  test("la zona, el canal, la campaña y el día tienen que ser los suyos", async () => {
    const e = () => completa(EJ, "EJ-A-01-v1");
    await expect(responder({ ...e(), unidad: "Z9" })).rejects.toThrow(/zona_no_valida/);
    await expect(responder({ ...e(), unidad: null })).rejects.toThrow(/zona_no_valida/);
    await expect(responder({ ...e(), canal: "CF-D-01-v1" })).rejects.toThrow(/canal_no_valido/); // de otra playa
    await expect(responder({ ...e(), canal: "NO-EXISTE" })).rejects.toThrow(/canal_no_valido/);
    for (const campana of ["ej-cerrada", "ej-futura", "no-existe"]) await expect(responder({ ...e(), campana })).rejects.toThrow(/campana_cerrada/);
    await expect(responder({ ...e(), dia: "2026-10-01" })).rejects.toThrow(/campana_cerrada/); // antes de que empiece
    // La cola sin conexión envía después: vale un día de la última semana, no de hace diez días ni de pasado mañana.
    await responder({ ...e(), dia: hace(6) });
    await expect(responder({ ...e(), dia: hace(10) })).rejects.toThrow(/dia_no_valido/);
    await expect(responder({ ...e(), dia: hace(-3) })).rejects.toThrow(/dia_no_valido/);
  });

  test("«Otro» lugar: lo escrito va a moderación, recortado, y no llega a lo público", async () => {
    const otro = con(completa(EJ, "EJ-A-01-v1"), { "perfil.lugar": "Otro" });
    await responder({ ...otro, lugar_otro: `  Un   caserío\tcon nombre ${"muy ".repeat(30)}largo ` });
    await responder({ ...otro, envio: randomUUID() }); // «Otro» sin escribir nada también vale
    const propuestos = await db.query<{ texto: string; estado: string }>("select texto, estado from lugar_propuesto");
    expect(propuestos.rows).toHaveLength(1);
    expect(propuestos.rows[0].texto).toHaveLength(60);
    expect(propuestos.rows[0]).toMatchObject({ estado: "nuevo" });
    expect(propuestos.rows[0].texto.startsWith("Un   caserío con nombre")).toBe(true);
    await expect(como(db, "anon", () => db.query("select * from lugar_propuesto"))).rejects.toThrow(/permission denied/);
    const publico = await enDirecto(() => db.query<{ opcion: string }>("select distinct opcion from v_indicador where campana_id = 'ejemplo-prueba' and pregunta = 'perfil.lugar'"));
    expect(publico.rows.every((x) => [...EJ.lugares.mismo_municipio, "Otro"].includes(x.opcion))).toBe(true);
    // Solo lo ve el personal técnico de ese municipio.
    const ve = async (u: string) => (await como(db, { usuario: u }, () => db.query("select id from lugar_propuesto"))).rows.length;
    expect([await ve(TECNICO_A), await ve(TECNICO_B)]).toEqual([1, 0]);
  });

  test("tope diario: por encima, la base rechaza; los reintentos no cuentan", async () => {
    const e = () => completa(EJ, undefined, { campana: "ej-tope" });
    const primera = e();
    await responder(primera);
    await responder(primera);
    await responder(e());
    await expect(responder(e())).rejects.toThrow(/tope_diario/);
    expect(await cuantas("ej-tope")).toBe(2);
    await responder(primera); // un reintento de algo ya guardado no es un rechazo
  });

  // La excepción al mínimo de 10 (ADR-025): solo saturación y comodidad por unidad y franja, y solo donde hay artículo.
  test("las figuras del artículo dan todas las respuestas del Confital, y ninguna de una playa sin artículo", async () => {
    await db.exec("begin");
    try {
      await db.exec("delete from respuesta"); // las de otras pruebas; se deshace al final
      await db.exec(respuesta("cf-2026", null, hace(0), { saturacion: "alto" }, "D") + respuesta("cf-2026", null, hace(0), { saturacion: "bajo", comodidad: "comodo", espacio: "amplio" }, null) + respuesta("cf-2026", null, hace(0), { espacio: "amplio" }, "D") + respuesta("ejemplo-prueba", null, hace(0), { saturacion: "alto" }));
      const figura = (playa: string) => como(db, "anon", async () => (await db.query<{ id: string; pregunta: string; unidad: string; opcion: string; n: number }>("select * from figura_articulo($1)", [playa])).rows);
      const filas = await figura("confital");
      expect(filas.map((f) => [f.id, f.pregunta, f.unidad, f.opcion, f.n])).toEqual([["cf-2026", "comodidad", "", "comodo", 1], ["cf-2026", "saturacion", "", "bajo", 1], ["cf-2026", "saturacion", "D", "alto", 1]]);
      expect(Object.keys(filas[0])).toEqual(["id", "nombre", "inicio", "fin", "pregunta", "unidad", "franja", "opcion", "n"]);
      expect(await figura("ejemplo")).toEqual([]);
    } finally {
      await db.exec("rollback");
    }
  });

  test("no puede escribir en las tablas, ni una fila ni muchas, ni leer lo que no es público", async () => {
    const fila = respuesta("ejemplo-prueba", null, hace(0), { espacio: "muy_amplio" });
    await expect(como(db, "anon", () => db.exec(fila))).rejects.toThrow(/permission denied/);
    await expect(como(db, "anon", () => db.exec("insert into respuesta (campana_id, dia, franja, modo, respuestas) select 'ejemplo-prueba', current_date, 'manana', 'en_linea', '{}' from generate_series(1, 1000)"))).rejects.toThrow(/permission denied/);
    await expect(como(db, "anon", () => db.exec("update campana set tope_diario = 1000000"))).rejects.toThrow(/permission denied/);
    for (const tabla of ["respuesta", "reporte", "conflicto", "usuario_rol", "recepcion_diaria", "lugar_propuesto", "cruce_publico"])
      await expect(como(db, "anon", () => db.query(`select * from ${tabla}`)), tabla).rejects.toThrow(/permission denied/);
    await expect(como(db, "anon", () => db.query("select app.rechazar('x')"))).rejects.toThrow(/permission denied/);
    // Tampoco con una cuenta recién creada (cualquiera puede registrarse si el registro está abierto): no es de ningún municipio.
    const cualquiera = "33333333-3333-3333-3333-333333333333";
    await expect(como(db, { usuario: cualquiera }, () => db.exec(fila))).rejects.toThrow(/permission denied/);
    for (const tabla of ["respuesta", "reporte", "conflicto", "lugar_propuesto", "usuario_rol"]) expect((await como(db, { usuario: cualquiera }, () => db.query(`select * from ${tabla}`))).rows, tabla).toEqual([]);
  });

  test("ninguna tabla guarda la hora exacta ni la dirección IP: solo fechas", async () => {
    // Excepción: el registro del panel apunta cuándo actúa el personal técnico, no cuándo responde nadie.
    const r = await db.query<{ columna: string }>(
      "select table_name || '.' || column_name as columna from information_schema.columns where table_schema in ('public', 'app') and (data_type ~ 'time|inet|cidr|macaddr' or column_name ~* '(^|_)(ip|hora|timestamp|created_at|user_agent)($|_)') and table_name <> 'registro_gestion'",
    );
    expect(r.rows).toEqual([]);
  });

  test("todavía no puede reportar conflictos: esa entrada se abre con el reporte ciudadano (B-17)", async () => {
    for (const rol of ["anon", { usuario: TECNICO_A }] as const)
      await expect(como(db, rol, () => db.exec(insertar("reporte", { playa_id: "ejemplo", categoria: "LIM", unidad_codigo: "A", texto: "Basura junto al paseo", dia: hace(0) })))).rejects.toThrow(/permission denied/);
  });
});

describe("reglas de publicación", () => {
  test("un grupo con menos de 10 respuestas no se publica; con 10, sí", async () => {
    for (let i = 0; i < 9; i++) await db.exec(respuesta("ej-2026", "EJ-A01-v1", "2026-11-15", { espacio: i < 7 ? "Amplio" : "Adecuado" }));
    const cuantasFilas = async () =>
      (await enDirecto(() => db.query<{ n: number }>("select count(*)::int as n from v_indicador where campana_id = 'ej-2026' and pregunta = 'espacio'"))).rows[0].n;
    expect(await cuantasFilas()).toBe(0); // 9 respuestas
    await db.exec(respuesta("ej-2026", "EJ-A01-v1", "2026-11-16", { espacio: "Amplio" }));
    const filas = await enDirecto(() =>
      db.query("select opcion, n_opcion, n_total from v_indicador where campana_id = 'ej-2026' and pregunta = 'espacio' and mes is null and unidad_codigo is null order by opcion"),
    );
    expect(filas.rows).toEqual([
      { opcion: "Adecuado", n_opcion: 2, n_total: 10 },
      { opcion: "Amplio", n_opcion: 8, n_total: 10 },
    ]);
  });
  test("los lugares de procedencia con menos de 5 personas se publican como «Otro»", async () => {
    for (let i = 0; i < 12; i++) await db.exec(respuesta("cf-2026", null, "2026-11-15", { "perfil.lugar": i < 9 ? "La Isleta" : `Barrio ${i}` }, "D"));
    const r = await db.query("select opcion, n_opcion from v_indicador where campana_id = 'cf-2026' and pregunta = 'perfil.lugar' and mes is null and unidad_codigo is null order by opcion");
    expect(r.rows).toEqual([
      { opcion: "La Isleta", n_opcion: 9 },
      { opcion: "Otro", n_opcion: 3 },
    ]);
  });
  test("los conflictos sensibles no se publican con su punto: solo el recuento por zona", async () => {
    await db.exec(
      [
        insertar("conflicto", { playa_id: "confital", categoria: "VUL", titulo: "Personas en situación de vulnerabilidad", unidad_codigo: "G", estado: "validado", abierto: "2026-01-01" }, { geom: punto(-15.44, 28.16) }),
        insertar("conflicto", { playa_id: "confital", categoria: "SER", titulo: "Aseos cerrados", unidad_codigo: "D", estado: "validado", abierto: "2026-01-01" }, { geom: punto(-15.43, 28.16) }),
        insertar("conflicto", { playa_id: "confital", categoria: "LIM", titulo: "Sin validar", unidad_codigo: "D", estado: "nuevo", abierto: "2026-01-01" }),
      ].join("\n"),
    );
    const publicos = await como(db, "anon", () => db.query<{ categoria: string }>("select categoria from v_conflictos_publicos where playa_id = 'confital' order by categoria"));
    expect(publicos.rows.map((x) => x.categoria)).toEqual(["SER"]);
    const zonas = await como(db, "anon", () => db.query("select categoria, unidad_codigo, conflictos from v_conflictos_por_zona where playa_id = 'confital' order by categoria"));
    expect(zonas.rows).toEqual([
      { categoria: "SER", unidad_codigo: "D", conflictos: 1 },
      { categoria: "VUL", unidad_codigo: "G", conflictos: 1 },
    ]);
  });
  test("un grupo oculto no se puede deducir restando: las zonas pequeñas van juntas en «(otras zonas)»", async () => {
    await db.exec(insertar("campana", { id: "ej-resta", playa_id: "ejemplo", version_id: "minimo", nombre: "Resta", inicio: "2026-11-01", modo: "en_linea", activa: true }));
    const sembrar = async (zona: string | null, n: number, espacio: string) => {
      for (let i = 0; i < n; i++) await db.exec(respuesta("ej-resta", null, "2026-11-15", { espacio, "contexto.tipo_dia": "pico" }, zona));
    };
    const zonas = async () =>
      Object.fromEntries((await enDirecto(() => db.query<{ unidad_codigo: string; n_total: number }>("select distinct unidad_codigo, n_total from v_indicador where campana_id = 'ej-resta' and pregunta = 'espacio' and mes is null and unidad_codigo is not null"))).rows.map((x) => [x.unidad_codigo, x.n_total]));
    // A con 12 y B con 5: si se publicara A, el total (17) menos A daría las 5 de B. No sale ninguna zona.
    await sembrar("A", 12, "amplio");
    await sembrar("B", 5, "insuficiente");
    expect(await zonas()).toEqual({});
    // Con B en 15 y 4 sin zona: las 4 se juntan con la zona más pequeña (A, 12) y B sale sola.
    await sembrar("B", 10, "adecuado");
    await sembrar(null, 4, "muy_insuficiente");
    expect(await zonas()).toEqual({ B: 15, "(otras zonas)": 16 });
    // En el cruce por zona, lo mismo; y la resta del total menos lo publicado da cero.
    const cruce = await enDirecto(() => db.query<{ opcion_a: string; n_fila: number }>("select distinct opcion_a, n_fila from app.cruce('ej-resta', 'contexto.zona', 'espacio') order by 1"));
    expect(cruce.rows).toEqual([{ opcion_a: "(otras zonas)", n_fila: 16 }, { opcion_a: "B", n_fila: 15 }]);
    const total = await enDirecto(() => db.query<{ n: number }>("select max(n_total)::int as n from v_indicador where campana_id = 'ej-resta' and pregunta = 'espacio' and mes is null and unidad_codigo is null"));
    expect(total.rows[0].n).toBe(31);
  });

  test("el público solo puede pedir los cruces que publica la web", async () => {
    const lista = await db.query<{ a: string; b: string; por_zona: boolean }>("select a, b, por_zona from cruce_publico");
    const esperada = Object.fromEntries(CRUCES.map((c) => [`${c.a}×${c.b}`, false]));
    for (const c of CRUCES_POR_ZONA) esperada[`${c.a}×${c.b}`] = true;
    expect(Object.fromEntries(lista.rows.map((x) => [`${x.a}×${x.b}`, x.por_zona]))).toEqual(esperada);
    // Franja × lugar tiene 12 respuestas, pero la web no lo publica: no llega a la copia publicada.
    expect((await db.query("select * from app.cruce('cf-2026', 'contexto.franja', 'perfil.lugar')")).rows.length).toBeGreaterThan(0);
    await como(db, "anon", () => db.query("select publicar()"));
    const publicados = await como(db, "anon", () => db.query<{ par: string }>("select distinct pregunta_a || '×' || pregunta_b as par from publicado_cruce"));
    expect(publicados.rows.length).toBeGreaterThan(0);
    expect(publicados.rows.filter((x) => !(x.par in esperada))).toEqual([]);
    // Lo que va en directo no se puede pedir.
    for (const sql of ["select * from cruce('cf-2026', 'perfil.procedencia', 'uso.medio')", "select * from app.cruce('cf-2026', 'perfil.procedencia', 'uso.medio')", "select * from v_indicador"])
      await expect(como(db, "anon", () => db.query(sql)), sql).rejects.toThrow(/permission denied/);
  });

  test("en vivo por tandas: cada cifra publicada solo cambia cuando ha acumulado 10 respuestas nuevas", async () => {
    await db.exec(insertar("campana", { id: "ej-tandas", playa_id: "ejemplo", version_id: "minimo", nombre: "Tandas", inicio: "2026-11-01", modo: "en_linea", activa: true }));
    const sembrar = async (n: number, espacio: string) => {
      for (let i = 0; i < n; i++) await db.exec(respuesta("ej-tandas", null, "2026-11-15", { espacio }, "A"));
    };
    const publicar = () => como(db, "anon", () => db.query("select publicar()"));
    const publicado = async () =>
      Object.fromEntries((await como(db, "anon", () => db.query<{ opcion: string; n_opcion: number; n_total: number }>("select opcion, n_opcion, n_total from publicado_indicador where campana_id = 'ej-tandas' and pregunta = 'espacio' and mes is null and unidad_codigo is null"))).rows.map((x) => [x.opcion, `${x.n_opcion}/${x.n_total}`]));
    await sembrar(12, "amplio");
    await publicar();
    expect(await publicado()).toEqual({ amplio: "12/12" });
    await sembrar(5, "insuficiente"); // 5 nuevas: la cifra no cambia, por muchas veces que se publique
    await publicar();
    await publicar();
    expect(await publicado()).toEqual({ amplio: "12/12" });
    await sembrar(5, "insuficiente"); // 10 nuevas: cambia entera
    await publicar();
    expect(await publicado()).toEqual({ amplio: "12/22", insuficiente: "10/22" });
  });

  test("en vivo por tandas, a lo largo de una campaña: ninguna resta entre lo publicado da un grupo de 1 a 9 personas", async () => {
    await db.exec(insertar("campana", { id: "ej-vivo", playa_id: "ejemplo", version_id: "minimo", nombre: "Simulada", inicio: "2026-11-01", modo: "en_linea", activa: true }));
    let semilla = 7;
    const azar = (n: number) => ((semilla = (semilla * 1103515245 + 12345) % 2147483648), semilla % n);
    const zonas = ["A", "A", "A", "B", "B", null];
    const opciones = ["muy_amplio", "amplio", "adecuado", "insuficiente"];
    const vistas = new Map<string, number[]>(); // cada cifra → sus valores publicados, en orden
    const apuntar = (clave: string, n: number) => {
      const v = vistas.get(clave) ?? [];
      if (v.at(-1) !== n) vistas.set(clave, [...v, n]);
    };
    // Lo que se puede restar entre cifras distintas de un mismo momento: el total de una pregunta
    // menos la suma de sus zonas, de sus meses o de las filas de un cruce en el que es la segunda.
    const pequena = (d: number) => d !== 0 && Math.abs(d) < 10;
    const restas: string[] = [];
    let actualizacionesDetalle = 0, detalleAntes = "";
    for (let dia = 1; dia <= 60; dia++) {
      for (let i = azar(9); i > 0; i--)
        await db.exec(respuesta("ej-vivo", null, new Date(Date.UTC(2026, 10, dia)).toISOString().slice(0, 10), { espacio: opciones[azar(4)], "contexto.tipo_dia": dia % 7 < 2 ? "pico" : "valle" }, zonas[azar(6)]));
      await como(db, "anon", () => db.query("select publicar()"));
      for (const f of (await db.query<{ clave: string; n: number }>("select distinct concat_ws('|', mes, unidad_codigo, pregunta) as clave, n_total as n from publicado_indicador where campana_id = 'ej-vivo'")).rows) apuntar(f.clave, f.n);
      for (const f of (await db.query<{ clave: string; n: number }>("select distinct concat_ws('|', pregunta_a, pregunta_b, zona, opcion_a) as clave, n_fila as n from publicado_cruce where campana_id = 'ej-vivo'")).rows) apuntar(`cruce ${f.clave}`, f.n);
      const suma = async (sql: string) => (await db.query<{ n: number }>(sql)).rows[0].n;
      for (const pregunta of ["espacio", "contexto.tipo_dia"]) {
        const de = `from (select distinct mes, unidad_codigo, n_total from publicado_indicador where campana_id = 'ej-vivo' and pregunta = '${pregunta}')`;
        const total = await suma(`select coalesce(sum(n_total), 0)::int as n ${de} t where mes is null and unidad_codigo is null`);
        const zonasPub = await suma(`select coalesce(sum(n_total), 0)::int as n ${de} t where mes is null and unidad_codigo is not null`);
        const mesesPub = await suma(`select coalesce(sum(n_total), 0)::int as n ${de} t where mes is not null and unidad_codigo is null`);
        if (zonasPub && pequena(total - zonasPub)) restas.push(`día ${dia}, ${pregunta}: total − zonas = ${total - zonasPub}`);
        if (mesesPub && pequena(total - mesesPub)) restas.push(`día ${dia}, ${pregunta}: total − meses = ${total - mesesPub}`);
      }
      const totalEspacio = await suma("select coalesce(max(n_total), 0)::int as n from publicado_indicador where campana_id = 'ej-vivo' and pregunta = 'espacio' and mes is null and unidad_codigo is null");
      const filas = await suma("select coalesce(sum(n_fila), 0)::int as n from (select distinct opcion_a, n_fila from publicado_cruce where campana_id = 'ej-vivo' and pregunta_b = 'espacio' and zona is null) f");
      if (filas && pequena(totalEspacio - filas)) restas.push(`día ${dia}: total − filas del cruce = ${totalEspacio - filas}`);
      const detalle = JSON.stringify((await db.query("select unidad_codigo, n_total from publicado_indicador where campana_id = 'ej-vivo' and pregunta = 'espacio' and unidad_codigo is not null and mes is null order by 1")).rows);
      if (detalle !== detalleAntes) [actualizacionesDetalle, detalleAntes] = [actualizacionesDetalle + 1, detalle];
    }
    expect(restas).toEqual([]);
    // El detalle no se queda congelado: en dos meses se pone al día varias veces.
    expect(actualizacionesDetalle).toBeGreaterThanOrEqual(3);
    const cambios = [...vistas].flatMap(([clave, v]) => v.slice(1).map((n, i) => [clave, Math.abs(n - v[i])] as const));
    expect(cambios.length).toBeGreaterThan(5); // la simulación de verdad mueve cifras
    expect(cambios.filter(([, d]) => d < 10)).toEqual([]);
  }, 180_000);
});

describe("personal técnico", () => {
  test("cada técnico ve solo las respuestas de su municipio", async () => {
    const campanas = async (u: string) => (await como(db, { usuario: u }, () => db.query<{ campana_id: string }>("select distinct campana_id from respuesta order by 1"))).rows.map((x) => x.campana_id);
    expect(await campanas(TECNICO_A)).toEqual(["ej-2026", "ej-resta", "ej-tandas", "ej-tope", "ej-vivo", "ejemplo-prueba"]);
    expect(await campanas(TECNICO_B)).toEqual(["cf-2026", "confital-2026"]);
  });
});

describe("reporte ciudadano (B-17, ADR-020)", () => {
  // Una foto mínima: JPEG limpio (sin EXIF) y otro igual pero con el bloque EXIF (cámara, GPS…).
  const JPEG = Buffer.from(`ffd8ffe000104a46494600010100000100010000${"00".repeat(200)}ffd9`, "hex").toString("base64");
  const CON_EXIF = Buffer.from(`ffd8ffe1001a${Buffer.from("Exif  ").toString("hex")}${"00".repeat(200)}ffd9`, "hex").toString("base64");
  type Reporte = { playa?: string; categoria?: string; unidad?: string | null; dia?: string; envio?: string; texto?: string | null; lon?: number | null; lat?: number | null; canal?: string | null; foto?: string | null };
  const reportar = (r: Reporte = {}) => {
    const x = { playa: "ejemplo", categoria: "LIM", unidad: "A", dia: hace(0), envio: randomUUID(), texto: null, lon: null, lat: null, canal: null, foto: null, ...r };
    return como(db, "anon", () => db.query("select reportar($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)", [x.playa, x.categoria, x.unidad, x.dia, x.envio, x.texto, x.lon, x.lat, x.canal, x.foto])).then(() => x.envio);
  };
  const guardado = async (envio: string) =>
    (await db.query<{ estado: string; texto: string | null; con_punto: boolean; foto: number | null }>("select r.estado, r.texto, r.geom is not null as con_punto, f.bytes as foto from reporte r left join reporte_foto f on f.reporte_id = r.id where r.envio = $1", [envio])).rows[0];

  test("entra como «nuevo», con su punto y su foto limpia; un reintento no lo duplica; no se ve desde fuera", async () => {
    const envio = await reportar({ texto: "  Bolsas	de basura junto a la escalera  ", lon: -15.4995, lat: 28.0005, foto: JPEG });
    await reportar({ envio, texto: "otra vez" });
    expect(await guardado(envio)).toEqual({ estado: "nuevo", texto: "Bolsas de basura junto a la escalera", con_punto: true, foto: Buffer.from(JPEG, "base64").length });
    expect((await db.query("select count(*)::int as n from reporte where envio = $1", [envio])).rows[0]).toEqual({ n: 1 });
    for (const tabla of ["reporte", "reporte_foto", "recepcion_reportes"]) await expect(como(db, "anon", () => db.query(`select * from ${tabla}`)), tabla).rejects.toThrow(/permission denied/);
    // La ve el personal técnico de ese municipio, no el de otro.
    const { rows } = await como(db, { usuario: TECNICO_A }, () => db.query<{ id: number; tiene_foto: boolean }>("select id::int, tiene_foto from gestion_reportes where texto = 'Bolsas de basura junto a la escalera'"));
    expect(rows[0].tiene_foto).toBe(true);
    expect((await como(db, { usuario: TECNICO_A }, () => db.query<{ f: string }>("select foto_reporte($1) as f", [rows[0].id]))).rows[0].f).toBe(JPEG);
    expect((await como(db, { usuario: TECNICO_B }, () => db.query<{ f: string | null }>("select foto_reporte($1) as f", [rows[0].id]))).rows[0].f).toBeNull();
  });

  test("lo sensible no lleva foto ni punto exacto: solo la zona", async () => {
    await expect(reportar({ categoria: "VUL", foto: JPEG })).rejects.toThrow(/foto_no_valida/);
    const envio = await reportar({ categoria: "VUL", unidad: "B", lon: -15.4985, lat: 28.0005, texto: "Hay personas durmiendo" });
    expect(await guardado(envio)).toMatchObject({ con_punto: false, foto: null });
  });

  test("no entra nada raro: playa cerrada, categoría, zona o canal ajenos, punto fuera, texto largo, foto con EXIF o que no es JPEG", async () => {
    const intentos: [Reporte, RegExp][] = [
      [{ playa: "confital", categoria: "LIM", unidad: "D" }, /reportes_cerrados/], // el Confital no tiene el reporte abierto
      [{ playa: "no-existe" }, /reportes_cerrados/],
      [{ categoria: "INVENTADA" }, /reporte_no_valido/],
      [{ unidad: "Z9" }, /zona_no_valida/],
      [{ unidad: null }, /zona_no_valida/],
      [{ canal: "CF-D-01-v1" }, /canal_no_valido/],
      [{ lon: -15.6, lat: 28.0 }, /punto_no_valido/],
      [{ lon: -15.4995 }, /punto_no_valido/],
      [{ texto: "x".repeat(281) }, /reporte_no_valido/],
      [{ foto: CON_EXIF }, /foto_no_valida/],
      [{ foto: Buffer.from("<svg onload=alert(1)>").toString("base64") }, /foto_no_valida/],
      [{ foto: "esto no es base64 ¿?" }, /foto_no_valida/],
      [{ foto: Buffer.concat([Buffer.from("ffd8ff", "hex"), Buffer.alloc(400_001)]).toString("base64") }, /foto_no_valida/],
      [{ dia: hace(10) }, /dia_no_valido/],
    ];
    for (const [r, error] of intentos) await expect(reportar(r), JSON.stringify(r).slice(0, 120)).rejects.toThrow(error);
  });

  test("tope diario por playa: por encima, se rechaza (y el formulario lo reintenta otro día)", async () => {
    await db.exec(`update playa set config = jsonb_set(config, '{reportes}', '{"abierto": true, "topeDiario": 4}') where id = 'ejemplo'`);
    await db.exec("delete from recepcion_reportes where playa_id = 'ejemplo'");
    for (let i = 0; i < 4; i++) await reportar();
    await expect(reportar()).rejects.toThrow(/tope_diario/);
    await db.exec(`update playa set config = jsonb_set(config, '{reportes}', '{"abierto": true}') where id = 'ejemplo'`);
  });
});

describe("panel de gestión (B-21, ADR-019)", () => {
  const A = { usuario: TECNICO_A }, B = { usuario: TECNICO_B };
  const nuevo = async (fila: Record<string, unknown>, lon?: number) =>
    (await db.query<{ id: number }>(`${insertar("reporte", { playa_id: "ejemplo", categoria: "LIM", dia: "2026-11-20", ...fila }, lon === undefined ? {} : { geom: punto(lon, 28) }).slice(0, -1)} returning id::int`)).rows[0].id;
  const moderar = (quien: typeof A, reporte: number, accion: string, extra: { conflicto?: number; titulo?: string; cita?: boolean } = {}) =>
    como(db, quien, () => db.query<{ id: number }>("select moderar_reporte($1, $2, $3, $4, $5) as id", [reporte, accion, extra.conflicto ?? null, extra.titulo ?? null, extra.cita ?? false])).then((r) => r.rows[0].id);
  const estado = (quien: typeof A, conflicto: number, a: string, responsable?: string) => como(db, quien, () => db.query("select cambiar_estado($1, $2, $3)", [conflicto, a, responsable ?? null]));
  const conflicto = async (id: number) => (await como(db, A, () => db.query<{ estado: string; reportes: number; responsable: string | null; resuelto: string | null }>("select estado, reportes, responsable, resuelto::text from gestion_conflictos where id = $1", [id]))).rows[0];

  test("un reporte se modera de uno en uno, una sola vez y solo desde el municipio de su playa", async () => {
    const r1 = await nuevo({ unidad_codigo: "A", texto: "Escombros junto a la escalera" }, -15.5);
    await expect(moderar(B, r1, "validar_nuevo", { titulo: "Escombros" })).rejects.toThrow(/sin_permiso/);
    await expect(como(db, A, () => db.query("update reporte set estado = 'validado' where id = $1", [r1]))).rejects.toThrow(/permission denied/);
    await expect(moderar(A, r1, "validar_nuevo")).rejects.toThrow(/falta_titulo/);
    const k = await moderar(A, r1, "validar_nuevo", { titulo: "Escombros junto a la escalera", cita: true });
    expect(await conflicto(k)).toMatchObject({ estado: "validado", reportes: 1 });
    await expect(moderar(A, r1, "descartar")).rejects.toThrow(/ya_moderado/);
    await expect(como(db, "anon", () => db.query("select moderar_reporte(1, 'descartar')"))).rejects.toThrow(/permission denied/);
    // Uno parecido (misma zona, o a unos 5 m aunque sea de otra zona): el panel lo sugiere, pero lo decide quien modera.
    const r2 = await nuevo({ unidad_codigo: "A", texto: "Más escombros" }), r3 = await nuevo({ unidad_codigo: "B" }, -15.50005), lejos = await nuevo({ unidad_codigo: "B" }, -15.6);
    const parecidos = async (r: number) => (await como(db, A, () => db.query<{ id: number }>("select id::int from conflictos_parecidos($1)", [r]))).rows.map((x) => x.id);
    expect([await parecidos(r2), await parecidos(r3), await parecidos(lejos)]).toEqual([[k], [k], []]);
    expect(await moderar(A, r2, "validar_en", { conflicto: k })).toBe(k);
    expect((await conflicto(k)).reportes).toBe(2);
    await moderar(A, lejos, "descartar");
    // De otra categoría no se puede sumar a ese conflicto.
    const otra = await nuevo({ categoria: "OTR", unidad_codigo: "A" });
    await expect(moderar(A, otra, "validar_en", { conflicto: k })).rejects.toThrow(/conflicto_no_valido/);
    // Lo sensible no se publica como cita.
    const sensible = await nuevo({ categoria: "VUL", unidad_codigo: "B", texto: "Hay personas durmiendo aquí" });
    await expect(moderar(A, sensible, "validar_nuevo", { titulo: "Vulnerabilidad", cita: true })).rejects.toThrow(/cita_no_valida/);
    expect(r3).toBeGreaterThan(0);
  });

  test("una cuenta de encuestador responde en modo presencial sin código, pero no ve ni modera nada", async () => {
    const E = { usuario: "44444444-4444-4444-4444-444444444444" };
    await db.exec(insertar("usuario_rol", { usuario: E.usuario, municipio_id: "municipio-de-ejemplo", rol: "encuestador" }));
    const como_ = (quien: typeof E | "anon") => {
      const e = { ...completa(EJ, ENC), canal: null }; // presencial, sin el código secreto
      return como(db, quien, () => db.query("select responder($1, $2, $3, $4, $5, $6, $7, $8, $9)", [e.campana, e.canal, e.unidad, e.dia, e.franja, e.modo, e.respuestas, e.envio, e.lugar_otro]));
    };
    await como_(E);
    await como_(A); // el personal técnico de esa playa, también
    for (const quien of ["anon", B] as const) await expect(como_(quien)).rejects.toThrow(/respuesta_no_valida/);
    // No es personal técnico: no ve respuestas, reportes ni lugares, y no modera.
    for (const tabla of ["respuesta", "gestion_reportes", "gestion_lugares", "gestion_conflictos"]) expect((await como(db, E, () => db.query(`select * from ${tabla}`))).rows, tabla).toEqual([]);
    await expect(moderar(E, await nuevo({ unidad_codigo: "A" }), "descartar")).rejects.toThrow(/sin_permiso/);
  });

  test("el estado de un conflicto sigue su ciclo; si vuelven los reportes, se reabre", async () => {
    const k = await moderar(A, await nuevo({ unidad_codigo: "B", texto: "Papeleras llenas" }), "validar_nuevo", { titulo: "Papeleras llenas" });
    await expect(estado(A, k, "resuelto")).rejects.toThrow(/estado_no_valido/);
    await expect(estado(B, k, "asignado")).rejects.toThrow(/sin_permiso/);
    await estado(A, k, "asignado", "Limpieza municipal");
    await estado(A, k, "en_actuacion");
    await estado(A, k, "resuelto");
    expect(await conflicto(k)).toMatchObject({ estado: "resuelto", responsable: "Limpieza municipal" });
    expect((await conflicto(k)).resuelto).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    await moderar(A, await nuevo({ unidad_codigo: "B", dia: hace(0) }), "validar_en", { conflicto: k });
    expect(await conflicto(k)).toMatchObject({ estado: "reabierto", resuelto: null, reportes: 2 });
  });

  test("mapa público (ADR-022): con su punto, o con la zona entera si el aviso no lo tenía; lo sensible no sale", async () => {
    const conPunto = await moderar(A, await nuevo({ unidad_codigo: "A" }, -15.4999), "validar_nuevo", { titulo: "Bolsas en la arena" });
    const sinPunto = await moderar(A, await nuevo({ unidad_codigo: "B" }), "validar_nuevo", { titulo: "Bancos rotos" });
    await moderar(A, await nuevo({ categoria: "VUL", unidad_codigo: "B" }), "validar_nuevo", { titulo: "Vulnerabilidad" });
    type Fila = { id: number; geometria: { type: string; coordinates: unknown }; aproximado: boolean; reportes: number; abierto: string; estado: string };
    const { rows } = await como(db, "anon", () => db.query<Fila>("select id::int, geometria, aproximado, reportes, abierto::text, estado from v_conflictos_publicos where playa_id = 'ejemplo'"));
    const de = (id: number) => rows.find((r) => r.id === id)!;
    expect(de(conPunto)).toMatchObject({ aproximado: false, reportes: 1, abierto: "2026-11-20", estado: "validado", geometria: { type: "Point", coordinates: [-15.4999, 28] } });
    expect(de(sinPunto)).toMatchObject({ aproximado: true, reportes: 1, geometria: { type: "MultiPolygon" } });
    expect(rows.every((r) => r.geometria)).toBe(true);
    expect((await como(db, "anon", () => db.query("select id from v_conflictos_publicos where categoria = 'VUL'"))).rows).toEqual([]);
  });

  test("los lugares escritos a mano se aceptan o se descartan; todo queda en el registro, y cada municipio ve el suyo", async () => {
    const [lugar] = (await como(db, A, () => db.query<{ id: number; playa_id: string }>("select id::int, playa_id from gestion_lugares where estado = 'nuevo'"))).rows;
    expect(lugar.playa_id).toBe("ejemplo");
    expect((await como(db, B, () => db.query("select * from gestion_lugares"))).rows).toEqual([]);
    await expect(como(db, B, () => db.query("select moderar_lugar($1, 'aceptado')", [lugar.id]))).rejects.toThrow(/sin_permiso/);
    await como(db, A, () => db.query("select moderar_lugar($1, 'aceptado')", [lugar.id]));
    await expect(como(db, A, () => db.query("select moderar_lugar($1, 'descartado')", [lugar.id]))).rejects.toThrow(/sin_permiso/); // ya no está «nuevo»
    const registro = (await como(db, A, () => db.query<{ usuario: string; accion: string }>("select usuario::text, accion from registro_gestion order by id"))).rows;
    expect(new Set(registro.map((x) => x.usuario))).toEqual(new Set([TECNICO_A]));
    expect(registro.map((x) => x.accion)).toEqual(expect.arrayContaining(["reporte:validar_nuevo", "reporte:validar_en", "reporte:descartar", "conflicto:estado", "lugar:aceptado"]));
    expect((await como(db, B, () => db.query("select * from registro_gestion"))).rows).toEqual([]);
    await expect(como(db, "anon", () => db.query("select * from gestion_reportes"))).rejects.toThrow(/permission denied/);
  });
});
