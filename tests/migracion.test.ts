// Migración del estudio (B-14): desde la base de datos nueva salen las mismas cifras que en el TFM y la web.
// Necesita los datos del piloto (../fuentes/datos_estudio), que están fuera del repositorio: si no están
// (por ejemplo, en la CI), los tests se saltan.
import type { PGlite } from "@electric-sql/pglite";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { comprobarCierre, exportar, exportarPlaya, fechar, lectorLocal, lectorNube, type Lector } from "../scripts/exportar-agregados.ts";
import type { Agregados } from "../src/datos/agregados.ts";
import { CAMPANA, DATOS_PILOTO, sqlEstudio } from "../scripts/migracion/estudio-tfm.ts";
import { leerPlaya } from "../scripts/playas.ts";
import { sqlPlaya } from "../scripts/sql.ts";
import { como, crearBase } from "../scripts/base.ts";

const hayDatos = existsSync(join(DATOS_PILOTO, "encuestas.json"));
let db: PGlite;

// Una API de Supabase de mentira sobre la base local: entiende lo que pide lectorNube (select,
// filtros eq. e is.null, order, offset y la llamada a publicar) y, como la real, devuelve un máximo
// de filas por petición (aquí 100, para obligar a pedir por tramos).
const apiFalsa = (local: Lector): typeof fetch => async (entrada, init) => {
  const url = new URL(String(entrada));
  const ruta = url.pathname.replace("/rest/v1/", "");
  const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status });
  try {
    if (ruta === "rpc/publicar" && init?.method === "POST") return new Response(null, { status: (await local.publicar(), 204) });
    const q = url.searchParams, filtros: Record<string, string | null> = {};
    for (const [k, v] of q) if (!["select", "order", "offset"].includes(k)) filtros[k] = v === "is.null" ? null : v.replace(/^eq\./, "");
    const desde = Number(q.get("offset") ?? 0);
    return json((await local.filas(ruta, q.get("select")!, filtros, q.get("order") ?? "")).slice(desde, desde + 100));
  } catch (e) {
    return json({ code: "42501", message: (e as Error).message }, 401);
  }
};

// Recuento publicado de una pregunta (campaña entera, toda la playa).
const publicado = async (pregunta: string) => {
  const r = await como(db, "anon", () =>
    db.query<{ opcion: string; n_opcion: number; n_total: number }>("select opcion, n_opcion, n_total from publicado_indicador where campana_id = $1 and pregunta = $2 and mes is null and unidad_codigo is null", [CAMPANA, pregunta]),
  );
  return { total: r.rows[0]?.n_total ?? 0, de: (...ops: string[]) => r.rows.filter((x) => ops.includes(x.opcion)).reduce((s, x) => s + x.n_opcion, 0) };
};

// «Actualizado el…» del panel (ADR-018): la fecha solo se mueve cuando cambia alguna cifra publicada.
test("la fecha de actualización solo cambia con las cifras, y las campañas cerradas no la llevan", () => {
  const ag = (fin: string | null, n: number): Agregados => ({ playa: "p", campana: { id: "c", nombre: "C", inicio: "2026-12-01", fin, cuestionario: "q" }, total: { espacio: { n, op: { amplio: n } } }, meses: {}, zonas: {}, cruces: {} });
  const primera = fechar(ag(null, 10), undefined, "2026-12-01");
  expect(primera.campana.actualizado).toBe("2026-12-01");
  expect(fechar(ag(null, 10), primera, "2026-12-05").campana.actualizado).toBe("2026-12-01"); // nada nuevo publicado
  expect(fechar(ag(null, 20), primera, "2026-12-05").campana.actualizado).toBe("2026-12-05"); // una tanda nueva
  expect(fechar(ag("2026-12-31", 20), primera, "2026-12-05").campana.actualizado).toBe("2026-12-05"); // aún abierta
  expect("actualizado" in fechar(ag("2026-12-31", 20), primera, "2027-01-02").campana).toBe(false); // cerrada
});

describe.skipIf(!hayDatos)("migración del estudio del Confital", () => {
  beforeAll(async () => {
    db = await crearBase();
    await db.exec(sqlPlaya(leerPlaya("confital")));
    await db.exec(sqlEstudio());
    await db.query("select publicar()"); // el estudio está cerrado: se publica entero de una vez
  }, 180_000);
  afterAll(async () => db?.close());

  test("174 respuestas: 120 presenciales y 54 en línea", async () => {
    const r = await db.query("select modo, count(*)::int as n from respuesta where campana_id = $1 group by modo order by modo", [CAMPANA]);
    expect(r.rows).toEqual([
      { modo: "en_linea", n: 54 },
      { modo: "presencial", n: 120 },
    ]);
  });

  test("las cifras de cabecera del estudio salen de la vista pública", async () => {
    const espacio = await publicado("espacio");
    expect([espacio.de("amplio", "muy_amplio"), espacio.total]).toEqual([129, 174]);
    const proc = await publicado("perfil.procedencia");
    expect([proc.de("mismo_municipio"), proc.total]).toEqual([101, 174]);
    const dejaria = await publicado("tolerancia.dejaria");
    expect([dejaria.de("no"), dejaria.total]).toEqual([109, 174]);
    const servicios = await publicado("servicios.suficientes");
    expect([servicios.de("no"), servicios.total]).toEqual([90, 120]);
  });

  test("«lleno no significa incómodo»: 52 de 54 cómodos en turnos con más de 200 personas", async () => {
    const r = await db.query<{ comodos: number; n: number }>(
      "select count(*) filter (where respuestas->>'comodidad' in ('comodo', 'muy_comodo'))::int as comodos, count(*)::int as n from respuesta where campana_id = $1 and respuestas ? 'comodidad' and (respuestas->>'contexto.personas_contadas')::numeric > 200",
      [CAMPANA],
    );
    expect(r.rows[0]).toEqual({ comodos: 52, n: 54 });
  });

  test("conteos: 14.334 entradas y el área de reposo supera 83 en dos días (93 y 157)", async () => {
    const e = await db.query<{ n: number }>("select sum(valor)::int as n from v_conteos where medida = 'entradas'");
    expect(e.rows[0].n).toBe(14334);
    const r = await db.query<{ periodo: string; maximo: number }>(
      "select periodo, max(valor)::int as maximo from v_conteos where zona = 'area_reposo' and medida = 'presentes' group by periodo, tipo_dia having max(valor) > 83 order by maximo",
    );
    expect(r.rows).toEqual([
      { periodo: "Mayo", maximo: 93 },
      { periodo: "Octubre", maximo: 157 },
    ]);
  });

  test("conflictos: 12 del estudio, 10 visibles con su punto y los 2 sensibles solo como recuento por zona", async () => {
    const todos = await db.query<{ n: number }>("select count(*)::int as n from conflicto where fuente like 'estudio:%'");
    expect(todos.rows[0].n).toBe(12);
    const publicos = await como(db, "anon", () => db.query<{ n: number }>("select count(*)::int as n from v_conflictos_publicos"));
    expect(publicos.rows[0].n).toBe(10);
    const sensibles = await como(db, "anon", () => db.query<{ categoria: string }>("select categoria from v_conflictos_por_zona where sensible order by categoria"));
    expect(sensibles.rows.map((x) => x.categoria)).toEqual(["ANI", "VUL"]);
  });

  test("las citas se migran sin sexo ni edad", async () => {
    const r = await db.query<{ n: number; con_atribucion: number }>(
      "select count(*)::int as n, count(*) filter (where texto ~* '\\((hombre|mujer)')::int as con_atribucion from reporte where conflicto_id is not null",
    );
    expect(r.rows[0].n).toBeGreaterThan(0);
    expect(r.rows[0].con_atribucion).toBe(0);
  });

  test("cruces: procedencia × medio de llegada, solo filas con al menos 10 respuestas", async () => {
    const r = await como(db, "anon", () =>
      db.query<{ opcion_a: string; opcion_b: string; n: number; n_fila: number }>("select opcion_a, opcion_b, n, n_fila from publicado_cruce where campana_id = $1 and pregunta_a = 'perfil.procedencia' and pregunta_b = 'uso.medio' and zona is null", [CAMPANA]),
    );
    expect(r.rows.every((x) => x.n_fila >= 10)).toBe(true);
    const mismo = r.rows.filter((x) => x.opcion_a === "mismo_municipio");
    expect(mismo.reduce((s, x) => s + x.n, 0)).toBe(101);
    expect(mismo.find((x) => x.opcion_b === "caminando")!.n).toBeGreaterThan(mismo.find((x) => x.opcion_b === "coche")?.n ?? 0);
    // «Otra isla canaria» (6) y «Turismo nacional» (8) no llegan a 10: no se publican
    expect(r.rows.some((x) => x.opcion_a === "otra_isla" || x.opcion_a === "turismo_nacional")).toBe(false);
  });

  test("los agregados versionados (datos/agregados) están al día con la base", async () => {
    const versionado = JSON.parse(readFileSync(`datos/agregados/${CAMPANA}.json`, "utf-8"));
    expect(await exportar(lectorLocal(db), CAMPANA)).toEqual(versionado); // si falla: npm run datos:exportar
  });

  test("los datos públicos de la playa (datos/playas) están al día con la base", async () => {
    const versionado = JSON.parse(readFileSync("datos/playas/confital.json", "utf-8"));
    expect(await exportarPlaya(lectorLocal(db), "confital")).toEqual(versionado); // si falla: npm run datos:exportar
  });

  test("desde la API con la clave pública sale exactamente lo mismo que de la base local, aunque llegue por tramos", async () => {
    const local = lectorLocal(db);
    const pedir = vi.fn(apiFalsa(local));
    vi.stubGlobal("fetch", pedir);
    try {
      const nube = lectorNube("https://ejemplo.supabase.co/", "sb_publishable_prueba");
      await comprobarCierre(nube);
      await nube.publicar(); // ya estaba al día: no cambia nada
      expect(await exportar(nube, CAMPANA)).toEqual(await exportar(local, CAMPANA));
      expect(await exportarPlaya(nube, "confital")).toEqual(await exportarPlaya(local, "confital"));
      expect(pedir.mock.calls.some(([u]) => String(u).includes("offset=100"))).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  test("zonas sin equivalencia en la zonificación nueva: 3 respuestas sin zona (pendiente de Adrián)", async () => {
    const r = await db.query<{ n: number }>("select count(*)::int as n from respuesta where campana_id = $1 and unidad_codigo is null", [CAMPANA]);
    expect(r.rows[0].n).toBe(3);
  });
});
