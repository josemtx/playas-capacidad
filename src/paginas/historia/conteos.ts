// Gráficos de conteos (modelo FOTO6 de Adrián): entradas y salidas por hora en cada día de conteo,
// y su balance (quienes siguen dentro). Y una zona compuesta (en el Confital, el área de reposo)
// frente a su capacidad (modelo FOTO7). Datos: la vista pública v_conteos (datos/playas/<id>.json);
// periodos, picos y capacidad: configuración.
// Días tranquilos de verde claro a azul oscuro y días de mucha gente de rosa claro a rojo
// intenso, siempre ordenados por afluencia. Los dos picos de cada gráfico van destacados.
import { scaleBand, scaleLinear, scalePoint, type ScaleLinear } from "d3-scale";
import { curveMonotoneX, line } from "d3-shape";
import { tablaAccesible } from "../../graficos/graficos.ts";
import { capacidadZona } from "../../nucleo/config.ts";
import type { Conteo } from "../../datos/agregados.ts";
import type { Contexto } from "./contexto.ts";

type Franja = { franja: string; entradas: number | null; salidas: number | null; reposo: number | null };
type Dia = { periodo: string; tipo_dia: "Valle" | "Pico"; total_entradas: number; franjas: Franja[] };

// Rampas de la paleta (azul para los días normales, arena para los de más gente), de claro a oscuro.
const VALLE = ["#c1d1f3", "#a0bbf0", "#80a3ed", "#5c88e7", "#396be1", "#1a4edb", "#002bc8", "#001f9c"];
const PICO = ["#f3d2a4", "#e4bd8d", "#d5a876", "#c38f5b", "#b27741", "#a06027", "#8b4500", "#723301"];
let ORDEN_MESES: string[] = [];
let PICOS = { entradas: [] as string[], salidas: [] as string[] };
type Campo = "entradas" | "salidas";
type Tipo = "Valle" | "Pico" | "Todos";
const max = <T>(xs: T[], f: (x: T) => number) => Math.max(0, ...xs.map(f));
// Los rótulos (tramos y periodos) vienen de la base: se escapan antes de entrar en el SVG.
const esc = (x: string) => x.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const nombreDia = (d: Dia) => `${d.periodo} · ${d.tipo_dia === "Pico" ? "alta afluencia" : "baja afluencia"}`;
const inicio = (franja: string) => parseFloat(franja.replace(":", "."));

// Del formato largo de la base (una fila por medida) a un día de conteo con sus tramos.
function dias(conteos: Conteo[], zonaReposo: string): Dia[] {
  const porDia = new Map<string, Conteo[]>();
  for (const c of conteos) if (c.periodo && c.tipo_dia) porDia.set(`${c.periodo}|${c.tipo_dia}`, [...(porDia.get(`${c.periodo}|${c.tipo_dia}`) ?? []), c]);
  return [...porDia].map(([clave, filas]) => {
    const [periodo, tipo] = clave.split("|");
    const valor = (franja: string, zona: string, medida: string) => filas.find((f) => f.franja === franja && f.zona === zona && f.medida === medida)?.valor ?? null;
    const franjas = [...new Set(filas.map((f) => f.franja))].sort((a, b) => inicio(a) - inicio(b)).map((franja) => ({
      franja, entradas: valor(franja, "acceso", "entradas"), salidas: valor(franja, "acceso", "salidas"), reposo: valor(franja, zonaReposo, "presentes"),
    }));
    return { periodo, tipo_dia: tipo === "pico" ? "Pico" : "Valle", total_entradas: franjas.reduce((a, f) => a + (f.entradas ?? 0), 0), franjas } as Dia;
  });
}
const svg = (w: number, h: number, cuerpo: string, etiqueta: string) =>
  `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${etiqueta}">${cuerpo}</svg>`;
const total = (d: Dia, campo: Campo) => d.franjas.reduce((a, f) => a + (f[campo] ?? 0), 0);
const incompleto = (d: Dia, campo: Campo) => d.franjas.some((f) => f[campo] === null);

// Eje X con los tramos completos (8:30–9:30 … 17:30–18:30); en el móvil, inclinados.
const ejeTramos = (franjas: string[], x: (f: string) => number, y0: number, estrecho: boolean) =>
  franjas
    .map((f) =>
      estrecho
        ? `<g class="eje"><text x="${x(f)}" y="${y0 + 12}" text-anchor="end" font-size="11" transform="rotate(-50 ${x(f)} ${y0 + 12})">${esc(f)}</text></g>`
        : `<g class="eje"><text x="${x(f)}" y="${y0 + 24}" text-anchor="middle" font-size="12.5">${esc(f)}</text></g>`,
    )
    .join("");
const margen = (estrecho: boolean) => ({ t: 36, r: 12, b: estrecho ? 92 : 48, l: 40 });
const rejillaY = (y: ScaleLinear<number, number>, m: { l: number; r: number }, W: number) =>
  y.ticks(6).map((v) => `<g class="eje"><line x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}"/><text x="${m.l - 10}" y="${y(v) + 4}" text-anchor="end">${v}</text></g>`).join("");
// Selector «alta / baja / todos» de cada gráfico.
const conSelector = (selector: Element, alCambiar: (t: Tipo) => void) =>
  selector.querySelectorAll<HTMLButtonElement>("button").forEach((b) =>
    b.addEventListener("click", () => {
      selector.querySelectorAll("button").forEach((o) => o.setAttribute("aria-pressed", String(o === b)));
      alCambiar(b.dataset.tipo as Tipo);
    }),
  );
const alRedimensionar = (el: HTMLElement, dibujar: () => void) => {
  let ancho = el.clientWidth;
  new ResizeObserver(() => el.clientWidth !== ancho && ((ancho = el.clientWidth), dibujar())).observe(el);
};

export function conteos({ config, datos }: Contexto) {
  const zona = config.playa.zonasCompuestas?.[0];
  if (!config.playa.conteos || !zona || !datos.conteos.length) return;
  ORDEN_MESES = config.playa.conteos.periodos;
  PICOS = { entradas: config.playa.conteos.picos.entradas ?? [], salidas: config.playa.conteos.picos.salidas ?? [] };
  const ds = dias(datos.conteos, zona.id).sort((a, b) => ORDEN_MESES.indexOf(a.periodo) - ORDEN_MESES.indexOf(b.periodo) || a.tipo_dia.localeCompare(b.tipo_dia));
  // Color según la afluencia del día, dentro de su tipo (el mismo en entradas y salidas).
  const color = new Map<Dia, string>();
  (["Valle", "Pico"] as const).forEach((tipo) =>
    ds
      .filter((d) => d.tipo_dia === tipo)
      .sort((a, b) => a.total_entradas - b.total_entradas)
      .forEach((d, k) => color.set(d, (tipo === "Valle" ? VALLE : PICO)[k % 8])),
  );
  graficoHoras(ds, color, "entradas");
  graficoHoras(ds, color, "salidas");
  graficoBalance(ds);
  graficoReposo(ds, capacidadZona(config, zona.id), zona.nombre);
  document.querySelectorAll<HTMLElement>("[data-capacidad-zona]").forEach((el) => (el.textContent = String(capacidadZona(config, zona.id))));
}

// Una línea por día de conteo: personas que entran (o salen) en cada tramo de una hora.
function graficoHoras(dias: Dia[], color: Map<Dia, string>, campo: Campo) {
  const lienzo = document.getElementById(`grafico-${campo}`);
  const leyenda = document.getElementById(`leyenda-${campo}`);
  const selector = document.querySelector(`[data-selector-${campo}]`);
  if (!lienzo || !leyenda || !selector) return;
  const franjas = dias[0].franjas.map((f) => f.franja);
  const yMax = Math.ceil((max(dias, (d) => max(d.franjas, (f) => f[campo] ?? 0)) || 160) / 20) * 20;
  const verbo = campo === "entradas" ? "entran" : "salen";

  let tipo: Tipo = "Pico";
  let destacado: Dia | null = null;

  const dibujar = () => {
    // Se dibuja al ancho real: en el móvil el texto se lee igual de grande que en el ordenador.
    const W = Math.max(320, lienzo.clientWidth || 1000), estrecho = W < 640;
    const m = margen(estrecho), H = estrecho ? 404 : 480;
    const x = scalePoint(franjas, [m.l, W - m.r]).padding(0.3);
    const y = scaleLinear([0, yMax], [H - m.b, m.t]);
    const linea = line<Franja>().defined((f) => f[campo] !== null).x((f) => x(f.franja)!).y((f) => y(f[campo]!)).curve(curveMonotoneX);
    const paso = x.step();
    const visibles = dias.filter((d) => tipo === "Todos" || d.tipo_dia === tipo).sort((a, b) => a.total_entradas - b.total_entradas);
    const bandas = PICOS[campo].map((p, k) => {
      const cx = x(p)!;
      // El último tramo toca el borde: su rótulo se alinea a la derecha para no cortarse.
      const borde = cx + paso / 2 > W - m.r - 4;
      return `<rect x="${cx - paso / 2}" y="${m.t - 8}" width="${Math.min(paso, W - m.r - (cx - paso / 2))}" height="${H - m.b - m.t + 8}" fill="var(--azul-suave)" rx="8"/>
        <text class="etiqueta-pico" x="${borde ? W - m.r : cx}" y="${m.t - 16}" text-anchor="${borde ? "end" : "middle"}">${estrecho ? "Pico" : `Pico ${k === 0 ? "de la mañana" : "de la tarde"}`}</text>`;
    }).join("");
    const lineas = visibles
      .map((d) => {
        const atenuar = destacado && destacado !== d;
        return `<path d="${linea(d.franjas)}" fill="none" stroke="${color.get(d)}" stroke-width="${destacado === d ? 4.5 : 2.5}" stroke-linecap="round" opacity="${atenuar ? 0.15 : 1}" style="transition:opacity .3s"/>`;
      })
      .join("");
    lienzo.innerHTML = svg(W, H, bandas + rejillaY(y, m, W) + ejeTramos(franjas, (f) => x(f)!, H - m.b, estrecho) + lineas, `Gráfico de líneas: personas que ${verbo} por la entrada principal cada hora en cada día de conteo`);
    lienzo.append(tablaAccesible(`Personas que ${verbo} cada hora`, ["Día de conteo", ...franjas, "Total"], visibles.map((d) => [nombreDia(d), ...d.franjas.map((f) => f[campo] ?? "sin dato"), total(d, campo)])));

    const orden = visibles.slice().sort((a, b) => ORDEN_MESES.indexOf(a.periodo) - ORDEN_MESES.indexOf(b.periodo) || a.tipo_dia.localeCompare(b.tipo_dia));
    leyenda.innerHTML = orden
      .map((d, k) => `<li><button type="button" aria-pressed="${destacado === d}" data-k="${k}"><span class="muestra" style="--c:${color.get(d)}"></span>${esc(d.periodo)}${tipo === "Todos" ? (d.tipo_dia === "Pico" ? " · alta afluencia" : " · baja afluencia") : ""} · ${total(d, campo).toLocaleString("es-ES")}${incompleto(d, campo) ? "*" : ""}</button></li>`)
      .join("");
    leyenda.querySelectorAll<HTMLButtonElement>("button").forEach((b) =>
      b.addEventListener("click", () => {
        const d = orden[Number(b.dataset.k)];
        destacado = destacado === d ? null : d;
        dibujar();
      }),
    );
  };

  conSelector(selector, (t) => {
    tipo = t;
    destacado = null;
    dibujar();
  });
  dibujar();
  alRedimensionar(lienzo, dibujar);
}

// Entradas frente a salidas en un día medio y el balance acumulado (quienes siguen dentro).
// Solo días con las salidas completas: al de baja afluencia de diciembre/enero le faltan las de la mañana.
function graficoBalance(dias: Dia[]) {
  const lienzo = document.getElementById("grafico-balance");
  const resumen = document.querySelector("[data-balance-resumen]");
  const selector = document.querySelector("[data-selector-balance]");
  if (!lienzo || !selector) return;
  const franjas = dias[0].franjas.map((f) => f.franja);
  let tipo: Tipo = "Todos";

  const dibujar = () => {
    const usados = dias.filter((d) => (tipo === "Todos" || d.tipo_dia === tipo) && !incompleto(d, "salidas"));
    const media = (campo: Campo, i: number) => usados.reduce((a, d) => a + (d.franjas[i][campo] ?? 0), 0) / usados.length;
    const filas = franjas.map((f, i) => ({ f, e: media("entradas", i), s: media("salidas", i) }));
    let acumulado = 0;
    const dentro = filas.map((r) => (acumulado += r.e - r.s));
    const W = Math.max(320, lienzo.clientWidth || 1000), estrecho = W < 640;
    const m = margen(estrecho), H = estrecho ? 404 : 440;
    const x = scaleBand(franjas, [m.l, W - m.r]).padding(0.22);
    const sub = scaleBand(["e", "s"], [0, x.bandwidth()]).padding(0.08);
    const yMax = Math.ceil(Math.max(...filas.map((r) => Math.max(r.e, r.s)), ...dentro) / 50) * 50;
    const y = scaleLinear([0, yMax], [H - m.b, m.t]);
    const centro = (f: string) => x(f)! + x.bandwidth() / 2;
    const barras = filas
      .map((r) => {
        const barra = (k: "e" | "s", v: number, c: string, nombre: string) =>
          `<rect x="${x(r.f)! + sub(k)!}" y="${y(v)}" width="${sub.bandwidth()}" height="${y(0) - y(v)}" rx="3" fill="${c}"><title>${esc(r.f)} · ${nombre}: ${Math.round(v)} personas (media)</title></rect>`;
        return barra("e", r.e, "var(--azul)", "entran") + barra("s", r.s, "var(--acento-oscuro)", "salen");
      })
      .join("");
    const curva = line<number>().x((_, i) => centro(franjas[i])).y((v) => y(v)).curve(curveMonotoneX);
    const puntos = dentro.map((v, i) => `<circle cx="${centro(franjas[i])}" cy="${y(v)}" r="3.5" fill="var(--tinta)"><title>${esc(franjas[i])} · siguen dentro: ${Math.round(v)}</title></circle>`).join("");
    const final = dentro.at(-1)!;
    lienzo.innerHTML = svg(
      W, H,
      rejillaY(y, m, W) + barras + `<path d="${curva(dentro)}" fill="none" stroke="var(--tinta)" stroke-width="2.5" stroke-dasharray="6 4"/>` + puntos +
        ejeTramos(franjas, centro, H - m.b, estrecho) +
        `<text x="${centro(franjas.at(-1)!)}" y="${y(final) - 12}" text-anchor="end" font-size="13" font-weight="650" fill="var(--tinta)">${Math.round(final)} siguen dentro</text>`,
      "Gráfico de barras: media de personas que entran y salen en cada tramo horario, con el balance acumulado de quienes siguen dentro",
    );
    lienzo.append(tablaAccesible("Entradas, salidas y permanencia en un día medio", ["Tramo", "Entran", "Salen", "Siguen dentro"], filas.map((r, i) => [r.f, Math.round(r.e), Math.round(r.s), Math.round(dentro[i])])));
    if (resumen) {
      const e = filas.reduce((a, r) => a + r.e, 0), s = filas.reduce((a, r) => a + r.s, 0);
      const cual = tipo === "Pico" ? " de alta afluencia" : tipo === "Valle" ? " de baja afluencia" : "";
      resumen.innerHTML = `En un día medio${cual} entran <strong>${Math.round(e).toLocaleString("es-ES")}</strong> personas y salen <strong>${Math.round(s).toLocaleString("es-ES")}</strong> por la entrada principal. A las 18:30 siguen dentro unas <strong>${Math.round(final).toLocaleString("es-ES")}</strong>, o se fueron por otros caminos.`;
    }
  };
  conSelector(selector, (t) => {
    tipo = t;
    dibujar();
  });
  dibujar();
  alRedimensionar(lienzo, dibujar);
}

function graficoReposo(dias: Dia[], LIMITE: number, zona: string) {
  const lienzo = document.getElementById("grafico-reposo");
  if (!lienzo) return;
  const W = Math.max(320, lienzo.clientWidth || 1000), estrecho = W < 640;
  const H = estrecho ? 360 : 440, m = { t: 30, r: 12, b: estrecho ? 64 : 48, l: 40 };
  const corto = (mes: string) => mes.split("/").map((m) => m.slice(0, 3)).join("–");
  const maxDia = (d: Dia) => max(d.franjas, (f) => f.reposo ?? 0);
  const x = scaleBand(ORDEN_MESES, [m.l, W - m.r]).padding(0.28);
  const sub = scaleBand(["Valle", "Pico"], [0, x.bandwidth()]).padding(0.12);
  const y = scaleLinear([0, Math.ceil(Math.max(LIMITE, ...dias.map(maxDia)) / 20) * 20], [H - m.b, m.t]);
  const rejilla = y.ticks(8).map((v) => `<g class="eje"><line x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}"/><text x="${m.l - 10}" y="${y(v) + 4}" text-anchor="end">${v}</text></g>`).join("");
  const barras = dias
    .map((d) => {
      const v = maxDia(d);
      const bx = x(d.periodo)! + sub(d.tipo_dia)!;
      const supera = v > LIMITE;
      const c = d.tipo_dia === "Pico" ? "var(--acento-oscuro)" : "var(--azul)";
      return `<rect x="${bx}" y="${y(v)}" width="${sub.bandwidth()}" height="${y(0) - y(v)}" rx="5" fill="${c}" opacity="${supera ? 1 : 0.55}"><title>${esc(d.periodo)} · ${d.tipo_dia === "Pico" ? "día de alta afluencia" : "día de baja afluencia"}: ${v} personas</title></rect>
        ${supera ? `<text x="${bx + sub.bandwidth() / 2}" y="${y(v) - 8}" text-anchor="middle" font-size="${estrecho ? 12 : 15}" font-weight="700" fill="var(--acento-oscuro)">${v}</text>` : ""}`;
    })
    .join("");
  const ejeX = ORDEN_MESES.map((p) => {
    const cx = x(p)! + x.bandwidth() / 2;
    return estrecho
      ? `<g class="eje"><text x="${cx}" y="${H - m.b + 14}" text-anchor="end" transform="rotate(-40 ${cx} ${H - m.b + 14})">${esc(corto(p))}</text></g>`
      : `<g class="eje"><text x="${cx}" y="${H - m.b + 24}" text-anchor="middle">${esc(p)}</text></g>`;
  }).join("");
  const limite = `<line x1="${m.l}" x2="${W - m.r}" y1="${y(LIMITE)}" y2="${y(LIMITE)}" stroke="var(--tinta)" stroke-width="2.5" stroke-dasharray="8 6"/>
    ${estrecho ? "" : `<text x="${m.l + 6}" y="${y(LIMITE) - 10}" text-anchor="start" font-size="${estrecho ? 12 : 14}" font-weight="650" fill="var(--tinta)">Capacidad: ${LIMITE} personas a la vez</text>`}`;
  lienzo.innerHTML = svg(W, H, rejilla + barras + ejeX + limite, `Gráfico de barras: máximo de personas a la vez en ${zona.toLowerCase()} en cada día de conteo, frente a su capacidad de ${LIMITE}`);
  lienzo.append(tablaAccesible(`Máximo de personas a la vez en ${zona.toLowerCase()} (capacidad: ${LIMITE})`, ["Día de conteo", "Máximo", "¿Supera la capacidad?"], dias.map((d) => [nombreDia(d), maxDia(d), maxDia(d) > LIMITE ? "Sí" : "No"])));
  if (!lienzo.dataset.observado) {
    lienzo.dataset.observado = "1";
    let ancho = lienzo.clientWidth;
    new ResizeObserver(() => lienzo.clientWidth !== ancho && ((ancho = lienzo.clientWidth), graficoReposo(dias, LIMITE, zona))).observe(lienzo);
  }
}
