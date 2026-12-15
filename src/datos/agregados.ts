// Lo único que la web sabe de las respuestas: recuentos que salen de las vistas públicas
// (v_indicador y cruce), ya con las reglas de publicación aplicadas (ADR-004 y ADR-008).
export type Recuento = { n: number; op: Record<string, number> };

export type Agregados = {
  playa: string;
  // actualizado (AAAA-MM-DD): el día en que cambió por última vez alguna cifra publicada; solo en las
  // campañas en curso (scripts/exportar-agregados.ts, fechar).
  campana: { id: string; nombre: string; inicio: string; fin: string | null; cuestionario: string; actualizado?: string };
  total: Record<string, Recuento>; // pregunta → recuento en toda la playa
  meses: Record<string, Record<string, Recuento>>; // «2026-01» → pregunta → recuento (toda la playa)
  zonas: Record<string, Record<string, Recuento>>; // zona → pregunta → recuento
  cruces: Record<string, Record<string, Recuento>>; // cruce → opción de la 1.ª pregunta → recuento de la 2.ª
};

export type Cruce = { a: string; b: string; zona?: string };
export const claveCruce = ({ a, b, zona }: Cruce) => `${a}×${b}${zona ? `@${zona}` : ""}`;

// Cruces que usa el panel (la exportación calcula exactamente estos). Son los únicos que la base deja
// pedir al público: si cambian, hay que cambiar también la tabla cruce_publico (migración 0007).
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

// Datos públicos de una playa que no dependen de una campaña: conteos de afluencia y conflictos
// visibles (con sus citas publicadas); los de categorías sensibles, solo como recuento por zona.
export type Conteo = { periodo: string | null; tipo_dia: string | null; franja: string; zona: string; medida: string; valor: number };
export type ConflictoPublico = {
  id: number;
  categoria: string;
  titulo: string;
  descripcion: string | null;
  unidad: string | null;
  estado: string;
  fuente: string | null;
  reportes: number; // avisos validados que lo respaldan
  abierto: string; // AAAA-MM-DD (ADR-022)
  resuelto: string | null;
  aproximado: boolean; // sin sitio exacto: la geometría es la de su zona
  citas: string[];
  geometria: { type: string; coordinates: unknown };
};
export type ConflictosZona = { categoria: string; nombre: string; sensible: boolean; unidad: string; conflictos: number; resueltos: number };
export type DatosPlaya = { playa: string; conteos: Conteo[]; conflictos: ConflictoPublico[]; conflictosPorZona: ConflictosZona[] };
