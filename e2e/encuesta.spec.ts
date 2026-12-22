// Formulario de encuesta (B-13) en el navegador, con la playa de ejemplo: se completa tocando y
// solo con el teclado, en español y en inglés, sin fallos de accesibilidad; sin conexión, la
// respuesta se guarda y sale al volver la red; y nada llega nunca a la base de verdad: lo único
// externo que se deja pasar es la llamada a responder(), que se intercepta aquí.
import { expect, test, type Page } from "@playwright/test";
import { axe } from "./comun.ts";

test.use({ locale: "es-ES" });

type Envio = { campana: string; canal: string | null; unidad: string | null; dia: string; franja: string; modo: string; respuestas: Record<string, unknown>; envio: string; lugar_otro: string | null };

async function abrir(page: Page, ruta: string) {
  const envios: Envio[] = [], errores: string[] = [], externos = new Set<string>();
  type Respuesta = { status: number; body?: object };
  const estado = { respuestas: [] as Respuesta[], sinRed: false, siNoHay: { status: 204 } as Respuesta };
  page.on("pageerror", (e) => errores.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errores.push(m.text()));
  await page.route(
    (u) => u.hostname !== "localhost",
    (r) => {
      const u = new URL(r.request().url());
      if (!u.pathname.endsWith("/rest/v1/rpc/responder") || r.request().method() !== "POST") {
        externos.add(u.hostname);
        return r.abort();
      }
      if (estado.sinRed) return r.abort("internetdisconnected"); // las llamadas interceptadas no notan el modo avión del navegador
      envios.push(r.request().postDataJSON());
      const { status, body } = estado.respuestas.shift() ?? estado.siNoHay;
      return r.fulfill({ status, contentType: "application/json", body: body ? JSON.stringify(body) : "" });
    },
  );
  await page.clock.install(); // el reloj se puede adelantar: el formulario descarta lo que se rellena en segundos
  await page.goto(ruta, { waitUntil: "networkidle" });
  // Lo que contestará la base a las próximas llamadas (por defecto, que la ha guardado).
  const red = async (hay: boolean) => {
    estado.sinRed = !hay;
    await page.context().setOffline(!hay);
  };
  return {
    envios,
    errores,
    externos: () => [...externos],
    red,
    laBaseResponde: (...r: Respuesta[]) => estado.respuestas.push(...r), // a las próximas llamadas, en orden
    laBaseSiempreResponde: (r: Respuesta) => (estado.siNoHay = r), // a todas las demás
  };
}

const progreso = (i: number, n: number) => new RegExp(`\\b${i} (de|of) ${n}$`);

// Responde todas las pantallas tocando la primera opción de cada pregunta; se queda en la última, sin enviar.
async function responder(page: Page, alLlegar?: (i: number) => Promise<void>) {
  await page.getByRole("button", { name: /Empezar|Start/ }).click();
  const total = Number((await page.locator("#enc-progreso").textContent())!.match(/\d+$/)![0]);
  for (let i = 1; i <= total; i++) {
    await expect(page.locator("#enc-progreso")).toHaveText(progreso(i, total));
    await alLlegar?.(i);
    const grupos = page.locator("fieldset.enc-pregunta");
    // Con una sola pregunta en la pantalla (contando las que aparecen al contestar otra), tocar la
    // respuesta pasa sola a la siguiente; si no, con el botón. Se mira antes de tocar: después, con el
    // ordenador cargado, puede verse ya la pantalla siguiente.
    const una = (await page.locator(".enc-paso .enc-pregunta").count()) === 1 && !(await page.locator(".enc-paso select, .enc-paso input[type=number]").count());
    let tocada = false;
    for (let g = 0; g < (await grupos.count()); g++) {
      if (await grupos.nth(g).locator("input:checked").count()) continue;
      await grupos.nth(g).locator("label.enc-opcion").first().click();
      tocada = true;
    }
    for (const lista of await page.locator(".enc-paso select:visible").all()) await lista.selectOption({ index: 1 });
    for (const numero of await page.locator(".enc-paso input[type=number]:visible").all()) await numero.fill("12");
    if (i === total) break;
    if (!(una && tocada)) await page.locator("button[type=submit]").click();
  }
  await page.clock.fastForward(15_000);
  return total;
}
const enviar = (page: Page) => page.locator("button[type=submit]").click();
const resultado = (page: Page) => page.locator("[data-resultado]");

test("con el QR de un cartel: se completa tocando, sin fallos de accesibilidad, y se envía una vez", async ({ page }) => {
  const r = await abrir(page, "/playas/ejemplo/encuesta/?canal=EJ-A-01-v1");
  await expect(page.locator("h1")).toHaveText("Cuéntanos cómo ves Playa de ejemplo (ficticia)");
  await expect(page.getByText("Estás en: Arena")).toBeVisible();
  await expect(page.getByText("No pedimos nombre ni correo")).toBeVisible();
  await page.getByText("Protección de datos · información básica").click();
  expect(await axe(page)).toEqual([]);
  // La zona del cartel viene marcada; los servicios opcionales y el lugar van en pantallas con varias preguntas.
  const total = await responder(page, async (i) => {
    if (i === 1) await expect(page.locator('input[name="contexto.zona"][value="A"]')).toBeChecked();
    if ([1, 2, 17].includes(i)) expect(await axe(page), `pantalla ${i}`).toEqual([]);
  });
  expect(total).toBe(21);
  await expect(page.locator(".enc-paso label[for]").first()).toHaveText("¿En qué barrio?");
  expect(await axe(page), "última pantalla").toEqual([]);
  await enviar(page);
  await expect(resultado(page)).toHaveText("Hemos recibido tus respuestas.");
  expect(await axe(page)).toEqual([]);
  expect(r.envios).toHaveLength(1);
  const e = r.envios[0];
  expect(e).toMatchObject({ campana: "ejemplo-prueba", canal: "EJ-A-01-v1", unidad: "A", modo: "en_linea", lugar_otro: null });
  expect(e.dia).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  expect(e.franja).toMatch(/^(manana|mediodia|tarde)$/);
  expect(e.envio).toMatch(/^[0-9a-f-]{36}$/);
  // El día de la semana sale del reloj; la playa de ejemplo no tiene las preguntas del cierre al baño.
  expect(e.respuestas).toMatchObject({ espacio: "muy_amplio", "perfil.procedencia": "mismo_municipio", "perfil.lugar": "Barrio Alto", "servicio.limpieza": "muy_bueno" });
  expect(e.respuestas["contexto.tipo_dia"]).toMatch(/^(pico|valle)$/);
  expect(Object.keys(e.respuestas).filter((k) => k.startsWith("condicionante") || k.includes("personas"))).toEqual([]);
  expect(Object.keys(e).sort()).toEqual(["campana", "canal", "dia", "envio", "franja", "lugar_otro", "modo", "respuestas", "unidad"]); // ni hora ni nada más
  expect(r.errores).toEqual([]);
  expect(r.externos()).toEqual([]);
  // Una vez enviada, al recargar se empieza de nuevo: no queda nada guardado.
  await page.reload({ waitUntil: "networkidle" });
  await expect(page.getByRole("button", { name: "Empezar" })).toBeVisible();
  await expect(page.locator("[data-estado]")).toBeEmpty();
});

test("solo con el teclado, en inglés y desde un enlace: pregunta también los días y la hora habituales", async ({ page }) => {
  const r = await abrir(page, "/playas/ejemplo/encuesta/?canal=EJ-WEB-v1");
  // Tabulador: saltar al contenido, cambiar de idioma, empezar.
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "English" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator("h1")).toHaveText("Tell us how you find Playa de ejemplo (ficticia)");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Start" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#enc-progreso")).toHaveText(progreso(1, 23));
  expect(await axe(page)).toEqual([]);
  await page.clock.fastForward(15_000);
  const vistas = new Set<string>();
  for (let i = 0; i < 150 && !(await resultado(page).isVisible()); i++) {
    for (const leyenda of await page.locator(".enc-paso legend, .enc-paso label[for]").allTextContents()) vistas.add(leyenda);
    await page.keyboard.press("Tab");
    const foco = await page.evaluate(() => {
      const a = document.activeElement as HTMLInputElement;
      return a.tagName === "SELECT" ? "lista" : a.type;
    });
    if (foco === "radio") await page.keyboard.press("Space");
    else if (foco === "lista") await page.keyboard.press("ArrowDown");
    else if (foco === "submit") await page.keyboard.press("Enter");
  }
  await expect(resultado(page)).toHaveText("We have received your answers.");
  expect([...vistas]).toEqual(expect.arrayContaining(["Which days do you mostly come?", "What time of day do you usually come?", "Which area do you spend most time in?", "Which neighbourhood?", "Cleaning"]));
  expect(r.envios).toHaveLength(1);
  expect(r.envios[0]).toMatchObject({ canal: "EJ-WEB-v1", unidad: "A", franja: "manana", modo: "en_linea" });
  expect(r.envios[0].respuestas).toMatchObject({ "contexto.tipo_dia": "pico", espacio: "muy_amplio", "perfil.lugar": "Barrio Alto" });
  expect(r.errores).toEqual([]);
});

test("sin conexión, la respuesta se guarda en el dispositivo y se envía al volver la red", async ({ page }) => {
  const r = await abrir(page, "/playas/ejemplo/encuesta/?canal=EJ-B-01-v1");
  await responder(page);
  await r.red(false);
  await enviar(page);
  await expect(resultado(page)).toContainText("Tus respuestas están guardadas en este dispositivo");
  await expect(page.locator("[data-estado]")).toContainText("Hay 1 respuesta guardada en este dispositivo");
  expect(r.envios).toHaveLength(0);
  expect(await axe(page)).toEqual([]);
  await r.red(true);
  await expect(resultado(page)).toHaveText("Hemos recibido tus respuestas.", { timeout: 15_000 }); // con el equipo cargado, el aviso de «hay red» tarda
  await expect(page.locator("[data-estado]")).toBeEmpty();
  expect(r.envios).toHaveLength(1);
  expect(r.envios[0]).toMatchObject({ canal: "EJ-B-01-v1", unidad: "B" });
});

test("si la base está saturada o caída, la respuesta espera; si la campaña está cerrada, se dice", async ({ page }) => {
  const r = await abrir(page, "/playas/ejemplo/encuesta/?canal=EJ-A-01-v1");
  await responder(page);
  // El formulario reintenta también por su cuenta: aquí la base falla siempre (503), salvo la primera vez.
  r.laBaseSiempreResponde({ status: 503 });
  r.laBaseResponde({ status: 429, body: { code: "PT429", message: "tope_diario" } }); // tope diario: que espere
  await enviar(page);
  await expect(resultado(page)).toContainText("guardadas en este dispositivo");
  await expect(page.locator("[data-estado]")).toContainText("Hay 1 respuesta guardada");
  await page.getByRole("button", { name: "Enviar ahora" }).click(); // 503: sigue esperando
  await expect.poll(() => r.envios.length).toBeGreaterThan(1);
  await expect(page.locator("[data-estado]")).toContainText("Hay 1 respuesta guardada");
  // La campaña se cierra: la base la rechaza para siempre y ya no se reintenta.
  r.laBaseSiempreResponde({ status: 400, body: { code: "P0001", message: "campana_cerrada" } });
  await page.evaluate(() => dispatchEvent(new Event("online")));
  await expect(resultado(page)).toHaveText("No hemos podido registrar tus respuestas porque la encuesta ya no está abierta.");
  await expect(page.locator("[data-estado]")).toBeEmpty();
  expect(new Set(r.envios.map((e) => e.envio)).size).toBe(1); // siempre el mismo envío: la base no lo duplica
});

test("un cartel que la base no conoce no pierde la respuesta; un código ajeno en la dirección se ignora", async ({ page }) => {
  const r = await abrir(page, "/playas/ejemplo/encuesta/?canal=EJ-A-01-v1");
  await responder(page);
  r.laBaseResponde({ status: 400, body: { code: "P0001", message: "canal_no_valido" } });
  await enviar(page);
  await expect(resultado(page)).toHaveText("Hemos recibido tus respuestas.");
  expect(r.envios.map((e) => e.canal)).toEqual(["EJ-A-01-v1", null]);
  // CF-D-01-v1 es de otra playa: aquí no hay zona marcada y se pregunta como a quien llega por un enlace.
  await page.goto("/playas/ejemplo/encuesta/?canal=CF-D-01-v1&unidad=Z9", { waitUntil: "networkidle" });
  await expect(page.getByText("Estás en:")).toHaveCount(0);
  await page.getByRole("button", { name: "Empezar" }).click();
  await expect(page.locator("#enc-progreso")).toHaveText(progreso(1, 23));
  await expect(page.locator('input[name="contexto.zona"]:checked')).toHaveCount(0);
});

test("no deja avanzar sin responder y lo dice; un programa que rellena el campo trampa no envía nada", async ({ page }) => {
  const r = await abrir(page, "/playas/ejemplo/encuesta/");
  await page.getByRole("button", { name: "Empezar" }).click();
  // El lector de pantalla no dice «Falta esta respuesta» antes de contestar; después, sí.
  const zona = page.getByRole("group", { name: /zona/ });
  await expect(zona).toHaveAccessibleDescription("");
  await page.locator("button[type=submit]").click();
  await expect(page.getByRole("alert")).toHaveText("Falta una respuesta.");
  await expect(page.locator(".enc-pregunta--falta .enc-error")).toHaveText("Falta esta respuesta.");
  await expect(zona).toHaveAccessibleDescription("Falta esta respuesta.");
  await expect(page.locator('input[name="contexto.zona"]').first()).toBeFocused();
  expect(await axe(page)).toEqual([]);
  // El plano elige la zona en la lista.
  await page.locator('.enc-plano path[data-zona="B"]').click();
  await expect(page.locator("#enc-progreso")).toHaveText(progreso(2, 23));
  await page.getByRole("button", { name: "Atrás" }).click();
  await expect(page.locator('input[name="contexto.zona"][value="B"]')).toBeChecked();
  await page.reload({ waitUntil: "networkidle" }); // el borrador sobrevive a una recarga
  await expect(page.locator('input[name="contexto.zona"][value="B"]')).toBeChecked();
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "networkidle" });
  await responder(page);
  await page.locator('input[name="web"]').evaluate((campo: HTMLInputElement) => {
    campo.value = "http://spam.example";
    campo.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await enviar(page);
  await expect(resultado(page)).toHaveText("Hemos recibido tus respuestas.");
  expect(r.envios).toHaveLength(0);
});

test("presencial: quien encuesta apunta las personas contadas y puede empezar otra encuesta; «Otro» lugar se escribe aparte", async ({ page }) => {
  const r = await abrir(page, "/playas/ejemplo/encuesta/?canal=EJ-ENC-PRUEBA2345&modo=presencial");
  const total = await responder(page);
  expect(total).toBe(23); // las 21 de siempre y las 2 de campo, al final
  // En la pantalla del lugar (la anterior a los datos de campo): «Otro» y lo que escribe la persona.
  for (let i = 0; i < 2; i++) await page.getByRole("button", { name: "Atrás" }).click();
  await page.locator("select").selectOption("Otro");
  await page.getByLabel("¿Cuál? (opcional)").fill("Caserío de la Punta");
  expect(await axe(page)).toEqual([]);
  for (let i = 0; i < 2; i++) await page.locator("button[type=submit]").click();
  await enviar(page);
  await expect(resultado(page)).toHaveText("Hemos recibido tus respuestas.");
  expect(r.envios[0]).toMatchObject({ modo: "presencial", canal: "EJ-ENC-PRUEBA2345", lugar_otro: "Caserío de la Punta" });
  expect(r.envios[0].respuestas).toMatchObject({ "contexto.personas_contadas": 12, "contexto.personas_estimadas": "menos_10", "perfil.lugar": "Otro" });
  expect(JSON.stringify(r.envios[0].respuestas)).not.toContain("Caserío");
  await page.getByRole("button", { name: "Nueva encuesta" }).click();
  await expect(page.locator("#enc-progreso")).toHaveText(progreso(1, 23));
  await expect(page.locator(".enc-paso input:checked")).toHaveCount(0);
});

// Presencial con cuenta (ADR-021): la sesión que deja el panel en el dispositivo; se renueva si va a caducar.
test("presencial con la cuenta de quien encuesta: sin código, con su sesión, que se renueva si caduca", async ({ page }) => {
  const sesiones: string[] = [];
  const r = await abrir(page, "/playas/ejemplo/encuesta/?modo=presencial");
  // Sin la sesión del panel en el dispositivo: no deja empezar y lleva al panel.
  await expect(page.getByText("Para encuestar en persona, entra antes en el panel")).toBeVisible();
  await expect(page.getByRole("link", { name: "Entrar en el panel" })).toHaveAttribute("href", "../../../gestion/");
  const api = JSON.parse((await page.locator("[data-datos]").textContent())!).api as { url: string };
  test.skip(!api, "sin la dirección de la base al compilar");
  await page.route(`${api.url}/auth/v1/token?grant_type=refresh_token`, (x) => x.fulfill({ contentType: "application/json", body: JSON.stringify({ access_token: "nuevo", refresh_token: "r2", expires_in: 3600 }) }));
  page.on("request", (q) => q.url().endsWith("/rpc/responder") && sesiones.push(q.headers().authorization ?? "ninguna"));
  // Una sesión caducada hace un minuto, como la dejaría el panel.
  await page.evaluate(([clave, caduca]) => localStorage.setItem(clave as string, JSON.stringify({ access_token: "viejo", refresh_token: "r1", expires_at: caduca })), [`sb-${new URL(api.url).hostname.split(".")[0]}-auth-token`, Math.floor(Date.now() / 1000) - 60]);
  await page.reload({ waitUntil: "networkidle" });
  const total = await responder(page);
  expect(total).toBe(23); // con las dos preguntas de campo
  await enviar(page);
  await expect(resultado(page)).toHaveText("Hemos recibido tus respuestas.");
  expect(r.envios[0]).toMatchObject({ modo: "presencial", canal: null });
  expect(sesiones).toEqual(["Bearer nuevo"]);
});

