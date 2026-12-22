// Panel de resultados de la encuesta de percepción, siguiendo el documento de Adrián: variables,
// orden de las respuestas y simbología de color de cada gráfico. Se calcula con los agregados
// públicos (src/datos/agregados.ts), nunca con respuestas individuales: los grupos con menos de
// 10 respuestas no llegan y los lugares con menos de 5 personas llegan como «Otro».
//
// ponytail: los textos fijos de interpretación («Quien vive cerca llega a pie…») describen la
// campaña de línea de base (estudio del TFM). Cuando haya campañas nuevas, pasarán a la
// configuración de la playa o se calcularán; las frases con cifras ya se calculan solas.
import { claveCruce, type Agregados, type Recuento } from "../../datos/agregados.ts";
import { anillo, apiladas, barras, escalaTono, fmtPct, mosaico, pct, type Cat, type Grupo } from "../../graficos/graficos.ts";
import { enFrase, type ConfigPlaya } from "../../nucleo/config.ts";
import { opcion, orden, pregunta, rellenar, type Cuestionario, type Pregunta } from "../../nucleo/cuestionario.ts";
import { wilson, type Intervalo } from "../../nucleo/estadistica.ts";
import { PALETA, SEMAFORO } from "../../web/paleta.ts";
import { percepcionPorZona } from "./percepcion.ts";

// --- Colores base (documento de Adrián). El cuestionario dice cuál usa cada pregunta o da el color
// de cada opción (sí/no, situación, estancia…): config/cuestionarios/.
const AZUL = PALETA.azul;

export type Color = (k: string, i: number, n: number, rango: number) => string;
// Color de una respuesta (su código k): el de su opción; si no, el de la escala de la pregunta. El
// semáforo va según el lugar de la respuesta en la escala completa (no en el grupo, que puede no
// tenerlas todas); el tono, según `rango` (en el panel, su puesto por número de respuestas).
export const colorDe = (p: Pregunta | undefined): Color => (k, _i, n, rango) => {
  const o = opcion(p, k);
  if (o?.color) return o.color;
  if (k === "Otro") return PALETA.gris; // los lugares con menos de 5 personas, juntos y en gris
  if (p?.color === "semaforo" && p.opciones) return SEMAFORO[Math.round((Math.max(0, p.opciones.indexOf(o!)) * 4) / Math.max(1, p.opciones.length - 1))];
  return p?.color === "tono" ? escalaTono(rango, n) : AZUL;
};

// --- Tarjetas y bloques ------------------------------------------------------------------------
export type Tarjeta = {
  id: string;
  titulo: string;
  n: number;
  nMin?: number; // en los cruces, el grupo más pequeño (para el margen de error)
  destacado: string;
  ancha?: boolean;
  nota?: string;
  dibujar: (el: HTMLElement) => void;
  especial?: (rejilla: Element) => void; // tarjetas con su propia estructura (percepción por zonas)
};
export type Bloque = { id: string; sobretitulo: string; titulo: string; intro: string; tarjetas: Tarjeta[] };
export type Kpi = { valor: string; texto: string; ic?: Intervalo };
export type Panel = { kpis: Kpi[]; bloques: Bloque[] };

const slug = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
// Cada tarjeta se calcula por separado. Si a la playa le falta esa pregunta, o el grupo o el cruce no
// llegan a 10 respuestas (al empezar una campaña es lo normal), la tarjeta no sale y las demás, sí.
const bloque = (id: string, sobretitulo: string, titulo: string, intro: string, tarjetas: (() => Omit<Tarjeta, "id"> & { id?: string })[]): Bloque => ({
  id, sobretitulo, titulo, intro,
  tarjetas: tarjetas.flatMap((crear) => {
    try {
      const t = crear();
      return t.n > 0 ? [{ ...t, id: t.id ?? slug(t.titulo) }] : [];
    } catch {
      return []; // le falta algún dato (p. ej. solo hay una zona con respuestas)
    }
  }),
});

const total = (cs: Cat[]) => cs.reduce((a, c) => a + c.n, 0);
const mayor = (cs: Cat[]) => cs.reduce((a, c) => (c.n > a.n ? c : a), cs[0]);
// Respuestas por su código (las frases no dependen de cómo se escriba cada opción).
const suma = (cs: Cat[], claves: string[]) => cs.filter((c) => claves.includes(c.clave!)).reduce((a, c) => a + c.n, 0);
// Porcentaje de unas respuestas dentro de un grupo de un cruce (para los textos de los cruces).
const enGrupo = (gs: Grupo[], grupo: string, claves: string[]) => {
  const g = gs.find((x) => x.clave === grupo);
  return g ? fmtPct(suma(g.cats, claves), total(g.cats)) : "–";
};
// Grupo que junta los de menos de 10 respuestas (y alguno más pequeño, si hace falta para llegar a
// 10): así no se pueden deducir restando (ADR-016). «(otras zonas)» si son zonas; si no, «Otro».
const esCubo = (g: { clave?: string }) => g.clave === "Otro" || g.clave === "(otras zonas)";
// El grupo donde más pesan unas respuestas (sin contar el que junta a los pequeños).
const dondeMas = (todos: Grupo[], claves: string[]) => ((gs) => gs.reduce((a, g) => (pct(suma(g.cats, claves), total(g.cats)) > pct(suma(a.cats, claves), total(a.cats)) ? g : a), gs[0]))(todos.filter((g) => !esCubo(g)));
const dondeMenos = (todos: Grupo[], claves: string[]) => ((gs) => gs.reduce((a, g) => (pct(suma(g.cats, claves), total(g.cats)) < pct(suma(a.cats, claves), total(a.cats)) ? g : a), gs[0]))(todos.filter((g) => !esCubo(g)));
const hay = (gs: Grupo[], grupo: string) => gs.some((g) => g.clave === grupo); // el grupo llega a 10 respuestas
// «entre 31 y 45 años», «entre los mayores de 65»
const entreEdad = (g: Grupo) => (g.clave === "mas_65" ? "entre los mayores de 65" : `${g.grupo.toLowerCase()} años`);
const enHora = (g: Grupo) => (g.clave === "manana" ? "Por la mañana" : g.clave === "tarde" ? "Por la tarde" : "Al mediodía");
const kpi = (exitos: number, de: number, texto: string): Kpi => ({ valor: fmtPct(exitos, de), texto, ic: de ? wilson(exitos, de) : undefined });

export function definir(ag: Agregados, config: ConfigPlaya, cuestionario: Cuestionario): Panel {
  const q = (p: string) => pregunta(cuestionario, p);
  const unidades: Record<string, string> = Object.fromEntries(config.unidades.features.map((f) => [f.properties.codigo, f.properties.nombre]));
  // Nombre de una respuesta: el de su opción (el corto, si lo tiene); si no es una opción, la zona o el lugar tal cual.
  const nombre = (p: string, k: string) => {
    const o = opcion(q(p), k);
    return o ? rellenar(o.corto ?? o.es, config.playa) : k === "(otras zonas)" ? "Otras zonas" : k === "(sin zona)" ? "Sin zona" : k === "(sin respuesta)" ? "Sin respuesta" : k === "Otro" && p !== "perfil.lugar" ? "Otros" : (unidades[k] ?? k);
  };
  const { el: playa, al: aPlaya } = enFrase(config.playa.nombre); // «el Confital», «al Confital»
  // «Área de reposo» → «el área de reposo»: el artículo de cada unidad lo dice capacidad.json (si no, «la»).
  const articulos = Object.fromEntries(config.capacidad.unidades.map((u) => [u.nombre, u.articulo ?? "la"]));
  const conArticulo = (u: string) => `${articulos[u] ?? "la"} ${u.charAt(0).toLowerCase()}${u.slice(1)}`;
  // Lo que solo se puede decir de una playa (las interpretaciones de su equipo) vive en su
  // configuración (panel.json). Sin ellas: una introducción neutra y una ayuda para leer el gráfico.
  const intro = (id: string, neutra: string) => config.panel?.intros?.[id] ?? neutra;
  const frase = (id: string) => config.panel?.frases?.[id] ?? "Cada barra es un grupo y muestra cómo se reparten sus respuestas.";
  const cola = (id: string, antes = " ", sinFrase = "") => (config.panel?.frases?.[id] ? `${antes}${config.panel.frases[id]}` : sinFrase);
  // Orden de las respuestas de la pregunta p: el de sus opciones; si va por frecuencia (o no son
  // opciones: zonas y lugares), de más a menos, con «Otro» al final y los empates por su texto.
  const enOrden = (p: string, m: Map<string, number>) => {
    const fijo = orden(q(p)), es = (k: string) => opcion(q(p), k)?.es ?? "";
    return fijo
      ? [...fijo.filter((k) => m.has(k)), ...[...m.keys()].filter((k) => !fijo.includes(k))]
      : [...m.keys()].sort((a, b) => Number(esCubo({ clave: a })) - Number(esCubo({ clave: b })) || m.get(b)! - m.get(a)! || (es(a) < es(b) ? -1 : es(a) > es(b) ? 1 : 0));
  };
  // Respuestas de la pregunta p, con el nombre, el orden, el color y el icono que dice el cuestionario.
  const deRecuento = (p: string, r: Recuento | undefined): Cat[] => {
    const m = new Map(Object.entries(r?.op ?? {}));
    const claves = enOrden(p, m);
    const rango = [...claves].sort((a, b) => m.get(b)! - m.get(a)!);
    const color = colorDe(q(p));
    return claves.map((k, i) => ({ clave: k, etiqueta: nombre(p, k), n: m.get(k)!, color: color(k, i, claves.length, rango.indexOf(k)), icono: opcion(q(p), k)?.icono }));
  };
  const cats = (p: string) => deRecuento(p, ag.total[p]);
  const n = (p: string) => ag.total[p]?.n ?? 0;
  const cruce = (a: string, b: string): Grupo[] => {
    const filas = ag.cruces[claveCruce({ a, b })] ?? {};
    return enOrden(a, new Map(Object.entries(filas).map(([k, r]) => [k, r.n]))).map((g) => ({ clave: g, grupo: nombre(a, g), cats: deRecuento(b, filas[g]) }));
  };
  // Leyenda con todas las opciones de una pregunta, en su orden.
  const leyenda = (p: string): Cat[] => (q(p)?.opciones ?? []).map((o, i, ops) => ({ clave: o.codigo, etiqueta: nombre(p, o.codigo), n: 0, color: colorDe(q(p))(o.codigo, i, ops.length, i) }));
  // n de una tarjeta de cruce y aviso de los grupos que no se publican.
  const deCruce = (gs: Grupo[], a: string) => {
    const ocultos = Object.keys(ag.total[a]?.op ?? {}).length - gs.length, cubo = gs.find(esCubo);
    const nota = cubo
      ? `Los grupos con menos de 10 respuestas van juntos en «${cubo.grupo}», con alguno más pequeño si hace falta para llegar a 10.`
      : ocultos > 0 ? `No se ${ocultos === 1 ? "muestra 1 grupo" : `muestran ${ocultos} grupos`} con menos de 10 respuestas.` : undefined;
    return { n: gs.reduce((s, g) => s + total(g.cats), 0), nMin: Math.min(...gs.map((g) => total(g.cats))), nota };
  };
  const bloques: Bloque[] = [];

  // Cifras clave
  const proc = cats("perfil.procedencia"), medio = cats("uso.medio"), sup = cats("espacio"), serv = cats("servicios.suficientes");
  const kpis: Kpi[] = [
    { valor: String(n("contexto.modo")), texto: "respuestas" },
    kpi(suma(proc, ["mismo_municipio"]), total(proc), `vive en ${config.playa.municipio}`),
    kpi(suma(medio, ["caminando"]), total(medio), "llega caminando"),
    kpi(suma(sup, ["muy_amplio", "amplio"]), total(sup), "siente que hay espacio de sobra"),
    kpi(suma(serv, ["no"]), total(serv), "pide más y mejores servicios"),
  ];

  // 1 · Quién viene
  const sexo = cats("perfil.sexo"), hombres = suma(sexo, ["hombre"]), mujeres = suma(sexo, ["mujer"]);
  const edad = cats("perfil.edad"), est = cats("perfil.estudios");
  const lugares = ag.cruces[claveCruce({ a: "perfil.procedencia", b: "perfil.lugar" })] ?? {};
  const barrios = deRecuento("perfil.lugar", lugares.mismo_municipio), munis = deRecuento("perfil.lugar", lugares.otro_municipio);
  const sinOtro = (cs: Cat[]) => cs.filter((c) => c.clave !== "Otro").map((c) => c.etiqueta); // «Otro»: lugares con menos de 5 personas
  const fuera = proc.filter((c) => ["otra_isla", "turismo_nacional", "turismo_internacional"].includes(c.clave!));
  const notaLugar = "Los lugares con menos de 5 personas se agrupan en «Otro».";
  bloques.push(bloque("quien", "Perfil de quien visita", `¿Quién viene ${aPlaya}?`, intro("quien", "Quién responde: sexo, edad, estudios y de dónde viene."), [
    () => ({ titulo: "Sexo", n: n("perfil.sexo"), destacado: hombres >= mujeres ? `${fmtPct(hombres, total(sexo))} son hombres y ${fmtPct(mujeres, total(sexo))}, mujeres.` : `${fmtPct(mujeres, total(sexo))} son mujeres y ${fmtPct(hombres, total(sexo))}, hombres.`, dibujar: (el) => anillo(el, sexo, { titulo: "Sexo", centro: mayor(sexo) }) }),
    () => ({ titulo: "Edad", n: n("perfil.edad"), destacado: `El grupo más numeroso tiene ${mayor(edad).etiqueta.toLowerCase()} años (${fmtPct(mayor(edad).n, total(edad))}).`, dibujar: (el) => barras(el, edad, { titulo: "Edad" }) }),
    () => ({ titulo: "De dónde vienen", n: n("perfil.procedencia"), destacado: `${fmtPct(suma(proc, ["mismo_municipio"]), total(proc))} vive en el propio municipio de ${config.playa.municipio}.`, dibujar: (el) => barras(el, proc, { titulo: "Procedencia" }) }),
    () => ({ titulo: "Nivel de estudios", n: n("perfil.estudios"), destacado: `${fmtPct(mayor(est).n, total(est))} tiene estudios ${mayor(est).etiqueta.toLowerCase()}.`, dibujar: (el) => barras(el, est, { titulo: "Estudios" }) }),
    () => ({
      titulo: `Barrios de ${config.playa.municipio}`, n: total(barrios), ancha: true, nota: notaLugar,
      destacado: `${barrios[0].etiqueta} es el barrio que más visitantes aporta (${barrios[0].n} personas).${cola("barrios")}`,
      dibujar: (el) => barras(el, barrios, { titulo: "Barrios", sinPct: true }),
    }),
    () => ({
      titulo: `Otros municipios de ${config.playa.isla}`, n: total(munis), nota: notaLugar,
      destacado: sinOtro(munis).length === 1 ? `${sinOtro(munis)[0]} es el municipio que más visitantes aporta.` : `${sinOtro(munis).slice(0, -1).join(", ")} y ${sinOtro(munis).at(-1)} son los municipios que más visitantes aportan.`,
      dibujar: (el) => barras(el, munis, { titulo: "Municipios", sinPct: true }),
    }),
    () => ({
      titulo: `Y más allá de ${config.playa.isla}`, n: total(fuera),
      destacado: `${fmtPct(total(fuera), total(proc))} viene de fuera de ${config.playa.isla}: de otras islas, del resto de España o de otros países.`,
      dibujar: (el) => barras(el, fuera, { titulo: `Procedencia fuera de ${config.playa.isla}`, sinPct: true }),
    }),
  ]));

  // 2 · Por qué viene
  const conoc = cats("motivo.conocimiento"), valora = cats("motivo.valora");
  bloques.push(bloque("motivos", "Motivación de la visita", "¿Por qué viene la gente?", intro("motivos", "Cómo conocieron la playa y qué es lo que más valoran de ella."), [
    () => ({ titulo: `Cómo conocieron ${playa}`, n: n("motivo.conocimiento"), ancha: true, destacado: `«${mayor(conoc).etiqueta}» es la respuesta más común (${fmtPct(mayor(conoc).n, n("motivo.conocimiento"))}).`, dibujar: (el) => mosaico(el, conoc, { titulo: `Cómo conocieron ${playa}` }) }),
    () => ({ titulo: "Qué es lo que más valoran", n: n("motivo.valora"), ancha: true, destacado: `«${mayor(valora).etiqueta}» es lo que más valoran (${fmtPct(mayor(valora).n, n("motivo.valora"))}).`, dibujar: (el) => mosaico(el, valora, { titulo: "Qué valoran" }) }),
  ]));

  // 3 · Cómo usa el espacio
  const frec = cats("uso.frecuencia"), act = cats("uso.actividad"), comp = cats("uso.compania");
  const dia = cats("contexto.tipo_dia"), franja = cats("contexto.franja"), zonas = cats("contexto.zona");
  const tiempo = cats("uso.estancia");
  const procMedio = cruce("perfil.procedencia", "uso.medio"), actTiempo = cruce("uso.actividad", "uso.estancia");
  bloques.push(bloque("habitos", "Hábitos de uso", `¿Cómo usan ${playa}?`, intro("habitos", "Cómo llegan, con quién, cada cuánto, qué hacen y cuánto tiempo se quedan."), [
    () => ({ titulo: "Cómo llegan", n: n("uso.medio"), destacado: `${fmtPct(suma(medio, ["caminando"]), total(medio))} llega caminando. Los colores van del medio más sostenible (verde) al que más contamina (rojo).`, dibujar: (el) => barras(el, medio, { titulo: "Medio de llegada" }) }),
    () => ({ titulo: "Con qué frecuencia vienen", n: n("uso.frecuencia"), destacado: `${fmtPct(suma(frec, ["diaria", "semanal"]), total(frec))} viene cada día o cada semana.`, dibujar: (el) => barras(el, frec, { titulo: "Frecuencia" }) }),
    () => ({ titulo: "Cómo llegan, según de dónde vienen", ...deCruce(procMedio, "perfil.procedencia"), ancha: true, destacado: frase("medio_por_procedencia"), dibujar: (el) => apiladas(el, procMedio, { titulo: "Procedencia y medio de llegada", leyenda: medio }) }),
    () => ({ titulo: `Qué hacen en ${playa}`, n: n("uso.actividad"), destacado: `«${mayor(act).etiqueta}» es la actividad principal más común (${fmtPct(mayor(act).n, total(act))}).`, dibujar: (el) => barras(el, act, { titulo: "Actividad principal", vertical: true }) }),
    () => ({ titulo: "Con quién vienen", n: n("uso.compania"), destacado: `${fmtPct(suma(comp, ["solo", "dos"]), total(comp))} viene solo o en pareja.`, dibujar: (el) => barras(el, comp, { titulo: "Compañía" }) }),
    () => ({ titulo: "En qué tipo de día vinieron", n: n("contexto.tipo_dia"), destacado: `${fmtPct(suma(dia, ["pico"]), total(dia))} respondió en un día de alta afluencia (fin de semana o festivo).`, dibujar: (el) => anillo(el, dia, { titulo: "Tipo de día", centro: dia[0], centroTexto: "día de alta afluencia" }) }),
    () => ({ titulo: "A qué hora vinieron", n: n("contexto.franja"), destacado: `La ${mayor(franja).etiqueta.toLowerCase()} es la franja más visitada: ${fmtPct(mayor(franja).n, total(franja))} de las respuestas.`, dibujar: (el) => barras(el, franja, { titulo: "Franja horaria" }) }),
    () => ({ titulo: "Qué zonas usan más", n: n("contexto.zona"), destacado: `${zonas[0].etiqueta} y ${zonas[1].etiqueta.toLowerCase()} reúnen ${fmtPct(zonas[0].n + zonas[1].n, total(zonas))} de las respuestas.`, dibujar: (el) => barras(el, zonas, { titulo: "Unidad ambiental" }) }),
    () => ({ titulo: "Cuánto tiempo se quedan", n: n("uso.estancia"), destacado: `Lo más habitual es quedarse ${mayor(tiempo).etiqueta.toLowerCase()}: ${fmtPct(mayor(tiempo).n, total(tiempo))}.`, dibujar: (el) => barras(el, tiempo, { titulo: "Tiempo de estancia" }) }),
    () => ({
      titulo: "Cuánto tiempo se quedan, según lo que hacen", ...deCruce(actTiempo, "uso.actividad"), ancha: true, destacado: frase("estancia_por_actividad"),
      dibujar: (el) => apiladas(el, actTiempo, { titulo: "Actividad y tiempo de estancia", leyenda: leyenda("uso.estancia") }),
    }),
  ]));

  // 4 · Cómo se siente
  const sat = cats("saturacion"), com = cats("comodidad");
  const aband = cats("tolerancia.dejaria"), haria = cats("tolerancia.haria");
  const sit = cats("situacion"), cap = cats("tolerancia.acoger");
  const procHaria = cruce("perfil.procedencia", "tolerancia.haria"), zonaSit = cruce("contexto.zona", "situacion");
  const procCap = cruce("perfil.procedencia", "tolerancia.acoger"), frecCap = cruce("uso.frecuencia", "tolerancia.acoger");
  const zonasConDatos = Object.values(ag.zonas).reduce((s, z) => s + (z.saturacion?.n ?? 0), 0);
  bloques.push(bloque("sensacion", "Percepción", "¿Cómo se siente la gente?", intro("sensacion", "Cuánto espacio y cuánta gente perciben, cómo de cómodos están y qué harían si viniera más gente."), [
    () => ({
      id: "percepcion-zonas", titulo: "Saturación y comodidad, zona por zona", n: zonasConDatos, ancha: true,
      destacado: "Cuánta gente sentían y cómo de cómodos estaban quienes respondieron en cada zona, y en qué franja del día.",
      dibujar: () => {}, especial: (rejilla) => percepcionPorZona(rejilla, ag, config, cuestionario),
    }),
    () => ({ titulo: "Espacio disponible", n: n("espacio"), destacado: `${fmtPct(suma(sup, ["muy_amplio", "amplio"]), total(sup))} siente que el espacio es amplio o muy amplio.`, dibujar: (el) => barras(el, sup, { titulo: "Espacio disponible" }) }),
    () => ({ titulo: "Cuánta gente sentían a su alrededor", n: n("saturacion"), destacado: `${fmtPct(suma(sat, ["alto", "muy_alto"]), total(sat))} percibía mucha o demasiada gente.`, dibujar: (el) => barras(el, sat, { titulo: "Saturación percibida" }) }),
    () => ({ titulo: "Cómo de cómodos estaban", n: n("comodidad"), destacado: `${fmtPct(suma(com, ["muy_comodo", "comodo"]), total(com))} estaba cómodo o muy cómodo.`, dibujar: (el) => barras(el, com, { titulo: "Comodidad" }) }),
    () => ({ titulo: "¿Dejaría de venir si hubiera más gente?", n: n("tolerancia.dejaria"), destacado: `${fmtPct(suma(aband, ["no"]), total(aband))} seguiría viniendo aunque aumentara la afluencia.`, dibujar: (el) => anillo(el, aband, { titulo: "Abandonaría si hubiera más gente", centro: aband.find((c) => c.clave === "no") ?? aband[0], centroTexto: "no dejaría de venir" }) }),
    () => ({ titulo: "Qué haría si hubiera más gente", n: n("tolerancia.haria"), destacado: `${fmtPct(haria[0].n, total(haria))} se quedaría igualmente y ${fmtPct(suma(haria, ["no_volver"]), total(haria))} no volvería.`, dibujar: (el) => barras(el, haria, { titulo: "Qué haría" }) }),
    () => ({ titulo: "Qué haría, según de dónde viene", ...deCruce(procHaria, "perfil.procedencia"), ancha: true, destacado: frase("decision_por_procedencia"), dibujar: (el) => apiladas(el, procHaria, { titulo: "Procedencia y decisión", leyenda: haria }) }),
    () => ({ titulo: "¿Cómo veían la playa? Frente a la gente que desearían", n: n("situacion"), destacado: `${fmtPct(suma(sit, ["ideal"]), total(sit))} la veía en un nivel ideal y ${fmtPct(suma(sit, ["algo_mas", "mucho_mas"]), total(sit))}, con más gente de la que desearía.`, dibujar: (el) => barras(el, sit, { titulo: "Situación de la playa" }) }),
    () => ({ titulo: "Cómo veían la playa, según la zona", ...deCruce(zonaSit, "contexto.zona"), ancha: true, destacado: frase("situacion_por_zona"), dibujar: (el) => apiladas(el, zonaSit, { titulo: "Unidad ambiental y situación de la playa", leyenda: sit }) }),
    () => ({ titulo: `¿Cabe más gente en ${playa}?`, n: n("tolerancia.acoger"), destacado: `${fmtPct(suma(cap, ["muchas_mas", "algunas_mas"]), total(cap))} cree que podría acoger a más personas; ${fmtPct(suma(cap, ["saturada"]), total(cap))} lo ve ya saturado.`, dibujar: (el) => barras(el, cap, { titulo: "Capacidad de acoger más gente" }) }),
    () => ({ titulo: "¿Cabe más gente?, según de dónde vienen", ...deCruce(procCap, "perfil.procedencia"), ancha: true, destacado: frase("capacidad_por_procedencia"), dibujar: (el) => apiladas(el, procCap, { titulo: "Procedencia y capacidad de acoger más gente", leyenda: cap }) }),
    () => ({ titulo: "¿Cabe más gente?, según la frecuencia de visita", ...deCruce(frecCap, "uso.frecuencia"), ancha: true, destacado: frase("capacidad_por_frecuencia"), dibujar: (el) => apiladas(el, frecCap, { titulo: "Frecuencia de visita y capacidad de acoger más gente", leyenda: cap }) }),
  ]));

  // 5 · Qué hay que mejorar
  const bano = cats("condicionante.cierre_bano"), coche = cats("condicionante.cierre_trafico");
  const nombreServ: Record<string, string> = { socorrismo: "Socorrismo", seguridad: "Seguridad", senalizacion: "Señalización", accesibilidad: "Accesibilidad", limpieza: "Limpieza", iluminacion: "Iluminación" };
  const mejorable = (g: Grupo) => suma(g.cats, ["mejorable", "muy_mejorable"]) / total(g.cats);
  const valoracion = Object.keys(nombreServ)
    .map((sv) => ({ grupo: nombreServ[sv], cats: cats(`servicio.${sv}`) }))
    .filter((g) => g.cats.length)
    .sort((a, b) => mejorable(b) - mejorable(a));
  const elPeor = valoracion[0]?.grupo === nombreServ.socorrismo; // «el socorrismo», pero «la limpieza», «la seguridad»…
  const procServ = cruce("perfil.procedencia", "servicios.suficientes"), frecBano = cruce("uso.frecuencia", "condicionante.cierre_bano");
  bloques.push(bloque("gestion", "Gestión del espacio", "¿Qué habría que mejorar?", intro("gestion", "Qué opinan de los servicios y de las limitaciones de la playa."), [
    () => ({ titulo: "¿Son suficientes los servicios?", n: n("servicios.suficientes"), destacado: `${fmtPct(suma(serv, ["no"]), total(serv))} cree que no son suficientes.`, dibujar: (el) => anillo(el, serv, { titulo: "Servicios suficientes", centro: serv.find((c) => c.clave === "no") ?? serv[0], centroTexto: "no son suficientes" }) }),
    () => ({ titulo: "Cómo valoran cada servicio", n: n("servicio.socorrismo") || total(valoracion[0].cats), destacado: `${elPeor ? "El" : "La"} ${valoracion[0].grupo.toLowerCase()} es ${elPeor ? "el peor valorado" : "la peor valorada"}: ${fmtPct(suma(valoracion[0].cats, ["mejorable", "muy_mejorable"]), total(valoracion[0].cats))} ${elPeor ? "lo" : "la"} considera mejorable o muy mejorable.`, dibujar: (el) => apiladas(el, valoracion, { titulo: "Valoración de los servicios", horizontal: true, leyenda: leyenda("servicio.socorrismo") }) }),
    () => ({ titulo: "¿Son suficientes, según de dónde vienen?", ...deCruce(procServ, "perfil.procedencia"), ancha: true, destacado: frase("servicios_por_procedencia"), dibujar: (el) => apiladas(el, procServ, { titulo: "Procedencia y servicios", leyenda: serv }) }),
    () => ({ titulo: "¿Le condiciona que no se recomiende el baño?", n: n("condicionante.cierre_bano"), destacado: `A ${fmtPct(suma(bano, ["no"]), total(bano))} no le condiciona${cola("cierre_bano", ": ", ".")}`, dibujar: (el) => anillo(el, bano, { titulo: "Cierre al baño", centro: bano.find((c) => c.clave === "no") ?? bano[0], centroTexto: "no le condiciona" }) }),
    () => ({ titulo: "¿Le condiciona el cierre al tráfico?", n: n("condicionante.cierre_trafico"), destacado: `A ${fmtPct(suma(coche, ["no"]), total(coche))} no le condiciona que no se pueda entrar en coche.`, dibujar: (el) => anillo(el, coche, { titulo: "Cierre al tráfico", centro: coche.find((c) => c.clave === "no") ?? coche[0], centroTexto: "no le condiciona" }) }),
    () => ({ titulo: "El cierre al baño, según la frecuencia de visita", ...deCruce(frecBano, "uso.frecuencia"), ancha: true, destacado: frase("cierre_bano_por_frecuencia"), dibujar: (el) => apiladas(el, frecBano, { titulo: "Frecuencia y cierre al baño", leyenda: bano }) }),
  ]));

  // 6 · Cruces de datos: combinaciones que ayudan a leer el resto.
  const sitDia = cruce("contexto.tipo_dia", "situacion");
  const satHora = cruce("contexto.franja", "saturacion");
  const comHora = cruce("contexto.franja", "comodidad");
  const espZona = cruce("contexto.zona", "espacio");
  const abandEdad = cruce("perfil.edad", "tolerancia.dejaria");
  const servEdad = cruce("perfil.edad", "servicios.suficientes");
  const medioFrec = cruce("uso.frecuencia", "uso.medio");
  const tiempoProc = cruce("perfil.procedencia", "uso.estancia");
  const masGente = ["algo_mas", "mucho_mas"], saturado = ["alto", "muy_alto"], comodo = ["muy_comodo", "comodo"], amplio = ["muy_amplio", "amplio"];
  const noComodo = ["adecuado", "incomodo", "muy_incomodo"], noAmplio = ["adecuado", "insuficiente", "muy_insuficiente"];
  const peorHora = dondeMas(comHora, noComodo), menosEspacio = dondeMas(espZona, noAmplio), masEspacio = dondeMas(espZona, amplio);
  const horaSat = dondeMas(satHora, saturado), edadSensible = dondeMas(abandEdad, ["si"]);
  const servMas = dondeMas(servEdad, ["no"]), servMenos = dondeMenos(servEdad, ["no"]);
  bloques.push(bloque("cruces", "Cruces de datos", "¿Qué se ve al cruzar las respuestas?", `Combinaciones de preguntas que ayudan a entender cuándo, dónde y para quién cambia la experiencia en ${playa}.`, [
    () => ({ titulo: "Cómo veían la playa, según el tipo de día", ...deCruce(sitDia, "contexto.tipo_dia"), destacado: `En días de alta afluencia, ${enGrupo(sitDia, "pico", masGente)} veía más gente de la deseada; en días de baja afluencia, ${enGrupo(sitDia, "valle", masGente)}.`, dibujar: (el) => apiladas(el, sitDia, { titulo: "Tipo de día y situación de la playa", leyenda: sit }) }),
    () => ({ titulo: "Saturación percibida, según la hora", ...deCruce(satHora, "contexto.franja"), destacado: `${enHora(horaSat)} es cuando más personas percibían mucha o demasiada gente: ${enGrupo(satHora, horaSat.clave!, saturado)}.`, dibujar: (el) => apiladas(el, satHora, { titulo: "Franja horaria y saturación percibida", leyenda: sat }) }),
    () => ({ titulo: "Comodidad, según la hora", ...deCruce(comHora, "contexto.franja"), destacado: `${enHora(peorHora)} es cuando menos cómodo se está: ${enGrupo(comHora, peorHora.clave!, comodo)} estaba cómodo o muy cómodo.`, dibujar: (el) => apiladas(el, comHora, { titulo: "Franja horaria y comodidad", leyenda: com }) }),
    () => ({ titulo: "Espacio disponible, según la zona", ...deCruce(espZona, "contexto.zona"), destacado: `Donde menos espacio se siente es en ${conArticulo(menosEspacio.grupo)}: ${enGrupo(espZona, menosEspacio.clave!, amplio)} lo ve amplio o muy amplio, frente al ${enGrupo(espZona, masEspacio.clave!, amplio)} en ${conArticulo(masEspacio.grupo)}.`, dibujar: (el) => apiladas(el, espZona, { titulo: "Unidad ambiental y espacio disponible", leyenda: sup }) }),
    () => ({ titulo: "¿Dejaría de venir?, según la edad", ...deCruce(abandEdad, "perfil.edad"), destacado: `La edad más sensible a la afluencia es «${edadSensible.grupo.toLowerCase()}»: ${enGrupo(abandEdad, edadSensible.clave!, ["si"])} dejaría de venir si hubiera más gente (en total, ${fmtPct(suma(aband, ["si"]), total(aband))}).`, dibujar: (el) => apiladas(el, abandEdad, { titulo: "Edad y abandono si hubiera más gente", leyenda: aband }) }),
    () => ({ titulo: "¿Son suficientes los servicios?, según la edad", ...deCruce(servEdad, "perfil.edad"), destacado: `Donde más echan en falta servicios es ${entreEdad(servMas)} (${enGrupo(servEdad, servMas.clave!, ["no"])}); donde menos, ${entreEdad(servMenos)} (${enGrupo(servEdad, servMenos.clave!, ["no"])}).`, dibujar: (el) => apiladas(el, servEdad, { titulo: "Edad y servicios suficientes", leyenda: serv }) }),
    () => ({ titulo: "Cómo llegan, según la frecuencia de visita", ...deCruce(medioFrec, "uso.frecuencia"), ancha: true, destacado: `Quien viene a diario llega a pie en ${enGrupo(medioFrec, "diaria", ["caminando"])} de los casos${hay(medioFrec, "una_vez_al_ano") ? `; quien viene una vez al año o menos, en ${enGrupo(medioFrec, "una_vez_al_ano", ["caminando"])}` : ""}.`, dibujar: (el) => apiladas(el, medioFrec, { titulo: "Frecuencia de visita y medio de llegada", leyenda: medio }) }),
    () => ({ titulo: "Cuánto tiempo se quedan, según de dónde vienen", ...deCruce(tiempoProc, "perfil.procedencia"), ancha: true, destacado: `Entre quienes viven en el municipio, ${enGrupo(tiempoProc, "mismo_municipio", ["menos_1h"])} se queda menos de una hora y ${enGrupo(tiempoProc, "mismo_municipio", ["mas_4h"])}, más de cuatro${hay(tiempoProc, "turismo_internacional") ? `; entre los turistas internacionales, ${enGrupo(tiempoProc, "turismo_internacional", ["1h_2h"])} se queda entre 1 y 2 horas` : ""}.`, dibujar: (el) => apiladas(el, tiempoProc, { titulo: "Procedencia y tiempo de estancia", leyenda: tiempo }) }),
  ]));
  return { kpis, bloques };
}
