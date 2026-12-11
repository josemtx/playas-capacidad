// Panel de gestión (B-21, fase 1; ADR-019): el personal técnico entra con su cuenta y modera los
// reportes de las playas de su municipio, lleva el estado de sus conflictos y revisa los lugares que
// la gente escribió a mano. Todo lo que cambia algo lo hacen funciones de la base, que comprueban
// permisos, el ciclo de cada conflicto y que cada reporte se modera de uno en uno; aquí solo se
// pregunta y se enseña. Ningún dato entra como HTML: todo se escribe con textContent.
import "./gestion.css";
// Sin tipos generados de la base: las funciones y vistas que usa el panel se describen aquí abajo.
import { createClient, type Session, type SupabaseClient } from "@supabase/supabase-js";
import { ESTADOS, mensajeDe, porque, SIGUIENTES } from "../../nucleo/gestion.ts";
import { xyDe } from "../../nucleo/reporte.ts";

type Hijo = Node | string | null | undefined | false;
const h = <K extends keyof HTMLElementTagNameMap>(etiqueta: K, atributos: Record<string, string | boolean | undefined> = {}, ...hijos: Hijo[]) => {
  const el = document.createElement(etiqueta);
  for (const [k, v] of Object.entries(atributos)) if (v !== undefined && v !== false) el.setAttribute(k, v === true ? "" : v);
  el.append(...hijos.filter((x): x is Node | string => x !== null && x !== undefined && x !== false));
  return el;
};

type Reporte = { id: number; playa_id: string; categoria: string; categoria_nombre: string; sensible: boolean; unidad_codigo: string | null; unidad_nombre: string | null; texto: string | null; dia: string; punto: { coordinates: [number, number] } | null; tiene_foto: boolean };
type Conflicto = { id: number; playa_id: string; categoria: string; categoria_nombre: string; sensible: boolean; titulo: string; descripcion?: string | null; unidad_codigo?: string | null; unidad_nombre: string | null; estado: string; responsable: string | null; reportes: number };
type Lugar = { id: number; playa_id: string; texto: string };
type Parecido = { id: number; titulo: string; estado: string; unidad_codigo: string | null; distancia_m: number | null };

const api = JSON.parse(document.querySelector("[data-api]")!.textContent!) as { url: string; clave: string } | null;
const panel = document.querySelector<HTMLElement>("[data-panel]")!;
const estado = document.querySelector<HTMLElement>("[data-estado]")!;
const avisar = (texto: string) => (estado.textContent = texto);
let playas: Record<string, string> = {}; // id → nombre
const playa = (id: string) => playas[id] ?? id;
const fecha = (dia: string, corta = false) => new Date(`${dia}T12:00:00`).toLocaleDateString("es-ES", { day: "numeric", month: corta ? "short" : "long", year: corta ? undefined : "numeric" });
const enFila = (...partes: (string | null | undefined)[]) => partes.filter(Boolean).join(" · ");

// Quien lo ve es el equipo técnico, no quien programa la web: el detalle, solo en la consola.
if (!api) {
  panel.append(h("p", {}, "El panel no está disponible ahora mismo."));
  console.error("Panel sin configurar: falta la dirección de la base (SUPABASE_URL y SUPABASE_CLAVE_PUBLICA al compilar).");
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- sin tipos generados de la base
else iniciar(createClient<any>(api.url, api.clave));

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function iniciar(sb: SupabaseClient<any>) {
  const sesion = document.querySelector<HTMLElement>("[data-sesion]")!;
  let quien = ""; // la cuenta que está dentro

  // --- Las vistas ------------------------------------------------------------------------------
  // Se ve una cada vez, la que dice la dirección (#reportes/41, #conflictos/7, #lugares…): así el
  // botón «atrás» funciona y recargar no te saca de donde estabas.
  type Vista = { seccion: HTMLElement; abrir?: (id: number) => HTMLElement }; // abrir: devuelve dónde poner el foco
  let vistas: Record<string, Vista> = {};
  let inicial = "";
  const hueco = h("div", { class: "ges-hueco" });
  function pintar(mover: boolean) {
    const [pedida, id] = location.hash.slice(1).split("/");
    if (!Object.hasOwn(vistas, inicial) || (mover && pedida && !Object.hasOwn(vistas, pedida))) return; // p. ej. «Saltar al contenido»
    const nombre = Object.hasOwn(vistas, pedida) ? pedida : inicial;
    const { seccion, abrir } = vistas[nombre];
    const foco = abrir?.(Number(id)) ?? seccion.querySelector<HTMLElement>("h2");
    if (hueco.firstChild !== seccion) hueco.replaceChildren(seccion);
    for (const a of document.querySelectorAll(".ges-pestana")) a.getAttribute("href") === `#${nombre}` ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current");
    if (!mover) return;
    if (foco && !foco.matches("a")) foco.tabIndex = -1;
    foco?.focus({ preventScroll: true });
    scrollTo(0, 0);
  }
  addEventListener("hashchange", () => (avisar(""), pintar(true)));

  // Lista a la izquierda y, a la derecha, lo que se elija; en el móvil, primero una y luego lo otro.
  function listaYDetalle<T extends { id: number }>(o: { clave: string; titulo: string; ayuda: string; vacio?: string; cosas: T[]; fila: (x: T) => Hijo[]; detalle: (x: T) => HTMLElement }): Vista {
    const filas = new Map(o.cosas.map((x) => [x.id, h("a", { class: "ges-fila", href: `#${o.clave}/${x.id}` }, ...o.fila(x))]));
    const fichas = new Map<number, HTMLElement>(); // las ya abiertas se guardan: ir a otra y volver no borra lo escrito
    const titulo = h("h2", { id: `t-${o.clave}` }, o.titulo);
    const detalle = h("div", { class: "ges-detalle" });
    const seccion = h(
      "section",
      { class: "ges-doble", "aria-labelledby": `t-${o.clave}` },
      h("div", { class: "ges-cab" }, titulo, h("p", { class: "ges-ayuda" }, o.ayuda)),
      o.cosas.length ? h("ol", { class: "ges-filas" }, ...[...filas.values()].map((a) => h("li", {}, a))) : o.vacio ? h("p", { class: "ges-vacio" }, o.vacio) : null,
      h("a", { class: "ges-volver", href: `#${o.clave}` }, o.titulo),
      detalle,
    );
    let abierta = NaN;
    const abrir = (id: number) => {
      const elegida = o.cosas.find((x) => x.id === id), x = elegida ?? o.cosas[0]; // sin elegir (en pantalla ancha), la primera
      seccion.toggleAttribute("data-abierta", !!elegida);
      for (const [k, a] of filas) k === x?.id ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current");
      if (x && !fichas.has(x.id)) fichas.set(x.id, o.detalle(x));
      detalle.replaceChildren(...(x ? [fichas.get(x.id)!] : []));
      const antes = abierta;
      abierta = id;
      return elegida ? detalle.querySelector("h3")! : (filas.get(antes) ?? titulo);
    };
    return { seccion, abrir };
  }

  // --- Entrar ----------------------------------------------------------------------------------
  function entrada() {
    [vistas, quien] = [{}, ""];
    sesion.replaceChildren();
    const correo = h("input", { type: "email", id: "correo", autocomplete: "username", required: true });
    const clave = h("input", { type: "password", id: "clave", autocomplete: "current-password", required: true });
    const error = h("p", { class: "ges-error", role: "alert" });
    const form = h(
      "form",
      { class: "ges-entrar" },
      h("h1", {}, "Entrar en el panel"),
      h("p", {}, "Para el personal técnico de cada playa. Las cuentas las crea el equipo: no hay registro abierto."),
      h("label", { for: "correo" }, "Correo"),
      correo,
      h("label", { for: "clave" }, "Contraseña"),
      clave,
      error,
      h("button", { type: "submit", class: "ges-boton ges-boton--primario" }, "Entrar"),
    );
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      error.textContent = "";
      const { error: fallo } = await sb.auth.signInWithPassword({ email: correo.value.trim(), password: clave.value });
      if (fallo) error.textContent = "Correo o contraseña incorrectos, o sin conexión.";
    });
    panel.replaceChildren(form);
    correo.focus();
  }

  // --- Dentro ----------------------------------------------------------------------------------
  async function dentro(s: Session, mover = false) {
    quien = s.user.id;
    const salir = h("button", { type: "button", class: "ges-boton" }, "Salir");
    salir.addEventListener("click", () => void sb.auth.signOut());
    sesion.replaceChildren(h("span", { class: "ges-correo" }, s.user.email ?? ""), salir);
    avisar("Cargando…");
    const [roles, nombres, campanas, reportes, conflictos, lugares] = await Promise.all([
      sb.from("usuario_rol").select("municipio_id, rol"),
      sb.from("playa").select("id, nombre, municipio_id"),
      sb.from("campana").select("playa_id").eq("activa", true),
      sb.from("gestion_reportes").select("*").eq("estado", "nuevo").order("dia").order("id"),
      sb.from("gestion_conflictos").select("*").order("id"),
      sb.from("gestion_lugares").select("*").eq("estado", "nuevo").order("id"),
    ]);
    const fallo = [roles, nombres, campanas, reportes, conflictos, lugares].find((r) => r.error);
    if (fallo) return void (panel.replaceChildren(h("p", { class: "ges-error" }, mensajeDe(fallo.error))), avisar(""));
    avisar("");
    playas = Object.fromEntries((nombres.data as { id: string; nombre: string }[]).map((p) => [p.id, p.nombre]));
    if (!roles.data?.length) return void panel.replaceChildren(h("h1", {}, "Tu cuenta no tiene ninguna playa asignada"), h("p", {}, "Pide al equipo que te dé acceso a las playas de tu municipio."));
    const ks = conflictos.data as Conflicto[];
    // Playas de sus municipios con una campaña abierta: donde puede encuestar en persona.
    const municipios = new Set((roles.data as { municipio_id: string }[]).map((r) => r.municipio_id));
    const conCampana = new Set((campanas.data as { playa_id: string }[]).map((c) => c.playa_id));
    const encuestar = (nombres.data as { id: string; nombre: string; municipio_id: string }[]).filter((p) => municipios.has(p.municipio_id) && conCampana.has(p.id));
    // Una cuenta de encuestador solo encuesta: no ve ni modera nada (ADR-021).
    vistas = {};
    if ((roles.data as { rol: string }[]).every((r) => r.rol === "encuestador"))
      return void panel.replaceChildren(h("h1", {}, "Encuestar en persona"), seccionEncuestar(encuestar, true), seccionClave());
    const rs = reportes.data as Reporte[], ls = lugares.data as Lugar[];
    vistas = {
      reportes: vistaReportes(rs, ks),
      conflictos: vistaConflictos(ks),
      lugares: { seccion: seccionLugares(ls) },
      encuestar: { seccion: seccionEncuestar(encuestar, false) },
      clave: { seccion: seccionClave() },
    };
    inicial = rs.length || !ks.length ? "reportes" : "conflictos"; // se empieza por lo que espera a alguien
    sesion.prepend(h("a", { class: "ges-pestana", href: "#clave" }, "Cambiar tu contraseña"));
    panel.replaceChildren(
      h("div", { class: "ges-barra" }, h("h1", {}, "Panel de gestión"), resumen(rs, ks, ls), h("a", { class: "ges-pestana ges-pestana--encuestar", href: "#encuestar" }, "Encuestar en persona")),
      hueco,
    );
    pintar(mover);
  }

  // Tras guardar algo: aviso y se vuelve a cargar lo que está pendiente. «luego»: a dónde ir después.
  const tras = async (r: { error: { message?: string } | null }, hecho: string, luego = location.hash) => {
    if (r.error) return void avisar(mensajeDe(r.error));
    history.replaceState(null, "", luego || "#");
    const { data } = await sb.auth.getSession();
    if (data.session) await dentro(data.session, true);
    avisar(hecho);
  };

  // --- Lo pendiente, de un vistazo --------------------------------------------------------------
  function resumen(rs: Reporte[], ks: Conflicto[], ls: Lugar[]) {
    const abiertos = ks.filter((k) => !["nuevo", "resuelto", "descartado"].includes(k.estado)).length;
    // Son también las pestañas. Solo se resalta lo que espera a alguien: los reportes sin moderar.
    const cifra = (n: number, texto: string, vista: string, urgente = false) =>
      h("a", { class: `ges-pestana${urgente && n ? " ges-pestana--pendiente" : ""}`, href: `#${vista}` }, h("b", {}, String(n)), h("span", {}, texto));
    return h(
      "nav",
      { class: "ges-resumen", "aria-label": "Lo pendiente" },
      cifra(rs.length, rs.length === 1 ? "reporte por moderar" : "reportes por moderar", "reportes", true),
      cifra(abiertos, abiertos === 1 ? "conflicto abierto" : "conflictos abiertos", "conflictos"),
      cifra(ls.length, ls.length === 1 ? "lugar por revisar" : "lugares por revisar", "lugares"),
    );
  }

  // Dónde es, sobre el plano de su playa: su zona resaltada y, si quien avisa lo marcó, el sitio exacto.
  function enPlano(x: { playa_id: string; unidad_codigo?: string | null; unidad_nombre: string | null; punto?: Reporte["punto"] }) {
    if (!x.punto && !x.unidad_codigo) return null;
    const [lon, lat] = x.punto?.coordinates ?? [0, 0];
    const texto = x.punto ? `Sitio exacto: ${lat.toFixed(5)}, ${lon.toFixed(5)}` : "";
    const plano = document.querySelector<HTMLTemplateElement>(`template[data-plano="${CSS.escape(x.playa_id)}"]`)?.content.querySelector("svg")?.cloneNode(true) as SVGSVGElement | undefined;
    if (!plano) return texto ? h("p", { class: "ges-meta" }, texto) : null;
    const { width, height } = plano.viewBox.baseVal;
    plano.style.setProperty("--u", String(Math.max(width, height) / 100)); // letras y marca, del mismo tamaño en todos los planos
    if (x.unidad_codigo)
      for (const z of plano.querySelectorAll(`[data-zona="${CSS.escape(x.unidad_codigo)}"]`)) z.classList.add("ges-aqui");
    if (x.punto) {
      const [cx, cy] = xyDe(plano.dataset.proyeccion!, lon, lat);
      const marca = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      for (const [k, v] of Object.entries({ cx, cy, class: "ges-marca" })) marca.setAttribute(k, String(v));
      plano.append(marca);
    }
    plano.setAttribute("role", "img");
    plano.setAttribute("aria-label", x.punto ? `Plano de ${playa(x.playa_id)} con el sitio del aviso${x.unidad_nombre ? `, en ${x.unidad_nombre}` : ""}` : `Plano de ${playa(x.playa_id)} con su zona resaltada: ${x.unidad_nombre ?? x.unidad_codigo}`);
    plano.removeAttribute("aria-hidden");
    const credito = plano.querySelector("image") && h("span", { class: "ges-credito" }, "Ortofoto: GRAFCAN – Gobierno de Canarias (CC BY 4.0)");
    return h("figure", { class: `ges-plano${credito ? " ges-plano--foto" : ""}` }, plano, (texto || credito) && h("figcaption", { class: "ges-meta" }, texto && h("span", {}, texto), credito));
  }

  // --- Reportes nuevos -------------------------------------------------------------------------
  const vistaReportes = (rs: Reporte[], ks: Conflicto[]) =>
    listaYDetalle({
      clave: "reportes",
      titulo: `Reportes por moderar (${rs.length})`,
      ayuda: "Cada reporte se modera de uno en uno. Nada se junta solo: si se parece a un conflicto abierto, se sugiere, pero lo decides tú.",
      vacio: "No hay reportes pendientes.",
      cosas: rs,
      fila: (r) => [h("strong", {}, `${r.categoria_nombre} · ${r.unidad_nombre ?? "sin zona"}`), h("span", { class: "ges-meta" }, enFila(fecha(r.dia, true), playa(r.playa_id))), r.texto && h("span", { class: "ges-fila__texto" }, r.texto)],
      detalle: (r) => {
        const i = rs.indexOf(r), otro = rs[i + 1] ?? rs[i - 1];
        return reporte(r, ks, otro ? `#reportes/${otro.id}` : "#reportes"); // al guardar, se pasa al siguiente
      },
    });

  function reporte(r: Reporte, ks: Conflicto[], luego: string) {
    const id = `r${r.id}`;
    // Cada opción, con lo suyo dentro: solo se ve lo de la elegida (gestion.css).
    const opcion = (accion: string, texto: string, marcada: boolean, ...suyo: Hijo[]) =>
      h("div", { class: "ges-opcion" }, h("label", {}, h("input", { type: "radio", name: `${id}-accion`, value: accion, checked: marcada }), h("span", {}, texto)), suyo.length > 0 && h("div", { class: "ges-suyo" }, ...suyo));
    const titulo = h("input", { type: "text", id: `${id}-titulo`, maxlength: "120", value: `${r.categoria_nombre}${r.unidad_nombre ? ` · ${r.unidad_nombre}` : ""}` });
    const abiertos = ks.filter((k) => k.playa_id === r.playa_id && k.categoria === r.categoria && !["nuevo", "descartado"].includes(k.estado));
    const destino = h("select", { id: `${id}-conflicto`, disabled: !abiertos.length });
    destino.append(...abiertos.map((k) => new Option(`${k.titulo} (${ESTADOS[k.estado]}, ${k.reportes} reportes)`, String(k.id))));
    const sugerencia = h("p", { class: "ges-sugerencia", "aria-live": "polite" });
    const guardar = h("button", { type: "submit", class: "ges-boton ges-boton--primario" }, "Guardar");
    const cita = h("input", { type: "checkbox", id: `${id}-cita`, disabled: r.sensible || !r.texto });
    const form = h(
      "form",
      { class: "ges-ficha", "aria-labelledby": `${id}-t` },
      h(
        "div",
        { class: "ges-ver" },
        h("h3", { id: `${id}-t` }, `${r.categoria_nombre} · ${r.unidad_nombre ?? "sin zona"}`),
        h("p", { class: "ges-meta" }, `${fecha(r.dia)} · ${playa(r.playa_id)}${r.sensible ? " · categoría sensible: nunca se publica con su punto ni su texto" : ""}`),
        r.texto ? h("blockquote", {}, r.texto) : h("p", { class: "ges-ayuda" }, "Sin texto."),
        r.tiene_foto && verFoto(r),
        enPlano(r),
      ),
      h(
        "div",
        { class: "ges-hacer" },
        h(
          "fieldset",
          {},
          h("legend", {}, "Qué hacer"),
          opcion("validar_nuevo", "Validarlo como un conflicto nuevo", true, h("label", { for: `${id}-titulo` }, "Título del conflicto"), titulo),
          opcion("validar_en", "Sumarlo a un conflicto abierto", false, h("label", { for: `${id}-conflicto` }, "Conflicto"), destino),
          opcion("descartar", "Descartarlo (spam, fuera de ámbito o sin información)", false),
        ),
        sugerencia,
        h("p", { class: "ges-cita" }, cita, h("label", { for: `${id}-cita` }, "Publicar su texto como cita (revisa que no identifique a nadie)")),
        guardar,
      ),
    );
    // Sugerencias: conflictos de la misma categoría en la misma zona o a menos de 25 m.
    void sb.rpc("conflictos_parecidos", { reporte: r.id }).then(({ data }) => {
      const ps = (data ?? []) as Parecido[];
      if (!ps.length) return;
      sugerencia.textContent = `Se parece a: ${ps.map((p) => `«${p.titulo}» (${porque(p, r.unidad_codigo)})`).join("; ")}. Si es el mismo problema, elígelo arriba.`;
      destino.value = String(ps[0].id);
    });
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const accion = (form.querySelector<HTMLInputElement>(`input[name="${id}-accion"]:checked`)?.value ?? "") as string;
      if (accion === "validar_en" && !destino.value) return void avisar("No hay ningún conflicto abierto de esta categoría al que sumarlo.");
      guardar.disabled = true; // que un doble toque no lo mande dos veces
      const res = await sb.rpc("moderar_reporte", {
        reporte: r.id,
        accion,
        conflicto: accion === "validar_en" ? Number(destino.value) : null,
        titulo: accion === "validar_nuevo" ? titulo.value : null,
        cita: accion !== "descartar" && cita.checked,
      });
      await tras(res, accion === "descartar" ? "Reporte descartado." : "Reporte validado.", luego);
      guardar.disabled = false;
    });
    return form;
  }

  // La foto del reporte: privada, solo para moderar. Se pide al pulsar, no al cargar el panel.
  function verFoto(r: Reporte) {
    const caja = h("div", { class: "ges-foto" });
    const boton = h("button", { type: "button", class: "ges-boton" }, "Ver la foto");
    boton.addEventListener("click", async () => {
      const { data, error } = await sb.rpc("foto_reporte", { reporte: r.id });
      if (error || !data) return void avisar("No se ha podido cargar la foto.");
      caja.replaceChildren(h("img", { src: `data:image/jpeg;base64,${data}`, alt: `Foto del reporte: ${r.categoria_nombre}, ${r.unidad_nombre ?? "sin zona"}` }), h("p", { class: "ges-ayuda" }, "Privada: no se publica nunca. Si sale alguien reconocible, no la reenvíes."));
    });
    caja.append(boton);
    return caja;
  }

  // --- Conflictos ------------------------------------------------------------------------------
  // Del más pendiente al resuelto. El ciclo se enseña entero, con el paso en el que está.
  const ORDEN = ["nuevo", "reabierto", "validado", "asignado", "en_actuacion", "resuelto"];
  const vistaConflictos = (todos: Conflicto[]) => {
    const ks = todos.filter((k) => k.estado !== "descartado").sort((a, b) => ORDEN.indexOf(a.estado) - ORDEN.indexOf(b.estado) || a.id - b.id);
    return listaYDetalle({
      clave: "conflictos",
      titulo: `Conflictos (${ks.length})`,
      ayuda: "Conflictos de tus playas y su estado",
      vacio: "No hay conflictos.",
      cosas: ks,
      fila: (k) => [h("strong", {}, k.titulo), h("span", { class: "ges-meta" }, h("span", { class: "ges-punto", "data-estado-k": k.estado }, ESTADOS[k.estado] ?? k.estado), ` · ${enFila(k.unidad_nombre, playa(k.playa_id))}`)],
      detalle: conflicto,
    });
  };

  function conflicto(k: Conflicto) {
    const id = `k${k.id}`;
    const responsable = h("input", { type: "text", id: `${id}-responsable`, "aria-label": `Responsable de «${k.titulo}»`, value: k.responsable ?? "", maxlength: "80" });
    const botones = (SIGUIENTES[k.estado] ?? []).map((a) => {
      const b = h("button", { type: "button", class: `ges-boton${["descartado", "reabierto"].includes(a) ? "" : " ges-boton--primario"}` }, ESTADOS[a]);
      b.setAttribute("aria-label", `Pasar «${k.titulo}» a ${ESTADOS[a]}`);
      b.addEventListener("click", async () => {
        if (a === "descartado" && !confirm(`¿Descartar «${k.titulo}»? Dejará de verse.`)) return;
        await tras(await sb.rpc("cambiar_estado", { conflicto: k.id, estado: a, responsable: responsable.value || null }), `«${k.titulo}»: ${ESTADOS[a]}.`, `#conflictos/${k.id}`);
      });
      return b;
    });
    const pasos = ["nuevo", k.estado === "reabierto" ? "reabierto" : "validado", "asignado", "en_actuacion", "resuelto"];
    const dato = (nombre: string, ...valor: Hijo[]) => h("div", {}, h("dt", {}, nombre), h("dd", {}, ...valor));
    return h(
      "article",
      { class: "ges-ficha", "aria-labelledby": `${id}-t` },
      h(
        "div",
        { class: "ges-ver" },
        h("h3", { id: `${id}-t` }, k.titulo),
        h("p", { class: "ges-meta" }, enFila(`${k.categoria_nombre}${k.sensible ? " (sensible)" : ""}`, playa(k.playa_id))),
        h("ol", { class: "ges-ciclo" }, ...pasos.map((p, i) => h("li", { "aria-current": p === k.estado ? "step" : undefined, class: i < pasos.indexOf(k.estado) ? "ges-hecho" : undefined }, ESTADOS[p]))),
        k.descripcion && h("p", {}, k.descripcion),
        enPlano(k),
      ),
      h(
        "div",
        { class: "ges-hacer" },
        h("dl", { class: "ges-datos" }, dato("Zona", k.unidad_nombre ?? "—"), dato("Estado", h("span", { class: "ges-punto", "data-estado-k": k.estado }, ESTADOS[k.estado] ?? k.estado)), dato("Reportes", String(k.reportes))),
        h("label", { for: `${id}-responsable` }, "Responsable"),
        responsable,
        h("div", { class: "ges-cambiar", role: "group", "aria-labelledby": `${id}-cambiar` }, h("p", { id: `${id}-cambiar` }, "Cambiar a"), ...(botones.length ? botones : ["—"])),
      ),
    );
  }

  // --- Lugares escritos a mano («Otro») --------------------------------------------------------
  function seccionLugares(ls: Lugar[]) {
    const item = (l: Lugar) => {
      const boton = (estadoNuevo: string, texto: string) => {
        const b = h("button", { type: "button", class: "ges-boton" }, texto);
        b.setAttribute("aria-label", `${texto}: «${l.texto}»`);
        b.addEventListener("click", async () => tras(await sb.rpc("moderar_lugar", { lugar: l.id, estado: estadoNuevo }), `«${l.texto}»: ${texto.toLowerCase()}.`));
        return b;
      };
      return h("li", {}, h("span", {}, `«${l.texto}» · ${playa(l.playa_id)}`), boton("aceptado", "Aceptar"), boton("descartado", "Descartar"));
    };
    return h(
      "section",
      { class: "ges-seccion ges-estrecha", "aria-labelledby": "t-lugares" },
      h("h2", { id: "t-lugares" }, `Lugares escritos a mano (${ls.length})`),
      h("p", { class: "ges-ayuda" }, "Lo que la gente escribió en «Otro» al decir dónde vive. Nunca se publica. «Aceptar» indica al equipo que lo añada a la lista de lugares; «Descartar», que no vale."),
      ls.length ? h("ul", { class: "ges-lista" }, ...ls.map(item)) : h("p", {}, "No hay lugares pendientes."),
    );
  }

  // --- Encuestar en persona (ADR-021) ----------------------------------------------------------
  // El formulario de la playa, en modo presencial, con la sesión de esta cuenta (en este dispositivo).
  function seccionEncuestar(ps: { id: string; nombre: string }[], solo: boolean) {
    return h(
      "section",
      { class: "ges-seccion", "aria-labelledby": solo ? undefined : "t-encuestar" },
      h(solo ? "p" : "h2", solo ? { class: "ges-ayuda" } : { id: "t-encuestar" }, solo ? "Abre la encuesta de la playa en este mismo dispositivo: las respuestas se envían con tu cuenta y llevan lo que apuntas tú (las personas alrededor y las contadas)." : "Encuestar en persona"),
      ps.length
        ? h("ul", { class: "ges-lista" }, ...ps.map((p) => h("li", {}, h("a", { href: `../playas/${encodeURIComponent(p.id)}/encuesta/?modo=presencial`, class: "ges-boton ges-boton--primario ges-enlace" }, `Encuesta presencial · ${p.nombre}`))))
        : h("p", {}, "Ahora mismo no hay ninguna campaña abierta en tus playas."),
    );
  }

  // --- Contraseña ------------------------------------------------------------------------------
  function seccionClave() {
    const nueva = h("input", { type: "password", id: "nueva-clave", autocomplete: "new-password", minlength: "12", required: true });
    const form = h(
      "form",
      { class: "ges-seccion ges-estrecha ges-clave", "aria-labelledby": "t-clave" },
      h("h2", { id: "t-clave" }, "Cambiar tu contraseña"),
      h("label", { for: "nueva-clave" }, "Nueva contraseña (12 caracteres o más)"),
      nueva,
      h("button", { type: "submit", class: "ges-boton" }, "Cambiar"),
    );
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const { error } = await sb.auth.updateUser({ password: nueva.value });
      avisar(error ? "No se ha podido cambiar la contraseña." : "Contraseña cambiada.");
      if (!error) nueva.value = "";
    });
    return form;
  }

  sb.auth.onAuthStateChange((evento, s) => {
    if (evento === "SIGNED_OUT" || !s) entrada();
    else if (evento === "SIGNED_IN" && s.user.id === quien) return; // se repite al volver a la pestaña del navegador: no hay que recargar nada (y se perdería lo que se estuviera escribiendo)
    else if (evento === "SIGNED_IN" || evento === "INITIAL_SESSION") void dentro(s);
  });
}
