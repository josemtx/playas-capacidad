// Informe mensual de percepción de una playa (B-18, ADR-007): ?playa=<id>&mes=AAAA-MM.
// Portada (periodo, n, margen de error, versión del cuestionario y huella de los datos), resumen
// con intervalos, cambios frente al mes anterior, gráficos del mes y anexo metodológico.
// Solo usa los agregados públicos del mes. scripts/informe.ts lo imprime a PDF etiquetado.
import "../../estilos.css";
import "./informe.css";
import type { Recuento } from "../../datos/agregados.ts";
import { agregados, agregadosPlaya, configPlaya, cuestionario } from "../../datos/playas.ts";
import { construirBarras, type Cat } from "../../graficos/graficos.ts";
import type { Playa } from "../../nucleo/config.ts";
import { opcion, orden, rellenar, type Pregunta } from "../../nucleo/cuestionario.ts";
import { formatoIntervalo, margenMaximo, N_AVISO, N_MINIMO } from "../../nucleo/estadistica.ts";
import { comparar, medir, mesAnterior, repartoDistinto, resumenMes, textoEstable, type Fila } from "../../nucleo/informe.ts";
import { html, poner } from "../../web/comun.ts";
import { colorDe } from "../panel/definicion.ts";

const q = new URLSearchParams(location.search);
const playa = q.get("playa") ?? "", mes = q.get("mes") ?? "";
const raiz = document.querySelector<HTMLElement>("[data-informe]")!;

const nombreMes = (m: string) => {
  const [a, n] = m.split("-").map(Number);
  const t = new Date(a, n - 1, 15).toLocaleDateString("es-ES", { month: "long", year: "numeric" });
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const puntos = (x: number) => `±${Math.round(100 * x)} puntos`;
const pp = (x: number) => `${x > 0 ? "+" : x < 0 ? "−" : ""}${Math.abs(Math.round(100 * x))}`;
const LECTURA: Record<NonNullable<Fila["cambio"]>, string> = { sube: "Sube", baja: "Baja", "sin cambio": "Sin cambio claro" };

// Gráficos del mes: preguntas troncales, con los nombres, el orden y los colores del cuestionario.
const GRAFICOS: { pregunta: string; titulo: string }[] = [
  { pregunta: "perfil.procedencia", titulo: "De dónde vienen" },
  { pregunta: "uso.medio", titulo: "Cómo llegan" },
  { pregunta: "espacio", titulo: "Espacio disponible" },
  { pregunta: "saturacion", titulo: "Cuánta gente sentían a su alrededor" },
  { pregunta: "comodidad", titulo: "Cómo de cómodos estaban" },
  { pregunta: "tolerancia.dejaria", titulo: "¿Dejaría de venir si hubiera más gente?" },
  { pregunta: "servicios.suficientes", titulo: "¿Son suficientes los servicios?" },
];
// Texto completo de una respuesta (su código k) y sus barras: en el informe, el tono va por orden.
const texto = (p: Pregunta | undefined, k: string, playa: Playa) => rellenar(opcion(p, k)?.es ?? k, playa);
const categorias = (r: Recuento, p: Pregunta | undefined, playa: Playa): Cat[] => {
  const ord = orden(p) ?? Object.keys(r.op).sort((a, b) => r.op[b] - r.op[a]);
  const claves = [...ord.filter((k) => k in r.op), ...Object.keys(r.op).filter((k) => !ord.includes(k))];
  return claves.map((k, i) => ({ clave: k, etiqueta: texto(p, k, playa), n: r.op[k], color: colorDe(p)(k, i, claves.length, i) }));
};

async function huella(datos: unknown) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(textoEstable(datos)));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

async function informe() {
  const config = configPlaya(playa), ag = agregadosPlaya(playa);
  const c = ag && cuestionario(ag.campana.cuestionario);
  const pregunta = (id: string) => c?.preguntas.find((p) => p.id === id);
  const modo = (m: string) => texto(pregunta("contexto.modo"), m, config.playa).toLowerCase();
  const datos = ag?.meses[mes], previo = ag?.meses[mesAnterior(mes)];
  const r = resumenMes(datos);
  const titulo = `Informe mensual de percepción · ${config.playa.nombre} · ${nombreMes(mes)}`;
  document.title = titulo;
  if (!ag || !c || !datos || !r.publicable) {
    poner(raiz, html`<h1>${titulo}</h1><p>No hay datos publicables de este mes (hacen falta al menos ${N_MINIMO} respuestas).</p>`);
    document.body.dataset.sinDatos = "1";
    return;
  }
  const sha = await huella({ playa, campana: ag.campana, mes, datos, anterior: previo ?? null });
  const filas = comparar(c.indicadores, datos, previo);
  const reparto = repartoDistinto(datos, previo);
  const autoria = config.playa.informe;
  const modos = Object.entries(r.modos).map(([m, n]) => `${n} ${modo(m)}`).join(" y ");
  const generado = new Date().toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" });

  poner(
    raiz,
    html`<header class="informe-portada">
      <div>
        ${autoria?.logo ? html`<img class="informe-portada__logo" src="../${autoria.logo}" alt="${autoria.autoria}" width="96" height="86" />` : ""}
        <p class="sobretitulo">Informe mensual de percepción</p>
        <h1 class="informe-portada__titulo">${config.playa.nombre} <span>${nombreMes(mes)}</span></h1>
        <p class="informe-portada__lugar">${config.playa.municipio} · ${config.playa.isla}</p>
      </div>
      <dl class="informe-datos">
        <div><dt>Respuestas del mes</dt><dd>${r.n} (${modos})</dd></div>
        <div><dt>Margen de error máximo</dt><dd>${puntos(r.margen!)}, con un 95 % de confianza</dd></div>
        <div><dt>Campaña</dt><dd>${ag.campana.nombre}</dd></div>
        <div><dt>Versión del cuestionario</dt><dd>${ag.campana.cuestionario}</dd></div>
        <div><dt>Generado</dt><dd>${generado}</dd></div>
        <div><dt>Huella de los datos (SHA-256)</dt><dd class="informe-huella">${sha.slice(0, 16)}…</dd></div>
      </dl>
      ${r.aviso ? html`<p class="informe-aviso" role="note"><strong>Pocas respuestas este mes (${r.n}).</strong> Con menos de ${N_AVISO}, las cifras son orientativas: el margen de error es de ${puntos(r.margen!)}.</p>` : ""}
      ${autoria ? html`<div class="informe-creditos"><p><strong>${autoria.autoria}</strong></p>${autoria.participantes?.length ? html`<p>${autoria.participantes.join(" · ")}</p>` : ""}${autoria.instituciones?.length ? html`<p>${autoria.instituciones.join(" · ")}</p>` : ""}</div>` : ""}
    </header>

    <section class="informe-seccion" aria-labelledby="resumen">
      <h2 id="resumen">Resumen del mes</h2>
      <ul class="informe-indicadores">${c.indicadores.map((ind) => {
        const m = medir(datos, ind);
        return m ? html`<li><b>${Math.round(100 * m.ic.p)} %</b> ${ind.texto} <span>(intervalo del 95 %: ${Math.round(100 * m.ic.inf)}–${Math.round(100 * m.ic.sup)} %; ${m.n} respuestas${m.aviso ? "; orientativo" : ""})</span></li>` : "";
      })}</ul>
    </section>

    <section class="informe-seccion" aria-labelledby="cambios">
      <h2 id="cambios">Cambios frente a ${nombreMes(mesAnterior(mes)).toLowerCase()}</h2>
      ${
        filas.some((f) => f.anterior)
          ? html`<p>Se habla de cambio solo cuando el intervalo de la diferencia no incluye el cero. «Sin cambio claro» no significa que no haya cambiado: puede que no haya respuestas suficientes para verlo.</p>
        ${reparto ? html`<p class="informe-aviso" role="note"><strong>Cuidado al comparar.</strong> El reparto de las respuestas es muy distinto: ${Math.round(100 * reparto.anterior)} % presenciales en ${nombreMes(mesAnterior(mes)).toLowerCase()} y ${Math.round(100 * reparto.actual)} % en ${nombreMes(mes).toLowerCase()}. Los cambios pueden deberse a quién respondió y no a la playa.</p>` : ""}
        <table class="informe-tabla">
          <caption>Indicadores de ${nombreMes(mes).toLowerCase()} frente a ${nombreMes(mesAnterior(mes)).toLowerCase()}</caption>
          <thead><tr><th scope="col">Indicador</th><th scope="col">${nombreMes(mesAnterior(mes))}</th><th scope="col">${nombreMes(mes)}</th><th scope="col">Diferencia en puntos (intervalo del 95 %)</th><th scope="col">Lectura</th></tr></thead>
          <tbody>${filas.map(
            (f) => html`<tr><th scope="row">${f.indicador.texto}</th><td>${f.anterior ? formatoIntervalo(f.anterior.ic) : "—"}</td><td>${f.actual ? formatoIntervalo(f.actual.ic) : "—"}</td><td>${f.diferencia ? `${pp(f.diferencia.p)} (${pp(f.diferencia.inf)} a ${pp(f.diferencia.sup)})` : "—"}</td><td>${f.cambio ? LECTURA[f.cambio] : "—"}</td></tr>`,
          )}</tbody>
        </table>`
          : html`<p>No hay datos publicables de ${nombreMes(mesAnterior(mes)).toLowerCase()}: este mes no se compara.</p>`
      }
    </section>

    <section class="informe-seccion informe-seccion--graficos" aria-labelledby="graficos">
      <h2 id="graficos">Gráficos del mes</h2>
      <div data-graficos></div>
    </section>

    <section class="informe-seccion" aria-labelledby="anexo">
      <h2 id="anexo">Anexo metodológico</h2>
      <h3>De dónde salen los datos</h3>
      <p>Encuesta de percepción a las personas usuarias de ${config.playa.nombre} (${ag.campana.nombre}), presencial y en línea. Cada respuesta guarda el día y la franja (mañana, mediodía o tarde), nunca la hora exacta ni datos que identifiquen a nadie. Este mes: ${modos}.</p>
      <h3>Qué se publica</h3>
      <p>Solo recuentos agregados. Un grupo con menos de ${N_MINIMO} respuestas no se publica, y con menos de ${N_AVISO} se publica con aviso. Los lugares de procedencia con menos de 5 personas se agrupan en «Otro». Las preguntas que no se hicieron este mes, o que no llegan a ${N_MINIMO} respuestas, no aparecen.</p>
      <h3>Incertidumbre</h3>
      <p>Cada porcentaje lleva su intervalo de confianza del 95 % (método de Wilson). La diferencia entre dos meses lleva el suyo (método de Newcombe, híbrido de Wilson), y solo se lee como cambio si no incluye el cero. El margen de error máximo es ±1,96 × la raíz cuadrada de 0,25 / n, siendo n el número de respuestas.</p>
      <h3>Límites</h3>
      <p>La muestra no es probabilística: depende de los días y las franjas de la encuesta presencial y de quién responde en línea. Dos meses son comparables solo con el mismo cuestionario y un reparto parecido entre respuestas presenciales y en línea${previo ? html` (${nombreMes(mesAnterior(mes)).toLowerCase()}: ${Object.entries(resumenMes(previo).modos).map(([m, n]) => `${n} ${modo(m)}`).join(" y ")})` : ""}.</p>
      <h3>Trazabilidad</h3>
      <p>Este informe se genera automáticamente desde los agregados públicos de la campaña «${ag.campana.id}», cuestionario «${ag.campana.cuestionario}». Huella SHA-256 de los datos usados:</p>
      <p class="informe-huella informe-huella--completa">${sha}</p>
    </section>`,
  );

  const cont = raiz.querySelector("[data-graficos]")!;
  for (const g of GRAFICOS) {
    const rec = datos[g.pregunta];
    if (!rec || rec.n < N_MINIMO) continue;
    // Un bloque normal y no <figure>: en el PDF etiquetado, <figure> sería una figura sin texto
    // alternativo (PDF/UA lo exige); el texto alternativo lo lleva el SVG (role="img").
    const fig = document.createElement("div");
    fig.className = "informe-grafico";
    poner(fig, html`<h3>${g.titulo}</h3><p>${rec.n} respuestas · margen de error ${puntos(margenMaximo(rec.n))}${rec.n < N_AVISO ? " · orientativo" : ""}</p>`);
    fig.append(construirBarras(categorias(rec, pregunta(g.pregunta), config.playa), { titulo: `${g.titulo}: ${Object.entries(rec.op).map(([k, n]) => `${texto(pregunta(g.pregunta), k, config.playa)}, ${n}`).join("; ")}` }, 640, true));
    cont.append(fig);
  }
  raiz.dataset.huella = sha;
  raiz.dataset.autoria = autoria?.autoria ?? "";
}

// Sin una playa conocida y un mes AAAA-MM (un enlace mal copiado): la lista de informes publicables,
// en vez de un error.
const valido = /^\d{4}-\d{2}$/.test(mes) && agregados.some((a) => a.playa === playa);
async function indice() {
  const meses = agregados.flatMap((a) => Object.keys(a.meses).filter((m) => resumenMes(a.meses[m]).publicable).map((m) => ({ id: a.playa, m })));
  meses.sort((x, y) => y.m.localeCompare(x.m));
  poner(raiz, html`<h1>Informe mensual de percepción</h1><ul class="informe-indice">${meses.map(({ id, m }) => html`<li><a href="?playa=${id}&mes=${m}">${configPlaya(id).playa.nombre}, ${nombreMes(m).toLowerCase()}</a></li>`)}</ul>`);
}

// Listo para imprimir cuando están el contenido y las fuentes (si no, el PDF usaría otra).
(valido ? informe() : indice())
  .then(() => document.fonts.ready)
  .finally(() => (document.body.dataset.listo = "1"));
