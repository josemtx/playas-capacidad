// Utilidades de geometría para los mapas (ligeras: no cargan MapLibre).
export type Caja = [number, number, number, number];
export const cajaDe = (coords: number[][]): Caja =>
  coords.reduce<Caja>((c, [x, y]) => [Math.min(c[0], x), Math.min(c[1], y), Math.max(c[2], x), Math.max(c[3], y)], [Infinity, Infinity, -Infinity, -Infinity]);

// Todas las coordenadas de una geometría (Polygon, MultiPolygon, LineString, GeometryCollection…).
export const coordenadas = (g: { coordinates?: unknown; geometries?: { coordinates?: unknown }[] }): number[][] => {
  const out: number[][] = [];
  const recorrer = (x: unknown): void => {
    if (Array.isArray(x) && typeof x[0] === "number") out.push(x as number[]);
    else if (Array.isArray(x)) x.forEach(recorrer);
  };
  recorrer(g.coordinates);
  g.geometries?.forEach((h) => recorrer(h.coordinates));
  return out;
};

// MapLibre (≈ 1 MB) solo se descarga cuando un mapa se acerca a la pantalla (auditoría H-30).
export const cargarMapa = () => import("./mapa-gl.ts");
