// Reporte ciudadano de conflictos (B-17) en el navegador, con la base simulada: se elige qué pasa y
// dónde (también tocando el plano), se añade texto y foto, y lo que se envía es lo justo. La foto
// sale limpia del móvil: una con EXIF (cámara y GPS) llega sin él. Lo sensible no lleva ni foto ni
// sitio exacto. Nada llega a la base de verdad.
import { expect, test, type Page } from "@playwright/test";
import { conExif } from "../src/nucleo/reporte.ts";
import { axe } from "./comun.ts";

test.use({ locale: "es-ES" });

async function abrir(page: Page) {
  const envios: Record<string, unknown>[] = [], errores: string[] = [];
  page.on("pageerror", (e) => errores.push(String(e)));
  await page.route(
    (u) => u.hostname !== "localhost",
    (r) => {
      if (!r.request().url().endsWith("/rest/v1/rpc/reportar")) return r.abort();
      envios.push(r.request().postDataJSON());
      return r.fulfill({ status: 204 });
    },
  );
  await page.clock.install();
  await page.goto("/playas/ejemplo/reportar/", { waitUntil: "networkidle" });
  return { envios, errores };
}

// Una foto JPEG de verdad (la dibuja el navegador) con un bloque EXIF añadido, como las de un móvil.
async function fotoConExif(page: Page) {
  const b64 = await page.evaluate(async () => {
    const c = Object.assign(document.createElement("canvas"), { width: 64, height: 48 });
    const x = c.getContext("2d")!;
    x.fillStyle = "#0038ff";
    x.fillRect(0, 0, 64, 48);
    const blob = await new Promise<Blob>((bien) => c.toBlob((b) => bien(b!), "image/jpeg", 0.9));
    return btoa(String.fromCharCode(...new Uint8Array(await blob.arrayBuffer())));
  });
  const jpeg = Buffer.from(b64, "base64");
  const exif = Buffer.concat([Buffer.from("Exif\0\0II*\0\x08\0\0\0", "latin1"), Buffer.from("GPS 28.0005 -15.4995 Canon EOS".padEnd(40, " "), "latin1")]);
  const app1 = Buffer.concat([Buffer.from([0xff, 0xe1, (exif.length + 2) >> 8, (exif.length + 2) & 0xff]), exif]);
  const conEl = Buffer.concat([jpeg.subarray(0, 2), app1, jpeg.subarray(2)]);
  expect(conExif(new Uint8Array(conEl))).toBe(true);
  return conEl;
}

test("se avisa de un problema con su sitio exacto y una foto, que sale sin EXIF", async ({ page }) => {
  const r = await abrir(page);
  await expect(page.locator("h1")).toHaveText("Avisar de un problema");
  expect(await axe(page)).toEqual([]);
  // Sin elegir nada, no se envía y lo dice.
  await page.clock.fastForward(10_000);
  await expect(page.getByRole("group", { name: "¿Qué pasa?" })).toHaveAccessibleDescription("");
  await page.getByRole("button", { name: "Enviar el aviso" }).click();
  await expect(page.getByRole("alert")).toHaveText("Faltan 2 respuestas.");
  await expect(page.getByRole("group", { name: "¿Qué pasa?" })).toHaveAccessibleDescription("Falta esta respuesta.");

  await page.getByLabel("Basura").check();
  await page.locator('.enc-plano path[data-zona="A"]').click(); // el sitio exacto, y con él la zona
  await expect(page.locator('input[name="zona"][value="A"]')).toBeChecked();
  await page.getByLabel("Cuéntanos más (opcional)").fill("Bolsas de basura junto a la escalera");
  await page.getByLabel("Foto (opcional)").setInputFiles({ name: "foto.jpg", mimeType: "image/jpeg", buffer: await fotoConExif(page) });
  await expect(page.getByRole("img", { name: "Vista previa de la foto" })).toBeVisible();
  expect(await axe(page)).toEqual([]);
  await page.getByRole("button", { name: "Enviar el aviso" }).click();
  await expect(page.locator("[data-resultado]")).toHaveText("Hemos recibido tu aviso. Lo revisará una persona del equipo.");

  expect(r.envios).toHaveLength(1);
  const e = r.envios[0] as { lon: number; lat: number; foto: string };
  expect(e).toMatchObject({ playa: "ejemplo", categoria: "LIM", unidad: "A", texto: "Bolsas de basura junto a la escalera", canal: null });
  expect(Object.keys(e).sort()).toEqual(["canal", "categoria", "dia", "envio", "foto", "lat", "lon", "playa", "texto", "unidad"]); // ni hora ni nada más
  expect(e.lon).toBeGreaterThan(-15.5005);
  expect(e.lon).toBeLessThan(-15.4985);
  expect(e.lat).toBeGreaterThan(27.9995);
  expect(e.lat).toBeLessThan(28.0015);
  const foto = new Uint8Array(Buffer.from(e.foto, "base64"));
  expect([foto[0], foto[1], foto[2]]).toEqual([0xff, 0xd8, 0xff]);
  expect(conExif(foto)).toBe(false);
  expect(Buffer.from(foto).toString("latin1")).not.toMatch(/GPS|Canon/);
  expect(r.errores).toEqual([]);
});

test("lo sensible no lleva foto ni sitio exacto", async ({ page }) => {
  const r = await abrir(page);
  await page.clock.fastForward(10_000);
  await page.locator('.enc-plano path[data-zona="B"]').click();
  await page.getByLabel("Personas en situación de vulnerabilidad").check();
  await expect(page.getByText("En este tipo de problema no se pide foto ni sitio exacto")).toBeVisible();
  await expect(page.getByLabel("Foto (opcional)")).toBeHidden();
  await page.getByLabel("Paseo").check();
  await page.getByRole("button", { name: "Enviar el aviso" }).click();
  await expect(page.locator("[data-resultado]")).toHaveText("Hemos recibido tu aviso. Lo revisará una persona del equipo.");
  expect(r.envios[0]).toMatchObject({ categoria: "VUL", unidad: "B", lon: null, lat: null, foto: null });
  expect(r.errores).toEqual([]);
});
