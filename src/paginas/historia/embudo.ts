// El embudo de un uso (en el Confital, la pasarela de madera): física → real → efectiva, con cada
// factor de corrección «comiéndose» puntos, y un simulador de «más servicios, más capacidad».
// Las cifras salen de la configuración (capacidad.json) con las funciones de src/nucleo/capacidad.ts.
import { capacidadEfectiva, capacidadFisica, capacidadRealPasoAPaso } from "../../nucleo/capacidad.ts";
import { s } from "../../graficos/graficos.ts";
import { animar, html, numeroES, pasos, poner } from "../../web/comun.ts";
import type { Contexto } from "./contexto.ts";

const COLS = 23;

export function embudo({ config, historia }: Contexto) {
  const cont = document.getElementById("embudo");
  const pasosEl = document.querySelector('[data-pasos="embudo"]');
  const uso = config.capacidad.unidades.flatMap((u) => u.usos).find((u) => u.id === historia?.embudo.uso);
  if (!cont || !pasosEl || !uso?.calculo) return;
  const { superficie, espacioPorPersona, factores } = uso.calculo;
  const TOTAL = capacidadFisica(superficie, espacioPorPersona);
  const ETAPAS = capacidadRealPasoAPaso(TOTAL, factores);
  const REAL = ETAPAS.at(-1) ?? TOTAL;
  const MANEJO = Math.round(uso.capacidadManejo * 100);
  const EFECTIVA = capacidadEfectiva(REAL, uso.capacidadManejo);
  // Las cifras del texto de la página salen del mismo cálculo.
  const cifras: Record<string, string> = { superficie: numeroES(superficie), espacio: numeroES(espacioPorPersona), ccf: numeroES(TOTAL), ccr: numeroES(REAL), cce: numeroES(EFECTIVA), manejo: `${MANEJO} %` };
  document.querySelectorAll<HTMLElement>("[data-embudo]").forEach((el) => (el.textContent = cifras[el.dataset.embudo!] ?? el.textContent));

  // Orden aleatorio estable en que «desaparecen» los puntos.
  const rango = Array.from({ length: TOTAL }, (_, i) => ({ i, r: (Math.sin(i * 12.9898) * 43758.5453) % 1 }))
    .sort((a, b) => a.r - b.r)
    .reduce<number[]>((acc, o, k) => ((acc[o.i] = k), acc), []);
  const c = 24;
  const puntos = rango.map((r, i) => s("circle", { "data-r": r, cx: (i % COLS) * c + c / 2, cy: Math.floor(i / COLS) * c + c / 2, r: 8 }) as SVGCircleElement);
  const svg = s("svg", { viewBox: `0 0 ${COLS * c} ${Math.ceil(TOTAL / COLS) * c}`, role: "img", "aria-label": "Cada punto es una persona" }, ...puntos);
  poner(cont, html`<div aria-live="polite"><div class="embudo__cifra" data-cifra>${TOTAL}</div><p class="embudo__etiqueta" data-etiqueta>personas · capacidad de carga física</p></div>`);
  cont.prepend(svg);
  const cifra = cont.querySelector<HTMLElement>("[data-cifra]")!;
  const etiqueta = cont.querySelector<HTMLElement>("[data-etiqueta]")!;

  const lista = pasosEl.querySelector("[data-factores]");
  if (lista) poner(lista, html`${factores.map((x, k) => html`<li data-factor="${k}"><span aria-hidden="true">${x.icono ?? ""}</span><span>${x.nombre}</span><b>−${Math.round((1 - x.conserva) * 100)} %</b></li>`)}`);

  let mostrado = TOTAL;
  let cancelar = () => {};
  const pintar = (vivos: number, extra = 0) => {
    puntos.forEach((p) => {
      const r = Number(p.dataset.r);
      p.style.fill = r < vivos ? "var(--azul)" : r < vivos + extra ? "var(--exito)" : "var(--linea)";
      p.style.transition = `fill .5s ${(r % 40) * 10}ms`;
    });
  };
  const contar = (hasta: number, texto: string, clase = "") => {
    const desde = mostrado;
    cancelar();
    etiqueta.textContent = texto;
    cifra.className = `embudo__cifra ${clase}`;
    cancelar = animar(700, (t) => {
      mostrado = Math.round(desde + (hasta - desde) * t);
      cifra.textContent = String(mostrado);
    });
  };

  let temporizadores: number[] = [];
  const limpiar = () => {
    temporizadores.forEach(clearTimeout);
    temporizadores = [];
    lista?.querySelectorAll("li").forEach((li) => li.classList.remove("activo"));
  };

  const deslizador = pasosEl.querySelector<HTMLInputElement>("[data-gestion]");
  const valor = pasosEl.querySelector<HTMLElement>("[data-gestion-valor]");
  if (deslizador) {
    deslizador.min = deslizador.value = String(MANEJO);
    if (valor) valor.textContent = `${MANEJO} %`;
  }
  const simular = () => {
    const p = Number(deslizador?.value ?? MANEJO);
    if (valor) valor.textContent = `${p} %`;
    const n = capacidadEfectiva(REAL, p / 100);
    pintar(EFECTIVA, n - EFECTIVA);
    contar(n, p === MANEJO ? "personas a la vez con los servicios actuales" : `personas a la vez si los servicios cubrieran el ${p} %`, p === MANEJO ? "embudo__cifra--efectiva" : "embudo__cifra--simulada");
  };
  deslizador?.addEventListener("input", simular);

  pasos(pasosEl, (i) => {
    limpiar();
    if (i === 0) {
      pintar(TOTAL);
      contar(TOTAL, "personas · capacidad de carga física");
    } else if (i === 1) {
      // Cada factor se come su parte, uno detrás de otro.
      ETAPAS.forEach((n, k) =>
        temporizadores.push(
          window.setTimeout(() => {
            lista?.querySelectorAll("li").forEach((li, j) => li.classList.toggle("activo", j === k));
            pintar(n);
            contar(n, k === ETAPAS.length - 1 ? "personas · capacidad de carga real" : factores[k].nombre.toLowerCase());
          }, k * 900),
        ),
      );
    } else if (i === 2) {
      pintar(EFECTIVA);
      contar(EFECTIVA, "personas a la vez · capacidad de carga efectiva", "embudo__cifra--efectiva");
    } else simular();
  });
}
