// Historia de una playa (<body data-playa="…">): portada, primera investigación (unidades, embudo
// y conteos), segunda investigación (cifras clave, procedencia y destacados), conflictos y propuesta.
// Aquí solo va lo necesario para pintar la portada; el resto (secciones.ts, con los
// datos) se descarga después, y MapLibre, cuando un mapa se acerca a la pantalla.
import "../../estilos.css";
import { partirPalabras, revelar, trasPrimerPintado } from "../../web/comun.ts";

function lineaDelTiempo() {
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
  lineaDelTiempo();
  // El resto, después del primer pintado: así no compite con la portada por la red (MapLibre y
  // los datos pesan más que toda la portada).
  trasPrimerPintado(() => import("./secciones.ts").then((m) => m.iniciar(id)));
}
