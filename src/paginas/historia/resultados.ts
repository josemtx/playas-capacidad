// Cifras clave y destacados de la última campaña, los mismos que en el panel de datos: en la
// historia de una playa y en su ficha. Se montan al acercarse a la pantalla.
import { cuestionario } from "../../datos/playas.ts";
import { alAcercarse } from "../../web/comun.ts";
import { definir } from "../panel/definicion.ts";
import { dibujarKpis, dibujarTarjetas, h } from "../panel/dibujo.ts";
import type { Contexto } from "./contexto.ts";

const DESTACADOS = ["percepcion-zonas", "que-es-lo-que-mas-valoran", "como-valoran-cada-servicio"];
const mesAnio = (fecha: string) => new Date(`${fecha}T12:00:00`).toLocaleDateString("es-ES", { month: "long", year: "numeric" });

export function resultados({ ag, config }: Contexto) {
  if (!ag) return;
  let panel: ReturnType<typeof definir> | null = null;
  const elPanel = () => (panel ??= definir(ag, config, cuestionario(ag.campana.cuestionario)));
  const kpis = document.querySelector("[data-kpis]"), destacados = document.querySelector("[data-destacados]");
  if (kpis)
    alAcercarse(kpis, () => {
      dibujarKpis(kpis, elPanel().kpis);
      document.querySelector("[data-fuente]")?.append(h("p", "fuente-vivo", `${ag.campana.nombre} · ${mesAnio(ag.campana.inicio)} – ${ag.campana.fin ? mesAnio(ag.campana.fin) : "en curso"}`));
    });
  if (destacados)
    alAcercarse(destacados, () => {
      const todas = elPanel().bloques.flatMap((b) => b.tarjetas);
      dibujarTarjetas(destacados, DESTACADOS.map((t) => todas.find((x) => x.id === t)).filter((t) => !!t));
    });
}
