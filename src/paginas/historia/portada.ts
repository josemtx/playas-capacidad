// Portada (en pantallas anchas): vuelo desde la isla hasta la playa sobre la ortofoto en directo, y
// después un giro lento de cámara (se pausa cuando la portada no se ve).
import { esMovil, movimientoReducido } from "../../web/comun.ts";
import { cargarMapa } from "../../web/mapa.ts";
import type { Contexto } from "./contexto.ts";

export async function portada({ config, historia }: Contexto) {
  const cont = document.getElementById("mapa-portada");
  // En el móvil, la portada es una imagen fija (la página de cada playa la pone con CSS): así no se
  // descargan MapLibre ni las teselas para un fondo que va detrás de un velo.
  if (!cont || !historia || esMovil()) return;
  const { MapaGL, estiloOrto, vigilarOrto } = await cargarMapa();
  const { desde, hasta } = historia.portada;
  const destino = { center: config.playa.centro, ...hasta };
  const mapa = new MapaGL({
    container: cont,
    style: estiloOrto(),
    locale: { "Map.Title": `Mapa de ${config.playa.nombre}` },
    center: desde.centro,
    zoom: desde.zoom,
    interactive: false,
    attributionControl: false,
    fadeDuration: 0,
  });
  vigilarOrto(mapa);

  let visible = true;
  let girando = false;
  const girar = () => {
    if (!visible || girando || movimientoReducido()) return;
    girando = true;
    mapa.easeTo({ bearing: mapa.getBearing() - 4, duration: 6000, easing: (t: number) => t });
    mapa.once("moveend", () => {
      girando = false;
      girar();
    });
  };
  mapa.once("load", () => {
    if (movimientoReducido()) return void mapa.jumpTo(destino);
    mapa.flyTo({ ...destino, duration: 9000, curve: 1.6, essential: true });
    mapa.once("moveend", girar);
  });
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible) girar(); // al salir de pantalla, el tramo en curso termina y no se encadena otro
  }).observe(cont);
}
