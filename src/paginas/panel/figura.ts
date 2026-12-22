// Dibuja en PDF (A4 apaisado, todo vectorial) las láminas del artículo: situación, mapa de unidades
// ambientales y saturación percibida por unidad y franja, sola o con la comodidad (medio círculo cada una).
// Va aparte porque pdf-lib pesa medio mega: solo se descarga al pedir el PDF.
import { arc, pie } from "d3-shape";
import { clip, closePath, endPath, lineTo, moveTo, PDFDocument, popGraphicsState, pushGraphicsState, rgb, StandardFonts, type PDFFont } from "pdf-lib";
import type { ConfigPlaya } from "../../nucleo/config.ts";
import { pregunta, type Cuestionario } from "../../nucleo/cuestionario.ts";
import { fechaLarga, filas, FRANJA, type Articulo, type CampanaFigura, type Celda } from "./articulo.ts";
import { proyeccion, type Geometria } from "./percepcion.ts";

const ANCHO = 841.89, ALTO = 595.28; // A4 en puntos; se dibuja con la y hacia abajo, como en SVG
const NEGRO = "#1a1a1a", GRIS = "#7f7f7f", BORDE = "#9c9c9c", ISLA = "#cccccc", CABECERA = "#373737", FONDO = "#f4f3ef";
// Los niveles de cada pregunta en el orden del cuestionario, con el color de los números que van encima:
// de «muy bajo» a «muy alto» y de «muy cómodo» a «muy incómodo».
const COLORES: Record<string, { color: string; letra: string }[]> = {
  saturacion: [{ color: "#0b4f96", letra: "#ffffff" }, { color: "#5b9ce0", letra: NEGRO }, { color: "#d4d4d4", letra: NEGRO }, { color: "#ef8a54", letra: NEGRO }, { color: "#a4121f", letra: "#ffffff" }],
  comodidad: [{ color: "#3c0a6b", letra: "#ffffff" }, { color: "#794fb3", letra: "#ffffff" }, { color: "#a686cf", letra: NEGRO }, { color: "#cdb6e4", letra: NEGRO }, { color: "#eee6f5", letra: NEGRO }],
};
type Escala = { codigo: string; texto: string; color: string; letra: string }[];
const TAMANOS = [{ desde: 16, radio: 16.5, texto: "16 o más personas" }, { desde: 8, radio: 13, texto: "Entre 8 y 15 personas" }, { desde: 4, radio: 10, texto: "Entre 4 y 7 personas" }, { desde: 1, radio: 7, texto: "3 o menos personas" }];

const tinta = (hex: string) => rgb(...([1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number]));
// La Helvetica de todo PDF solo tiene los caracteres de Europa occidental: lo que venga de la base con otros se quita.
const legible = (t: string) => t.replace(/[^\x20-\x7e\xa0-\xff–—‘’“”…€]/g, "");
const corta = (d: string) => d.split("-").reverse().map(Number).join("/");

export async function dibujar(articulo: Articulo, config: ConfigPlaya, cuestionario: Cuestionario, campanas: CampanaFigura[], fecha: string, preguntas: string[]): Promise<Uint8Array> {
  const opciones = (id: string) => pregunta(cuestionario, id)!.opciones!.map((o) => ({ codigo: o.codigo, texto: o.es }));
  const escalas: Escala[] = preguntas.map((p) => opciones(p).map((o, i) => ({ ...o, ...COLORES[p][i] }))), doble = preguntas.length > 1, franjas = opciones(FRANJA);
  const COLUMNAS = [...franjas.map((f) => f.texto), "Todo el día"];
  const pdf = await PDFDocument.create();
  pdf.setTitle(legible(`${doble ? "Saturación y comodidad percibidas" : "Saturación percibida"} por unidad ambiental y franja del día. ${config.playa.nombre}, a ${fechaLarga(fecha)}`), { showInWindowTitleBar: true });
  pdf.setLanguage("es");
  const normal = await pdf.embedFont(StandardFonts.Helvetica), negrita = await pdf.embedFont(StandardFonts.HelveticaBold);
  const hoja = pdf.addPage([ANCHO, ALTO]);

  // --- Trazos ---
  type Estilo = { relleno?: string; borde?: string; grosor?: number; x?: number; y?: number };
  const camino = (d: string, { relleno, borde, grosor = 0.6, x = 0, y = 0 }: Estilo) =>
    hoja.drawSvgPath(d, { x, y: ALTO - y, color: relleno ? tinta(relleno) : undefined, borderColor: borde ? tinta(borde) : undefined, borderWidth: borde ? grosor : undefined });
  const caja = (x: number, y: number, w: number, h: number, estilo: Estilo, r = 0) =>
    camino(r ? `M${r},0H${w - r}A${r},${r},0,0,1,${w},${r}V${h - r}A${r},${r},0,0,1,${w - r},${h}H${r}A${r},${r},0,0,1,0,${h - r}V${r}A${r},${r},0,0,1,${r},0Z` : `M0,0H${w}V${h}H0Z`, { ...estilo, x, y });
  const linea = (x0: number, y0: number, x1: number, y1: number, borde = NEGRO, grosor = 0.8) => camino(`M${x0},${y0}L${x1},${y1}`, { borde, grosor });
  const texto = (t: string, x: number, y: number, { tam = 8, fuente = normal, color = NEGRO, alin = 0, ancho = 0 }: { tam?: number; fuente?: PDFFont; color?: string; alin?: 0 | 0.5 | 1; ancho?: number } = {}) => {
    t = legible(t);
    hoja.drawText(t, { x: x - alin * fuente.widthOfTextAtSize(t, tam), y: ALTO - y, size: tam, font: fuente, color: tinta(color), ...(ancho && { maxWidth: ancho, lineHeight: tam * 1.25 }) });
  };
  // Lo que se dibuje dentro de «hacer» solo se ve dentro del camino (polígonos «Mx,yLx,y…Z»).
  const recortar = (d: string, hacer: () => void) => {
    hoja.pushOperators(pushGraphicsState());
    for (const anillo of d.split("M").slice(1)) {
      anillo.replace("Z", "").split("L").forEach((p, i) => { const [x, y] = p.split(",").map(Number); hoja.pushOperators((i ? lineTo : moveTo)(x, ALTO - y)); });
      hoja.pushOperators(closePath());
    }
    hoja.pushOperators(clip(), endPath());
    hacer();
    hoja.pushOperators(popGraphicsState());
  };
  const rayado = (x: number, y: number, w: number, h: number, color: string, paso: number) => {
    let d = "";
    for (let c = 0; c < w + h; c += paso) d += `M${x + c},${y}L${x + c - h},${y + h}`;
    camino(d, { borde: color, grosor: paso * 0.36 });
  };
  const rectangulo = (x: number, y: number, w: number, h: number) => `M${x},${y}L${x + w},${y}L${x + w},${y + h}L${x},${y + h}Z`;
  const muestra = (u: Articulo["unidades"][number], x: number, y: number, w: number, h: number) => {
    caja(x, y, w, h, { relleno: u.color });
    if (u.trama) recortar(rectangulo(x, y, w, h), () => rayado(x, y, w, h, u.trama!, 3.4));
  };

  // --- Situación: las islas, la isla con sus municipios y la playa ---
  const S = articulo.situacion, sx = 41.5, sy = 9;
  for (const f of S.formas) camino(`M${f.trim().split(/\s+/).join("L")}Z`, { relleno: ISLA, borde: BORDE, grosor: 0.7, x: sx, y: sy });
  for (const [x, y, w, h] of S.marcos) caja(sx + x, sy + y, w, h, { borde: BORDE, grosor: 1 });
  for (const [x, y, w, h] of S.recuadros) caja(sx + x, sy + y, w, h, { borde: NEGRO, grosor: 0.8 });
  linea(sx + S.union[0][0], sy + S.union[0][1], sx + S.union[1][0], sy + S.union[1][1]);

  // --- Mapa de unidades ambientales ---
  const M = { x: 44, y: 148, w: 424, h: 336 };
  const zonas = config.unidades.features as unknown as { properties: { codigo: string }; geometry: Geometria }[];
  const fuera = new Set(config.playa.encuadreSin ?? []);
  const proyectar = proyeccion(zonas.filter((z) => !fuera.has(z.properties.codigo)).map((z) => z.geometry), M.w, M.h, 6);
  // De la proyección (con el origen en la esquina del mapa) a la hoja.
  const enHoja = (g: Geometria) => proyectar(g).replace(/([\d.-]+),([\d.-]+)/g, (_, x, y) => `${(Number(x) + M.x).toFixed(1)},${(Number(y) + M.y).toFixed(1)}`);
  recortar(rectangulo(M.x, M.y, M.w, M.h), () => {
    // Las unidades con trama van sobre otra: al final.
    for (const u of [...articulo.unidades].sort((a, b) => Number(!!a.trama) - Number(!!b.trama)))
      for (const z of zonas.filter((x) => x.properties.codigo === u.codigo)) {
        const d = enHoja(z.geometry);
        camino(d, { relleno: u.color, borde: u.trama ? undefined : GRIS, grosor: 0.4 });
        if (u.trama) recortar(d, () => rayado(M.x, M.y, M.w, M.h, u.trama!, 5));
      }
  });
  // Norte y escala
  camino("M47,405L52.5,430L47,430Z", { relleno: NEGRO });
  linea(47, 405, 47, 478, NEGRO, 1);
  const metros = proyectar.porMetro;
  camino(`M58,470V477H${58 + 100 * metros}V470M${58 + 50 * metros},473V477`, { borde: NEGRO, grosor: 0.9 });
  ["0", "50", "100 m"].forEach((t, i) => texto(t, 58 + i * 50 * metros, 466, { tam: 9, alin: 0.5 }));

  // --- Leyenda de unidades ---
  texto("Unidades ambientales", 44, 507, { tam: 11, fuente: negrita });
  const mitad = Math.ceil(articulo.unidades.length / 2);
  articulo.unidades.forEach((u, i) => {
    const x = i < mitad ? 44 : 246, y = 517 + (i % mitad) * 17.5;
    muestra(u, x, y, 30, 13);
    texto(u.codigo, x + 34, y + 10.2, { tam: 10 });
    texto(u.nombre, x + 51, y + 10.2, { tam: 10 });
  });

  // --- Saturación por unidad (filas) y franja (columnas) ---
  const datos = filas(campanas, articulo.unidades, franjas.map((f) => f.codigo), preguntas);
  // Las filas se encogen (y los círculos con ellas) si son más de ocho.
  const X = 492, W = 320, COL = 55, X1 = X + W - 4 * COL, Y1 = 60, FILA = Math.min(44, 352 / datos.length), talla = FILA / 44;
  const radio = (n: number) => TAMANOS.find((t) => n >= t.desde)!.radio * talla;
  const centro = (col: number) => X1 + (col + 0.5) * COL;
  caja(X, 14, W, 22, { relleno: CABECERA }, 4);
  texto(doble ? "Saturación y comodidad" : "Percepción de saturación", X + 9, 28.5, { tam: 10, color: "#ffffff" });
  const sello = `A día ${fechaLarga(fecha)}`, ancho = normal.widthOfTextAtSize(sello, 9) + 12;
  caja(X + W - ancho - 4, 18, ancho, 14, { relleno: "#ffffff" }, 5);
  texto(sello, X + W - ancho + 2, 28.3, { tam: 9 });

  // Las respuestas de una pregunta, en un círculo entero o en medio (hasta: el ángulo donde acaba, desde arriba).
  const tarta = (r: Celda, escala: Escala, R: number, cx: number, cy: number, hasta = 2 * Math.PI) => {
    const medio = R * (R < 8 ? 0.55 : 0.66); // a qué distancia del centro va el número: en los pequeños, más adentro
    const trozo = arc<{ startAngle: number; endAngle: number }>().innerRadius(0).outerRadius(R), rotulo = arc<{ startAngle: number; endAngle: number }>().innerRadius(medio).outerRadius(medio);
    const trozos = pie<Escala[number]>().sort(null).endAngle(hasta).value((e) => r.op[e.codigo] ?? 0)(escala).filter((p) => p.value);
    for (const p of trozos) camino(trozo(p)!, { relleno: p.data.color, borde: "#ffffff", grosor: 0.6, x: cx, y: cy });
    for (const p of trozos) {
      const t = String(p.value);
      if ((p.value / r.n) * Math.abs(hasta) * medio < normal.widthOfTextAtSize(t, 6.5) + 1.6) continue; // no cabe el número
      const [dx, dy] = p.value === r.n && !doble ? [0, 0] : rotulo.centroid(p);
      texto(t, cx + dx, cy + dy + 2.3, { tam: 6.5, color: p.data.letra, alin: 0.5 });
    }
  };
  // Saturación a la izquierda y comodidad a la derecha, con lo más lleno y lo más incómodo arriba. Una
  // mitad sin respuestas queda vacía.
  const mitades = (celdas: (Celda | undefined)[], R: number, cx: number, cy: number) => {
    celdas.forEach((r, i) => {
      if (r) tarta(r, [...escalas[i]].reverse(), R, cx, cy, i ? Math.PI : -Math.PI);
      else camino(`M0,${-R}A${R},${R},0,0,${i},0,${R}Z`, { borde: BORDE, grosor: 0.6, x: cx, y: cy });
    });
    linea(cx, cy - R - 0.9, cx, cy + R + 0.9, NEGRO, 0.7);
  };
  const pieY = Y1 + datos.length * FILA;
  caja(X, 40, W, pieY - 40, { relleno: FONDO }, 4);
  caja(X1 + 3 * COL, 40, COL, pieY - 40, { relleno: "#e6e4dd" }, 4);
  texto("Unidad ambiental", X + 8, 53, { tam: 8, fuente: negrita });
  COLUMNAS.forEach((c, i) => texto(c, centro(i), 53, { tam: 8, fuente: negrita, alin: 0.5 }));
  datos.forEach((f, i) => {
    const y = Y1 + i * FILA, cy = y + 18.7 * talla;
    linea(X + 4, y, X + W - 4, y, "#d2d0c8", 0.6);
    if (f.unidad) {
      muestra(f.unidad, X + 8, y + 5, 18, 10);
      caja(X + 8, y + 5, 18, 10, { borde: BORDE, grosor: 0.3 }); // sobre este fondo, los tonos claros se perderían
      texto(f.unidad.codigo, X + 30, y + 13.5, { tam: 9, fuente: negrita });
      texto(f.unidad.nombre, X + 8, y + 25, { tam: 7.5, ancho: X1 - X - 10 });
    } else texto("Sin unidad", X + 8, y + 21, { tam: 7.5 });
    f.celdas.forEach((celdas, j) => {
      const x = centro(j), ns = celdas.map((r) => r?.n ?? 0), personas = Math.max(...ns);
      if (!personas) return linea(x - 4, cy, x + 4, cy, BORDE, 0.9);
      if (doble) mitades(celdas, radio(personas), x, cy);
      else tarta(celdas[0]!, escalas[0], radio(personas), x, cy);
      texto(`n = ${ns.join(" · ")}`, x, y + 41.6 * talla, { tam: 6.2, alin: 0.5 });
    });
  });

  // --- Leyendas ---
  const punto = (e: Escala[number] | null, x: number, y: number) => {
    if (e) camino("M-4.5,0A4.5,4.5,0,1,1,4.5,0A4.5,4.5,0,1,1,-4.5,0Z", { relleno: e.color, x, y });
    else linea(x - 4, y, x + 4, y, BORDE, 0.9);
    texto(e?.texto ?? "Sin encuestas", x + 9, y + 2.9, { tam: 8.5 });
  };
  const tamanos = (x: number, y: number) => {
    const cx = x + 18, base = y + 9 + 2 * TAMANOS[0].radio * talla;
    TAMANOS.forEach((t, i) => {
      const R = t.radio * talla, arriba = base - 2 * R, ty = y + 10 + i * 11.5;
      camino(`M${cx - R},${base - R}A${R},${R},0,1,1,${cx + R},${base - R}A${R},${R},0,1,1,${cx - R},${base - R}Z`, { borde: "#4a4a4a", grosor: 0.7 });
      camino(`M${cx},${arriba}L${cx + 22},${arriba}L${cx + 29},${ty}`, { borde: GRIS, grosor: 0.5 });
      texto(t.texto, cx + 32, ty + 2.9, { tam: 8.5 });
    });
  };
  const y = pieY + 17;
  if (doble) {
    texto("Cómo leer cada círculo", X, y, { tam: 9.5, fuente: negrita });
    const cx = X + W / 2 + 60, cy = y - 2; // el ejemplo, sin números (n infinito)
    mitades(escalas.map((e) => ({ n: Infinity, op: { [e[1].codigo]: 1 } })), 10, cx, cy);
    texto("Mitad izquierda:", cx - 15, cy - 1, { tam: 8, alin: 1 });
    texto("saturación", cx - 15, cy + 8.5, { tam: 8, alin: 1 });
    texto("Mitad derecha:", cx + 15, cy - 1, { tam: 8 });
    texto("comodidad", cx + 15, cy + 8.5, { tam: 8 });
    const y2 = y + 28;
    texto("Saturación", X, y2, { tam: 9.5, fuente: negrita });
    escalas[0].forEach((e, i) => punto(e, X + 5, y2 + 12 + i * 12.5));
    texto("Comodidad", X + 84, y2, { tam: 9.5, fuente: negrita });
    [...escalas[1]].reverse().forEach((e, i) => punto(e, X + 89, y2 + 12 + i * 12.5));
    texto("N.º de personas encuestadas", X + 180, y2, { tam: 9.5, fuente: negrita });
    tamanos(X + 180, y2);
    punto(null, X + 185, y2 + 12 + 4 * 12.5);
  } else {
    texto("Saturación: ¿cómo de lleno estaba el espacio?", X, y, { tam: 9.5, fuente: negrita });
    [...escalas[0], null].forEach((e, i) => punto(e, X + 6 + Math.floor(i / 2) * 82, y + 14 + (i % 2) * 14));
    texto("N.º de personas encuestadas", X, y + 47, { tam: 9.5, fuente: negrita });
    tamanos(X + 6, y + 47);
  }
  // --- De dónde sale ---
  const [total, comodidad] = preguntas.map((_, i) => datos.reduce((a, f) => a + (f.celdas.at(-1)![i]?.n ?? 0), 0));
  const fuentes = campanas.map((c) => `${c.nombre} (${corta(c.inicio)}–${c.fin ? corta(c.fin) : "en curso"})`).join(" y ");
  const cuantas = doble
    ? `${total} respuestas sobre saturación y ${comodidad} sobre comodidad: todas las recibidas, también donde son muy pocas. Dentro de cada círculo, cuántas personas eligieron cada opción; debajo (n), cuántas contestaron a cada pregunta. Una mitad vacía: nadie contestó a esa pregunta.`
    : `${total} respuestas: todas las recibidas, también donde son muy pocas. Dentro de cada círculo, cuántas personas eligieron cada opción.`;
  texto(`${cuantas}${articulo.nota ? ` ${articulo.nota}` : ""} Fuente: ${fuentes}.`, X, y + (doble ? 107 : 112), { tam: 7, color: "#4a4a4a", ancho: W });
  return pdf.save();
}
