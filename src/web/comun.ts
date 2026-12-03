// Utilidades de las páginas: plantillas HTML seguras, apariciones al hacer scroll, pasos del
// scrollytelling y animaciones.

// --- Plantillas HTML con escape automático --------------------------------------------------
// html`<p>${texto}</p>` escapa todo lo que se interpola (como texto), salvo otro fragmento html``
// o una lista de fragmentos. Así ningún dato se interpreta nunca como HTML (auditoría H-06).
export class Html {
  constructor(readonly s: string) {}
}
const ESCAPE: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const valor = (v: unknown): string =>
  v instanceof Html ? v.s : Array.isArray(v) ? v.map(valor).join("") : v === null || v === undefined || v === false ? "" : String(v).replace(/[&<>"']/g, (c) => ESCAPE[c]);
export const html = (partes: TemplateStringsArray, ...valores: unknown[]) => new Html(partes.reduce((a, p, i) => a + valor(valores[i - 1]) + p));
export const poner = (el: Element, h: Html) => {
  el.innerHTML = h.s;
};

export const BASE = import.meta.env.BASE_URL;
export const movimientoReducido = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
export const esMovil = () => matchMedia("(max-width: 860px)").matches;
export const numeroES = (n: number) => Math.round(n).toLocaleString("es-ES", { useGrouping: true }).replace(/^(\d)(\d{3})$/, "$1.$2");
export const pct = (a: number, b: number) => `${Math.round((100 * a) / (b || 1))} %`;
export const lista = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} y ${xs.at(-1)}` : (xs[0] ?? ""));

// Titulares que aparecen palabra a palabra (solo texto escrito en la página, nunca datos).
export function partirPalabras(raiz: ParentNode = document) {
  raiz.querySelectorAll<HTMLElement>("[data-palabras]").forEach((el) => {
    let i = 0;
    const trozos = [...el.childNodes].flatMap((n): (string | Node)[] => (n.nodeName === "BR" ? [n] : (n.textContent ?? "").split(/\s+/).filter(Boolean)));
    el.replaceChildren(
      ...trozos.flatMap((t, k): (string | Node)[] => {
        if (typeof t !== "string") return [t];
        const fuera = document.createElement("span"), dentro = document.createElement("span");
        fuera.className = "palabra";
        dentro.style.transitionDelay = `${i++ * 70}ms`;
        dentro.textContent = t;
        fuera.append(dentro);
        return k < trozos.length - 1 && typeof trozos[k + 1] === "string" ? [fuera, " "] : [fuera];
      }),
    );
    el.setAttribute("data-revelar", "");
  });
}

// Aparición suave de todo lo marcado con data-revelar.
export function revelar() {
  document.documentElement.classList.add("js"); // a partir de aquí se oculta lo que aún no se ha visto
  const io = new IntersectionObserver(
    (entradas) => entradas.forEach((e) => e.isIntersecting && (e.target.classList.add("visible"), io.unobserve(e.target))),
    { rootMargin: "0px 0px -12% 0px" },
  );
  document.querySelectorAll("[data-revelar]").forEach((el) => io.observe(el));
}

// Pasos de un scrollytelling: avisa cuando un paso cruza el centro de la pantalla.
export function pasos(contenedor: Element, alCambiar: (indice: number) => void) {
  const items = [...contenedor.querySelectorAll<HTMLElement>(".paso")];
  let actual = -1;
  const io = new IntersectionObserver(
    (entradas) => {
      for (const e of entradas) {
        if (!e.isIntersecting) continue;
        const i = items.indexOf(e.target as HTMLElement);
        if (i === actual) continue;
        actual = i;
        items.forEach((el, k) => el.classList.toggle("paso--activo", k === i));
        alCambiar(i);
      }
    },
    { rootMargin: esMovil() ? "-68% 0px -27% 0px" : "-45% 0px -45% 0px" },
  );
  items.forEach((el) => io.observe(el));
}

// Ejecuta `crear` cuando el elemento se acerca a la pantalla (los mapas pesan: se cargan al llegar).
// El trabajo pesado (datos, gráficos y mapas), después del primer pintado y cuando el navegador
// esté libre: así no compite con lo primero que se ve (Lighthouse: tiempo de bloqueo).
export function trasPrimerPintado(hacer: () => void) {
  const libre = () => ("requestIdleCallback" in window ? requestIdleCallback(hacer, { timeout: 1500 }) : setTimeout(hacer, 300));
  try {
    new PerformanceObserver((lista, o) => {
      if (!lista.getEntriesByName("first-contentful-paint").length) return;
      o.disconnect();
      libre();
    }).observe({ type: "paint", buffered: true });
  } catch {
    addEventListener("load", libre, { once: true });
  }
}

export function alAcercarse(el: Element, crear: () => void) {
  const io = new IntersectionObserver(
    (e) => {
      if (e.some((x) => x.isIntersecting)) {
        io.disconnect();
        crear();
      }
    },
    { rootMargin: "150% 0px" },
  );
  io.observe(el);
}

// Interpolación animada (requestAnimationFrame) con easing suave.
export function animar(duracion: number, cada: (t: number) => void, alTerminar?: () => void) {
  if (movimientoReducido()) {
    cada(1);
    alTerminar?.();
    return () => {};
  }
  const t0 = performance.now();
  let id = 0;
  const paso = (ahora: number) => {
    const t = Math.min(1, (ahora - t0) / duracion);
    cada(1 - Math.pow(1 - t, 3));
    if (t < 1) id = requestAnimationFrame(paso);
    else alTerminar?.();
  };
  id = requestAnimationFrame(paso);
  return () => cancelAnimationFrame(id);
}
