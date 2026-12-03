// Plano esquemático de las zonas de una playa, en SVG, para el formulario: unos pocos KB en lugar
// del mapa 3D (1 MB), que en la arena y con mala cobertura no llegaría. Se dibuja desde
// unidades.geojson y los colores de capacidad.json; cada zona lleva su código, el mismo que en la
// lista del formulario (el color nunca va solo).
import type { ConfigPlaya } from "../src/nucleo/config.ts";

type Punto = [number, number];
const ANCHO = 320, MARGEN = 10;

// Douglas-Peucker: quita los puntos que se apartan menos de `tolerancia` de la línea.
function simplificar(puntos: Punto[], tolerancia: number): Punto[] {
  if (puntos.length < 3) return puntos;
  const [a, b] = [puntos[0], puntos[puntos.length - 1]];
  const largo = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  let lejos = 0, indice = 0;
  for (let i = 1; i < puntos.length - 1; i++) {
    const d = Math.abs((b[0] - a[0]) * (a[1] - puntos[i][1]) - (a[0] - puntos[i][0]) * (b[1] - a[1])) / largo;
    if (d > lejos) [lejos, indice] = [d, i];
  }
  if (lejos <= tolerancia) return [a, b];
  return [...simplificar(puntos.slice(0, indice + 1), tolerancia).slice(0, -1), ...simplificar(puntos.slice(indice), tolerancia)];
}

// Un anillo empieza y acaba en el mismo punto: se parte por el punto más lejano y se simplifica cada mitad.
export function simplificarAnillo(anillo: Punto[], tolerancia: number): Punto[] {
  let lejos = 0, indice = 0;
  anillo.forEach((p, i) => {
    const d = Math.hypot(p[0] - anillo[0][0], p[1] - anillo[0][1]);
    if (d > lejos) [lejos, indice] = [d, i];
  });
  return [...simplificar(anillo.slice(0, indice + 1), tolerancia).slice(0, -1), ...simplificar(anillo.slice(indice), tolerancia)];
}

export const area = (anillo: Punto[]) => Math.abs(anillo.reduce((s, p, i) => s + p[0] * anillo[(i + 1) % anillo.length][1] - anillo[(i + 1) % anillo.length][0] * p[1], 0) / 2);
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function svgZonas({ playa, capacidad, unidades }: ConfigPlaya): string {
  // Anillos exteriores de cada unidad, en metros aproximados (proyección plana alrededor de la playa).
  const kx = Math.cos((playa.centro[1] * Math.PI) / 180);
  const zonas = unidades.features.map((f) => {
    const poligonos = (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates) as Punto[][][];
    return { codigo: f.properties.codigo, anillos: poligonos.map((p) => p[0].map(([lon, lat]): Punto => [lon * kx, -lat])) };
  });
  // Encuadre: todas las unidades menos las que se salen (p. ej. una pista muy larga), que quedan recortadas.
  const dentro = zonas.filter((z) => !playa.encuadreSin?.includes(z.codigo)).flatMap((z) => z.anillos.flat());
  const xs = dentro.map((p) => p[0]), ys = dentro.map((p) => p[1]);
  const [x0, y0] = [Math.min(...xs), Math.min(...ys)];
  const escala = (ANCHO - 2 * MARGEN) / (Math.max(...xs) - x0 || 1);
  const alto = Math.round((Math.max(...ys) - y0) * escala + 2 * MARGEN);
  const pantalla = ([x, y]: Punto): Punto => [(x - x0) * escala + MARGEN, (y - y0) * escala + MARGEN];
  const n = (v: number) => String(Math.round(v * 10) / 10);

  const dibujos = zonas
    .map((z) => {
      const anillos = z.anillos.map((a) => simplificarAnillo(a.map(pantalla), 0.6)).filter((a) => a.length > 3);
      const mayor = [...anillos].sort((a, b) => area(b) - area(a))[0] ?? [];
      // Etiqueta: en el centro de la caja del anillo mayor, dentro del encuadre.
      const cx = Math.min(ANCHO - 12, Math.max(12, (Math.min(...mayor.map((p) => p[0])) + Math.max(...mayor.map((p) => p[0]))) / 2));
      const cy = Math.min(alto - 8, Math.max(14, (Math.min(...mayor.map((p) => p[1])) + Math.max(...mayor.map((p) => p[1]))) / 2));
      const color = capacidad.unidades.find((u) => u.codigo === z.codigo)?.color ?? "#dbe0e8"; // --linea (src/tokens.css)
      const d = anillos.map((a) => `M${a.map((p) => `${n(p[0])} ${n(p[1])}`).join("L")}Z`).join("");
      return { ...z, d, cx, cy, color, area: anillos.reduce((s, a) => s + area(a), 0) };
    })
    .filter((z) => z.d)
    .sort((a, b) => b.area - a.area); // las pequeñas, encima

  return [
    // data-proyeccion: para pasar un punto tocado en el plano a longitud y latitud (reporte de conflictos).
    `<svg class="enc-plano" viewBox="0 0 ${ANCHO} ${alto}" width="${ANCHO}" height="${alto}" aria-hidden="true" focusable="false" data-proyeccion="${[kx, x0, y0, escala, MARGEN].join(" ")}">`,
    ...dibujos.map((z) => `<path data-zona="${esc(z.codigo)}" d="${z.d}" fill="${esc(z.color)}" />`),
    ...dibujos.map((z) => `<text x="${n(z.cx)}" y="${n(z.cy)}" data-zona="${esc(z.codigo)}">${esc(z.codigo)}</text>`),
    "</svg>",
  ].join("");
}
