// Panel de datos de una playa (<body data-playa="…">): cifras clave y un bloque por pestaña.
import "../../estilos.css";
import { agregadosPlaya, configPlaya, cuestionario } from "../../datos/playas.ts";
import { definir } from "./definicion.ts";
import { dibujarBloque, dibujarKpis, h } from "./dibujo.ts";

const mesAnio = (fecha: string) => new Date(`${fecha}T12:00:00`).toLocaleDateString("es-ES", { month: "long", year: "numeric" });
const diaMesAnio = (fecha: string) => new Date(`${fecha}T12:00:00`).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" });

function iniciar() {
  const id = document.body.dataset.playa!;
  const config = configPlaya(id), ag = agregadosPlaya(id);
  const vista = document.querySelector<HTMLElement>("[data-vista]")!, pestanas = document.querySelector<HTMLElement>("[data-pestanas]")!;
  // Sin datos no hay apartados que elegir; el aviso es un encabezado (el pie usa h3: orden de encabezados).
  if (!ag) {
    pestanas.hidden = true;
    return void vista.append(h("h2", "contenedor titular titular--bloque", "Todavía no hay datos publicados de esta playa."));
  }
  const panel = definir(ag, config, cuestionario(ag.campana.cuestionario));
  dibujarKpis(document.querySelector("[data-kpis]")!, panel.kpis);
  document.querySelector("[data-fuente]")!.append(h("p", "fuente-vivo", `${ag.campana.nombre} · ${mesAnio(ag.campana.inicio)} – ${ag.campana.fin ? mesAnio(ag.campana.fin) : "en curso"}`));
  // Con la campaña en curso, las cifras cambian por tandas de 10 respuestas (ADR-018).
  if (ag.campana.actualizado) document.querySelector("[data-fuente]")!.append(h("p", "fuente-vivo", `Actualizado el ${diaMesAnio(ag.campana.actualizado)}. Cada cifra se pone al día cuando suma 10 respuestas nuevas.`));

  const botones = [...pestanas.querySelectorAll<HTMLButtonElement>("[data-pestana]")];
  const mostrar = (bid: string) => {
    const b = panel.bloques.find((x) => x.id === bid) ?? panel.bloques[0];
    for (const boton of botones) {
      const elegida = boton.dataset.pestana === b.id;
      boton.setAttribute("aria-selected", String(elegida));
      boton.tabIndex = elegida ? 0 : -1; // patrón ARIA de pestañas: solo la elegida entra en el orden del tabulador
    }
    vista.setAttribute("aria-labelledby", `pestana-${b.id}`);
    document.querySelector("[data-anuncio]")!.textContent = `Mostrando: ${botones.find((x) => x.dataset.pestana === b.id)?.textContent ?? ""}`;
    // En el móvil la fila de pestañas se desliza: se centra la elegida.
    const fila = pestanas.querySelector<HTMLElement>(".pestanas__fila")!, elegida = botones.find((x) => x.dataset.pestana === b.id);
    if (elegida) fila.scrollLeft = elegida.offsetLeft - fila.offsetLeft - (fila.clientWidth - elegida.offsetWidth) / 2;
    vista.replaceChildren();
    dibujarBloque(vista, b);
  };
  const elegir = (b: HTMLButtonElement) => {
    history.replaceState(null, "", `#${b.dataset.pestana}`);
    mostrar(b.dataset.pestana!);
  };
  pestanas.addEventListener("click", (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>("[data-pestana]");
    if (!b) return;
    elegir(b);
    pestanas.scrollIntoView({ block: "start" }); // suave o no, según la hoja de estilos (respeta «reducir movimiento»)
  });
  // Flechas, Inicio y Fin mueven el foco y eligen la pestaña (patrón ARIA de pestañas).
  pestanas.addEventListener("keydown", (e) => {
    const i = botones.indexOf(document.activeElement as HTMLButtonElement);
    const destino = i < 0 ? undefined : { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: botones.length - 1 }[e.key];
    if (destino === undefined) return;
    e.preventDefault();
    const b = botones[(destino + botones.length) % botones.length];
    b.focus();
    elegir(b);
  });
  addEventListener("hashchange", () => mostrar(location.hash.slice(1)));
  mostrar(location.hash.slice(1));
  // Si se llega con un apartado en la dirección (datos/#sensacion), se baja hasta él.
  if (location.hash) pestanas.scrollIntoView({ block: "start" });
}

if (document.body.dataset.playa) iniciar();
