// Cuestionario versionado (config/cuestionarios/<versión>.json). Cada pregunta tiene un id estable
// y cada opción un código estable: en la base se guarda el código, nunca el texto. Los textos (es y
// en), el orden, el nombre corto, el icono y el color viven en la configuración, no en el código.
// Dos campañas son comparables si comparten preguntas, códigos e indicadores.
import { HEX, type Playa } from "./config.ts";

export type Modo = "presencial" | "en_linea";
export type Opcion = { codigo: string; es: string; en: string; corto?: string; icono?: string; color?: string };
export type Pregunta = {
  id: string;
  // unica, multiple y escala: las responde la persona; numero y lugar: cifra o lugar (barrio,
  // municipio…); zona: una unidad de la playa; contexto: lo apunta la plataforma (franja y modo).
  tipo: "unica" | "multiple" | "escala" | "numero" | "lugar" | "zona" | "contexto";
  columna?: string; // solo en el cuestionario del estudio: columna de la hoja original
  modos: Modo[];
  obligatoria: boolean;
  color?: "semaforo" | "tono" | "azul"; // si no, el color de cada opción
  porFrecuencia?: boolean; // el panel la ordena de más a menos respuestas, no por el orden de las opciones
  opciones?: Opcion[];
};
// Proporción de quienes eligen alguna de `opciones` (códigos) en una pregunta.
export type Indicador = { id: string; texto: string; pregunta: string; opciones: string[] };
export type Cuestionario = { id: string; nombre: string; nota?: string; preguntas: Pregunta[]; indicadores: Indicador[] };

const TIPOS = ["unica", "multiple", "escala", "numero", "lugar", "zona", "contexto"];
const CON_OPCIONES = ["unica", "multiple", "escala", "contexto"];
const PLANTILLA = /\{(\w+)\}/g;
const CAMPOS = ["playa", "isla", "municipio"];

export function validarCuestionario(c: Cuestionario): string[] {
  const errores: string[] = [];
  const error = (cond: unknown, texto: string) => void (cond || errores.push(texto));
  error(/^[a-z0-9.-]+$/.test(c.id ?? ""), `id «${c.id}»: solo minúsculas, números, punto y guion`);
  const ids = new Set<string>(), columnas = new Set<string>();
  for (const p of c.preguntas ?? []) {
    const q = `Pregunta ${p.id}`;
    error(/^[a-z_]+(\.[a-z_]+)?$/.test(p.id ?? ""), `${q}: id no válido (p. ej. «espacio» o «perfil.edad»)`);
    error(!ids.has(p.id), `${q}: repetida`);
    ids.add(p.id);
    if (p.columna) error(!columnas.has(p.columna), `${q}: la columna ${p.columna} ya es de otra pregunta`);
    if (p.columna) columnas.add(p.columna);
    error(TIPOS.includes(p.tipo), `${q}: tipo «${p.tipo}» desconocido (${TIPOS.join(", ")})`);
    error(p.modos?.length && p.modos.every((m) => m === "presencial" || m === "en_linea"), `${q}: modos debe ser ["presencial"], ["en_linea"] o los dos`);
    error(typeof p.obligatoria === "boolean", `${q}: falta «obligatoria» (true o false)`);
    error(p.color === undefined || ["semaforo", "tono", "azul"].includes(p.color), `${q}: color «${p.color}» desconocido (semaforo, tono o azul)`);
    const opciones = p.opciones ?? [];
    if (CON_OPCIONES.includes(p.tipo)) error(opciones.length, `${q}: sin opciones`);
    else error(!opciones.length, `${q}: el tipo ${p.tipo} no lleva opciones`);
    const codigos = new Set<string>(), textos = new Map<string, string>();
    for (const o of opciones) {
      const qo = `${q}, opción ${o.codigo}`;
      error(/^[a-z0-9_]+$/.test(o.codigo ?? ""), `${qo}: código no válido (minúsculas, números y _)`);
      error(!codigos.has(o.codigo), `${qo}: código repetido`);
      codigos.add(o.codigo);
      for (const idioma of ["es", "en"] as const) error(typeof o[idioma] === "string" && o[idioma].trim(), `${qo}: falta el texto en «${idioma}»`);
      // Cada texto identifica una sola opción: la migración del estudio busca la opción por su texto.
      for (const t of new Set([o.es, o.en])) {
        error(!textos.has(t), `${qo}: el texto «${t}» es también el de la opción ${textos.get(t)}`);
        textos.set(t, o.codigo);
      }
      for (const t of [o.es, o.en, o.corto]) for (const [, k] of (t ?? "").matchAll(PLANTILLA)) error(CAMPOS.includes(k), `${qo}: plantilla {${k}} desconocida (playa, isla o municipio)`);
      error(o.color === undefined || HEX.test(o.color), `${qo}: color «${o.color}» no es #rrggbb`);
    }
  }
  const indicadores = new Set<string>();
  for (const i of c.indicadores ?? []) {
    error(!indicadores.has(i.id), `Indicador ${i.id}: repetido`);
    indicadores.add(i.id);
    error(i.texto?.trim(), `Indicador ${i.id}: sin texto`);
    const p = pregunta(c, i.pregunta);
    error(p?.opciones, `Indicador ${i.id}: la pregunta ${i.pregunta} no existe o no tiene opciones`);
    if (p?.opciones) for (const o of i.opciones) error(opcion(p, o), `Indicador ${i.id}: la opción ${o} no existe en ${i.pregunta}`);
  }
  return errores;
}

export const pregunta = (c: Cuestionario, id: string) => c.preguntas.find((p) => p.id === id);
export const opcion = (p: Pregunta | undefined, codigo: string) => p?.opciones?.find((o) => o.codigo === codigo);

// Orden en que se muestran las respuestas: el de las opciones, salvo las que van por frecuencia.
export const orden = (p: Pregunta | undefined) => (p?.opciones && !p.porFrecuencia ? p.opciones.map((o) => o.codigo) : undefined);

// «Otro municipio de {isla}» → «Otro municipio de Gran Canaria».
export const rellenar = (texto: string, playa: Pick<Playa, "nombre" | "isla" | "municipio">) =>
  texto.replace(PLANTILLA, (m, k: string) => ({ playa: playa.nombre, isla: playa.isla, municipio: playa.municipio })[k] ?? m);

// Código de una respuesta escrita (p. ej. la hoja del estudio): la opción cuyo texto coincide, en
// cualquier idioma. Error si no hay ninguna: mejor parar que contar mal.
export function codigoDe(p: Pregunta, valor: string) {
  const o = p.opciones?.find((x) => x.es === valor || x.en === valor);
  if (!o) throw new Error(`Pregunta ${p.id}: «${valor}» no es ninguna de sus opciones`);
  return o.codigo;
}
