// Datos SIMULADOS de una playa de demostración (ADR-024): respuestas, conteos y avisos inventados
// según config/playas/<id>/simulacion.json. Se cargan en una base LOCAL en memoria (PGlite), nunca en
// la de la nube, y se exportan con el mismo código que los reales, así que pasan por las mismas reglas
// de publicación (grupos de menos de 10, tandas…). Escribe datos/agregados/<campaña>.json y
// datos/playas/<id>.json; la campaña se llama «Demostración…» y la playa lleva estado «demostracion».
//
// Uso: npm run demo:simular -- <playa>
import { readFileSync, writeFileSync } from "node:fs";
import { claveCruce, type Agregados } from "../src/datos/agregados.ts";
import { crearBase } from "./base.ts";
import { exportar, exportarPlaya, lectorLocal } from "./exportar-agregados.ts";
import { leerCuestionario, leerPlaya } from "./playas.ts";
import { geom, insertar, lit, sqlPlaya } from "./sql.ts";

type Pesos = Record<string, number>;
type Simulacion = {
  semilla: number;
  campana: { id: string; nombre: string; inicio: string; fin: string; cuestionario: string };
  respuestas: number;
  parecidoA: string; // campaña real cuyos repartos se toman como punto de partida
  zonas: Pesos;
  ajustes?: Record<string, Pesos>; // pregunta → opción → multiplicador
  lugares?: Record<string, Pesos>; // procedencia → lugares que se añaden (respuestas «de más»)
  conteos: { zona: string; franjas: string[]; entradas: number[]; salidas: number[]; otrosAccesos: number; periodos: Record<string, number>; valle: number };
  conflictos: { categoria: string; titulo: string; descripcion: string; estado: string; abierto: string; resuelto?: string; avisos: number; punto: [number, number] }[];
};

const id = process.argv[2];
if (!id) throw new Error("Uso: npm run demo:simular -- <playa>");
const config = leerPlaya(id);
if (config.playa.pagina?.estado !== "demostracion") throw new Error(`${id} no es una playa de demostración (pagina.estado)`);
const sim: Simulacion = JSON.parse(readFileSync(`config/playas/${id}/simulacion.json`, "utf-8"));
const base: Agregados = JSON.parse(readFileSync(`datos/agregados/${sim.parecidoA}.json`, "utf-8"));
const cuestionario = leerCuestionario(sim.campana.cuestionario);

// Azar con semilla (mulberry32): la misma configuración da siempre los mismos datos.
let estado = sim.semilla >>> 0;
const azar = () => {
  estado = (estado + 0x6d2b79f5) >>> 0;
  let t = estado;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const elegir = (pesos: Pesos) => {
  const total = Object.values(pesos).reduce((a, b) => a + b, 0);
  let r = azar() * total;
  for (const [k, v] of Object.entries(pesos)) if ((r -= v) < 0) return k;
  return Object.keys(pesos).at(-1)!;
};
// Cada opción, con su peso en la campaña de partida, un retoque al azar (±30 %) y los ajustes.
const retoques = new Map<string, number>();
const repartoDe = (pregunta: string, op: Pesos) =>
  Object.fromEntries(Object.entries(op).map(([k, v]) => {
    if (!retoques.has(`${pregunta}|${k}`)) retoques.set(`${pregunta}|${k}`, 0.7 + 0.6 * azar());
    return [k, v * retoques.get(`${pregunta}|${k}`)! * (sim.ajustes?.[pregunta]?.[k] ?? 1)];
  }));
const dias = (() => {
  const d: string[] = [];
  for (let t = new Date(`${sim.campana.inicio}T12:00:00Z`); t <= new Date(`${sim.campana.fin}T12:00:00Z`); t.setUTCDate(t.getUTCDate() + 1)) d.push(t.toISOString().slice(0, 10));
  return d;
})();
const modulos = new Set(config.playa.modulos);
const lugarPorProcedencia = base.cruces[claveCruce({ a: "perfil.procedencia", b: "perfil.lugar" })] ?? {};

const sql: string[] = [sqlPlaya(config), "begin;"];
sql.push(
  insertar("cuestionario_version", { id: cuestionario.id, preguntas: cuestionario.preguntas, publicada: sim.campana.inicio }).replace(/;$/, " on conflict (id) do nothing;"),
  insertar("campana", { id: sim.campana.id, playa_id: id, version_id: cuestionario.id, nombre: sim.campana.nombre, inicio: sim.campana.inicio, fin: sim.campana.fin, modo: "mixto", activa: false }),
);

for (let i = 0; i < sim.respuestas; i++) {
  const dia = dias[Math.floor(azar() * dias.length)];
  const finde = [0, 6].includes(new Date(`${dia}T12:00:00Z`).getUTCDay());
  const modo = elegir(repartoDe("contexto.modo", base.total["contexto.modo"].op));
  const respuestas: Record<string, string | number> = {};
  for (const p of cuestionario.preguntas) {
    if (p.tipo === "contexto" || p.tipo === "zona" || (p.modulo && !modulos.has(p.modulo)) || (p.modos && !(p.modos as string[]).includes(modo))) continue;
    if (p.id === "contexto.tipo_dia") respuestas[p.id] = finde ? "pico" : "valle";
    else if (p.id === "perfil.lugar") {
      const procedencia = String(respuestas["perfil.procedencia"]);
      const reparto = { ...repartoDe(`perfil.lugar@${procedencia}`, lugarPorProcedencia[procedencia]?.op ?? {}), ...sim.lugares?.[procedencia] };
      if (Object.keys(reparto).length) respuestas[p.id] = elegir(reparto);
    } else if (base.total[p.id]) {
      const v = elegir(repartoDe(p.id, base.total[p.id].op));
      respuestas[p.id] = p.tipo === "numero" ? Number(v) : v;
    }
  }
  const franja = elegir(repartoDe("contexto.franja", base.total["contexto.franja"].op));
  sql.push(insertar("respuesta", { campana_id: sim.campana.id, unidad_codigo: elegir(sim.zonas), dia, franja, modo, respuestas }));
}

// Conteos: entradas y salidas por hora en el acceso, y personas a la vez en la zona (las que siguen
// dentro, contando también las que entran por otros accesos), con ±10 % de ruido en cada tramo.
const c = sim.conteos;
for (const [periodo, escala] of Object.entries(c.periodos))
  for (const tipo of ["pico", "valle"]) {
    const f = escala * (tipo === "valle" ? c.valle : 1);
    let dentro = 0;
    c.franjas.forEach((franja, k) => {
      const entradas = Math.round(c.entradas[k] * f * (0.9 + 0.2 * azar())), salidas = Math.round(c.salidas[k] * f * (0.9 + 0.2 * azar()));
      dentro = Math.max(0, dentro + entradas - salidas);
      for (const [zona, medida, valor] of [["acceso", "entradas", entradas], ["acceso", "salidas", salidas], [c.zona, "presentes", Math.round(dentro * c.otrosAccesos)]] as const)
        sql.push(insertar("conteo", { playa_id: id, periodo, tipo_dia: tipo, franja, zona, medida, valor, fuente: "simulado (demostración)" }));
    });
  }

// Avisos: cada conflicto, con los avisos que lo respaldan (sin texto: aquí no se inventan citas).
for (const k of sim.conflictos) {
  const fuente = `simulado:${k.titulo}`;
  sql.push(insertar("conflicto", { playa_id: id, categoria: k.categoria, titulo: k.titulo, descripcion: k.descripcion, estado: k.estado, abierto: k.abierto, resuelto: k.resuelto ?? null, fuente }, { geom: geom({ type: "Point", coordinates: k.punto }) }));
  for (let j = 0; j < k.avisos; j++)
    sql.push(`insert into reporte (playa_id, categoria, dia, estado, conflicto_id) select ${lit(id)}, ${lit(k.categoria)}, ${lit(k.abierto)}, 'validado', id from conflicto where fuente = ${lit(fuente)};`);
}
sql.push(
  `update conflicto k set unidad_codigo = (select u.codigo from unidad u where u.playa_id = k.playa_id order by st_distance(u.geom, k.geom) limit 1) where k.playa_id = ${lit(id)};`,
  "commit;",
);

const db = await crearBase();
await db.exec(sql.join("\n"));
const lector = lectorLocal(db);
await lector.publicar();
writeFileSync(`datos/agregados/${sim.campana.id}.json`, JSON.stringify(await exportar(lector, sim.campana.id), null, 2) + "\n");
writeFileSync(`datos/playas/${id}.json`, JSON.stringify(await exportarPlaya(lector, id), null, 1) + "\n");
console.log(`Simulados: datos/agregados/${sim.campana.id}.json y datos/playas/${id}.json (${sim.respuestas} respuestas inventadas).`);
await db.close();
