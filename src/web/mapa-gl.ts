// MapLibre y el estilo base de los mapas: la ortofoto de GRAFCAN servida en directo por WMS
// (EPSG:3857). Este módulo se carga bajo demanda (cargarMapa() en mapa.ts).
// [Pendiente B-25] Licencia de uso de la ortofoto, teselas propias y respaldo si el servicio cae.
import "maplibre-gl/dist/maplibre-gl.css";
import { addProtocol, Map as MapaGL, Marker, NavigationControl, setWorkerUrl, type StyleSpecification } from "maplibre-gl";
// MapLibre 6 necesita la URL de su worker; Vite lo empaqueta en un único archivo.
import urlWorker from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { mapa as fotoFija } from "../../config/web/web.json";
import urlFotoFija from "../../config/web/img/mapa.webp?url";

export { MapaGL, Marker, NavigationControl };
export type { ExpressionSpecification, GeoJSONSource, GeoJSONSourceSpecification, MapLayerMouseEvent } from "maplibre-gl";

setWorkerUrl(urlWorker);

const WMS =
  "https://idecan1.grafcan.es/ServicioWMS/Ortofoto?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=ortofoto&STYLES=&CRS=EPSG:3857" +
  "&BBOX={bbox-epsg-3857}&WIDTH=512&HEIGHT=512&FORMAT=image/jpeg";

// Fuera de la costa la ortofoto no tiene datos y llega en negro, con bordes en escalera.
// Este protocolo recibe cada tesela, vuelve transparentes esos píxeles negros y deja ver
// debajo un mar continuo del mismo tono que el de la ortofoto (rgb 23, 38, 54).
const MAR = "#172636";
addProtocol("orto", async (peticion, cancelar) => {
  const r = await fetch(peticion.url.slice("orto://".length), { signal: cancelar.signal });
  const mapa = await createImageBitmap(await r.blob());
  const lienzo = new OffscreenCanvas(mapa.width, mapa.height);
  const ctx = lienzo.getContext("2d")!;
  ctx.drawImage(mapa, 0, 0);
  const img = ctx.getImageData(0, 0, mapa.width, mapa.height);
  const px = new Uint32Array(img.data.buffer); // ABGR (little-endian)
  for (let i = 0; i < px.length; i++) {
    const v = px[i];
    if ((v & 255) < 18 && ((v >> 8) & 255) < 18 && ((v >> 16) & 255) < 18) px[i] = 0;
  }
  ctx.putImageData(img, 0, 0);
  const blob = await lienzo.convertToBlob({ type: "image/webp", quality: 0.9 });
  return { data: await blob.arrayBuffer() };
});

// Respaldo si GRAFCAN no responde: si fallan las primeras teselas y no ha llegado ninguna, se pone debajo
// la foto aérea fija de la web (más borrosa, pero en su sitio), y las zonas, puntos y rutas siguen encima.
// Cada mapa lo activa con vigilarOrto(mapa). [Pendiente B-25] Teselas propias: esto es solo el respaldo.
export function vigilarOrto(mapa: MapaGL) {
  let llegadas = 0, fallos = 0;
  mapa.on("sourcedata", (e) => { if (e.sourceId === "orto" && e.tile) llegadas++; });
  mapa.on("error", (e) => {
    if (llegadas || (e as { sourceId?: string }).sourceId !== "orto" || ++fallos < 3 || mapa.getSource("respaldo")) return;
    const [oeste, sur, este, norte] = fotoFija.bbox;
    mapa.addSource("respaldo", { type: "image", url: urlFotoFija, coordinates: [[oeste, norte], [este, norte], [este, sur], [oeste, sur]] });
    mapa.addLayer({ id: "respaldo", type: "raster", source: "respaldo" }, "orto");
    const cont = mapa.getContainer();
    cont.classList.add("sin-orto");
    const aviso = document.createElement("p");
    aviso.className = "aviso-orto";
    aviso.setAttribute("role", "status");
    aviso.textContent = "Foto aérea de respaldo: el servicio de GRAFCAN no responde ahora mismo.";
    cont.append(aviso);
  });
}

export const estiloOrto = (): StyleSpecification => ({
  version: 8,
  sources: {
    orto: { type: "raster", tiles: [`orto://${WMS}`], tileSize: 512, bounds: [-18.4, 27.4, -13.2, 29.5], maxzoom: 19 },
  },
  sky: { "sky-color": "#0b1020", "horizon-color": "#22385a", "sky-horizon-blend": 0.6, "horizon-fog-blend": 0.4, "fog-color": MAR, "fog-ground-blend": 0.9 },
  layers: [
    { id: "fondo", type: "background", paint: { "background-color": MAR } },
    { id: "orto", type: "raster", source: "orto", paint: { "raster-fade-duration": 400 } },
  ],
});
