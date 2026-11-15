// Cuestionario versionado (#1 del handoff): los archivos de config/cuestionarios/ son válidos, el
// troncal se puede comparar con el estudio y ningún texto de opción vive en el código (src/).
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { codigoDe, pregunta, rellenar, validarCuestionario, type Cuestionario } from "../src/nucleo/cuestionario.ts";
import { idsCuestionarios, idsPlayas, leerCuestionario, leerPlaya } from "../scripts/playas.ts";

const estudio = leerCuestionario("estudio-tfm-2025");
const troncal = leerCuestionario("troncal-1.0");

describe("cuestionarios", () => {
  test("todos los de config/cuestionarios/ son válidos", () => {
    expect(idsCuestionarios()).toEqual(["estudio-tfm-2025", "troncal-1.0"]);
    for (const id of idsCuestionarios()) expect(validarCuestionario(leerCuestionario(id)), id).toEqual([]);
  });

  test("el validador explica los errores", () => {
    const malo: Cuestionario = structuredClone(estudio);
    const espacio = pregunta(malo, "espacio")!;
    espacio.opciones![1].codigo = "muy_amplio"; // repetido
    espacio.opciones![2].es = "Lejos de {pais}"; // plantilla desconocida
    pregunta(malo, "saturacion")!.opciones![0].en = "High"; // el mismo texto que otra opción
    pregunta(malo, "perfil.estudios")!.opciones = []; // pregunta de respuesta única sin opciones
    malo.indicadores[0].opciones = ["inexistente"];
    expect(validarCuestionario(malo)).toEqual([
      "Pregunta perfil.estudios: sin opciones",
      "Pregunta espacio, opción muy_amplio: código repetido",
      "Pregunta espacio, opción adecuado: plantilla {pais} desconocida (playa, isla o municipio)",
      "Pregunta saturacion, opción alto: el texto «High» es también el de la opción muy_bajo",
      "Indicador espacio: la opción inexistente no existe en espacio",
    ]);
  });

  test("el troncal es comparable con el estudio: mismas preguntas, códigos e indicadores", () => {
    const forma = (c: Cuestionario) => c.preguntas.map((p) => [p.id, p.tipo, p.opciones?.map((o) => o.codigo)]);
    expect(forma(troncal)).toEqual(forma(estudio));
    expect(troncal.indicadores).toEqual(estudio.indicadores);
  });

  test("el troncal no nombra ninguna playa, municipio ni isla: van con plantillas", () => {
    const texto = JSON.stringify(troncal.preguntas);
    const lugares = idsPlayas().flatMap((id) => {
      const { nombre, municipio, isla } = leerPlaya(id).playa;
      return [nombre.replace(/^(El|La|Los|Las) /, ""), municipio, isla];
    });
    expect(lugares.filter((l) => texto.includes(l))).toEqual([]);
    const otro = pregunta(troncal, "perfil.procedencia")!.opciones!.find((o) => o.codigo === "otro_municipio")!;
    expect(rellenar(otro.es, leerPlaya("confital").playa)).toBe("Otro municipio de Gran Canaria");
  });

  test("una respuesta escrita se convierte en el código de su opción, en español o en inglés", () => {
    const modo = pregunta(estudio, "contexto.modo")!;
    expect([codigoDe(modo, "Presencial"), codigoDe(modo, "Online")]).toEqual(["presencial", "en_linea"]);
    expect(() => codigoDe(pregunta(estudio, "espacio")!, "Enorme")).toThrow(/no es ninguna de sus opciones/);
  });

  test("ningún texto de opción está escrito en el código (src/)", () => {
    // Excepciones: «Sí» y «No» genéricos (tablas), «Otro» (grupo de lugares de la regla de publicación) y
    // «Pico» y «Valle», que son los tipos de día de los conteos de campo, no respuestas.
    const permitidos = new Set(["Sí", "No", "Otro", "Pico", "Valle"]);
    const textos = new Set([estudio, troncal].flatMap((c) => c.preguntas.flatMap((p) => p.opciones ?? []).flatMap((o) => [o.es, o.corto ?? o.es])));
    const literales = readdirSync("src", { recursive: true, encoding: "utf-8" })
      .filter((f) => f.endsWith(".ts"))
      .flatMap((f) => [...readFileSync(join("src", f), "utf-8").matchAll(/(["'`])((?:(?!\1)[^\\\n])*)\1/g)].map((m) => [f, m[2]]));
    expect(literales.filter(([, t]) => textos.has(t) && !permitidos.has(t))).toEqual([]);
  });
});
