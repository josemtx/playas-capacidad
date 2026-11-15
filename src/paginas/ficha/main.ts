// Ficha genérica de una playa sin historia propia (<body data-playa="…">). Aquí solo va lo necesario
// para pintar la cabecera; las secciones (secciones.ts, con los datos) se descargan después del
// primer pintado, y MapLibre, cuando el mapa se acerca a la pantalla.
import "../../estilos.css";
import { revelar, trasPrimerPintado } from "../../web/comun.ts";

const id = document.body.dataset.playa;
if (id) {
  revelar();
  trasPrimerPintado(() => import("./secciones.ts").then((m) => m.iniciar(id)));
}
