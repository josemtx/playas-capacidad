// Reporte ciudadano de conflictos (B-17, ADR-020): qué pasa, dónde y, si se quiere, un texto breve y
// una foto. La foto se limpia en el móvil (se vuelve a dibujar en un lienzo: sin EXIF ni GPS), se
// guarda en privado y nunca se publica. Lo sensible no lleva foto ni punto exacto. El reporte no se
// publica hasta que lo modera el personal técnico. Funciona sin conexión (la misma cola que la
// encuesta). Ningún dato entra como HTML: todo se escribe con la API del DOM.
import "../encuesta/encuesta.css";
import { diaLocal } from "../../nucleo/encuesta.ts";
import { conExif, lonLatDe, MAX_TEXTO, type DatosReporte, type EnvioReporte } from "../../nucleo/reporte.ts";
import { crearCola, type Estado } from "../encuesta/cola.ts";
import { TEXTOS } from "../encuesta/textos.ts";

type Hijo = Node | string | null | undefined | false;
const validos = (hijos: Hijo[]) => hijos.filter((x): x is Node | string => x !== null && x !== undefined && x !== false);
const h = <K extends keyof HTMLElementTagNameMap>(etiqueta: K, atributos: Record<string, string | boolean | undefined> = {}, ...hijos: Hijo[]) => {
  const el = document.createElement(etiqueta);
  for (const [k, v] of Object.entries(atributos)) if (v !== undefined && v !== false) el.setAttribute(k, v === true ? "" : v);
  el.append(...validos(hijos));
  return el;
};
const SVG = "http://www.w3.org/2000/svg";
const uuid = () => crypto.randomUUID?.() ?? "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (Number(c) ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (Number(c) / 4)))).toString(16));

const datos: DatosReporte = JSON.parse(document.querySelector("[data-datos]")!.textContent!);
const { encolar, pendientes, vaciar } = crearCola<EnvioReporte>("reportar", "reportes");
const raiz = document.querySelector<HTMLElement>("[data-reporte]")!;
const estado = document.querySelector<HTMLElement>("[data-estado]")!;
const t = TEXTOS.es;
document.querySelector("[data-borrador]")!.textContent = datos.api ? t.borrador : `${t.borrador} ${t.sinEnvio}`;

// La foto, limpia: se vuelve a dibujar en un lienzo (sin EXIF ni GPS), de 1600 px como mucho y en
// JPEG de 380 KB o menos (la base admite 400 KB).
async function limpiar(archivo: File): Promise<string> {
  const imagen = await createImageBitmap(archivo, { imageOrientation: "from-image" });
  const escala = Math.min(1, 1600 / Math.max(imagen.width, imagen.height));
  const lienzo = document.createElement("canvas");
  [lienzo.width, lienzo.height] = [Math.round(imagen.width * escala), Math.round(imagen.height * escala)];
  lienzo.getContext("2d")!.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
  imagen.close();
  for (const calidad of [0.82, 0.7, 0.6, 0.5, 0.4]) {
    const blob = await new Promise<Blob | null>((bien) => lienzo.toBlob(bien, "image/jpeg", calidad));
    const bytes = new Uint8Array(await blob!.arrayBuffer());
    if (bytes.length <= 380_000 && !conExif(bytes)) return btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(""));
  }
  throw new Error("La foto es demasiado grande");
}

let empezada = Date.now();
let ultimo: { envio: string; estado: Estado | "enviando" } | undefined;

function formulario() {
  const categoria = () => datos.categorias.find((c) => c.codigo === raiz.querySelector<HTMLInputElement>('input[name="categoria"]:checked')?.value);
  const zona = () => raiz.querySelector<HTMLInputElement>('input[name="zona"]:checked')?.value;
  let punto: [number, number] | null = null, foto: string | null = null;

  // 1 · Qué pasa
  const categorias = h("div", { class: "enc-opciones" });
  for (const c of datos.categorias) {
    const radio = h("input", { type: "radio", name: "categoria", value: c.codigo });
    radio.addEventListener("change", () => ajustarSensible());
    categorias.append(h("label", { class: "enc-opcion" }, radio, h("span", {}, c.nombre)));
  }
  const avisoSensible = h("p", { class: "enc-ayuda", hidden: true }, "En este tipo de problema no se pide foto ni sitio exacto: basta la zona. Nunca se publica con su ubicación.");

  // 2 · Dónde: lista de zonas y, en el plano, el sitio exacto (opcional).
  const zonas = h("div", { class: "enc-opciones" });
  for (const u of datos.unidades) {
    const radio = h("input", { type: "radio", name: "zona", value: u.codigo });
    zonas.append(h("label", { class: "enc-opcion" }, radio, h("span", { class: "enc-marca-zona", style: `border-color: ${u.color}` }, u.codigo), h("span", {}, u.nombre)));
  }
  const plano = document.querySelector<HTMLTemplateElement>("[data-plano]")?.content.querySelector("svg")?.cloneNode(true) as SVGSVGElement | undefined;
  const marca = document.createElementNS(SVG, "circle");
  marca.setAttribute("r", "6");
  marca.setAttribute("class", "rep-marca");
  const quitarPunto = h("button", { type: "button", class: "enc-boton enc-boton--pequeno", hidden: true }, "Quitar el sitio exacto");
  const ayudaPlano = h("p", { class: "enc-ayuda" }, "Si quieres, toca en el plano el sitio exacto del problema (no tu ubicación). También elige su zona en la lista.");
  quitarPunto.addEventListener("click", () => {
    punto = null;
    marca.remove();
    quitarPunto.hidden = true;
  });
  plano?.addEventListener("click", (e) => {
    if (categoria()?.sensible) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(plano.getScreenCTM()!.inverse());
    punto = lonLatDe(plano.dataset.proyeccion!, p.x, p.y);
    marca.setAttribute("cx", String(p.x));
    marca.setAttribute("cy", String(p.y));
    plano.append(marca);
    quitarPunto.hidden = false;
    // Y la zona, si se ha tocado una.
    const codigo = (e.target as Element).closest<SVGElement>("[data-zona]")?.dataset.zona;
    const radio = zonas.querySelector<HTMLInputElement>(`input[value="${CSS.escape(codigo ?? "")}"]`);
    if (radio) radio.checked = true;
  });

  // 3 · Texto y foto (opcionales)
  const texto = h("textarea", { id: "rep-texto", rows: "4", maxlength: String(MAX_TEXTO), "aria-describedby": "rep-cuenta" });
  const cuenta = h("p", { id: "rep-cuenta", class: "enc-ayuda" }, `0 de ${MAX_TEXTO} caracteres`);
  texto.addEventListener("input", () => (cuenta.textContent = `${texto.value.length} de ${MAX_TEXTO} caracteres`));
  // El selector del navegador («Seleccionar archivo», en su idioma) queda oculto; se pulsa nuestro botón.
  const archivo = h("input", { type: "file", id: "rep-foto", class: "rep-archivo", accept: "image/*", "aria-describedby": "rep-foto-ayuda" });
  const botonFoto = h("label", { for: "rep-foto", class: "enc-boton enc-boton--pequeno rep-boton-foto" }, "Añadir una foto");
  const vista = h("img", { class: "rep-vista", alt: "Vista previa de la foto", hidden: true });
  const cajaFoto = h(
    "div",
    { class: "enc-pregunta" },
    h("label", { for: "rep-foto" }, "Foto (opcional)"),
    archivo,
    botonFoto,
    h("p", { id: "rep-foto-ayuda", class: "enc-ayuda" }, "La foto solo la ve el personal técnico y nunca se publica. Antes de enviarla le quitamos la ubicación y los datos de la cámara. Evita que salgan caras o matrículas."),
    vista,
  );
  archivo.addEventListener("change", async () => {
    foto = null;
    vista.hidden = true;
    botonFoto.textContent = "Añadir una foto";
    const f = archivo.files?.[0];
    if (!f) return;
    try {
      foto = await limpiar(f);
      vista.src = `data:image/jpeg;base64,${foto}`;
      vista.hidden = false;
      botonFoto.textContent = "Cambiar la foto";
    } catch {
      archivo.value = "";
      estado.textContent = "No hemos podido leer esa foto. Prueba con otra.";
    }
  });

  function ajustarSensible() {
    const sensible = !!categoria()?.sensible;
    avisoSensible.hidden = !sensible;
    cajaFoto.hidden = sensible;
    if (sensible) {
      foto = null;
      archivo.value = "";
      vista.hidden = true;
      quitarPunto.click();
    }
    ayudaPlano.hidden = sensible;
  }

  const aviso = h("p", { class: "enc-aviso", role: "alert", hidden: true });
  const trampa = h("input", { type: "text", name: "web", tabindex: "-1", autocomplete: "off" });
  const form = h(
    "form",
    { class: "enc-paso", novalidate: true },
    ...validos([
      h("h1", { class: "enc-titulo", tabindex: "-1" }, "Avisar de un problema"),
      h("p", { class: "enc-entradilla" }, `Cuéntanos qué pasa en ${datos.playa.nombre}. Lo revisa una persona antes de publicar nada, y solo se publica el problema, nunca quién avisó.`),
      datos.avisos &&
        h("p", { class: "enc-zona-cartel" }, "¿Es urgente o es una avería de un servicio municipal? Avísalo también en ", h("a", { href: datos.avisos.url, rel: "noopener", class: "enc-enlace" }, datos.avisos.nombre), "."),
      h("fieldset", { class: "enc-pregunta", id: "rep-categoria" }, h("legend", {}, "¿Qué pasa?"), categorias, avisoSensible, h("p", { class: "enc-error", id: "rep-categoria-error" }, t.falta)),
      h("fieldset", { class: "enc-pregunta", id: "rep-zona" }, h("legend", {}, "¿Dónde?"), ayudaPlano, plano, quitarPunto, zonas, h("p", { class: "enc-error", id: "rep-zona-error" }, t.falta)),
      h("div", { class: "enc-pregunta" }, h("label", { for: "rep-texto" }, "Cuéntanos más (opcional)"), texto, cuenta, h("p", { class: "enc-ayuda" }, "No pongas nombres, matrículas ni nada que identifique a nadie.")),
      cajaFoto,
      h("div", { class: "enc-miel", "aria-hidden": "true" }, h("label", {}, t.miel, trampa)),
      aviso,
      h("div", { class: "enc-botones" }, h("button", { type: "submit", class: "enc-boton enc-boton--primario" }, "Enviar el aviso")),
      h("details", { class: "enc-legal" }, h("summary", {}, t.legal), h("dl", {}, ...t.clausula.flatMap(([k, v]) => [h("dt", {}, k), h("dd", {}, v)])), h("p", {}, t.clausulaNota)),
    ]),
  );
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const c = categoria(), z = zona();
    const faltan = [!c && "rep-categoria", !z && "rep-zona"].filter((x): x is string => !!x);
    // El aviso de lo que falta, unido a la pregunta solo cuando falta (como en la encuesta).
    for (const id of ["rep-categoria", "rep-zona"]) {
      const caja = document.getElementById(id)!, falta = faltan.includes(id);
      caja.classList.toggle("enc-pregunta--falta", falta);
      falta ? caja.setAttribute("aria-describedby", `${id}-error`) : caja.removeAttribute("aria-describedby");
    }
    if (faltan.length) {
      aviso.textContent = t.faltan(faltan.length);
      aviso.hidden = false;
      return void document.getElementById(faltan[0])!.querySelector("input")?.focus();
    }
    const envio: EnvioReporte = {
      playa: datos.playa.id, categoria: c!.codigo, unidad: z!, dia: diaLocal(new Date()), envio: uuid(),
      texto: texto.value.trim() || null, lon: c!.sensible ? null : (punto?.[0] ?? null), lat: c!.sensible ? null : (punto?.[1] ?? null), canal: null, foto: c!.sensible ? null : foto,
    };
    // Un programa que rellena el campo trampa o envía en segundos: gracias, y no se envía nada.
    const robot = !!trampa.value || Date.now() - empezada < 5_000;
    ultimo = { envio: envio.envio, estado: robot ? "enviada" : "enviando" };
    gracias();
    if (robot) return;
    await encolar(envio);
    await reintentar();
  });
  return form;
}

function gracias() {
  const mensajes = { enviando: t.enviando, enviada: "Hemos recibido tu aviso. Lo revisará una persona del equipo.", pendiente: t.guardada, rechazada: "No hemos podido registrar el aviso: ahora mismo no se admiten avisos de esta playa." };
  const otro = h("button", { type: "button", class: "enc-boton enc-boton--primario" }, "Avisar de otro problema");
  otro.addEventListener("click", () => pintar());
  const titulo = h("h1", { class: "enc-titulo", tabindex: "-1" }, "¡Gracias!");
  raiz.replaceChildren(h("section", { class: "enc-bienvenida" }, titulo, h("p", { class: "enc-entradilla", "data-resultado": ultimo?.estado ?? "enviada" }, mensajes[ultimo?.estado ?? "enviada"]), otro));
  scrollTo(0, 0);
  titulo.focus();
}

function pintar() {
  empezada = Date.now();
  ultimo = undefined;
  if (!datos.abierto) return void raiz.replaceChildren(h("h1", { class: "enc-titulo" }, "Avisar de un problema"), h("p", { class: "enc-entradilla" }, "Ahora mismo no se admiten avisos de esta playa por esta vía."));
  raiz.replaceChildren(formulario());
}

async function reintentar() {
  const estados = await vaciar(datos.api);
  const mio = ultimo ? estados.get(ultimo.envio) : undefined;
  if (mio && ultimo && mio !== ultimo.estado) {
    ultimo.estado = mio;
    raiz.querySelector("[data-resultado]") && gracias();
  }
  const n = (await pendientes()).length;
  estado.replaceChildren();
  if (!n) return;
  const ahora = h("button", { type: "button", class: "enc-boton enc-boton--pequeno" }, t.enviarAhora);
  ahora.addEventListener("click", () => void reintentar());
  estado.append(n === 1 ? "Hay 1 aviso guardado en este dispositivo, pendiente de enviar." : `Hay ${n} avisos guardados en este dispositivo, pendientes de enviar.`, " ", ahora);
}

addEventListener("online", () => void reintentar());
document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && void reintentar());
setInterval(() => void reintentar(), 30_000);
pintar();
void reintentar();
