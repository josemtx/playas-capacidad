// @vitest-environment happy-dom
// Panel de datos (B-15): se monta solo con agregados, con las mismas cifras que la web del piloto,
// y los agregados versionados cumplen las reglas de publicación.
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { CRUCES, type Agregados, type Recuento } from "../src/datos/agregados.ts";
import { definir } from "../src/paginas/panel/definicion.ts";
import { percepcionPorZona } from "../src/paginas/panel/percepcion.ts";
import { leerCuestionario, leerPlaya } from "../scripts/playas.ts";

const ag: Agregados = JSON.parse(readFileSync("datos/agregados/confital-estudio-tfm.json", "utf-8"));
const config = leerPlaya("confital");
const cuestionario = leerCuestionario(ag.campana.cuestionario);

describe("agregados versionados (lo único que llega a la web)", () => {
  const recuentos = (): [string, Recuento][] => [
    ...Object.entries(ag.total),
    ...Object.values(ag.zonas).flatMap((z) => Object.entries(z)),
    ...Object.values(ag.cruces).flatMap((c) => Object.entries(c)),
  ];
  test("ningún grupo publicado tiene menos de 10 respuestas", () => {
    expect(recuentos().filter(([, r]) => r.n < 10)).toEqual([]);
  });
  test("solo hay preguntas conocidas (nada de texto libre)", () => {
    const conocidas = new Set(cuestionario.preguntas.map((p) => p.id));
    const preguntas = [...Object.keys(ag.total), ...Object.values(ag.zonas).flatMap((z) => Object.keys(z)), ...CRUCES.flatMap((c) => [c.a, c.b])];
    expect(preguntas.filter((p) => !conocidas.has(p))).toEqual([]);
  });
  test("los lugares de procedencia con menos de 5 personas solo aparecen como «Otro»", () => {
    const lugares = [ag.total["perfil.lugar"], ...Object.values(ag.cruces["perfil.procedencia×perfil.lugar"])];
    expect(lugares.flatMap((r) => Object.entries(r.op)).filter(([l, n]) => l !== "Otro" && n < 5)).toEqual([]);
  });
});

describe("panel", () => {
  const panel = definir(ag, config, cuestionario);
  test("cifras clave como en la web del piloto, con su intervalo de confianza", () => {
    expect(panel.kpis.map((k) => [k.valor, k.texto])).toEqual([
      ["174", "voces escuchadas"],
      ["58 %", "vive en Las Palmas de Gran Canaria"],
      ["64 %", "llega caminando"],
      ["74 %", "siente que hay espacio de sobra"],
      ["75 %", "pide más y mejores servicios"],
    ]);
    const ic = panel.kpis[3].ic!;
    expect([Math.round(100 * ic.inf), Math.round(100 * ic.sup)]).toEqual([67, 80]); // 129/174
  });
  test("cada gráfico se dibuja con sus datos y su tabla para lectores de pantalla", () => {
    for (const t of panel.bloques.flatMap((b) => b.tarjetas).filter((t) => !t.especial)) {
      const el = document.createElement("div");
      Object.defineProperty(el, "clientWidth", { value: 600 });
      document.body.append(el);
      t.dibujar(el);
      expect(el.querySelector("svg"), t.id).not.toBeNull();
      expect(el.querySelector("table"), t.id).not.toBeNull();
      el.remove();
    }
  });
  test("los cruces avisan de los grupos que no se publican", () => {
    const t = panel.bloques.flatMap((b) => b.tarjetas).find((x) => x.titulo === "Cómo veían la playa, según la zona")!;
    expect(t.nota).toBe("No se muestran 3 grupos con menos de 10 respuestas.");
  });
  test("percepción por zona: solo zonas y franjas con al menos 10 respuestas", () => {
    const rejilla = document.createElement("div");
    percepcionPorZona(rejilla, ag, config, cuestionario);
    expect([...rejilla.querySelectorAll(".chips button")].map((b) => b.textContent)).toEqual(["Pasarela de madera", "Área de reposo", "Pista de tierra"]);
    // Pasarela: todo el día, mañana y tarde (el mediodía no llega a 10)
    expect([...rejilla.querySelectorAll(".percepcion__datos .dia__celdas")[0].querySelectorAll(".celda__franja")].map((p) => p.textContent)).toEqual(["Todo el día", "Mañana", "Tarde"]);
    expect(rejilla.querySelector(".percepcion__datos .nota")?.textContent).toMatch(/menos de 10/);
    (rejilla.querySelectorAll<HTMLButtonElement>(".chips button")[1]).click();
    expect(rejilla.querySelector(".percepcion__datos h4")?.textContent).toBe("Cuánta gente sentían a su alrededor · Área de reposo");
  });
});
