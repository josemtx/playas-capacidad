// Lo único que la web sabe de las respuestas: recuentos que salen de las vistas públicas
// (v_indicador y app.cruce), ya con las reglas de publicación aplicadas (ADR-004 y ADR-008).
export type Recuento = { n: number; op: Record<string, number> };

export type Agregados = {
  playa: string;
  campana: { id: string; nombre: string; inicio: string; fin: string | null };
  total: Record<string, Recuento>; // pregunta → recuento en toda la playa
  zonas: Record<string, Record<string, Recuento>>; // zona → pregunta → recuento
  cruces: Record<string, Record<string, Recuento>>; // cruce → opción de la 1.ª pregunta → recuento de la 2.ª
};

export type Cruce = { a: string; b: string; zona?: string };
export const claveCruce = ({ a, b, zona }: Cruce) => `${a}×${b}${zona ? `@${zona}` : ""}`;

// Cruces que usa el panel (la exportación calcula exactamente estos).
export const CRUCES: Cruce[] = [
  ["perfil.procedencia", "perfil.lugar"],
  ["perfil.procedencia", "uso.medio"],
  ["perfil.procedencia", "uso.estancia"],
  ["perfil.procedencia", "tolerancia.haria"],
  ["perfil.procedencia", "tolerancia.acoger"],
  ["perfil.procedencia", "servicios.suficientes"],
  ["perfil.edad", "tolerancia.dejaria"],
  ["perfil.edad", "servicios.suficientes"],
  ["uso.actividad", "uso.estancia"],
  ["uso.frecuencia", "uso.medio"],
  ["uso.frecuencia", "tolerancia.acoger"],
  ["uso.frecuencia", "condicionante.cierre_bano"],
  ["contexto.zona", "situacion"],
  ["contexto.zona", "espacio"],
  ["contexto.tipo_dia", "situacion"],
  ["contexto.franja", "saturacion"],
  ["contexto.franja", "comodidad"],
].map(([a, b]) => ({ a, b }));

// Percepción por zona y franja: estos cruces se piden para cada zona de la playa.
export const CRUCES_POR_ZONA: Cruce[] = [
  { a: "contexto.franja", b: "saturacion" },
  { a: "contexto.franja", b: "comodidad" },
];
