// Estadística para publicar cifras con su incertidumbre (auditoría H-16).
// Proporciones con intervalo de Wilson y diferencias con el método de Newcombe (híbrido de Wilson).

export const Z95 = 1.959963984540054;
// Por debajo de N_MINIMO no se publica la celda; por debajo de N_AVISO se publica con aviso.
export const N_MINIMO = 10;
export const N_AVISO = 30;

export type Intervalo = { p: number; inf: number; sup: number }; // proporciones de 0 a 1

export function wilson(exitos: number, n: number, z = Z95): Intervalo {
  if (!Number.isInteger(exitos) || !Number.isInteger(n) || n <= 0 || exitos < 0 || exitos > n) throw new RangeError(`Proporción no válida: ${exitos}/${n}`);
  const p = exitos / n;
  const z2 = z * z;
  const centro = (p + z2 / (2 * n)) / (1 + z2 / n);
  const semi = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / (1 + z2 / n);
  return { p, inf: Math.max(0, centro - semi), sup: Math.min(1, centro + semi) };
}

// Diferencia p1 − p2 (p. ej. después − antes de una actuación) con su intervalo.
export function diferencia(a: { exitos: number; n: number }, b: { exitos: number; n: number }, z = Z95): Intervalo {
  const w1 = wilson(a.exitos, a.n, z);
  const w2 = wilson(b.exitos, b.n, z);
  const d = w1.p - w2.p;
  return {
    p: d,
    inf: d - Math.sqrt((w1.p - w1.inf) ** 2 + (w2.sup - w2.p) ** 2),
    sup: d + Math.sqrt((w1.sup - w1.p) ** 2 + (w2.p - w2.inf) ** 2),
  };
}

// ¿Hay cambio? Solo si el intervalo de la diferencia no incluye el 0.
export const hayCambio = (i: Intervalo) => i.inf > 0 || i.sup < 0;

export const publicable = (n: number) => n >= N_MINIMO;
export const conAviso = (n: number) => n >= N_MINIMO && n < N_AVISO;

// Margen de error máximo (p = 0,5), en proporción.
export const margenMaximo = (n: number, z = Z95) => z * Math.sqrt(0.25 / n);

// «74 % (67–80 %)» para textos y gráficos.
export const formatoIntervalo = (i: Intervalo) => `${Math.round(100 * i.p)} % (${Math.round(100 * i.inf)}–${Math.round(100 * i.sup)} %)`;
