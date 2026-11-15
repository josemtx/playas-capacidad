// Capacidad de carga por unidad ambiental y uso (método del TFG y del artículo JORT 55, 2026):
//   física   CCF = superficie / espacio por persona
//   real     CCR = CCF × Π (proporción que se conserva tras cada factor), redondeando tras cada factor
//   efectiva CCE = CCR × capacidad de manejo
// Funciones puras, sin DOM: las usan la web, los informes y los tests.

export type Factor = { nombre: string; conserva: number; icono?: string };

const entero = (x: number) => Math.round(x);

export const capacidadFisica = (superficie: number, espacioPorPersona: number) => {
  if (!(superficie >= 0) || !(espacioPorPersona > 0)) throw new RangeError("Superficie ≥ 0 y espacio por persona > 0");
  return entero(superficie / espacioPorPersona);
};

// Cifra tras cada factor, en orden (la última es la CCR). Así se puede animar el embudo paso a paso.
export const capacidadRealPasoAPaso = (ccf: number, factores: Factor[]) =>
  factores.reduce<number[]>((pasos, f) => {
    if (!(f.conserva > 0 && f.conserva <= 1)) throw new RangeError(`Factor «${f.nombre}»: la proporción que se conserva debe estar entre 0 y 1`);
    return [...pasos, entero((pasos.length ? pasos[pasos.length - 1] : ccf) * f.conserva)];
  }, []);

export const capacidadReal = (ccf: number, factores: Factor[]) => {
  const pasos = capacidadRealPasoAPaso(ccf, factores);
  return pasos.length ? pasos[pasos.length - 1] : ccf;
};

export const capacidadEfectiva = (ccr: number, capacidadManejo: number) => {
  if (!(capacidadManejo > 0 && capacidadManejo <= 1)) throw new RangeError("La capacidad de manejo debe estar entre 0 y 1");
  return entero(ccr * capacidadManejo);
};

// Simulación «más servicios, más capacidad»: CCE si los servicios cubrieran la proporción `cubierto`.
export const simularServicios = (ccr: number, cubierto: number) => capacidadEfectiva(ccr, cubierto);
