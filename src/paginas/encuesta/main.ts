// Formulario de encuesta de una playa (B-13). Pensado para la arena: móvil, una mano, sol de frente
// y mala cobertura. Una pregunta por pantalla, que avanza sola al tocar la respuesta; controles
// nativos (se completa con el teclado), español e inglés, y cola sin conexión. Todo lo que pinta sale de los datos que el generador dejó en la página
// (cuestionario, campaña, zonas y lugares) y se escribe con la API del DOM: ningún dato entra como HTML.
// Lo que se envía lo vuelve a comprobar la base (responder(), migración 0008).
import "./encuesta.css";
import { abierta, canalDe } from "../../nucleo/campana.ts";
import { enFrase } from "../../nucleo/config.ts";
import { rellenar, type Cuestionario, type Pregunta, type Texto } from "../../nucleo/cuestionario.ts";
import { diaLocal, envioDe, faltan, modoDe, pantallasDe, pasosDe, situacionDe, type DatosEncuesta, type Envio, type Valores } from "../../nucleo/encuesta.ts";
import { OTRO } from "../../nucleo/lugares.ts";
import { crearCola, type Estado } from "./cola.ts";
import { cabeceraSesion, haySesion } from "./sesion.ts";
import { TEXTOS, type Idioma } from "./textos.ts";

type Hijo = Node | string | null | undefined | false;
const validos = (hijos: Hijo[]) => hijos.filter((x): x is Node | string => x !== null && x !== undefined && x !== false);
const h = <K extends keyof HTMLElementTagNameMap>(etiqueta: K, atributos: Record<string, string | boolean | undefined> = {}, ...hijos: Hijo[]) => {
  const el = document.createElement(etiqueta);
  for (const [k, v] of Object.entries(atributos)) if (v !== undefined && v !== false) el.setAttribute(k, v === true ? "" : v);
  el.append(...validos(hijos));
  return el;
};
const uuid = () => crypto.randomUUID?.() ?? "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (Number(c) ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (Number(c) / 4)))).toString(16));

// Lo presencial sin código va con la sesión de la cuenta de quien encuesta (ADR-021).
const { encolar, pendientes, vaciar } = crearCola<Envio>("responder", "encuesta", (e) => (e.modo === "presencial" && !e.canal && datos.api ? cabeceraSesion(datos.api) : Promise.resolve({})));
const datos: DatosEncuesta = JSON.parse(document.querySelector("[data-datos]")!.textContent!);
const cuestionario = datos.cuestionario as Cuestionario;
const raiz = document.querySelector<HTMLElement>("[data-encuesta]")!;
const parametros = new URLSearchParams(location.search);
// El cartel (o el enlace) por el que llega: dice su zona y si la persona está en la playa.
// El canal: un cartel, el enlace web, el código secreto de quien encuesta (de reserva) o, en modo
// presencial y con la sesión del panel abierta en este dispositivo, la cuenta de quien encuesta.
const presencialPedido = parametros.get("modo") === "presencial";
const canal = canalDe(datos.campana, parametros.get("canal"), parametros.get("modo")) ?? (presencialPedido && haySesion(datos.api) ? { codigo: "", tipo: "presencial" as const } : undefined);
const faltaCuenta = presencialPedido && !canal;
const pantallas = pantallasDe(pasosDe(cuestionario, modoDe(canal), datos.playa.modulos, situacionDe(canal)));
const zonaInicial = canal?.unidad ?? datos.unidades.find((u) => u.codigo === parametros.get("unidad"))?.codigo;
const preguntaZona = cuestionario.preguntas.find((p) => p.tipo === "zona")?.id;
const FIN = pantallas.length;

// --- Estado, con borrador en el dispositivo (recargar la página no pierde lo respondido) -------
const BORRADOR = `encuesta:${datos.campana.id}`;
// Siempre empieza en español; quien quiera, la pasa al inglés con su botón.
let idioma: Idioma = "es";
let valores: Valores = zonaInicial && preguntaZona ? { [preguntaZona]: zonaInicial } : {};
let lugarOtro = "";
let pantalla = -1; // -1: bienvenida; 0…: preguntas; FIN: gracias
let empezada = 0;
let miel = "";
let ultimo: { envio?: string; estado: Estado | "enviando" } | undefined;
// El borrador dura una hora, y en la encuesta presencial no se guarda: el móvil de quien encuesta
// pasa de mano en mano y la siguiente persona no debe ver lo que respondió la anterior.
const CON_BORRADOR = modoDe(canal) !== "presencial", HORA = 3_600_000;
try {
  const b = CON_BORRADOR ? JSON.parse(localStorage.getItem(BORRADOR) ?? "null") : null;
  if (b && Date.now() - b.empezada < HORA) ({ idioma, valores, lugarOtro, empezada } = b), (pantalla = Math.min(b.pantalla, FIN - 1));
} catch {
  // sin almacenamiento (modo privado): no hay borrador
}
const guardar = () => {
  try {
    if (CON_BORRADOR && pantalla >= 0 && pantalla < FIN) localStorage.setItem(BORRADOR, JSON.stringify({ idioma, valores, lugarOtro, pantalla, empezada }));
    else localStorage.removeItem(BORRADOR);
  } catch {
    // sin almacenamiento
  }
};

const t = () => TEXTOS[idioma];
const tx = (x: Texto) => rellenar(x[idioma], datos.playa);
const idDe = (p: Pregunta) => `p-${p.id.replace(".", "-")}`;
const fecha = (dia: string) => new Date(`${dia}T12:00:00`).toLocaleDateString(idioma === "es" ? "es-ES" : "en-GB", { day: "numeric", month: "long", year: "numeric" });
// Los países se muestran en el idioma del formulario; se guarda siempre el nombre de la lista.
const nombreLugar = (n: string) => (idioma !== "es" && datos.iso[n] ? (new Intl.DisplayNames([idioma], { type: "region" }).of(datos.iso[n]) ?? n) : n);

// --- Pantallas ---------------------------------------------------------------------------------
function bienvenida() {
  const hoy = diaLocal(new Date()), c = datos.campana;
  const resultados = h("a", { href: "../datos/", class: "enc-enlace" }, t().resultados);
  const titulo = h("h1", { class: "enc-titulo", tabindex: "-1" }, t().titulo(idioma === "es" ? enFrase(datos.playa.nombre).el : datos.playa.nombre));
  if (!abierta(c, hoy)) return h("section", { class: "enc-bienvenida" }, titulo, h("p", { class: "enc-entradilla" }, hoy < c.inicio ? t().aunNo(fecha(c.inicio)) : t().cerrada), h("p", {}, resultados));
  if (faltaCuenta)
    return h("section", { class: "enc-bienvenida" }, titulo, h("p", { class: "enc-entradilla" }, t().faltaCuenta), h("p", {}, h("a", { href: "../../../gestion/", class: "enc-enlace" }, t().entrarPanel)));
  const zona = datos.unidades.find((u) => u.codigo === canal?.unidad);
  const empezar = h("button", { type: "button", class: "enc-boton enc-boton--primario" }, t().empezar);
  empezar.addEventListener("click", () => {
    empezada = Date.now();
    ir(0);
  });
  const legal = h("details", { class: "enc-legal" }, h("summary", {}, t().legal), h("dl", {}, ...t().clausula.flatMap(([k, v]) => [h("dt", {}, k), h("dd", {}, v)])), h("p", {}, t().clausulaNota));
  return h(
    "section",
    { class: "enc-bienvenida" },
    titulo,
    h("p", { class: "enc-entradilla" }, t().entradilla),
    zona && h("p", { class: "enc-zona-cartel" }, `${t().estasEn} `, h("strong", {}, zona.nombre)),
    h("ul", { class: "enc-promesas" }, ...t().promesas.map((x) => h("li", {}, x))),
    empezar,
    h("p", { class: "enc-nota" }, t().mayores),
    legal,
  );
}

// Preguntas cuyo contenido depende de la respuesta a otra (el lugar, de dónde vive): se repintan al cambiar esta.
const dependientes = new Map<string, () => void>();
const cambiar = (p: Pregunta, valor: string | undefined) => {
  valores[p.id] = valor || undefined;
  document.getElementById(idDe(p))?.classList.remove("enc-pregunta--falta");
  dependientes.get(p.id)?.();
  guardar();
};

function opcionesDe(p: Pregunta) {
  if (p.tipo === "zona") return datos.unidades.map((u) => ({ valor: u.codigo, texto: u.nombre, marca: u.codigo, color: u.color, icono: undefined }));
  return (p.opciones ?? []).map((o) => ({ valor: o.codigo, texto: tx(o.enFormulario ?? o), marca: undefined, color: undefined, icono: o.icono }));
}

// `alElegir`: en las pantallas de una sola pregunta, lo que pasa al tocar una respuesta (avanzar).
function pregunta(p: Pregunta, alElegir?: () => void): HTMLElement {
  const id = idDe(p);
  const enunciado = `${tx(p.enunciado!)}${p.obligatoria ? "" : ` ${t().opcional}`}`;
  const error = (texto = t().falta) => h("p", { class: "enc-error", id: `${id}-error` }, texto);
  if (p.tipo === "lugar") return lugar(p, id);
  if (p.tipo === "numero") {
    const campo = h("input", { type: "number", inputmode: "numeric", id: `${id}-campo`, name: p.id, min: String(p.min ?? 0), max: String(p.max ?? 100000), value: valores[p.id] ?? "", "aria-describedby": `${id}-error` });
    campo.addEventListener("input", () => cambiar(p, campo.value));
    return h("div", { class: "enc-pregunta", id }, h("label", { for: `${id}-campo` }, enunciado), campo, error(t().numero(p.min ?? 0, p.max ?? 100000)));
  }
  // Las valoraciones opcionales (cada servicio), en una lista desplegable: ocupan una línea.
  if (p.tipo === "escala" && !p.obligatoria) {
    const campo = h("select", { id: `${id}-campo`, name: p.id });
    campo.append(new Option(t().sinOpinion, ""), ...opcionesDe(p).map((o) => new Option(o.texto, o.valor)));
    campo.value = valores[p.id] ?? "";
    campo.addEventListener("change", () => cambiar(p, campo.value));
    return h("div", { class: "enc-pregunta enc-pregunta--linea", id }, h("label", { for: `${id}-campo` }, tx(p.enunciado!)), campo);
  }
  const opciones = opcionesDe(p);
  const lista = h("div", { class: `enc-opciones${opciones.length > 6 ? " enc-opciones--dos" : ""}` });
  for (const o of opciones) {
    const radio = h("input", { type: "radio", name: p.id, value: o.valor, checked: valores[p.id] === o.valor });
    radio.addEventListener("change", () => {
      cambiar(p, o.valor);
      alElegir?.();
    });
    lista.append(h("label", { class: "enc-opcion" }, radio, o.marca && h("span", { class: "enc-marca-zona", style: `border-color: ${o.color}` }, o.marca), o.icono && h("span", { class: "enc-icono", "aria-hidden": "true" }, o.icono), h("span", {}, o.texto)));
  }
  const caja = h("fieldset", { class: "enc-pregunta", id }, h("legend", {}, enunciado));
  if (p.tipo === "zona") caja.append(...plano(p, lista, alElegir));
  caja.append(lista, error());
  return caja;
}

// El plano de las zonas: tocar una la elige en la lista (que es el control de verdad).
function plano(p: Pregunta, lista: HTMLElement, alElegir?: () => void): (Node | string)[] {
  const svg = document.querySelector<HTMLTemplateElement>("[data-plano]")?.content.querySelector("svg")?.cloneNode(true) as SVGElement | undefined;
  if (!svg || datos.unidades.length < 2) return [];
  const marcar = () => svg.querySelectorAll("path").forEach((z) => z.classList.toggle("enc-plano__elegida", z.dataset.zona === valores[p.id]));
  svg.addEventListener("click", (e) => {
    const zona = (e.target as Element).closest<SVGElement>("[data-zona]")?.dataset.zona;
    const radio = [...lista.querySelectorAll<HTMLInputElement>("input")].find((r) => r.value === zona);
    if (!radio) return;
    radio.checked = true;
    cambiar(p, radio.value);
    marcar();
    alElegir?.();
  });
  lista.addEventListener("change", marcar);
  marcar();
  return [h("p", { class: "enc-ayuda" }, canal?.unidad ? t().zonaCartel : t().plano), svg];
}

// Lugar de procedencia: una lista cerrada según dónde vive (barrios, municipios, islas…) más «Otro»,
// que se puede escribir (va a moderación; nunca se publica).
function lugar(p: Pregunta, id: string): HTMLElement {
  const caja = h("div", { class: "enc-pregunta", id });
  const escrito = (etiqueta: string) => {
    const campo = h("input", { type: "text", id: `${id}-otro`, maxlength: "60", autocomplete: "off", value: lugarOtro });
    campo.addEventListener("input", () => {
      lugarOtro = campo.value;
      guardar();
    });
    return [h("label", { for: `${id}-otro` }, etiqueta), campo];
  };
  const pintarCaja = () => {
    const de = p.segun ? valores[p.segun] : "";
    caja.hidden = !!p.segun && !de;
    caja.replaceChildren();
    if (caja.hidden) return;
    const nombres = datos.lugares[de ?? ""] ?? [];
    const enunciado = tx(p.enunciadoSegun?.[de ?? ""] ?? p.enunciado!);
    if (!nombres.length) {
      // Sin lista para ese caso: solo se puede escribir.
      valores[p.id] = OTRO;
      return void caja.append(...escrito(`${enunciado} ${t().opcional}`));
    }
    const campo = h("select", { id: `${id}-campo`, name: p.id });
    const ordenados = nombres.map((n) => ({ n, texto: nombreLugar(n) })).sort((a, b) => a.texto.localeCompare(b.texto, idioma));
    campo.append(new Option(t().elige, ""), ...ordenados.map((x) => new Option(x.texto, x.n)), new Option(t().otro, OTRO));
    campo.value = valores[p.id] ?? "";
    const otro = h("div", { class: "enc-otro", hidden: campo.value !== OTRO }, ...escrito(t().otroCual));
    campo.addEventListener("change", () => {
      otro.hidden = campo.value !== OTRO;
      cambiar(p, campo.value);
    });
    caja.append(h("label", { for: `${id}-campo` }, enunciado), campo, otro, h("p", { class: "enc-error", id: `${id}-error` }, t().falta));
  };
  if (p.segun)
    dependientes.set(p.segun, () => {
      valores[p.id] = undefined;
      lugarOtro = "";
      pintarCaja();
    });
  pintarCaja();
  return caja;
}

function preguntas(i: number) {
  const { paso: def, primera, preguntas: lista } = pantallas[i];
  dependientes.clear();
  const aviso = h("p", { class: "enc-aviso", role: "alert", hidden: true });
  const atras = h("button", { type: "button", class: "enc-boton" }, t().atras);
  atras.addEventListener("click", () => ir(i - 1));
  // Campo trampa para programas que rellenan todo: las personas no lo ven ni llegan a él con el teclado.
  const trampa = h("input", { type: "text", name: "web", tabindex: "-1", autocomplete: "off", value: miel });
  trampa.addEventListener("input", () => (miel = trampa.value));
  const form = h("form", { class: "enc-paso", novalidate: true });
  // Con una sola pregunta, tocar la respuesta pasa a la siguiente (un instante después, para que se
  // vea lo elegido). Con el teclado no: las flechas cambian la respuesta sin querer avanzar todavía.
  let conPuntero = false;
  form.addEventListener("pointerdown", () => (conPuntero = true));
  form.addEventListener("keydown", () => (conPuntero = false));
  const alElegir = lista.length === 1 && i < FIN - 1 ? () => conPuntero && setTimeout(() => pantalla === i && form.requestSubmit(), 220) : undefined;
  form.append(...validos([
    h("div", { class: "enc-progreso" }, h("p", { id: "enc-progreso" }, t().paso(i + 1, FIN)), h("progress", { max: String(FIN), value: String(i + 1), "aria-labelledby": "enc-progreso" })),
    h("h1", { class: "enc-seccion", tabindex: "-1" }, tx(def.titulo)), // cada pantalla tiene su encabezado principal: la sección
    primera && def.intro && h("p", { class: "enc-intro" }, tx(def.intro)),
    lista.every((p) => !p.obligatoria) && h("p", { class: "enc-intro" }, t().opcionales),
    ...lista.map((p) => pregunta(p, alElegir)),
    i === FIN - 1 && h("div", { class: "enc-miel", "aria-hidden": "true" }, h("label", {}, t().miel, trampa)),
    aviso,
    h("div", { class: "enc-botones" }, i > 0 && atras, h("button", { type: "submit", class: "enc-boton enc-boton--primario" }, i === FIN - 1 ? t().enviar : t().siguiente)),
  ]));
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    // Un lugar que todavía no se pregunta (falta decir dónde vive) no cuenta como olvido.
    const sin = faltan(lista, valores).filter((p) => !(p.tipo === "lugar" && p.segun && !valores[p.segun]));
    if (!sin.length) return i === FIN - 1 ? void enviar() : ir(i + 1);
    // «Falta esta respuesta» va unido a la pregunta solo cuando falta: si no, el lector de pantalla
    // lo diría antes de contestar (lee el texto unido aunque esté oculto).
    for (const p of lista) {
      const caja = document.getElementById(idDe(p)), falta = sin.includes(p);
      caja?.classList.toggle("enc-pregunta--falta", falta);
      const campo = caja?.matches("fieldset") ? caja : caja?.querySelector("select");
      if (campo) falta ? campo.setAttribute("aria-describedby", `${caja!.id}-error`) : campo.removeAttribute("aria-describedby");
    }
    aviso.textContent = t().faltan(sin.length);
    aviso.hidden = false;
    document.getElementById(idDe(sin[0]))?.querySelector<HTMLElement>("input, select")?.focus();
  });
  return form;
}

function gracias() {
  const mensajes = { enviando: t().enviando, enviada: t().enviada, pendiente: t().guardada, rechazada: modoDe(canal) === "presencial" ? t().rechazadaEncuestador : t().rechazada };
  const otra = h("button", { type: "button", class: "enc-boton enc-boton--primario" }, t().otra);
  otra.addEventListener("click", () => {
    valores = zonaInicial && preguntaZona ? { [preguntaZona]: zonaInicial } : {};
    lugarOtro = "";
    empezada = Date.now();
    ir(0);
  });
  return h(
    "section",
    { class: "enc-bienvenida enc-gracias" },
    h("h1", { class: "enc-titulo", tabindex: "-1" }, t().gracias),
    h("p", { class: "enc-entradilla", "data-resultado": ultimo?.estado ?? "enviada" }, mensajes[ultimo?.estado ?? "enviada"]),
    h("p", {}, t().graciasMas),
    modoDe(canal) === "presencial" ? otra : h("p", {}, h("a", { href: "../datos/", class: "enc-enlace" }, t().resultados)),
  );
}

// --- Pintar, moverse y enviar ------------------------------------------------------------------
function pintar(foco: boolean) {
  document.documentElement.lang = idioma;
  const boton = document.querySelector<HTMLButtonElement>("[data-idioma]")!;
  boton.hidden = !datos.playa.idiomas.includes("en");
  boton.textContent = t().otroIdioma;
  boton.lang = idioma === "es" ? "en" : "es";
  document.querySelector("[data-borrador]")!.textContent = datos.api ? t().borrador : `${t().borrador} ${t().sinEnvio}`;
  raiz.replaceChildren(pantalla < 0 ? bienvenida() : pantalla >= FIN ? gracias() : preguntas(pantalla));
  if (!foco) return;
  scrollTo(0, 0);
  raiz.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true });
}
function ir(a: number) {
  pantalla = a;
  guardar();
  pintar(true);
}

async function enviar() {
  const e = envioDe({ campana: datos.campana, cuestionario, canal, modulos: datos.playa.modulos, valores, lugarOtro, cuando: new Date(), envio: uuid() });
  // Un programa que rellena el campo trampa o termina en segundos: se le dan las gracias y no se envía nada.
  const robot = !!miel || Date.now() - empezada < 10_000;
  ultimo = { envio: e.envio, estado: robot ? "enviada" : "enviando" };
  ir(FIN);
  if (robot) return;
  await encolar(e);
  await reintentar();
}

// Estado de la cola, a la vista: cuántas respuestas siguen guardadas sin enviar.
const estado = document.querySelector<HTMLElement>("[data-estado]")!;
async function reintentar() {
  const estados = await vaciar(datos.api);
  const mio = ultimo?.envio ? estados.get(ultimo.envio) : undefined;
  if (mio && ultimo && mio !== ultimo.estado) {
    ultimo.estado = mio;
    if (pantalla >= FIN) pintar(false);
  }
  const n = (await pendientes()).length;
  estado.replaceChildren();
  if (!n) return;
  const ahora = h("button", { type: "button", class: "enc-boton enc-boton--pequeno" }, t().enviarAhora);
  ahora.addEventListener("click", () => void reintentar());
  estado.append(t().pendientes(n), " ", ahora);
}

document.querySelector("[data-idioma]")!.addEventListener("click", () => {
  idioma = idioma === "es" ? "en" : "es";
  guardar();
  pintar(false);
  void reintentar();
});
addEventListener("online", () => void reintentar());
document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && void reintentar());
setInterval(() => void reintentar(), 30_000);
pintar(false);
void reintentar();
