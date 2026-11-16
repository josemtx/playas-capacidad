// Carteles con QR (#5): el QR de cada cartel se lee (lo comprueba otra librería, jsQR) y abre la
// encuesta de su playa con su código; el cartel dice la zona y que no se pide nombre ni correo.
import jsQR from "jsqr";
import { describe, expect, test } from "vitest";
import { direccion, htmlCarteles, MARGEN_QR, qr } from "../scripts/carteles.ts";
import { idsCampanas, idsPlayas, leerCampana } from "../scripts/playas.ts";

const BASE = "https://playas.ejemplo.org/";

// Lo que vería una cámara: los módulos como píxeles (cada módulo, `escala` píxeles) con su margen blanco.
function leer(modulos: boolean[][], escala = 4, margen = MARGEN_QR) {
  const lado = (modulos.length + 2 * margen) * escala;
  const px = new Uint8ClampedArray(lado * lado * 4).fill(255);
  modulos.forEach((fila, f) =>
    fila.forEach((oscuro, c) => {
      if (!oscuro) return;
      for (let y = 0; y < escala; y++)
        for (let x = 0; x < escala; x++) {
          const i = (((f + margen) * escala + y) * lado + (c + margen) * escala + x) * 4;
          px[i] = px[i + 1] = px[i + 2] = 0;
        }
    }),
  );
  return jsQR(px, lado, lado)?.data;
}

describe("carteles con QR", () => {
  test("el QR de cada cartel de cada campaña se lee y lleva a la encuesta de su playa con su código", () => {
    let carteles = 0;
    for (const playa of idsPlayas())
      for (const campana of idsCampanas(playa))
        for (const k of leerCampana(playa, campana).canales.filter((x) => x.tipo === "cartel")) {
          const url = direccion(BASE, playa, k.codigo);
          expect(url).toBe(`https://playas.ejemplo.org/playas/${playa}/encuesta/?canal=${k.codigo}`);
          expect(leer(qr(url)), k.codigo).toBe(url);
          carteles++;
        }
    expect(carteles).toBe(10); // 8 zonas del Confital y 2 de la playa de ejemplo
  });

  test("se sigue leyendo con una esquina tapada (nivel de corrección Q)", () => {
    const modulos = qr(direccion(BASE, "confital", "CF-D-01-v1"));
    const n = modulos.length, tapado = Math.floor(n / 4);
    // Una mancha blanca en el centro, de un cuarto del lado: como una pegatina o el salitre.
    const danado = modulos.map((fila, f) => fila.map((oscuro, c) => oscuro && !(Math.abs(f - n / 2) < tapado / 2 && Math.abs(c - n / 2) < tapado / 2)));
    expect(leer(danado)).toBe(direccion(BASE, "confital", "CF-D-01-v1"));
  });

  test("cada cartel dice su zona, cómo responder en los dos idiomas y que no se pide nombre ni correo", () => {
    const { html, carteles, titulo } = htmlCarteles("confital", "confital-2026", BASE);
    expect(carteles).toHaveLength(8);
    expect(titulo).toBe("Carteles de la encuesta · El Confital · Seguimiento 2026–2027 (borrador)");
    expect(html.match(/<section class="cartel">/g)).toHaveLength(8);
    expect(html).toContain("¿Cómo ves hoy el Confital?");
    expect(html).toContain("Estás en: <strong>Pasarela de madera</strong> (zona D)");
    expect(html.match(/No pedimos nombre ni correo\./g)).toHaveLength(8);
    expect(html.match(/We do not ask for your name or email\./g)).toHaveLength(8);
    expect(html).toContain("https://playas.ejemplo.org/playas/confital/encuesta/?canal=CF-D-01-v1");
    expect(html).toContain("BORRADOR · no colocar");
    expect(htmlCarteles("confital", "confital-2026", BASE, false).html).not.toContain("BORRADOR");
    // La dirección de la web publicada, completa: con https y acabada en /.
    for (const mala of ["playas.ejemplo.org/", "http://playas.ejemplo.org/", "https://playas.ejemplo.org", "https://playas.ejemplo.org/?x=1/"]) expect(() => htmlCarteles("confital", "confital-2026", mala)).toThrow(/dirección de la web/);
  });
});
