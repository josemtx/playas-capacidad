// Informe mensual (B-18, ADR-007): indicadores de un mes, con su intervalo, y su cambio frente al
// mes anterior. Funciones puras sobre los agregados públicos (sin DOM): las usan la página del
// informe y los tests.
import type { Recuento } from "../datos/agregados.ts";
import { conAviso, diferencia, hayCambio, margenMaximo, publicable, wilson, type Intervalo } from "./estadistica.ts";

export type Indicador = { id: string; texto: string; pregunta: string; opciones: string[] };

// Indicadores de las preguntas troncales: la proporción que eligió alguna de `opciones`.
export const INDICADORES: Indicador[] = [
  { id: "espacio", texto: "siente que hay espacio de sobra", pregunta: "espacio", opciones: ["Muy amplio", "Amplio"] },
  { id: "saturacion", texto: "percibe mucha o demasiada gente", pregunta: "saturacion", opciones: ["Alto", "Muy alto"] },
  { id: "comodidad", texto: "está cómodo o muy cómodo", pregunta: "comodidad", opciones: ["Muy cómodo", "Cómodo"] },
  { id: "situacion", texto: "ve más gente de la que desearía", pregunta: "situacion", opciones: ["Algo más concurrida de lo que desearía", "Mucho más concurrida de lo que desearía"] },
  { id: "dejaria", texto: "dejaría de venir si hubiera más gente", pregunta: "tolerancia.dejaria", opciones: ["Sí"] },
  { id: "servicios", texto: "cree que los servicios no son suficientes", pregunta: "servicios.suficientes", opciones: ["No"] },
  { id: "caminando", texto: "llega caminando", pregunta: "uso.medio", opciones: ["Caminando"] },
  { id: "ciudad", texto: "vive en el propio municipio", pregunta: "perfil.procedencia", opciones: ["Mismo municipio"] },
];

export type Medida = { exitos: number; n: number; ic: Intervalo; aviso: boolean };
export type Fila = { indicador: Indicador; actual: Medida | null; anterior: Medida | null; diferencia: Intervalo | null; cambio: "sube" | "baja" | "sin cambio" | null };

// Proporción de un indicador en un mes; null si la pregunta no se hizo o no llega a 10 respuestas.
export function medir(datos: Record<string, Recuento> | undefined, ind: Indicador): Medida | null {
  const r = datos?.[ind.pregunta];
  if (!r || !publicable(r.n)) return null;
  const exitos = ind.opciones.reduce((a, o) => a + (r.op[o] ?? 0), 0);
  return { exitos, n: r.n, ic: wilson(exitos, r.n), aviso: conAviso(r.n) };
}

// «2026-03» → «2026-02» (el mes natural anterior, haya datos o no).
export const mesAnterior = (mes: string) => {
  const [a, m] = mes.split("-").map(Number);
  return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, "0")}`;
};

// Cada indicador del mes frente al mes anterior. Solo se habla de «cambio» si el intervalo de
// la diferencia (Newcombe) no incluye el cero.
export function comparar(mes: Record<string, Recuento> | undefined, anterior: Record<string, Recuento> | undefined): Fila[] {
  return INDICADORES.map((indicador): Fila => {
    const actual = medir(mes, indicador), previo = medir(anterior, indicador);
    const d = actual && previo ? diferencia(actual, previo) : null;
    return { indicador, actual, anterior: previo, diferencia: d, cambio: d ? (hayCambio(d) ? (d.p > 0 ? "sube" : "baja") : "sin cambio") : null };
  }).filter((f) => f.actual || f.anterior);
}

// Respuestas del mes (el total de la pregunta de contexto «modo»), margen de error máximo y avisos.
export function resumenMes(mes: Record<string, Recuento> | undefined) {
  const n = mes?.["contexto.modo"]?.n ?? 0;
  return { n, publicable: publicable(n), aviso: conAviso(n), margen: n ? margenMaximo(n) : null, modos: mes?.["contexto.modo"]?.op ?? {} };
}

// ¿Cambió mucho el reparto entre respuestas presenciales y en línea? Si la proporción presencial
// difiere en más de 20 puntos, los cambios pueden deberse a quién respondió y no a la playa.
export function repartoDistinto(mes: Record<string, Recuento> | undefined, anterior: Record<string, Recuento> | undefined) {
  const presencial = (m?: Record<string, Recuento>) => (m?.["contexto.modo"]?.n ? (m["contexto.modo"].op.presencial ?? 0) / m["contexto.modo"].n : null);
  const a = presencial(mes), b = presencial(anterior);
  return a !== null && b !== null && Math.abs(a - b) > 0.2 ? { actual: a, anterior: b } : null;
}

// Texto estable de los datos que usa el informe (para su huella SHA-256): claves ordenadas.
export const textoEstable = (x: unknown): string =>
  Array.isArray(x)
    ? `[${x.map(textoEstable).join(",")}]`
    : x && typeof x === "object"
      ? `{${Object.keys(x)
          .sort()
          .map((k) => `${JSON.stringify(k)}:${textoEstable((x as Record<string, unknown>)[k])}`)
          .join(",")}}`
      : JSON.stringify(x);
