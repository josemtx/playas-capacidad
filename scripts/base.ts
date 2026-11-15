// Base de datos local (pruebas y exportación de agregados): PostgreSQL en memoria (PGlite + PostGIS) con las migraciones aplicadas.
import { PGlite } from "@electric-sql/pglite";
import { postgis } from "@electric-sql/pglite-postgis";
import { readdirSync, readFileSync } from "node:fs";

const MIGRACIONES = new URL("../supabase/migrations/", import.meta.url);

export async function crearBase() {
  const db = new PGlite({ extensions: { postgis } });
  await db.exec("set search_path to public, extensions"); // como en Supabase: PostGIS está en «extensions»
  for (const f of readdirSync(MIGRACIONES).filter((x) => x.endsWith(".sql")).sort()) await db.exec(readFileSync(new URL(f, MIGRACIONES), "utf-8"));
  return db;
}

// Ejecuta `fn` como el público (rol anon) o como una persona autenticada con ese id.
export async function como<T>(db: PGlite, rol: "anon" | { usuario: string }, fn: () => Promise<T>): Promise<T> {
  if (rol === "anon") await db.exec("set role anon");
  else {
    await db.query("select set_config('request.jwt.claims', $1, false)", [JSON.stringify({ sub: rol.usuario })]);
    await db.exec("set role authenticated");
  }
  try {
    return await fn();
  } finally {
    await db.exec("reset role");
    await db.query("select set_config('request.jwt.claims', '', false)");
  }
}
