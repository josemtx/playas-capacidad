// Base de datos (B-12): permisos, reglas de publicación y alta de una playa desde su configuración.
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { leerPlaya } from "../scripts/playas.ts";
import { insertar, sqlPlaya } from "../scripts/sql.ts";
import { como, crearBase } from "../scripts/base.ts";
import { CRUCES, CRUCES_POR_ZONA } from "../src/datos/agregados.ts";

let db: PGlite;
const TECNICO_A = "11111111-1111-1111-1111-111111111111";
const TECNICO_B = "22222222-2222-2222-2222-222222222222";
const respuesta = (campana: string, canal: string | null, dia: string, respuestas: object, unidad: string | null = "A") =>
  insertar("respuesta", { campana_id: campana, canal_codigo: canal, unidad_codigo: unidad, dia, franja: "manana", modo: "en_linea", respuestas });
const punto = (lon: number, lat: number) => `st_setsrid(st_point(${lon}, ${lat}), 4326)`;

beforeAll(async () => {
  db = await crearBase();
  await db.exec(sqlPlaya(leerPlaya("confital")) + sqlPlaya(leerPlaya("ejemplo")));
  await db.exec(
    [
      insertar("cuestionario_version", { id: "troncal-1.0", preguntas: [], publicada: "2026-11-15" }),
      insertar("campana", { id: "ej-2026", playa_id: "ejemplo", version_id: "troncal-1.0", nombre: "Campaña de prueba", inicio: "2026-11-01", modo: "en_linea", activa: true }),
      insertar("campana", { id: "ej-cerrada", playa_id: "ejemplo", version_id: "troncal-1.0", nombre: "Campaña cerrada", inicio: "2026-01-01", modo: "en_linea", activa: false }),
      insertar("campana", { id: "cf-2026", playa_id: "confital", version_id: "troncal-1.0", nombre: "Confital de prueba", inicio: "2026-11-01", modo: "en_linea", activa: true }),
      insertar("canal", { codigo: "EJ-A01-v1", playa_id: "ejemplo", tipo: "cartel", unidad_codigo: "A" }),
      insertar("canal", { codigo: "CF-D01-v1", playa_id: "confital", tipo: "cartel", unidad_codigo: "D" }),
      insertar("usuario_rol", { usuario: TECNICO_A, municipio_id: "municipio-de-ejemplo", rol: "tecnico" }),
      insertar("usuario_rol", { usuario: TECNICO_B, municipio_id: "las-palmas-de-gran-canaria", rol: "tecnico" }),
    ].join("\n"),
  );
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
});

describe("el público", () => {
  test("puede responder en una campaña activa con un canal de esa playa", async () => {
    await como(db, "anon", () => db.exec(respuesta("ej-2026", "EJ-A01-v1", "2026-11-15", { espacio: "Amplio" })));
  });
  test("no puede responder con un canal de otra playa, en una campaña cerrada ni antes de que empiece", async () => {
    await expect(como(db, "anon", () => db.exec(respuesta("ej-2026", "CF-D01-v1", "2026-11-15", { espacio: "Amplio" })))).rejects.toThrow(/row-level security/);
    await expect(como(db, "anon", () => db.exec(respuesta("ej-cerrada", null, "2026-11-15", { espacio: "Amplio" })))).rejects.toThrow(/row-level security/);
    await expect(como(db, "anon", () => db.exec(respuesta("ej-2026", null, "2026-10-01", { espacio: "Amplio" })))).rejects.toThrow(/row-level security/);
  });
  test("no puede leer respuestas individuales, reportes ni conflictos sin publicar", async () => {
    for (const tabla of ["respuesta", "reporte", "conflicto"]) await expect(como(db, "anon", () => db.query(`select * from ${tabla}`))).rejects.toThrow(/permission denied/);
  });
  test("puede reportar un conflicto, que entra como «nuevo»; no puede marcarlo como validado", async () => {
    await como(db, "anon", () => db.exec(insertar("reporte", { playa_id: "ejemplo", categoria: "LIM", unidad_codigo: "A", texto: "Basura junto al paseo", dia: "2026-11-15" })));
    await expect(como(db, "anon", () => db.exec(insertar("reporte", { playa_id: "ejemplo", categoria: "LIM", dia: "2026-11-15", estado: "validado" })))).rejects.toThrow(/row-level security/);
    // tampoco puede proponer su reporte como cita pública
    await expect(como(db, "anon", () => db.exec(insertar("reporte", { playa_id: "ejemplo", categoria: "LIM", texto: "Hola", dia: "2026-11-15", cita_publica: true })))).rejects.toThrow(/row-level security/);
  });
});

describe("reglas de publicación", () => {
  test("un grupo con menos de 10 respuestas no se publica; con 10, sí", async () => {
    for (let i = 0; i < 8; i++) await db.exec(respuesta("ej-2026", "EJ-A01-v1", "2026-11-15", { espacio: i < 6 ? "Amplio" : "Adecuado" }));
    const cuantas = async () =>
      (await como(db, "anon", () => db.query<{ n: number }>("select count(*)::int as n from v_indicador where campana_id = 'ej-2026' and pregunta = 'espacio'"))).rows[0].n;
    expect(await cuantas()).toBe(0); // 9 respuestas
    await db.exec(respuesta("ej-2026", "EJ-A01-v1", "2026-11-16", { espacio: "Amplio" }));
    const filas = await como(db, "anon", () =>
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
  test("el público solo puede pedir los cruces que publica la web", async () => {
    const lista = await db.query<{ a: string; b: string; por_zona: boolean }>("select a, b, por_zona from cruce_publico");
    const esperada = Object.fromEntries(CRUCES.map((c) => [`${c.a}×${c.b}`, false]));
    for (const c of CRUCES_POR_ZONA) esperada[`${c.a}×${c.b}`] = true;
    expect(Object.fromEntries(lista.rows.map((x) => [`${x.a}×${x.b}`, x.por_zona]))).toEqual(esperada);
    // Franja × lugar tiene 12 respuestas, pero la web no lo publica: el público no lo obtiene.
    const otro = "select * from %s('cf-2026', 'contexto.franja', 'perfil.lugar')";
    expect((await db.query(otro.replace("%s", "app.cruce"))).rows.length).toBeGreaterThan(0);
    expect((await como(db, "anon", () => db.query(otro.replace("%s", "cruce")))).rows).toEqual([]);
    await expect(como(db, "anon", () => db.query(otro.replace("%s", "app.cruce")))).rejects.toThrow(/permission denied/);
  });
});

describe("personal técnico", () => {
  test("cada técnico ve solo las respuestas de su municipio", async () => {
    const campanas = async (u: string) => (await como(db, { usuario: u }, () => db.query<{ campana_id: string }>("select distinct campana_id from respuesta order by 1"))).rows.map((x) => x.campana_id);
    expect(await campanas(TECNICO_A)).toEqual(["ej-2026"]);
    expect(await campanas(TECNICO_B)).toEqual(["cf-2026"]);
  });
  test("el técnico modera los reportes de su municipio y no los de otro", async () => {
    const validar = (u: string) => como(db, { usuario: u }, () => db.query("update reporte set estado = 'validado' where playa_id = 'ejemplo' returning id"));
    expect((await validar(TECNICO_B)).rows).toHaveLength(0);
    expect((await validar(TECNICO_A)).rows.length).toBeGreaterThan(0);
  });
});
