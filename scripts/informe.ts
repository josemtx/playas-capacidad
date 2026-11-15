// Genera el informe mensual en PDF (B-18): abre la página del informe del build, la imprime con
// Chrome como PDF etiquetado (accesible) y le añade los metadatos de PDF/UA: título visible en la
// ventana, autor, idioma e identificación PDF/UA en el XMP. Chrome se lanza CON su sandbox.
// El PDF se guarda en informes/ (fuera de git); en producción irá al almacenamiento (ADR-007).
//
// Uso (antes: npm run build): node scripts/informe.ts <playa> <AAAA-MM>
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { PDFDocument, PDFName } from "pdf-lib";
import { preview } from "vite";

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// XMP con el título, el autor, el idioma y la marca pdfuaid:part = 1 (PDF/UA-1).
const xmp = (titulo: string, autor: string, fecha: string) => `<?xpacket begin="﻿" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/">
 <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
  <rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:pdfuaid="http://www.aiim.org/pdfua/ns/id/" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmlns:pdf="http://ns.adobe.com/pdf/1.3/">
   <pdfuaid:part>1</pdfuaid:part>
   <dc:title><rdf:Alt><rdf:li xml:lang="x-default">${esc(titulo)}</rdf:li></rdf:Alt></dc:title>
   <dc:creator><rdf:Seq><rdf:li>${esc(autor)}</rdf:li></rdf:Seq></dc:creator>
   <dc:language><rdf:Bag><rdf:li>es-ES</rdf:li></rdf:Bag></dc:language>
   <dc:format>application/pdf</dc:format>
   <xmp:CreateDate>${fecha}</xmp:CreateDate>
   <xmp:ModifyDate>${fecha}</xmp:ModifyDate>
   <xmp:CreatorTool>playas-capacidad</xmp:CreatorTool>
   <pdf:Producer>Chrome y pdf-lib</pdf:Producer>
  </rdf:Description>
 </rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?>`;

export async function generar(playa: string, mes: string): Promise<{ archivo: string; huella: string } | null> {
  if (!/^[a-z0-9-]+$/.test(playa) || !/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) throw new Error("Uso: node scripts/informe.ts <playa> <AAAA-MM>");
  const servidor = await preview({ preview: { port: 4174, strictPort: false }, logLevel: "warn" });
  const navegador = await chromium.launch({ channel: "chrome", chromiumSandbox: true });
  try {
    const pagina = await navegador.newPage();
    pagina.on("pageerror", (e) => {
      throw e;
    });
    await pagina.goto(`${servidor.resolvedUrls!.local[0]}informe/?playa=${playa}&mes=${mes}`);
    await pagina.waitForSelector("body[data-listo]");
    if (await pagina.$("body[data-sin-datos]")) return null;
    const titulo = await pagina.title();
    const raiz = pagina.locator("[data-informe]");
    const huella = (await raiz.getAttribute("data-huella"))!;
    const autor = (await raiz.getAttribute("data-autoria")) || "playas-capacidad";
    const pdf = await pagina.pdf({ format: "A4", printBackground: true, tagged: true, outline: true, preferCSSPageSize: true });

    const doc = await PDFDocument.load(pdf, { updateMetadata: false });
    const ahora = new Date();
    doc.setTitle(titulo, { showInWindowTitleBar: true }); // DisplayDocTitle = true
    doc.setAuthor(autor);
    doc.setSubject(`Huella SHA-256 de los datos: ${huella}`);
    doc.setLanguage("es-ES");
    doc.setCreator("playas-capacidad");
    doc.setProducer("Chrome y pdf-lib");
    doc.setCreationDate(ahora);
    doc.setModificationDate(ahora);
    const meta = doc.context.stream(new TextEncoder().encode(xmp(titulo, autor, ahora.toISOString())), { Type: "Metadata", Subtype: "XML" });
    doc.catalog.set(PDFName.of("Metadata"), doc.context.register(meta));

    mkdirSync("informes", { recursive: true });
    const archivo = `informes/${playa}-${mes}.pdf`;
    writeFileSync(archivo, await doc.save({ useObjectStreams: false }));
    return { archivo, huella };
  } finally {
    await navegador.close();
    await servidor.close();
  }
}

if (import.meta.main) {
  const [playa, mes] = process.argv.slice(2);
  const r = await generar(playa ?? "", mes ?? "");
  console.log(r ? `${r.archivo} · huella de los datos ${r.huella}` : `Sin datos publicables de ${playa} en ${mes}: no hay informe.`);
}
