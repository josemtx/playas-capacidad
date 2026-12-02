// Panel de gestión (B-21, fase 1) en el navegador, con la base simulada: nada sale del ordenador.
// Se entra con correo y contraseña, se ve lo pendiente, y cada acción llama a la función de la base
// que toca con los datos justos. Los textos de la gente se pintan como texto, nunca como HTML.
import { expect, test, type Page } from "@playwright/test";
import { axe } from "./comun.ts";

const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
const TOKEN = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: "11111111-1111-1111-1111-111111111111", role: "authenticated", email: "tecnica@ejemplo.org", exp: 4102444800 })}.firma`;
const USUARIO = { id: "11111111-1111-1111-1111-111111111111", aud: "authenticated", role: "authenticated", email: "tecnica@ejemplo.org", app_metadata: {}, user_metadata: {}, created_at: "2026-12-01T00:00:00Z" };

// Un PNG de 1 × 1 px (para la prueba vale como foto: solo se comprueba que se ve).
const FOTO = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
const DATOS: Record<string, unknown> = {
  usuario_rol: [{ municipio_id: "municipio-de-ejemplo", rol: "tecnico" }],
  playa: [{ id: "ejemplo", nombre: "Playa de ejemplo (ficticia)", municipio_id: "municipio-de-ejemplo" }],
  campana: [{ playa_id: "ejemplo" }],
  gestion_reportes: [
    { id: 41, playa_id: "ejemplo", categoria: "LIM", categoria_nombre: "Basura", sensible: false, unidad_codigo: "A", unidad_nombre: "Arena", texto: 'Bolsas junto a la escalera <img src=x onerror="alert(1)">', dia: "2026-11-28", punto: { type: "Point", coordinates: [-15.4995, 28.0005] }, tiene_foto: true },
  ],
  gestion_conflictos: [
    { id: 7, playa_id: "ejemplo", categoria: "LIM", categoria_nombre: "Basura", sensible: false, titulo: "Basura junto al paseo", unidad_nombre: "Arena", estado: "validado", responsable: null, reportes: 3 },
  ],
  gestion_lugares: [{ id: 3, playa_id: "ejemplo", texto: "Caserío de la Punta" }],
};

async function abrir(page: Page, cambios: Record<string, unknown> = {}) {
  const datos = { ...DATOS, ...cambios };
  const llamadas: { funcion: string; cuerpo: Record<string, unknown> }[] = [], errores: string[] = [];
  page.on("pageerror", (e) => errores.push(String(e)));
  await page.route(
    (u) => u.hostname !== "localhost",
    async (r) => {
      const u = new URL(r.request().url());
      if (u.pathname === "/auth/v1/token") {
        const { password } = r.request().postDataJSON();
        if (password !== "buena-contraseña") return r.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify({ error: "invalid_grant", error_description: "Invalid login credentials" }) });
        return r.fulfill({ contentType: "application/json", body: JSON.stringify({ access_token: TOKEN, token_type: "bearer", expires_in: 3600, expires_at: 4102444800, refresh_token: "r", user: USUARIO }) });
      }
      if (u.pathname === "/auth/v1/logout") return r.fulfill({ status: 204 });
      const tabla = u.pathname.replace("/rest/v1/", "");
      if (tabla.startsWith("rpc/")) {
        const funcion = tabla.slice(4);
        if (funcion === "foto_reporte") return r.fulfill({ contentType: "application/json", body: JSON.stringify(FOTO) });
        if (funcion === "conflictos_parecidos") return r.fulfill({ contentType: "application/json", body: JSON.stringify([{ id: 7, titulo: "Basura junto al paseo", estado: "validado", unidad_codigo: "A", distancia_m: null }]) });
        llamadas.push({ funcion, cuerpo: r.request().postDataJSON() });
        return r.fulfill({ contentType: "application/json", body: funcion === "moderar_reporte" ? "7" : "null" });
      }
      if (tabla in datos) return r.fulfill({ contentType: "application/json", body: JSON.stringify(datos[tabla]) });
      return r.abort();
    },
  );
  await page.goto("/gestion/", { waitUntil: "networkidle" });
  return { llamadas, errores };
}

async function entrar(page: Page, clave = "buena-contraseña") {
  await page.getByLabel("Correo").fill("tecnica@ejemplo.org");
  await page.getByLabel("Contraseña").fill(clave);
  await page.getByRole("button", { name: "Entrar" }).click();
}

test("se entra con correo y contraseña; una contraseña mala lo dice", async ({ page }) => {
  const r = await abrir(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Entrar en el panel");
  expect(await axe(page)).toEqual([]);
  await entrar(page, "mala");
  await expect(page.getByRole("alert")).toHaveText("Correo o contraseña incorrectos, o sin conexión.");
  await entrar(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Panel de gestión");
  await expect(page.getByText("tecnica@ejemplo.org")).toBeVisible();
  expect(r.errores).toEqual([]);
});

test("se modera un reporte, se cambia el estado de un conflicto y se acepta un lugar", async ({ page }) => {
  const r = await abrir(page);
  await entrar(page);
  await expect(page.getByRole("heading", { name: "Reportes por moderar (1)" })).toBeVisible();
  await expect(page.getByText("28 de noviembre de 2026 · Playa de ejemplo (ficticia)")).toBeVisible();
  // El texto de la gente es texto: la etiqueta de imagen no se convierte en imagen.
  await expect(page.locator("blockquote")).toHaveText('Bolsas junto a la escalera <img src=x onerror="alert(1)">');
  await expect(page.locator("blockquote img")).toHaveCount(0);
  // Se sugiere el conflicto parecido, pero no se elige solo.
  await expect(page.getByText("Se parece a: «Basura junto al paseo» (misma zona)")).toBeVisible();
  await expect(page.getByLabel("Validarlo como un conflicto nuevo")).toBeChecked();
  // Arriba, lo pendiente; la foto, privada, se pide al pulsar; el sitio exacto, en el plano de su playa.
  await expect(page.locator(".ges-resumen")).toHaveText("1reporte por moderar1conflicto abierto1lugar por revisar");
  await expect(page.getByRole("img", { name: "Plano de Playa de ejemplo (ficticia) con el sitio del aviso, en Arena" })).toBeVisible();
  await expect(page.locator(".ges-plano .ges-marca")).toHaveCount(1);
  await expect(page.getByText("Sitio exacto: 28.00050, -15.49950")).toBeVisible();
  await page.getByRole("button", { name: "Ver la foto" }).click();
  await expect(page.getByRole("img", { name: "Foto del reporte: Basura, Arena" })).toBeVisible();
  expect(await axe(page)).toEqual([]);

  await page.getByLabel("Sumarlo a un conflicto abierto").check();
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.locator("[data-estado]")).toHaveText("Reporte validado.");
  await page.getByRole("button", { name: "Pasar «Basura junto al paseo» a Asignado" }).click();
  await expect(page.locator("[data-estado]")).toHaveText("«Basura junto al paseo»: Asignado.");
  await page.getByRole("button", { name: "Aceptar: «Caserío de la Punta»" }).click();
  expect(r.llamadas).toEqual([
    { funcion: "moderar_reporte", cuerpo: { reporte: 41, accion: "validar_en", conflicto: 7, titulo: null, cita: false } },
    { funcion: "cambiar_estado", cuerpo: { conflicto: 7, estado: "asignado", responsable: null } },
    { funcion: "moderar_lugar", cuerpo: { lugar: 3, estado: "aceptado" } },
  ]);
  expect(r.errores).toEqual([]);
});

test("una cuenta de encuestador solo ve dónde encuestar en persona", async ({ page }) => {
  const r = await abrir(page, { usuario_rol: [{ municipio_id: "municipio-de-ejemplo", rol: "encuestador" }] });
  await entrar(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Encuestar en persona");
  const enlace = page.getByRole("link", { name: "Encuesta presencial · Playa de ejemplo (ficticia)" });
  await expect(enlace).toHaveAttribute("href", "../playas/ejemplo/encuesta/?modo=presencial");
  await expect(page.getByText(/Reportes por moderar|Conflictos/)).toHaveCount(0);
  expect(await axe(page)).toEqual([]);
  expect(r.errores).toEqual([]);
});
