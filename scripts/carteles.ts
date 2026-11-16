// Carteles con QR de una campaña (#5): un A4 por cada canal de tipo «cartel», listo para imprimir,
// con el QR que abre la encuesta de esa zona, el nombre de la zona y una frase en español y en
// inglés. El PDF lo imprime Chrome (con su sandbox), etiquetado, como el informe mensual, y se
// guarda en carteles/ (fuera de git).
//
// Uso: npm run campana:carteles <playa> <campaña> <dirección de la web, https://…/>
import { chromium } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { PDFDocument } from "pdf-lib";
import qrcode from "qrcode-generator";
import type { Canal } from "../src/nucleo/campana.ts";
import { enFrase } from "../src/nucleo/config.ts";
import { campanaLista } from "./playas.ts";

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// La dirección que lleva el QR de un canal. Solo el código del cartel: cuanto más corta, menos
// denso es el QR y mejor se lee; la zona la sabe el formulario por el cartel.
export const direccion = (base: string, playa: string, canal: string) => `${base}playas/${playa}/encuesta/?canal=${canal}`;

// Módulos del QR (true = oscuro). Nivel Q: se sigue leyendo con una cuarta parte dañada (sol, salitre, arañazos).
export function qr(texto: string): boolean[][] {
  const q = qrcode(0, "Q");
  q.addData(texto);
  q.make();
  const n = q.getModuleCount();
  return Array.from({ length: n }, (_, f) => Array.from({ length: n }, (_, c) => q.isDark(f, c)));
}

export const MARGEN_QR = 4; // módulos en blanco alrededor: sin ellos, muchas cámaras no lo leen
const svgQr = (modulos: boolean[][], etiqueta: string) => {
  const n = modulos.length + 2 * MARGEN_QR;
  const d = modulos.flatMap((fila, f) => fila.flatMap((oscuro, c) => (oscuro ? [`M${c + MARGEN_QR} ${f + MARGEN_QR}h1v1h-1z`] : []))).join("");
  return `<svg class="qr" viewBox="0 0 ${n} ${n}" role="img" aria-label="${esc(etiqueta)}" shape-rendering="crispEdges"><rect width="${n}" height="${n}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
};

const ESTILO = `
@page { size: A4; margin: 0; }
* { box-sizing: border-box; }
body { margin: 0; font-family: Inter, sans-serif; color: #111827; }
.cartel { display: flex; flex-direction: column; width: 210mm; height: 297mm; padding: 16mm 18mm; overflow: hidden; break-after: page; break-inside: avoid; }
.cartel:last-child { break-after: auto; }
.marca { display: flex; justify-content: space-between; align-items: center; margin: 0; font-size: 15pt; }
.marca strong { color: #0038ff; }
.borrador { padding: 1.5mm 4mm; font-size: 10pt; font-weight: 700; color: #7c2d12; background: #ffedd5; border-radius: 2mm; }
h1 { margin: 11mm 0 5mm; font-size: 46pt; font-weight: 800; line-height: 1.03; letter-spacing: -0.02em; }
h1.largo { font-size: 36pt; }
h1.muy-largo { font-size: 29pt; }
.frase { margin: 0 0 2mm; font-size: 20pt; line-height: 1.25; }
.en { color: #4b5563; }
.qr-caja { width: 110mm; margin: 8mm auto 5mm; padding: 3mm; border: 2.5mm solid #0038ff; border-radius: 6mm; }
.qr { display: block; width: 100%; }
.escanea { margin: 0 0 7mm; font-size: 17pt; font-weight: 700; text-align: center; }
.escanea .en { display: block; font-weight: 400; }
.zona { margin: auto 0 0; padding: 5mm 6mm; font-size: 17pt; background: #e8edff; border-radius: 4mm; }
.pie { display: flex; justify-content: space-between; align-items: flex-end; gap: 8mm; margin: 5mm 0 0; font-size: 10.5pt; color: #4b5563; }
.pie > span:first-child { font-size: 13pt; font-weight: 700; color: #111827; }
.pie > span:first-child span { font-weight: 400; color: #4b5563; }
.pie span:last-child { text-align: right; overflow-wrap: anywhere; }
`;

// El HTML de los carteles (una página por cartel) y la dirección de cada uno.
export function htmlCarteles(playa: string, campana: string, base: string, borrador = true) {
  if (!/^(https:\/\/[^\s?#]+|http:\/\/localhost(:\d+)?)\/$/.test(base)) throw new Error("La dirección de la web debe ser https://…/ (acabada en /), la de la web publicada");
  const { config, campana: c } = campanaLista(playa, campana);
  const carteles = c.canales.filter((k) => k.tipo === "cartel").map((k) => ({ canal: k, url: direccion(base, playa, k.codigo) }));
  if (!carteles.length) throw new Error(`La campaña ${campana} no tiene ningún canal de tipo «cartel»`);
  const fuente = (peso: number) => `@font-face { font-family: Inter; font-weight: ${peso}; src: url(data:font/woff2;base64,${readFileSync(`node_modules/@fontsource/inter/files/inter-latin-${peso}-normal.woff2`).toString("base64")}) format("woff2"); }`;
  const corto = config.playa.nombre.replace(/^(El|La|Los|Las) /, "");
  const titular = `¿Cómo ves hoy ${enFrase(config.playa.nombre).el}?`; // con un nombre largo, la letra es menor: el cartel cabe en su página
  const pagina = ({ canal, url }: { canal: Canal; url: string }) => {
    const zona = config.capacidad.unidades.find((u) => u.codigo === canal.unidad)!;
    return `<section class="cartel">
  <p class="marca"><span>GeoLab <strong>${esc(corto)}</strong></span>${borrador ? '<span class="borrador">BORRADOR · no colocar</span>' : ""}</p>
  <h1${titular.length > 40 ? ' class="muy-largo"' : titular.length > 28 ? ' class="largo"' : ""}>${esc(titular)}</h1>
  <p class="frase">Cuéntanoslo en 3 minutos. Tu opinión ayuda a cuidar la playa.</p>
  <p class="frase en" lang="en">Tell us in 3 minutes. Your opinion helps look after the beach.</p>
  <div class="qr-caja">${svgQr(qr(url), `Código QR de la encuesta de ${config.playa.nombre}, zona ${zona.nombre}`)}</div>
  <p class="escanea">Escanea el código con la cámara del móvil<span class="en" lang="en">Scan the code with your phone camera</span></p>
  <p class="zona">Estás en: <strong>${esc(zona.nombre)}</strong> (zona ${esc(zona.codigo)})</p>
  <p class="pie"><span>No pedimos nombre ni correo.<br /><span lang="en">We do not ask for your name or email.</span></span><span>${esc(url)}<br />${esc(canal.codigo)}</span></p>
</section>`;
  };
  const titulo = `Carteles de la encuesta · ${config.playa.nombre} · ${c.nombre}`;
  const html = `<!doctype html><html lang="es"><head><meta charset="UTF-8" /><title>${esc(titulo)}</title><style>${[400, 700, 800].map(fuente).join("\n")}${ESTILO}</style></head><body>\n${carteles.map(pagina).join("\n")}\n</body></html>`;
  return { titulo, html, carteles };
}

export async function generarCarteles(playa: string, campana: string, base: string, borrador = true) {
  const { titulo, html, carteles } = htmlCarteles(playa, campana, base, borrador);
  const navegador = await chromium.launch({ channel: "chrome", chromiumSandbox: true });
  try {
    const pagina = await navegador.newPage();
    await pagina.setContent(html, { waitUntil: "load" });
    await pagina.evaluate(() => document.fonts.ready);
    const doc = await PDFDocument.load(await pagina.pdf({ printBackground: true, tagged: true, preferCSSPageSize: true }), { updateMetadata: false });
    doc.setTitle(titulo, { showInWindowTitleBar: true });
    doc.setLanguage("es-ES");
    doc.setCreator("playas-capacidad");
    doc.setProducer("Chrome y pdf-lib");
    if (doc.getPageCount() !== carteles.length) throw new Error(`Los carteles no caben cada uno en su página (${doc.getPageCount()} páginas para ${carteles.length} carteles)`);
    mkdirSync("carteles", { recursive: true });
    const archivo = `carteles/${campana}.pdf`;
    writeFileSync(archivo, await doc.save({ useObjectStreams: false }));
    return { archivo, carteles };
  } finally {
    await navegador.close();
  }
}
