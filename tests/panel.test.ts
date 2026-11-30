// @vitest-environment happy-dom
// Panel de datos (B-15): se monta solo con agregados, con las mismas cifras que la web del piloto,
// y los agregados versionados cumplen las reglas de publicación.
import { readdirSync, readFileSync } from "node:fs";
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
    // Las zonas de menos de 10 van juntas (y con ellas la pista, la más pequeña, para llegar a 10): no se pueden deducir restando (ADR-016).
    expect(t.nota).toBe("Los grupos con menos de 10 respuestas van juntos en «Otras zonas», con alguno más pequeño si hace falta para llegar a 10.");
  });
  test("percepción por zona: solo zonas y franjas con al menos 10 respuestas", () => {
    const rejilla = document.createElement("div");
    percepcionPorZona(rejilla, ag, config, cuestionario);
    expect([...rejilla.querySelectorAll(".chips button")].map((b) => b.textContent)).toEqual(["Pasarela de madera", "Área de reposo"]);
    // Pasarela: todo el día, mañana y las otras franjas juntas (el mediodía no llega a 10 y se le junta la tarde)
    expect([...rejilla.querySelectorAll(".percepcion__datos .dia__celdas")[0].querySelectorAll(".celda__franja")].map((p) => p.textContent)).toEqual(["Todo el día", "Mañana", "Otras franjas"]);
    expect(rejilla.querySelector(".percepcion__datos .nota")?.textContent).toMatch(/menos de 10/);
    (rejilla.querySelectorAll<HTMLButtonElement>(".chips button")[1]).click();
    expect(rejilla.querySelector(".percepcion__datos h4")?.textContent).toBe("Cuánta gente sentían a su alrededor · Área de reposo");
  });
});

describe("el panel de una playa que no es el Confital", () => {
  // Lo mismo que vería una playa nueva: sin sus interpretaciones (panel.json), sin las preguntas de
  // los módulos que no tiene y, al empezar una campaña, casi sin cruces publicados.
  const sinTextos = { ...config, panel: undefined };
  const sinModulos: Agregados = { ...ag, total: Object.fromEntries(Object.entries(ag.total).filter(([k]) => !k.startsWith("condicionante."))), cruces: Object.fromEntries(Object.entries(ag.cruces).filter(([k]) => !k.includes("condicionante."))) };
  const alEmpezar: Agregados = { ...sinModulos, zonas: {}, cruces: {} };

  test("sin las frases propias de la playa, las introducciones son neutras y no se afirma nada del Confital", () => {
    const textos = JSON.stringify(definir(ag, sinTextos, cuestionario).bloques.map((b) => [b.intro, b.tarjetas.map((t) => t.destacado)]));
    for (const frase of [...Object.values(config.panel!.intros!), ...Object.values(config.panel!.frases!)]) expect(textos, frase).not.toContain(frase);
    expect(textos).toContain("Cada barra es un grupo y muestra cómo se reparten sus respuestas.");
    // Con ellas (el Confital), el panel las dice.
    expect(JSON.stringify(definir(ag, config, cuestionario).bloques.map((b) => [b.intro, b.tarjetas.map((t) => t.destacado)]))).toContain("desde 2017 el baño no se recomienda");
  });

  test("las frases propias de una playa están en su configuración, no en el código", () => {
    const codigo = readdirSync("src", { recursive: true, encoding: "utf-8" }).filter((f) => f.endsWith(".ts")).map((f) => readFileSync(`src/${f}`, "utf-8")).join(" ");
    for (const frase of [...Object.values(config.panel!.intros!), ...Object.values(config.panel!.frases!)]) expect(codigo.includes(frase), frase).toBe(false);
    for (const u of config.capacidad.unidades) expect(codigo.includes(`"${u.nombre}"`), u.nombre).toBe(false);
  });

  test("sin una pregunta, su tarjeta no sale y las demás, sí; al empezar una campaña, el panel no se rompe", () => {
    const ids = (a: Agregados) => definir(a, sinTextos, cuestionario).bloques.flatMap((b) => b.tarjetas.map((t) => t.id));
    const todas = ids(ag), sin = ids(sinModulos);
    expect(todas.filter((id) => !sin.includes(id))).toEqual(["le-condiciona-que-no-se-recomiende-el-bano", "le-condiciona-el-cierre-al-trafico", "el-cierre-al-bano-segun-la-frecuencia-de-visita"]);
    const pocas = definir(alEmpezar, sinTextos, cuestionario);
    expect(pocas.kpis[0]).toMatchObject({ valor: "174" });
    expect(pocas.bloques.map((b) => b.id)).toEqual(["quien", "motivos", "habitos", "sensacion", "gestion", "cruces"]);
    expect(pocas.bloques.find((b) => b.id === "cruces")!.tarjetas).toEqual([]);
    expect(pocas.bloques.flatMap((b) => b.tarjetas).every((t) => t.n > 0)).toBe(true);
    // Sin ninguna respuesta todavía tampoco falla: no hay tarjetas.
    expect(definir({ ...ag, total: {}, meses: {}, zonas: {}, cruces: {} }, sinTextos, cuestionario).bloques.flatMap((b) => b.tarjetas)).toEqual([]);
  });

  test("«la limpieza es la peor valorada», pero «el socorrismo es el peor valorado»", () => {
    const frase = (a: Agregados) => definir(a, sinTextos, cuestionario).bloques.find((b) => b.id === "gestion")!.tarjetas.find((t) => t.id === "como-valoran-cada-servicio")!.destacado;
    expect(frase(ag)).toMatch(/^El socorrismo es el peor valorado: \d+ % lo considera/);
    const sinSocorrismo: Agregados = { ...ag, total: Object.fromEntries(Object.entries(ag.total).filter(([k]) => k !== "servicio.socorrismo")) };
    expect(frase(sinSocorrismo)).toMatch(/^La [a-zñáéíóú]+ es la peor valorada: \d+ % la considera/);
  });
});

