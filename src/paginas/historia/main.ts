// Historia de una playa (<body data-playa="…">): portada, primera investigación (unidades, embudo
// y conteos), segunda investigación (cifras clave, procedencia y destacados), conflictos y propuesta.
// Aquí solo va lo necesario para pintar la portada y la navegación; el resto (secciones.ts, con los
// datos) se descarga después, y MapLibre, cuando un mapa se acerca a la pantalla.
import "../../estilos.css";
import { partirPalabras, revelar } from "../../web/comun.ts";

function navegacion() {
  // La barra de navegación se vuelve sólida al salir de la portada.
  const nav = document.querySelector("[data-nav]");
  const portadaEl = document.getElementById("inicio");
  if (nav && portadaEl)
    new IntersectionObserver(([e]) => nav.classList.toggle("nav--solida", !e.isIntersecting), { rootMargin: "-80px 0px 0px 0px" }).observe(portadaEl);
  // El menú marca el bloque por el que se va; en el móvil, su nombre aparece junto al logo.
  const enlaces = [...document.querySelectorAll<HTMLAnchorElement>('.nav__enlaces a[href^="#"]')];
  const bloques = enlaces.map((a) => document.querySelector<HTMLElement>(a.hash)).filter((el): el is HTMLElement => !!el);
  const nombreBloque = document.querySelector<HTMLElement>("[data-nav-bloque]");
  let actual = -1;
  const marcar = () => {
    const linea = innerHeight * 0.4;
    const i = bloques.reduce((k, el, j) => (el.getBoundingClientRect().top <= linea ? j : k), -1);
    if (i === actual) return;
    actual = i;
    enlaces.forEach((a, j) => (j === i ? a.setAttribute("aria-current", "location") : a.removeAttribute("aria-current")));
    if (nombreBloque) nombreBloque.textContent = i >= 0 ? enlaces[i].textContent : "";
  };
  addEventListener("scroll", () => requestAnimationFrame(marcar), { passive: true });
  marcar();
  // La línea del tiempo se dibuja según se avanza.
  const tiempo = document.querySelector<HTMLElement>("[data-linea]");
  if (tiempo) {
    const avanzar = () => {
      const r = tiempo.getBoundingClientRect();
      tiempo.style.setProperty("--avance", Math.min(1, Math.max(0, (innerHeight * 0.6 - r.top) / r.height)).toFixed(3));
    };
    addEventListener("scroll", avanzar, { passive: true });
    avanzar();
  }
}

const id = document.body.dataset.playa;
if (id) {
  partirPalabras();
  revelar();
  navegacion();
  // El resto, después del primer pintado y cuando el navegador esté libre: así no compite con la
  // portada por la red (MapLibre y los datos pesan más que toda la portada).
  const resto = () => import("./secciones.ts").then((m) => m.iniciar(id));
  const libre = () => ("requestIdleCallback" in window ? requestIdleCallback(resto, { timeout: 1500 }) : setTimeout(resto, 300));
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
