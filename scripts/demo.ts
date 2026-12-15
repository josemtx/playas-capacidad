// Demostración de principio a fin con una playa (#10 del handoff), en local y con respuestas
// FICTICIAS: configuración → páginas → formulario → base → exportación → panel → informe → carteles.
//
//   npm run demo [playa] [campaña] [respuestas]      (por defecto: ejemplo ejemplo-prueba 36)
//
// 1. Base local en memoria (PGlite) con las migraciones, la playa y su campaña (como `campana:sql`).
// 2. Compila la web y abre el formulario en Chrome: cada persona ficticia lo rellena tocando, por un
//    canal distinto (carteles, enlace y presencial). Lo que el formulario envía llega a responder()
//    de la base local, como el público. Nada sale del ordenador: todo lo externo se corta.
// 3. Exporta los agregados como el público, pasa la revisión de lo exportado (la misma que hará la
//    publicación automática), vuelve a compilar la web con ellos y genera el informe del mes y los
//    carteles con QR.
// 4. Guarda esa web en dist-demo/ y deja el repositorio como estaba: los datos de prueba no se versionan.
//
// La campaña tiene que ser de prueba (su id acaba en «-prueba» y su nombre empieza por «PRUEBA»).
import { chromium, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { build, preview } from "vite";
import { pantallasDe, pasosDe, modoDe, situacionDe, type Envio } from "../src/nucleo/encuesta.ts";
import { como, crearBase } from "./base.ts";
import { campanaLista } from "./playas.ts";
import { generarCarteles } from "./carteles.ts";
import { exportar, fechar, hoy, lectorLocal } from "./exportar-agregados.ts";
import { generar } from "./informe.ts";
import { sqlCampana, sqlEncuestadores, sqlPlaya } from "./sql.ts";
import { codigoEncuestadores, type Canal } from "../src/nucleo/campana.ts";

const [playa = "ejemplo", campana = "ejemplo-prueba", cuantas = "36"] = process.argv.slice(2);
const k = campanaLista(playa, campana);
if (!campana.endsWith("-prueba") || !k.campana.nombre.startsWith("PRUEBA")) throw new Error("La demostración solo se hace con una campaña de prueba (id acabado en «-prueba» y nombre que empiece por «PRUEBA»)");
const TEMPORAL = `datos/agregados/${campana}.json`;
const paso = (texto: string) => console.log(`\n▸ ${texto}`);

// Números al azar repetibles: la demostración da siempre las mismas cifras.
let semilla = 20261116;
const azar = () => ((semilla = (semilla * 1664525 + 1013904223) % 4294967296) / 4294967296);
// Índice de una opción, con preferencia por las primeras (las respuestas no salen repartidas por igual).
const elegir = (n: number) => Math.min(n - 1, Math.floor(n * azar() ** 1.6));

// Una persona rellena el formulario tocando la pantalla.
async function rellenar(page: Page, c: Canal | undefined) {
  const consulta = c ? `?canal=${c.codigo}${c.tipo === "presencial" ? "&modo=presencial" : ""}` : "";
  await page.goto(`http://localhost:4178/playas/${playa}/encuesta/${consulta}`, { waitUntil: "load" });
  await page.getByRole("button", { name: "Empezar" }).click();
  const total = pantallasDe(pasosDe(k.cuestionario, modoDe(c), k.config.playa.modulos, situacionDe(c))).length;
  for (let i = 1; i <= total; i++) {
    await page.locator("#enc-progreso", { hasText: new RegExp(`\\b${i} de ${total}$`) }).waitFor();
    const grupos = page.locator("fieldset.enc-pregunta");
    for (let g = 0; g < (await grupos.count()); g++) {
      if (await grupos.nth(g).locator("input:checked").count()) continue;
      const opciones = grupos.nth(g).locator("label.enc-opcion");
      await opciones.nth(elegir(await opciones.count())).click();
    }
    for (const lista of await page.locator(".enc-paso select:visible").all()) {
      const n = await lista.locator("option").count();
      // En las listas, la primera opción es «Elige…» o «Sin opinión»; la última de los lugares, «Otro».
      await lista.selectOption({ index: (await lista.getAttribute("name"))?.startsWith("servicio.") ? elegir(n) : 1 + elegir(n - 2) });
    }
    for (const numero of await page.locator(".enc-paso input[type=number]:visible").all()) await numero.fill(String(5 + Math.floor(azar() * 60)));
    if (i === total) await page.clock.fastForward(15_000); // nadie responde 20 preguntas en menos de 10 segundos
    else await page.clock.runFor(300); // el instante que el formulario espera antes de pasar sola a la siguiente
    if (i === total || (await page.locator("#enc-progreso").textContent())?.endsWith(` ${i} de ${total}`)) await page.locator("button[type=submit]").click();
  }
  await page.locator('[data-resultado="enviada"]').waitFor();
}

const db = await crearBase();
const navegador = await chromium.launch({ channel: "chrome", chromiumSandbox: true });
try {
  paso(`Base local con ${k.config.playa.nombre} y la campaña «${k.campana.nombre}»`);
  const encuestadores: Canal = { codigo: codigoEncuestadores(k.config.playa.prefijo!), tipo: "presencial" }; // como `campana:encuestadores`
  await db.exec(sqlPlaya(k.config) + sqlCampana(k.config, k.campana, k.cuestionario, k.lugares) + sqlEncuestadores(playa, encuestadores.codigo));

  paso("Web compilada; formulario abierto en Chrome");
  await build({ logLevel: "warn" });
  const web = await preview({ preview: { port: 4178, strictPort: true }, logLevel: "warn" });
  const page = await navegador.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: "es-ES" });
  let rechazadas = 0;
  await page.route(
    (u) => u.hostname !== "localhost",
    async (r) => {
      if (!new URL(r.request().url()).pathname.endsWith("/rest/v1/rpc/responder")) return r.abort();
      const e: Envio = r.request().postDataJSON();
      try {
        await como(db, "anon", () => db.query("select responder($1, $2, $3, $4, $5, $6, $7, $8, $9)", [e.campana, e.canal, e.unidad, e.dia, e.franja, e.modo, e.respuestas, e.envio, e.lugar_otro]));
        return r.fulfill({ status: 204 });
      } catch (error) {
        rechazadas++;
        return r.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify({ code: "P0001", message: (error as Error).message }) });
      }
    },
  );
  await page.clock.install();

  const canales = [...k.campana.canales, encuestadores, undefined]; // y alguien que llega sin código
  paso(`${cuantas} personas ficticias responden por ${canales.length} vías (carteles, enlace, presencial y sin código)`);
  for (let i = 0; i < Number(cuantas); i++) {
    await rellenar(page, canales[i % canales.length]);
    process.stdout.write(`\r  ${i + 1} de ${cuantas}`);
  }
  await web.close();
  const guardadas = (await db.query<{ modo: string; n: number }>("select modo, count(*)::int as n from respuesta group by modo order by modo")).rows;
  console.log(`\n  En la base: ${guardadas.map((x) => `${x.n} ${x.modo}`).join(" y ")}; rechazadas: ${rechazadas}`);
  if (rechazadas || guardadas.reduce((s, x) => s + x.n, 0) !== Number(cuantas)) throw new Error("No han entrado todas las respuestas");

  paso("Exportación como el público → panel, ficha, informe y carteles");
  await lectorLocal(db).publicar(); // como la publicación diaria: por tandas de 10 (ADR-018)
  const ag = fechar(await exportar(lectorLocal(db), campana), undefined, hoy());
  writeFileSync(TEMPORAL, JSON.stringify(ag, null, 2) + "\n");
  // Última barrera antes de publicar (ADR-015): lo exportado cumple las reglas, o no se sigue.
  execFileSync(process.execPath, ["node_modules/vitest/vitest.mjs", "run", "tests/publicado.test.ts"], { stdio: ["ignore", "ignore", "inherit"] });
  console.log("  Lo exportado pasa la revisión de publicación (tests/publicado.test.ts)");
  await build({ logLevel: "warn" });
  const mes = Object.keys(ag.meses).sort().at(-1); // el último mes con respuestas suficientes
  const informe = mes ? await generar(playa, mes) : null;
  const carteles = await generarCarteles(playa, campana, "http://localhost:4180/");

  paso("Comprobación: el panel y la ficha se abren con esos datos");
  const conDatos = await preview({ preview: { port: 4178, strictPort: true }, logLevel: "warn" });
  const vista = await navegador.newPage({ locale: "es-ES" });
  const errores: string[] = [];
  vista.on("pageerror", (e) => errores.push(String(e)));
  await vista.route((u) => u.hostname !== "localhost", (r) => r.abort());
  await vista.goto(`http://localhost:4178/playas/${playa}/datos/`, { waitUntil: "networkidle" });
  const cifras = (await vista.locator("[data-kpis]").textContent()) ?? "";
  const fuente = (await vista.locator("[data-fuente]").textContent()) ?? ""; // campaña en curso: «Actualizado el…»
  const tarjetas: string[] = [];
  for (const pestana of await vista.locator("[data-pestana]").all()) {
    await pestana.click();
    tarjetas.push(`${await pestana.textContent()}: ${await vista.locator("[data-vista] h3").count()}`);
  }
  await vista.goto(`http://localhost:4178/playas/${playa}/estudio/`, { waitUntil: "networkidle" });
  const enFicha = await vista.locator("#percepcion").count();
  await conDatos.close();
  console.log(`  Panel: ${cifras.match(/^\d+/)?.[0]} respuestas; tarjetas por apartado → ${tarjetas.join(" · ")}`);
  if (errores.length || !cifras.startsWith(`${cuantas}respuestas`) || !fuente.includes("Actualizado el") || !enFicha) throw new Error(`El panel o la ficha no se ven bien con los datos de la demostración: ${errores.join("; ") || "faltan las cifras"}`);
  rmSync("dist-demo", { recursive: true, force: true });
  mkdirSync("dist-demo");
  cpSync("dist", "dist-demo", { recursive: true });

  console.log(`\nHecho. ${ag.total.espacio?.n ?? 0} respuestas publicadas en el total; zonas con 10 o más: ${Object.keys(ag.zonas).join(", ") || "ninguna"}.`);
  console.log(`  Informe: ${informe?.archivo ?? "sin datos suficientes en el mes"}`);
  console.log(`  Carteles: ${carteles.archivo} (${carteles.carteles.length} páginas; el QR apunta a http://localhost:4180/)`);
  console.log("  Para verlo: npx vite preview --outDir dist-demo --port 4180");
  console.log(`    http://localhost:4180/playas/${playa}/            su página, con sus cifras`);
  console.log(`    http://localhost:4180/playas/${playa}/estudio/    la ficha, ya con «Lo que dice la gente»`);
  console.log(`    http://localhost:4180/playas/${playa}/datos/      el panel`);
  console.log(`    http://localhost:4180/playas/${playa}/encuesta/?canal=${k.campana.canales[0].codigo}   el formulario`);
} finally {
  await navegador.close();
  await db.close();
  // Los datos de prueba no se quedan en el repositorio: se quita el archivo y se vuelve a compilar sin él.
  rmSync(TEMPORAL, { force: true });
  await build({ logLevel: "warn" });
}
