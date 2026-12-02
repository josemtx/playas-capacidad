// Reporte ciudadano de conflictos (B-17, ADR-020), sin DOM: lo que la página necesita saber y lo
// que se envía a la base (reportar(), migración 0013, que lo vuelve a comprobar todo).

export type DatosReporte = {
  playa: { id: string; nombre: string; municipio: string; isla: string };
  abierto: boolean;
  avisos: { nombre: string; url: string } | null; // canal municipal de avisos (p. ej. LPGC Avisa)
  categorias: { codigo: string; nombre: string; sensible: boolean }[];
  unidades: { codigo: string; nombre: string; color: string }[];
  api: { url: string; clave: string } | null;
};

// Argumentos de reportar(): nunca la hora, solo el día; el punto es el del problema, no el de quien reporta.
export type EnvioReporte = {
  playa: string;
  categoria: string;
  unidad: string;
  dia: string;
  envio: string;
  texto: string | null;
  lon: number | null;
  lat: number | null;
  canal: null;
  foto: string | null; // JPEG limpio, en base64
};

export const MAX_TEXTO = 280;

// Punto tocado en el plano de zonas (coordenadas del SVG) → longitud y latitud. La proyección la deja
// el generador en el propio SVG (data-proyeccion: kx x0 y0 escala margen; scripts/mapa-zonas.ts).
export function lonLatDe(proyeccion: string, x: number, y: number): [number, number] {
  const [kx, x0, y0, escala, margen] = proyeccion.split(" ").map(Number);
  const lon = ((x - margen) / escala + x0) / kx, lat = -((y - margen) / escala + y0);
  return [Math.round(lon * 1e6) / 1e6, Math.round(lat * 1e6) / 1e6];
}

// Lo contrario: dónde cae en el plano un punto (lon, lat). Lo usa el panel de gestión.
export function xyDe(proyeccion: string, lon: number, lat: number): [number, number] {
  const [kx, x0, y0, escala, margen] = proyeccion.split(" ").map(Number);
  return [(lon * kx - x0) * escala + margen, (-lat - y0) * escala + margen];
}

// ¿Lleva el bloque EXIF (cámara, fecha, GPS)? La base lo rechaza; la página no debería enviarlo nunca.
export const conExif = (jpeg: Uint8Array) => {
  const marca = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00]; // «Exif\0\0»
  return jpeg.some((_, i) => marca.every((b, k) => jpeg[i + k] === b));
};
