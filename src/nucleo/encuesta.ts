// Lógica del formulario de encuesta, sin DOM: qué se pregunta a quién, qué sale del reloj y qué se
// envía a la base (la función responder(), que lo vuelve a comprobar todo: migración 0008).
import type { Campana, Canal } from "./campana.ts";
import type { Cuestionario, Modo, Paso, Pregunta } from "./cuestionario.ts";
import { OTRO } from "./lugares.ts";

// Todo lo que el formulario de una playa necesita, ya preparado al generar su página
// (scripts/paginas.ts): así carga de una vez y sigue funcionando sin conexión.
export type DatosEncuesta = {
  playa: { id: string; nombre: string; municipio: string; isla: string; modulos: string[]; idiomas: string[] };
  unidades: { codigo: string; nombre: string; color: string }[];
  campana: Campana;
  cuestionario: Pick<Cuestionario, "id" | "preguntas" | "formulario">;
  lugares: Record<string, string[]>; // por respuesta de la pregunta de la que depende el lugar
  iso: Record<string, string>; // país → código ISO, para mostrarlo en el idioma del formulario
  // Dónde se envían las respuestas: la API de la base y su clave pública. Sin configurar (pruebas), null.
  api: { url: string; clave: string } | null;
};

// en_playa: llega por el QR de un cartel o lo rellena quien encuesta (habla de la visita de ahora);
// fuera: llega por un enlace y habla de su visita habitual.
export type Situacion = "en_playa" | "fuera";
export const situacionDe = (canal: Canal | undefined): Situacion => (canal?.tipo === "cartel" || canal?.tipo === "presencial" ? "en_playa" : "fuera");
export const modoDe = (canal: Canal | undefined): Modo => (canal?.tipo === "presencial" ? "presencial" : "en_linea");

// ¿Se hace esta pregunta en esta playa (sus módulos) y en este modo?
export const aplica = (p: Pregunta, modo: Modo, modulos: string[]) => p.modos.includes(modo) && (!p.modulo || modulos.includes(p.modulo));

// Respuesta de una pregunta «de reloj» en un momento dado: la franja según la hora, o el tipo de día
// según el día de la semana.
export function delReloj(p: Pregunta, cuando: Date) {
  const opciones = p.opciones ?? [];
  const o = p.reloj === "hora" ? [...opciones].sort((a, b) => b.desde! - a.desde!).find((x) => x.desde! <= cuando.getHours()) : opciones.find((x) => x.dias?.includes(cuando.getDay()));
  if (!o) throw new Error(`Pregunta ${p.id}: ninguna opción para ${cuando.toISOString()}`);
  return o.codigo;
}

// Los pasos que ve una persona: solo las preguntas que le tocan. Las de reloj se preguntan solo a
// quien responde desde fuera de la playa; un paso que se queda sin preguntas no se enseña.
export function pasosDe(c: Cuestionario, modo: Modo, modulos: string[], situacion: Situacion): { paso: Paso; preguntas: Pregunta[] }[] {
  const porId = new Map(c.preguntas.map((p) => [p.id, p]));
  return (c.formulario?.pasos ?? [])
    .map((paso) => ({ paso, preguntas: paso.preguntas.map((id) => porId.get(id)!).filter((p) => aplica(p, modo, modulos) && !(p.reloj && situacion === "en_playa")) }))
    .filter((x) => x.preguntas.length);
}

// Pantallas del formulario: una pregunta cada vez (en el móvil se responde con un toque, sin
// desplazarse), salvo las que van juntas: un lugar con la pregunta de la que depende, y las seguidas
// que son opcionales o un número (la valoración de cada servicio, lo que apunta quien encuesta).
export type Pantalla = { paso: Paso; primera: boolean; preguntas: Pregunta[] };
export function pantallasDe(pasos: ReturnType<typeof pasosDe>): Pantalla[] {
  const juntas = (p: Pregunta) => !p.obligatoria || p.tipo === "numero";
  const salida: Pantalla[] = [];
  for (const { paso, preguntas } of pasos) {
    let primera = true;
    for (const p of preguntas) {
      const anterior = salida.at(-1);
      if (anterior?.paso === paso && ((p.tipo === "lugar" && anterior.preguntas.some((x) => x.id === p.segun)) || (juntas(p) && anterior.preguntas.every(juntas)))) anterior.preguntas.push(p);
      else {
        salida.push({ paso, primera, preguntas: [p] });
        primera = false;
      }
    }
  }
  return salida;
}

export type Valores = Record<string, string | undefined>; // lo elegido o escrito, por id de pregunta

// Preguntas obligatorias de la lista que siguen sin respuesta (un número debe ser un entero en su rango).
export function faltan(preguntas: Pregunta[], v: Valores) {
  return preguntas.filter((p) => {
    const x = v[p.id]?.trim();
    if (!x) return p.obligatoria;
    return p.tipo === "numero" && !(/^\d+$/.test(x) && Number(x) >= (p.min ?? 0) && Number(x) <= (p.max ?? 100000));
  });
}

const dosCifras = (n: number) => String(n).padStart(2, "0");
// El día en el reloj de quien responde (no en UTC): AAAA-MM-DD.
export const diaLocal = (d: Date) => `${d.getFullYear()}-${dosCifras(d.getMonth() + 1)}-${dosCifras(d.getDate())}`;

// Argumentos de responder(): nunca la hora, solo el día y la franja.
export type Envio = {
  campana: string;
  canal: string | null;
  unidad: string | null;
  dia: string;
  franja: string;
  modo: Modo;
  respuestas: Record<string, string | number>;
  envio: string;
  lugar_otro: string | null;
};

export function envioDe(o: { campana: Campana; cuestionario: Cuestionario; canal?: Canal; modulos: string[]; valores: Valores; lugarOtro?: string; cuando: Date; envio: string }): Envio {
  const modo = modoDe(o.canal), situacion = situacionDe(o.canal);
  const respuestas: Envio["respuestas"] = {};
  let unidad: string | null = null, franja = "", lugarOtro: string | null = null;
  for (const p of o.cuestionario.preguntas) {
    if (!aplica(p, modo, o.modulos)) continue;
    const v = p.reloj && situacion === "en_playa" ? delReloj(p, o.cuando) : o.valores[p.id]?.trim();
    if (p.tipo === "contexto") {
      if (p.reloj === "hora" && v) franja = v; // el modo, la otra pregunta de contexto, va aparte
    } else if (!v) continue;
    else if (p.tipo === "zona") unidad = v;
    else if (p.tipo === "numero") respuestas[p.id] = Number(v);
    else {
      respuestas[p.id] = v;
      if (p.tipo === "lugar" && v === OTRO) lugarOtro = o.lugarOtro?.trim() || null;
    }
  }
  return { campana: o.campana.id, canal: o.canal?.codigo ?? null, unidad, dia: diaLocal(o.cuando), franja, modo, respuestas, envio: o.envio, lugar_otro: lugarOtro };
}
