// La cara nueva (ADR-023): portada, página corta de una playa y «El proyecto». Sin errores, accesibles,
// sin desbordar a lo ancho, con el menú de cuatro entradas visible también en el móvil y sin llamar
// a nada fuera del sitio.
import { expect, test, type Page } from "@playwright/test";
import { abrir, axe } from "./comun.ts";

const MENU = ["Inicio", "Playas", "El proyecto", "Participa"];
const sinDesborde = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

test("portada", async ({ page }) => {
  const r = await abrir(page, "/");
  await expect(page.locator("h1")).toHaveText("¿Cuánta gente cabe en nuestras playas?");
  for (const texto of MENU) await expect(page.locator(".cab__menu").getByRole("link", { name: texto, exact: true })).toBeVisible();
  await expect(page.locator(".pin-playa")).toHaveText(["1El Confital", "2Las Alcaravaneras"]);
  await expect(page.locator(".promesa h3")).toHaveText(["Cuánta gente cabe", "Qué opina quien la visita", "Qué se puede mejorar", "Qué proponemos"]);
  // Arriba, la foto aérea del Confital con sus zonas dibujadas; debajo, su respuesta con las zonas
  expect(await page.locator(".escena__zona").count()).toBeGreaterThan(3);
  await expect(page.locator(".destacada .zonas-cabe b")).toHaveText(["83", "34", "24"]);
  expect(await sinDesborde(page)).toBe(0);
  expect(await axe(page)).toEqual([]);
  expect(r.errores).toEqual([]);
  expect(r.externos()).toEqual([]);
  // De la portada a la playa, por su ficha
  await page.locator(".ficha-playa", { hasText: "El Confital" }).click();
  await expect(page).toHaveURL(/\/playas\/confital\/$/);
});

test("página corta de una playa", async ({ page }) => {
  const r = await abrir(page, "/playas/confital/");
  await expect(page.locator("h1")).toHaveText("El Confital");
  await expect(page.locator(".cifra__respuesta")).toHaveText("Algunos días, en el área de reposo.");
  await expect(page.locator(".zonas-cabe b")).toHaveText(["83", "34", "24"]);
  await expect(page.locator(".cifra > b")).toHaveText(["1.250", "74 %", "174"]);
  await page.getByText("¿Qué significa?").click();
  await expect(page.getByText("Es lo que cabe teniendo en cuenta el espacio")).toBeVisible();
  await expect(page.locator(".apartado h3")).toHaveText(["Cuánta gente cabe", "Qué opina quien la visita", "Qué se puede mejorar", "Qué proponemos"]);
  await expect(page.locator(".cab__menu [aria-current]")).toHaveText("Playas");
  expect(await sinDesborde(page)).toBe(0);
  expect(await axe(page)).toEqual([]);
  expect(r.errores).toEqual([]);
  expect(r.externos()).toEqual([]);
  // «Ver la encuesta» lleva a su panel de datos, que dice dónde se está y vuelve a la playa
  await page.locator("#opina").click();
  await expect(page).toHaveURL(/\/playas\/confital\/datos\/$/);
  await page.locator(".miga-barra").getByRole("link", { name: "El Confital" }).click();
  await expect(page).toHaveURL(/\/playas\/confital\/$/);
});

test("una playa de demostración: su página y su detalle dicen que los datos son simulados", async ({ page }) => {
  for (const ruta of ["/playas/alcaravaneras/", "/playas/alcaravaneras/estudio/"]) {
    const r = await abrir(page, ruta);
    await expect(page.locator(".chip--demo").first()).toHaveText("Demostración · datos simulados");
    expect(await sinDesborde(page)).toBe(0);
    expect(await axe(page)).toEqual([]);
    expect(r.errores).toEqual([]);
  }
});

test("el proyecto", async ({ page }) => {
  const r = await abrir(page, "/proyecto/");
  await expect(page.locator("h1")).toHaveText("El proyecto");
  await expect(page.locator(".cab__menu [aria-current]")).toHaveText("El proyecto");
  expect(await sinDesborde(page)).toBe(0);
  expect(await axe(page)).toEqual([]);
  expect(r.errores).toEqual([]);
  expect(r.externos()).toEqual([]);
});
