// La paleta del código (src/web/paleta.ts) y la de las hojas de estilo (src/tokens.css) no se separan.
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { PALETA } from "../src/web/paleta.ts";

test("cada color de PALETA es el mismo que su variable en tokens.css", () => {
  const css = readFileSync("src/tokens.css", "utf-8");
  for (const [nombre, valor] of Object.entries(PALETA)) {
    const variable = "--" + nombre.replace(/([A-Z0-9])/g, (l) => "-" + l.toLowerCase());
    expect(css, variable).toContain(`${variable}: ${valor};`);
  }
});
