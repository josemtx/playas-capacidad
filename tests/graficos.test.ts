// @vitest-environment happy-dom
// Los gráficos nunca interpretan como HTML lo que escriben las personas usuarias (auditoría H-06).
import { describe, expect, test } from "vitest";
import { construirAnillo, construirApiladas, construirBarras, construirMosaico, leyenda, tablaAccesible, type Cat } from "../src/graficos/graficos.ts";

const CARGAS = ['x"onmouseover="alert(1)//', "<img src=x onerror=alert(1)>", "a'><script>alert(1)</script>", '"><svg onload=alert(1)>'];
const cats: Cat[] = CARGAS.map((etiqueta, i) => ({ etiqueta, n: 10 + i * 7, color: ["#0038ff", "#15803d", "#f97316", "#dc2626"][i], icono: "🏠" }));

const peligros = (raiz: Element) => {
  const todos = [raiz, ...raiz.querySelectorAll("*")];
  return {
    eventos: todos.filter((e) => [...e.attributes].some((a) => /^on/i.test(a.name))).length,
    inyectados: raiz.querySelectorAll("img, script, foreignObject, iframe, svg").length, // querySelectorAll no incluye la raíz
  };
};

describe("gráficos seguros con etiquetas maliciosas", () => {
  const casos: [string, () => Element][] = [
    ["barras horizontales", () => construirBarras(cats, { titulo: "Barras" }, 500)],
    ["barras verticales", () => construirBarras(cats, { titulo: "Barras", vertical: true }, 800)],
    ["anillo", () => construirAnillo(cats, { titulo: "Anillo", centro: cats[0], centroTexto: CARGAS[1] }, 600)],
    ["apiladas verticales", () => construirApiladas([{ grupo: CARGAS[2], cats }, { grupo: "Otro grupo", cats }], { titulo: "Apiladas", leyenda: cats }, 800)],
    ["apiladas horizontales", () => construirApiladas([{ grupo: CARGAS[2], cats }], { titulo: "Apiladas", leyenda: cats, horizontal: true }, 500)],
    ["mosaico", () => construirMosaico(cats, { titulo: "Mosaico" }, 800)],
    ["leyenda", () => leyenda(cats)],
    ["tabla accesible", () => tablaAccesible(CARGAS[0], ["Respuesta", "Personas"], cats.map((c) => [c.etiqueta, c.n]))],
  ];
  test.each(casos)("%s: sin atributos de evento ni elementos inyectados", (_, construir) => {
    const el = construir();
    expect(peligros(el)).toEqual({ eventos: 0, inyectados: 0 });
  });
  test("las etiquetas se ven tal cual, como texto", () => {
    const svg = construirBarras(cats, { titulo: "Barras", vertical: true }, 800);
    expect(svg.textContent).toContain("<img src=x onerror=alert(1)>");
    expect(svg.querySelectorAll("g[data-info]")).toHaveLength(cats.length);
  });
  test("un color que no es #rrggbb ni var(--…) se sustituye por gris", () => {
    const svg = construirBarras([{ etiqueta: "x", n: 1, color: 'red" onload="alert(1)' }], { titulo: "t" }, 500);
    expect(svg.querySelector("rect")?.getAttribute("fill")).toBe("#9ca3af");
  });
});

describe("estructura accesible", () => {
  test("cada gráfico es una imagen con su nombre", () => {
    const svg = construirAnillo(cats, { titulo: "Sexo", centro: cats[0] }, 600);
    expect([svg.getAttribute("role"), svg.getAttribute("aria-label")]).toEqual(["img", "Sexo"]);
  });
  test("la tabla accesible tiene título, cabeceras y una fila por categoría", () => {
    const t = tablaAccesible("Edad", ["Respuesta", "Personas", "Porcentaje"], [["18–30", 40, "23 %"], ["31–45", 60, "34 %"]]);
    expect(t.querySelector("caption")?.textContent).toBe("Edad");
    expect(t.querySelectorAll("th[scope=col]")).toHaveLength(3);
    expect(t.querySelectorAll("th[scope=row]")).toHaveLength(2);
  });
});
