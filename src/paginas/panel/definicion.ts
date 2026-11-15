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
import type { ConfigPlaya } from "../../nucleo/config.ts";
import { wilson, type Intervalo } from "../../nucleo/estadistica.ts";
import { percepcionPorZona } from "./percepcion.ts";

// --- Paletas con significado (documento de Adrián) ------------------------------------------
export const SEMAFORO = ["#15803d", "#84cc16", "#facc15", "#f97316", "#dc2626"]; // de lo mejor a lo peor
// Sí/No: el verde siempre para la respuesta buena. En «¿dejaría de venir?» o «¿le condiciona…?», lo bueno es «No».
const SI_NO: Record<string, string> = { Sí: "#16a34a", No: "#dc2626", Depende: "#9ca3af" };
const NO_ES_BUENO: Record<string, string> = { No: "#16a34a", Sí: "#dc2626", Depende: "#9ca3af" };
const AZUL = "#0038ff";
const SITUACION = ["#3b82f6", "#93c5fd", "#16a34a", "#f97316", "#dc2626"];
const CAPACIDAD = ["#15803d", "#84cc16", "#f97316", "#dc2626"];
const TIPO_DIA: Record<string, string> = { Pico: "#ef4444", Valle: "#38bdf8" };
const ESTANCIA = ["#bfdbfe", "#60a5fa", "#2563eb", "#1e3a8a"];

export const ORDEN: Record<string, string[]> = {
  "perfil.edad": ["Entre 18 y 30", "Entre 31 y 45", "Entre 46 y 65", "Mayores de 65"],
  "perfil.procedencia": ["Mismo municipio", "Otro municipio de Gran Canaria", "Otra isla canaria", "Turismo nacional", "Turismo internacional"],
  "perfil.estudios": ["Primarios", "Secundarios", "Universitarios"],
  "uso.medio": ["Caminando", "Bicicleta", "Transporte público", "Motocicleta", "Coche"],
  "uso.frecuencia": ["Diaria", "Semanal", "Mensual", "Ocasional", "Varias veces al año", "Una vez al año o menos", "Anual", "Primera vez"],
  "uso.compania": ["Solo", "2 personas", "3 personas", "4 o más personas"],
  "uso.estancia": ["Menos de 1 hora", "Entre 1 y 2 horas", "Entre 2 y 4 horas", "Más de 4 horas"],
  "tolerancia.haria": ["Quedarme igualmente", "Ir a otra zona del Confital", "Ir a una playa cercana", "Volver otro día", "No volver más"],
  espacio: ["Muy amplio", "Amplio", "Adecuado", "Insuficiente", "Muy insuficiente"],
  saturacion: ["Muy bajo", "Bajo", "Adecuado", "Alto", "Muy alto"],
  comodidad: ["Muy cómodo", "Cómodo", "Adecuado", "Incómodo", "Muy incómodo"],
  servicio: ["Muy bueno", "Bueno", "Adecuado", "Mejorable", "Muy mejorable"],
  "contexto.tipo_dia": ["Pico", "Valle"],
  "contexto.franja": ["manana", "mediodia", "tarde"],
  situacion: ["Mucho menos concurrido de lo que desearía", "Algo menos concurrido de lo que desearía", "En un nivel ideal", "Algo más concurrida de lo que desearía", "Mucho más concurrida de lo que desearía"],
  "tolerancia.acoger": ["Sí, muchas más", "Sí, algunas más", "No, está en su límite", "No, ya está saturada"],
};
const NOMBRE: Record<string, string> = {
  "Otro municipio de Gran Canaria": "Otro municipio de G. C.", "Otra isla canaria": "Otra isla",
  Pico: "Día de alta afluencia", Valle: "Día de baja afluencia",
  manana: "Mañana", mediodia: "Mediodía", tarde: "Tarde",
  "Mucho menos concurrido de lo que desearía": "Mucha menos gente", "Algo menos concurrido de lo que desearía": "Algo menos gente",
  "En un nivel ideal": "Nivel ideal", "Algo más concurrida de lo que desearía": "Algo más gente", "Mucho más concurrida de lo que desearía": "Mucha más gente",
};
const ICONOS: Record<string, string> = {
  "Proximidad a lugar de residencia": "🏠", "Recomendación de amigos o familia": "👥", "Internet o redes sociales": "📱",
  "Actividades laborales, deportivas o académicas": "🎓", "Turismo o actividad guiada": "🧭", "Señalización o visita casual": "🪧",
  "Conocimiento generalizado": "🌍", Socialización: "🤝", Tranquilidad: "🧘", Naturalidad: "🌿", "Espacio personal": "🧍",
  Paisaje: "🏞️", Valores: "⭐", Entorno: "🌄", "Cercanía y accesibilidad": "📍", "Espacio virgen": "🏝️", "Actividades deportivas": "🏄",
  "Aire limpio": "🌬️", "Ambiente animado": "🎉", "Calidad del espacio": "✨", "Recuerdos de la infancia": "🧸", "Contacto social": "💬",
  Solo: "🧍", "2 personas": "👫", "3 personas": "👨‍👩‍👦", "4 o más personas": "👨‍👩‍👧‍👦",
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
const bloque = (id: string, sobretitulo: string, titulo: string, intro: string, tarjetas: (Omit<Tarjeta, "id"> & { id?: string })[]): Bloque => ({
  id, sobretitulo, titulo, intro, tarjetas: tarjetas.map((t) => ({ ...t, id: t.id ?? slug(t.titulo) })),
});

const total = (cs: Cat[]) => cs.reduce((a, c) => a + c.n, 0);
const mayor = (cs: Cat[]) => cs.reduce((a, c) => (c.n > a.n ? c : a), cs[0]);
const suma = (cs: Cat[], etiquetas: string[]) => cs.filter((c) => etiquetas.includes(c.etiqueta)).reduce((a, c) => a + c.n, 0);
// Porcentaje de unas respuestas dentro de un grupo de un cruce (para los textos de los cruces).
const enGrupo = (gs: Grupo[], grupo: string, etiquetas: string[]) => {
  const g = gs.find((x) => x.grupo === grupo);
  return g ? fmtPct(suma(g.cats, etiquetas), total(g.cats)) : "–";
};
// El grupo donde más pesan unas respuestas (todos los grupos publicados tienen ya al menos 10).
const dondeMas = (gs: Grupo[], etiquetas: string[]) =>
  gs.reduce((a, g) => (pct(suma(g.cats, etiquetas), total(g.cats)) > pct(suma(a.cats, etiquetas), total(a.cats)) ? g : a));
// «Área de reposo» → «el área de reposo» (para los textos).
const ARTICULO: Record<string, string> = { "Área de reposo": "el", "Talud coluvial": "el" };
const conArticulo = (u: string) => `${ARTICULO[u] ?? "la"} ${u.charAt(0).toLowerCase()}${u.slice(1)}`;
const enHora = (h: string) => (h === "Mañana" ? "Por la mañana" : h === "Tarde" ? "Por la tarde" : "Al mediodía");
const kpi = (exitos: number, de: number, texto: string): Kpi => ({ valor: fmtPct(exitos, de), texto, ic: de ? wilson(exitos, de) : undefined });

type Color = (k: string, i: number, n: number, rango: number) => string;

export function definir(ag: Agregados, config: ConfigPlaya): Panel {
  const nombres: Record<string, string> = { ...NOMBRE, ...Object.fromEntries(config.unidades.features.map((f) => [f.properties.codigo, f.properties.nombre])) };
  const nombre = (k: string) => nombres[k] ?? k;
  // «El Confital» → «el Confital» en mitad de frase y «al Confital» tras «a».
  const playa = config.playa.nombre.replace(/^(El|La|Los|Las) /, (m) => m.toLowerCase());
  const aPlaya = playa.startsWith("el ") ? `al ${playa.slice(3)}` : `a ${playa}`;
  // Orden de las respuestas: el de su escala; si no tiene, de más a menos, con «Otro» al final.
  const enOrden = (m: Map<string, number>, orden?: string[]) =>
    orden
      ? [...orden.filter((k) => m.has(k)), ...[...m.keys()].filter((k) => !orden.includes(k))]
      : [...m.keys()].sort((a, b) => Number(a === "Otro") - Number(b === "Otro") || m.get(b)! - m.get(a)!);
  const deRecuento = (r: Recuento | undefined, color: Color, orden?: string[]): Cat[] => {
    const m = new Map(Object.entries(r?.op ?? {}));
    const claves = enOrden(m, orden);
    const rango = [...claves].sort((a, b) => m.get(b)! - m.get(a)!);
    return claves.map((k, i) => ({ etiqueta: nombre(k), n: m.get(k)!, color: color(k, i, claves.length, rango.indexOf(k)), icono: ICONOS[k] }));
  };
  const cats = (p: string, color: Color, orden = ORDEN[p]) => deRecuento(ag.total[p], color, orden);
  const n = (p: string) => ag.total[p]?.n ?? 0;
  const cruce = (a: string, b: string, color: Color): Grupo[] => {
    const filas = ag.cruces[claveCruce({ a, b })] ?? {};
    return enOrden(new Map(Object.entries(filas).map(([k, r]) => [k, r.n])), ORDEN[a]).map((g) => ({ grupo: nombre(g), cats: deRecuento(filas[g], color, ORDEN[b]) }));
  };
  // n de una tarjeta de cruce y aviso de los grupos que no se publican.
  const deCruce = (gs: Grupo[], a: string) => {
    const ocultos = Object.keys(ag.total[a]?.op ?? {}).length - gs.length;
    return { n: gs.reduce((s, g) => s + total(g.cats), 0), nMin: Math.min(...gs.map((g) => total(g.cats))), nota: ocultos > 0 ? `No se ${ocultos === 1 ? "muestra 1 grupo" : `muestran ${ocultos} grupos`} con menos de 10 respuestas.` : undefined };
  };
  const porRango: Color = (_k, _i, n, rango) => escalaTono(rango, n);
  // Semáforo fijo por respuesta, según su lugar en la escala completa (no en el grupo, que puede no tenerlas todas).
  const semaforoDe = (p: string): Color => (k) => SEMAFORO[Math.round((Math.max(0, ORDEN[p].indexOf(k)) * 4) / Math.max(1, ORDEN[p].length - 1))];
  const azul: Color = () => AZUL;
  const bloques: Bloque[] = [];

  // Cifras clave
  const proc = cats("perfil.procedencia", porRango), medio = cats("uso.medio", semaforoDe("uso.medio")), sup = cats("espacio", semaforoDe("espacio")), serv = cats("servicios.suficientes", (k) => SI_NO[k]);
  const kpis: Kpi[] = [
    { valor: String(n("contexto.modo")), texto: "voces escuchadas" },
    kpi(suma(proc, ["Mismo municipio"]), total(proc), `vive en ${config.playa.municipio}`),
    kpi(suma(medio, ["Caminando"]), total(medio), "llega caminando"),
    kpi(suma(sup, ["Muy amplio", "Amplio"]), total(sup), "siente que hay espacio de sobra"),
    kpi(suma(serv, ["No"]), total(serv), "pide más y mejores servicios"),
  ];

  // 1 · Quién viene
  const sexo = cats("perfil.sexo", (k) => ({ Hombre: "#2563eb", Mujer: "#ec4899" })[k] ?? "#9ca3af", ["Hombre", "Mujer", "Otro"]);
  const edad = cats("perfil.edad", porRango), est = cats("perfil.estudios", porRango);
  const lugares = ag.cruces[claveCruce({ a: "perfil.procedencia", b: "perfil.lugar" })] ?? {};
  const barrios = deRecuento(lugares["Mismo municipio"], azul), munis = deRecuento(lugares["Otro municipio de Gran Canaria"], azul);
  const sinOtro = (cs: Cat[]) => cs.filter((c) => c.etiqueta !== "Otro").map((c) => c.etiqueta);
  const fuera = proc.filter((c) => ["Otra isla", "Turismo nacional", "Turismo internacional"].includes(c.etiqueta));
  const notaLugar = "Los lugares con menos de 5 personas se agrupan en «Otro».";
  bloques.push(bloque("quien", "Perfil de quien visita", `¿Quién viene ${aPlaya}?`, "Sobre todo gente de la ciudad, que viene a menudo y a pie.", [
    { titulo: "Sexo", n: n("perfil.sexo"), destacado: `Responden algo más hombres (${fmtPct(sexo[0].n, total(sexo))}) que mujeres (${fmtPct(sexo[1]?.n ?? 0, total(sexo))}).`, dibujar: (el) => anillo(el, sexo, { titulo: "Sexo", centro: mayor(sexo) }) },
    { titulo: "Edad", n: n("perfil.edad"), destacado: `El grupo más numeroso tiene ${mayor(edad).etiqueta.toLowerCase()} años (${fmtPct(mayor(edad).n, total(edad))}).`, dibujar: (el) => barras(el, edad, { titulo: "Edad" }) },
    { titulo: "De dónde vienen", n: n("perfil.procedencia"), destacado: `${fmtPct(suma(proc, ["Mismo municipio"]), total(proc))} vive en el propio municipio de ${config.playa.municipio}.`, dibujar: (el) => barras(el, proc, { titulo: "Procedencia" }) },
    { titulo: "Nivel de estudios", n: n("perfil.estudios"), destacado: `${fmtPct(mayor(est).n, total(est))} tiene estudios ${mayor(est).etiqueta.toLowerCase()}.`, dibujar: (el) => barras(el, est, { titulo: "Estudios" }) },
    {
      titulo: `Barrios de ${config.playa.municipio}`, n: total(barrios), ancha: true, nota: notaLugar,
      destacado: `${barrios[0].etiqueta} es, con diferencia, el barrio que más visitantes aporta (${barrios[0].n} personas). Los barrios de la Ciudad Baja concentran la mayoría, quizá por su mejor conexión en transporte público.`,
      dibujar: (el) => barras(el, barrios, { titulo: "Barrios", vertical: true, sinPct: true }),
    },
    {
      titulo: `Otros municipios de ${config.playa.isla}`, n: total(munis), nota: notaLugar,
      destacado: `${sinOtro(munis).slice(0, -1).join(", ")} y ${sinOtro(munis).at(-1)} son los municipios que más visitantes aportan.`,
      dibujar: (el) => barras(el, munis, { titulo: "Municipios", sinPct: true }),
    },
    {
      titulo: `Y más allá de ${config.playa.isla}`, n: total(fuera),
      destacado: `${fmtPct(total(fuera), total(proc))} viene de fuera de ${config.playa.isla}: de otras islas, del resto de España o de otros países.`,
      dibujar: (el) => barras(el, fuera, { titulo: `Procedencia fuera de ${config.playa.isla}`, sinPct: true }),
    },
  ]));

  // 2 · Por qué viene
  const conoc = cats("motivo.conocimiento", porRango), valora = cats("motivo.valora", porRango);
  bloques.push(bloque("motivos", "Motivación de la visita", "¿Por qué viene la gente?", "Lo conocen porque viven cerca o se lo recomendaron, y lo que más valoran es la tranquilidad.", [
    { titulo: `Cómo conocieron ${playa}`, n: n("motivo.conocimiento"), ancha: true, destacado: `«${mayor(conoc).etiqueta}» es la respuesta más común (${fmtPct(mayor(conoc).n, n("motivo.conocimiento"))}).`, dibujar: (el) => mosaico(el, conoc, { titulo: `Cómo conocieron ${playa}` }) },
    { titulo: "Qué es lo que más valoran", n: n("motivo.valora"), ancha: true, destacado: `La ${mayor(valora).etiqueta.toLowerCase()} lo es todo: ${fmtPct(mayor(valora).n, n("motivo.valora"))} la elige como lo más valioso.`, dibujar: (el) => mosaico(el, valora, { titulo: "Qué valoran" }) },
  ]));

  // 3 · Cómo usa el espacio
  const frec = cats("uso.frecuencia", azul), act = cats("uso.actividad", azul), comp = cats("uso.compania", porRango);
  const dia = cats("contexto.tipo_dia", (k) => TIPO_DIA[k]), franja = cats("contexto.franja", azul), zonas = cats("contexto.zona", azul);
  const colorEstancia: Color = (k) => ESTANCIA[ORDEN["uso.estancia"].indexOf(k)];
  const tiempo = cats("uso.estancia", colorEstancia);
  const procMedio = cruce("perfil.procedencia", "uso.medio", semaforoDe("uso.medio")), actTiempo = cruce("uso.actividad", "uso.estancia", colorEstancia);
  bloques.push(bloque("habitos", "Hábitos de uso", `¿Cómo usan ${playa}?`, "Llegan caminando, solos o en pareja, y sobre todo a pasear.", [
    { titulo: "Cómo llegan", n: n("uso.medio"), destacado: `${fmtPct(suma(medio, ["Caminando"]), total(medio))} llega caminando. Los colores van del medio más sostenible (verde) al que más contamina (rojo).`, dibujar: (el) => barras(el, medio, { titulo: "Medio de llegada" }) },
    { titulo: "Con qué frecuencia vienen", n: n("uso.frecuencia"), destacado: `${fmtPct(suma(frec, ["Diaria", "Semanal"]), total(frec))} viene cada día o cada semana.`, dibujar: (el) => barras(el, frec, { titulo: "Frecuencia" }) },
    { titulo: "Cómo llegan, según de dónde vienen", ...deCruce(procMedio, "perfil.procedencia"), ancha: true, destacado: "Quien vive cerca llega a pie; quien viene de otros municipios, en coche.", dibujar: (el) => apiladas(el, procMedio, { titulo: "Procedencia y medio de llegada", leyenda: medio }) },
    { titulo: `Qué hacen en ${playa}`, n: n("uso.actividad"), destacado: `${fmtPct(act[0].n, total(act))} viene, sobre todo, a ${act[0].etiqueta.toLowerCase()}.`, dibujar: (el) => barras(el, act, { titulo: "Actividad principal", vertical: true }) },
    { titulo: "Con quién vienen", n: n("uso.compania"), destacado: `${fmtPct(suma(comp, ["Solo", "2 personas"]), total(comp))} viene solo o en pareja.`, dibujar: (el) => barras(el, comp, { titulo: "Compañía" }) },
    { titulo: "En qué tipo de día vinieron", n: n("contexto.tipo_dia"), destacado: `${fmtPct(suma(dia, ["Día de alta afluencia"]), total(dia))} respondió en un día de alta afluencia (fin de semana o festivo).`, dibujar: (el) => anillo(el, dia, { titulo: "Tipo de día", centro: dia[0], centroTexto: "día de alta afluencia" }) },
    { titulo: "A qué hora vinieron", n: n("contexto.franja"), destacado: `La ${mayor(franja).etiqueta.toLowerCase()} es la franja más visitada: ${fmtPct(mayor(franja).n, total(franja))} de las respuestas.`, dibujar: (el) => barras(el, franja, { titulo: "Franja horaria" }) },
    { titulo: "Qué zonas usan más", n: n("contexto.zona"), destacado: `${zonas[0].etiqueta} y ${zonas[1].etiqueta.toLowerCase()} reúnen ${fmtPct(zonas[0].n + zonas[1].n, total(zonas))} de las respuestas.`, dibujar: (el) => barras(el, zonas, { titulo: "Unidad ambiental" }) },
    { titulo: "Cuánto tiempo se quedan", n: n("uso.estancia"), destacado: `Lo más habitual es quedarse ${mayor(tiempo).etiqueta.toLowerCase()}: ${fmtPct(mayor(tiempo).n, total(tiempo))}.`, dibujar: (el) => barras(el, tiempo, { titulo: "Tiempo de estancia" }) },
    {
      titulo: "Cuánto tiempo se quedan, según lo que hacen", ...deCruce(actTiempo, "uso.actividad"), ancha: true, destacado: "Quien pasea suele quedarse entre 1 y 2 horas; quien va a tomar el sol, en la mayoría de los casos más de 2.",
      dibujar: (el) => apiladas(el, actTiempo, { titulo: "Actividad y tiempo de estancia", leyenda: ORDEN["uso.estancia"].map((e, i) => ({ etiqueta: e, n: 0, color: ESTANCIA[i] })) }),
    },
  ]));

  // 4 · Cómo se siente
  const sat = cats("saturacion", semaforoDe("saturacion")), com = cats("comodidad", semaforoDe("comodidad"));
  const aband = cats("tolerancia.dejaria", (k) => NO_ES_BUENO[k], ["Sí", "No", "Depende"]), haria = cats("tolerancia.haria", semaforoDe("tolerancia.haria"));
  const colorSit: Color = (k) => SITUACION[ORDEN.situacion.indexOf(k)], colorCap: Color = (k) => CAPACIDAD[ORDEN["tolerancia.acoger"].indexOf(k)];
  const sit = cats("situacion", colorSit), cap = cats("tolerancia.acoger", colorCap);
  const procHaria = cruce("perfil.procedencia", "tolerancia.haria", semaforoDe("tolerancia.haria")), zonaSit = cruce("contexto.zona", "situacion", colorSit);
  const procCap = cruce("perfil.procedencia", "tolerancia.acoger", colorCap), frecCap = cruce("uso.frecuencia", "tolerancia.acoger", colorCap);
  const zonasConDatos = Object.values(ag.zonas).reduce((s, z) => s + (z.saturacion?.n ?? 0), 0);
  bloques.push(bloque("sensacion", "Percepción", "¿Cómo se siente la gente?", "Aunque a veces se supera la capacidad, la mayoría siente que hay espacio de sobra y está cómoda.", [
    {
      id: "percepcion-zonas", titulo: "Saturación y comodidad, zona por zona", n: zonasConDatos, ancha: true,
      destacado: "Cuánta gente sentían y cómo de cómodos estaban quienes respondieron en cada zona, y en qué franja del día.",
      dibujar: () => {}, especial: (rejilla) => percepcionPorZona(rejilla, ag, config),
    },
    { titulo: "Espacio disponible", n: n("espacio"), destacado: `${fmtPct(suma(sup, ["Muy amplio", "Amplio"]), total(sup))} siente que el espacio es amplio o muy amplio.`, dibujar: (el) => barras(el, sup, { titulo: "Espacio disponible" }) },
    { titulo: "Cuánta gente sentían a su alrededor", n: n("saturacion"), destacado: `Solo ${fmtPct(suma(sat, ["Alto", "Muy alto"]), total(sat))} percibía mucha o demasiada gente.`, dibujar: (el) => barras(el, sat, { titulo: "Saturación percibida" }) },
    { titulo: "Cómo de cómodos estaban", n: n("comodidad"), destacado: `${fmtPct(suma(com, ["Muy cómodo", "Cómodo"]), total(com))} estaba cómodo o muy cómodo.`, dibujar: (el) => barras(el, com, { titulo: "Comodidad" }) },
    { titulo: "¿Dejaría de venir si hubiera más gente?", n: n("tolerancia.dejaria"), destacado: `${fmtPct(suma(aband, ["No"]), total(aband))} seguiría viniendo aunque aumentara la afluencia.`, dibujar: (el) => anillo(el, aband, { titulo: "Abandonaría si hubiera más gente", centro: aband.find((c) => c.etiqueta === "No") ?? aband[0], centroTexto: "no dejaría de venir" }) },
    { titulo: "Qué haría si hubiera más gente", n: n("tolerancia.haria"), destacado: `${fmtPct(haria[0].n, total(haria))} se quedaría igualmente; solo ${fmtPct(suma(haria, ["No volver más"]), total(haria))} no volvería.`, dibujar: (el) => barras(el, haria, { titulo: "Qué haría" }) },
    { titulo: "Qué haría, según de dónde viene", ...deCruce(procHaria, "perfil.procedencia"), ancha: true, destacado: "Quien vive en la ciudad es quien más tiende a quedarse igualmente; quien viene de otros municipios de la isla, bastante menos.", dibujar: (el) => apiladas(el, procHaria, { titulo: "Procedencia y decisión", leyenda: haria }) },
    { titulo: "¿Cómo veían la playa? Frente a la gente que desearían", n: n("situacion"), destacado: `${fmtPct(suma(sit, ["Nivel ideal"]), total(sit))} la veía en un nivel ideal; solo ${fmtPct(suma(sit, ["Algo más gente", "Mucha más gente"]), total(sit))}, con más gente de la que desearía.`, dibujar: (el) => barras(el, sit, { titulo: "Situación de la playa" }) },
    { titulo: "Cómo veían la playa, según la zona", ...deCruce(zonaSit, "contexto.zona"), ancha: true, destacado: "En todas las zonas predomina el nivel ideal; quien ve más gente de la deseada es minoría en cada una de ellas.", dibujar: (el) => apiladas(el, zonaSit, { titulo: "Unidad ambiental y situación de la playa", leyenda: sit }) },
    { titulo: `¿Cabe más gente en ${playa}?`, n: n("tolerancia.acoger"), destacado: `${fmtPct(suma(cap, ["Sí, muchas más", "Sí, algunas más"]), total(cap))} cree que podría acoger a más personas; ${fmtPct(suma(cap, ["No, ya está saturada"]), total(cap))} lo ve ya saturado.`, dibujar: (el) => barras(el, cap, { titulo: "Capacidad de acoger más gente" }) },
    { titulo: "¿Cabe más gente?, según de dónde vienen", ...deCruce(procCap, "perfil.procedencia"), ancha: true, destacado: "Quien viene de fuera de la isla cree que cabe más gente; quienes vienen de otros municipios de Gran Canaria son quienes más lo ven en su límite o saturado.", dibujar: (el) => apiladas(el, procCap, { titulo: "Procedencia y capacidad de acoger más gente", leyenda: cap }) },
    { titulo: "¿Cabe más gente?, según la frecuencia de visita", ...deCruce(frecCap, "uso.frecuencia"), ancha: true, destacado: "Quien viene a diario o cada semana cree que cabe más gente; quien viene pocas veces al año lo ve más a menudo en su límite.", dibujar: (el) => apiladas(el, frecCap, { titulo: "Frecuencia de visita y capacidad de acoger más gente", leyenda: cap }) },
  ]));

  // 5 · Qué hay que mejorar
  const bano = cats("condicionante.cierre_bano", (k) => NO_ES_BUENO[k], ["Sí", "No"]), coche = cats("condicionante.cierre_trafico", (k) => NO_ES_BUENO[k], ["Sí", "No"]);
  const nombreServ: Record<string, string> = { socorrismo: "Socorrismo", seguridad: "Seguridad", senalizacion: "Señalización", accesibilidad: "Accesibilidad", limpieza: "Limpieza", iluminacion: "Iluminación" };
  const mejorable = (g: Grupo) => suma(g.cats, ["Mejorable", "Muy mejorable"]) / total(g.cats);
  const valoracion = Object.keys(nombreServ)
    .map((sv) => ({ grupo: nombreServ[sv], cats: cats(`servicio.${sv}`, semaforoDe("servicio"), ORDEN.servicio) }))
    .filter((g) => g.cats.length)
    .sort((a, b) => mejorable(b) - mejorable(a));
  const procServ = cruce("perfil.procedencia", "servicios.suficientes", (k) => SI_NO[k]), frecBano = cruce("uso.frecuencia", "condicionante.cierre_bano", (k) => NO_ES_BUENO[k]);
  bloques.push(bloque("gestion", "Gestión del espacio", "¿Qué habría que mejorar?", "Los servicios son la gran asignatura pendiente, sobre todo el socorrismo y los aseos.", [
    { titulo: "¿Son suficientes los servicios?", n: n("servicios.suficientes"), destacado: `${fmtPct(suma(serv, ["No"]), total(serv))} cree que no son suficientes.`, dibujar: (el) => anillo(el, serv, { titulo: "Servicios suficientes", centro: serv.find((c) => c.etiqueta === "No") ?? serv[0], centroTexto: "no son suficientes" }) },
    { titulo: "Cómo valoran cada servicio", n: n("servicio.socorrismo"), destacado: `El ${valoracion[0].grupo.toLowerCase()} es el peor valorado: ${fmtPct(suma(valoracion[0].cats, ["Mejorable", "Muy mejorable"]), total(valoracion[0].cats))} lo considera mejorable o muy mejorable.`, dibujar: (el) => apiladas(el, valoracion, { titulo: "Valoración de los servicios", horizontal: true, leyenda: ORDEN.servicio.map((e, i) => ({ etiqueta: e, n: 0, color: SEMAFORO[i] })) }) },
    { titulo: "¿Son suficientes, según de dónde vienen?", ...deCruce(procServ, "perfil.procedencia"), ancha: true, destacado: `Quienes viven en ${config.playa.municipio} son quienes más echan en falta servicios; los turistas, mucho menos.`, dibujar: (el) => apiladas(el, procServ, { titulo: "Procedencia y servicios", leyenda: serv }) },
    { titulo: "¿Le condiciona que no se recomiende el baño?", n: n("condicionante.cierre_bano"), destacado: `A ${fmtPct(suma(bano, ["No"]), total(bano))} no le condiciona: desde 2017 el baño no se recomienda y desde 2021 hay bandera roja permanente.`, dibujar: (el) => anillo(el, bano, { titulo: "Cierre al baño", centro: bano.find((c) => c.etiqueta === "No") ?? bano[0], centroTexto: "no le condiciona" }) },
    { titulo: "¿Le condiciona el cierre al tráfico?", n: n("condicionante.cierre_trafico"), destacado: `A ${fmtPct(suma(coche, ["No"]), total(coche))} no le condiciona que no se pueda entrar en coche.`, dibujar: (el) => anillo(el, coche, { titulo: "Cierre al tráfico", centro: coche.find((c) => c.etiqueta === "No") ?? coche[0], centroTexto: "no le condiciona" }) },
    { titulo: "El cierre al baño, según la frecuencia de visita", ...deCruce(frecBano, "uso.frecuencia"), ancha: true, destacado: "A quien viene a diario no le condiciona; a quien viene solo unas pocas veces al año, bastante más.", dibujar: (el) => apiladas(el, frecBano, { titulo: "Frecuencia y cierre al baño", leyenda: bano }) },
  ]));

  // 6 · Cruces de datos: combinaciones que ayudan a leer el resto.
  const sitDia = cruce("contexto.tipo_dia", "situacion", colorSit);
  const satHora = cruce("contexto.franja", "saturacion", semaforoDe("saturacion"));
  const comHora = cruce("contexto.franja", "comodidad", semaforoDe("comodidad"));
  const espZona = cruce("contexto.zona", "espacio", semaforoDe("espacio"));
  const abandEdad = cruce("perfil.edad", "tolerancia.dejaria", (k) => NO_ES_BUENO[k]);
  const servEdad = cruce("perfil.edad", "servicios.suficientes", (k) => SI_NO[k]);
  const medioFrec = cruce("uso.frecuencia", "uso.medio", semaforoDe("uso.medio"));
  const tiempoProc = cruce("perfil.procedencia", "uso.estancia", colorEstancia);
  const masGente = ["Algo más gente", "Mucha más gente"], saturado = ["Alto", "Muy alto"], comodo = ["Muy cómodo", "Cómodo"], amplio = ["Muy amplio", "Amplio"];
  const noComodo = ["Adecuado", "Incómodo", "Muy incómodo"], noAmplio = ["Adecuado", "Insuficiente", "Muy insuficiente"];
  const peorHora = dondeMas(comHora, noComodo).grupo, menosEspacio = dondeMas(espZona, noAmplio).grupo, masEspacio = dondeMas(espZona, amplio).grupo;
  const horaSat = dondeMas(satHora, saturado).grupo, edadSensible = dondeMas(abandEdad, ["Sí"]).grupo;
  bloques.push(bloque("cruces", "Cruces de datos", "¿Qué se ve al cruzar las respuestas?", `Combinaciones de preguntas que ayudan a entender cuándo, dónde y para quién cambia la experiencia en ${playa}.`, [
    { titulo: "Cómo veían la playa, según el tipo de día", ...deCruce(sitDia, "contexto.tipo_dia"), destacado: `En días de alta afluencia, ${enGrupo(sitDia, "Día de alta afluencia", masGente)} veía más gente de la deseada; en días de baja afluencia, ${enGrupo(sitDia, "Día de baja afluencia", masGente)}.`, dibujar: (el) => apiladas(el, sitDia, { titulo: "Tipo de día y situación de la playa", leyenda: sit }) },
    { titulo: "Saturación percibida, según la hora", ...deCruce(satHora, "contexto.franja"), destacado: `${enHora(horaSat)} es cuando más gente percibe mucha o demasiada gente: ${enGrupo(satHora, horaSat, saturado)}.`, dibujar: (el) => apiladas(el, satHora, { titulo: "Franja horaria y saturación percibida", leyenda: sat }) },
    { titulo: "Comodidad, según la hora", ...deCruce(comHora, "contexto.franja"), destacado: `${enHora(peorHora)} es cuando menos cómodo se está: ${enGrupo(comHora, peorHora, comodo)} estaba cómodo o muy cómodo.`, dibujar: (el) => apiladas(el, comHora, { titulo: "Franja horaria y comodidad", leyenda: com }) },
    { titulo: "Espacio disponible, según la zona", ...deCruce(espZona, "contexto.zona"), destacado: `Donde menos espacio se siente es en ${conArticulo(menosEspacio)}: ${enGrupo(espZona, menosEspacio, amplio)} lo ve amplio o muy amplio, frente al ${enGrupo(espZona, masEspacio, amplio)} en ${conArticulo(masEspacio)}.`, dibujar: (el) => apiladas(el, espZona, { titulo: "Unidad ambiental y espacio disponible", leyenda: sup }) },
    { titulo: "¿Dejaría de venir?, según la edad", ...deCruce(abandEdad, "perfil.edad"), destacado: `La edad más sensible a la afluencia es «${edadSensible.toLowerCase()}»: ${enGrupo(abandEdad, edadSensible, ["Sí"])} dejaría de venir si hubiera más gente (en total, ${fmtPct(suma(aband, ["Sí"]), total(aband))}).`, dibujar: (el) => apiladas(el, abandEdad, { titulo: "Edad y abandono si hubiera más gente", leyenda: aband }) },
    { titulo: "¿Son suficientes los servicios?, según la edad", ...deCruce(servEdad, "perfil.edad"), destacado: `Entre 31 y 45 años, ${enGrupo(servEdad, "Entre 31 y 45", ["No"])} cree que no son suficientes; entre los mayores de 65, ${enGrupo(servEdad, "Mayores de 65", ["No"])}.`, dibujar: (el) => apiladas(el, servEdad, { titulo: "Edad y servicios suficientes", leyenda: serv }) },
    { titulo: "Cómo llegan, según la frecuencia de visita", ...deCruce(medioFrec, "uso.frecuencia"), ancha: true, destacado: `Quien viene a diario llega a pie en ${enGrupo(medioFrec, "Diaria", ["Caminando"])} de los casos; quien viene una vez al año o menos, en ${enGrupo(medioFrec, "Una vez al año o menos", ["Caminando"])}.`, dibujar: (el) => apiladas(el, medioFrec, { titulo: "Frecuencia de visita y medio de llegada", leyenda: medio }) },
    { titulo: "Cuánto tiempo se quedan, según de dónde vienen", ...deCruce(tiempoProc, "perfil.procedencia"), ancha: true, destacado: `Entre quienes viven en la ciudad, ${enGrupo(tiempoProc, "Mismo municipio", ["Menos de 1 hora"])} se queda menos de una hora y ${enGrupo(tiempoProc, "Mismo municipio", ["Más de 4 horas"])}, más de cuatro; entre los turistas internacionales, ${enGrupo(tiempoProc, "Turismo internacional", ["Entre 1 y 2 horas"])} se queda entre 1 y 2 horas.`, dibujar: (el) => apiladas(el, tiempoProc, { titulo: "Procedencia y tiempo de estancia", leyenda: tiempo }) },
  ]));
  return { kpis, bloques };
}
