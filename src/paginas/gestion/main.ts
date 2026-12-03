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
type Conflicto = { id: number; playa_id: string; categoria: string; categoria_nombre: string; sensible: boolean; titulo: string; unidad_nombre: string | null; estado: string; responsable: string | null; reportes: number };
type Lugar = { id: number; playa_id: string; texto: string };
type Parecido = { id: number; titulo: string; estado: string; unidad_codigo: string | null; distancia_m: number | null };

const api = JSON.parse(document.querySelector("[data-api]")!.textContent!) as { url: string; clave: string } | null;
const panel = document.querySelector<HTMLElement>("[data-panel]")!;
const estado = document.querySelector<HTMLElement>("[data-estado]")!;
const avisar = (texto: string) => (estado.textContent = texto);
let playas: Record<string, string> = {}; // id → nombre
const playa = (id: string) => playas[id] ?? id;
const fecha = (dia: string) => new Date(`${dia}T12:00:00`).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" });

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

  // --- Entrar ----------------------------------------------------------------------------------
  function entrada() {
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
  async function dentro(s: Session) {
    const salir = h("button", { type: "button", class: "ges-boton" }, "Salir");
    salir.addEventListener("click", () => void sb.auth.signOut());
    sesion.replaceChildren(h("span", {}, s.user.email ?? ""), " ", salir);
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
    if ((roles.data as { rol: string }[]).every((r) => r.rol === "encuestador"))
      return void panel.replaceChildren(h("h1", {}, "Encuestar en persona"), seccionEncuestar(encuestar, true), seccionClave());
    panel.replaceChildren(
      h("h1", {}, "Panel de gestión"),
      resumen(reportes.data as Reporte[], ks, lugares.data as Lugar[]),
      seccionReportes(reportes.data as Reporte[], ks),
      seccionConflictos(ks),
      seccionLugares(lugares.data as Lugar[]),
      seccionEncuestar(encuestar, false),
      seccionClave(),
    );
  }

  // Tras guardar algo: aviso y se vuelve a cargar lo que está pendiente.
  const tras = async (r: { error: { message?: string } | null }, hecho: string) => {
    if (r.error) return void avisar(mensajeDe(r.error));
    const { data } = await sb.auth.getSession();
    if (data.session) await dentro(data.session);
    avisar(hecho);
  };

  // --- Lo pendiente, de un vistazo --------------------------------------------------------------
  function resumen(rs: Reporte[], ks: Conflicto[], ls: Lugar[]) {
    const abiertos = ks.filter((k) => !["nuevo", "resuelto", "descartado"].includes(k.estado)).length;
    // Solo se resalta lo que espera a alguien: los reportes sin moderar. El resto, en neutro.
    const cifra = (n: number, texto: string, ancla: string, urgente = false) =>
      h("a", { class: `ges-cifra${urgente && n ? " ges-cifra--pendiente" : ""}`, href: `#${ancla}` }, h("b", {}, String(n)), h("span", {}, texto));
    return h(
      "nav",
      { class: "ges-resumen", "aria-label": "Lo pendiente" },
      cifra(rs.length, rs.length === 1 ? "reporte por moderar" : "reportes por moderar", "t-reportes", true),
      cifra(abiertos, abiertos === 1 ? "conflicto abierto" : "conflictos abiertos", "t-conflictos"),
      cifra(ls.length, ls.length === 1 ? "lugar por revisar" : "lugares por revisar", "t-lugares"),
    );
  }

  // El sitio exacto que marcó quien avisa, sobre el plano de zonas de su playa.
  function enPlano(r: Reporte) {
    const [lon, lat] = r.punto!.coordinates;
    const texto = `Sitio exacto: ${lat.toFixed(5)}, ${lon.toFixed(5)}`;
    const plano = document.querySelector<HTMLTemplateElement>(`template[data-plano="${CSS.escape(r.playa_id)}"]`)?.content.querySelector("svg")?.cloneNode(true) as SVGSVGElement | undefined;
    if (!plano) return h("p", { class: "ges-meta" }, texto);
    const [x, y] = xyDe(plano.dataset.proyeccion!, lon, lat);
    const marca = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    for (const [k, v] of Object.entries({ cx: x, cy: y, r: 7, class: "ges-marca" })) marca.setAttribute(k, String(v));
    plano.append(marca);
    plano.setAttribute("role", "img");
    plano.setAttribute("aria-label", `Plano de ${playa(r.playa_id)} con el sitio del aviso${r.unidad_nombre ? `, en ${r.unidad_nombre}` : ""}`);
    plano.removeAttribute("aria-hidden");
    return h("figure", { class: "ges-plano" }, plano, h("figcaption", { class: "ges-meta" }, texto));
  }

  // --- Reportes nuevos -------------------------------------------------------------------------
  function seccionReportes(rs: Reporte[], ks: Conflicto[]) {
    return h(
      "section",
      { class: "ges-seccion", "aria-labelledby": "t-reportes" },
      h("h2", { id: "t-reportes" }, `Reportes por moderar (${rs.length})`),
      h("p", { class: "ges-ayuda" }, "Cada reporte se modera de uno en uno. Nada se junta solo: si se parece a un conflicto abierto, se sugiere, pero lo decides tú."),
      ...(rs.length ? rs.map((r) => reporte(r, ks)) : [h("p", {}, "No hay reportes pendientes.")]),
    );
  }

  function reporte(r: Reporte, ks: Conflicto[]) {
    const id = `r${r.id}`;
    const nombre = (accion: string, texto: string, marcada = false) =>
      h("label", { class: "ges-opcion" }, h("input", { type: "radio", name: `${id}-accion`, value: accion, checked: marcada }), " ", texto);
    const titulo = h("input", { type: "text", id: `${id}-titulo`, maxlength: "120", value: `${r.categoria_nombre}${r.unidad_nombre ? ` · ${r.unidad_nombre}` : ""}` });
    const abiertos = ks.filter((k) => k.playa_id === r.playa_id && k.categoria === r.categoria && !["nuevo", "descartado"].includes(k.estado));
    const destino = h("select", { id: `${id}-conflicto`, disabled: !abiertos.length });
    destino.append(...abiertos.map((k) => new Option(`${k.titulo} (${ESTADOS[k.estado]}, ${k.reportes} reportes)`, String(k.id))));
    const sugerencia = h("p", { class: "ges-ayuda", "aria-live": "polite" });
    const cita = h("input", { type: "checkbox", id: `${id}-cita`, disabled: r.sensible || !r.texto });
    const form = h(
      "form",
      { class: "ges-tarjeta", "aria-labelledby": `${id}-t` },
      h("h3", { id: `${id}-t` }, `${r.categoria_nombre} · ${r.unidad_nombre ?? "sin zona"}`),
      h("p", { class: "ges-meta" }, `${fecha(r.dia)} · ${playa(r.playa_id)}${r.sensible ? " · categoría sensible: nunca se publica con su punto ni su texto" : ""}`),
      r.texto ? h("blockquote", {}, r.texto) : h("p", { class: "ges-ayuda" }, "Sin texto."),
      r.punto && enPlano(r),
      r.tiene_foto && verFoto(r),
      h(
        "fieldset",
        {},
        h("legend", {}, "Qué hacer"),
        nombre("validar_nuevo", "Validarlo como un conflicto nuevo", true),
        h("label", { for: `${id}-titulo`, class: "ges-sub" }, "Título del conflicto"),
        titulo,
        nombre("validar_en", "Sumarlo a un conflicto abierto"),
        h("label", { for: `${id}-conflicto`, class: "ges-sub" }, "Conflicto"),
        destino,
        sugerencia,
        nombre("descartar", "Descartarlo (spam, fuera de ámbito o sin información)"),
      ),
      h("p", {}, cita, " ", h("label", { for: `${id}-cita` }, "Publicar su texto como cita (revisa que no identifique a nadie)")),
      h("button", { type: "submit", class: "ges-boton ges-boton--primario" }, "Guardar"),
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
      const res = await sb.rpc("moderar_reporte", {
        reporte: r.id,
        accion,
        conflicto: accion === "validar_en" ? Number(destino.value) : null,
        titulo: accion === "validar_nuevo" ? titulo.value : null,
        cita: accion !== "descartar" && cita.checked,
      });
      await tras(res, accion === "descartar" ? "Reporte descartado." : "Reporte validado.");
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
  const COLUMNAS = ["Conflicto", "Zona", "Estado", "Reportes", "Responsable", "Cambiar a"];
  const celda = (i: number, ...hijos: Hijo[]) => h("td", { role: "cell", "data-col": COLUMNAS[i] }, ...hijos);
  function seccionConflictos(ks: Conflicto[]) {
    const vivos = ks.filter((k) => k.estado !== "descartado");
    const tabla = h(
      "table",
      { class: "ges-tabla", role: "table" }, // roles explícitos: en móvil la tabla se pinta como fichas
      h("caption", {}, "Conflictos de tus playas y su estado"),
      h("thead", { role: "rowgroup" }, h("tr", { role: "row" }, ...COLUMNAS.map((t) => h("th", { scope: "col", role: "columnheader" }, t)))),
      h("tbody", { role: "rowgroup" }, ...vivos.map(fila)),
    );
    return h("section", { class: "ges-seccion", "aria-labelledby": "t-conflictos" }, h("h2", { id: "t-conflictos" }, `Conflictos (${vivos.length})`), h("div", { class: "ges-desplazable" }, tabla));
  }

  function fila(k: Conflicto) {
    const responsable = h("input", { type: "text", "aria-label": `Responsable de «${k.titulo}»`, value: k.responsable ?? "", maxlength: "80" });
    const botones = (SIGUIENTES[k.estado] ?? []).map((a) => {
      const b = h("button", { type: "button", class: "ges-boton" }, ESTADOS[a]);
      b.setAttribute("aria-label", `Pasar «${k.titulo}» a ${ESTADOS[a]}`);
      b.addEventListener("click", async () => {
        if (a === "descartado" && !confirm(`¿Descartar «${k.titulo}»? Dejará de verse.`)) return;
        await tras(await sb.rpc("cambiar_estado", { conflicto: k.id, estado: a, responsable: responsable.value || null }), `«${k.titulo}»: ${ESTADOS[a]}.`);
      });
      return b;
    });
    return h(
      "tr",
      { role: "row" },
      h("th", { scope: "row", role: "rowheader" }, k.titulo, h("span", { class: "ges-meta" }, ` · ${k.categoria_nombre}${k.sensible ? " (sensible)" : ""} · ${playa(k.playa_id)}`)),
      celda(1, k.unidad_nombre ?? "—"),
      celda(2, ESTADOS[k.estado] ?? k.estado),
      celda(3, String(k.reportes)),
      celda(4, responsable),
      celda(5, ...(botones.length ? botones : ["—"])),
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
      return h("li", {}, h("span", {}, `«${l.texto}» · ${playa(l.playa_id)}`), " ", boton("aceptado", "Aceptar"), " ", boton("descartado", "Descartar"));
    };
    return h(
      "section",
      { class: "ges-seccion", "aria-labelledby": "t-lugares" },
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
      { class: "ges-seccion", "aria-labelledby": "t-clave" },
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
    else if (evento === "SIGNED_IN" || evento === "INITIAL_SESSION") void dentro(s);
  });
}
