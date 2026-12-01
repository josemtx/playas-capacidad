// Panel de gestión (B-21): lo que no depende del navegador. El ciclo de un conflicto (auditoría
// 05b §5) está también en la base (cambiar_estado()), que es quien manda; aquí, para ofrecer solo
// los pasos posibles.
export const ESTADOS: Record<string, string> = {
  nuevo: "Nuevo",
  validado: "Validado",
  asignado: "Asignado",
  en_actuacion: "En actuación",
  resuelto: "Resuelto",
  reabierto: "Reabierto",
  descartado: "Descartado",
};
export const SIGUIENTES: Record<string, string[]> = {
  nuevo: ["validado", "descartado"],
  validado: ["asignado", "descartado"],
  asignado: ["en_actuacion"],
  en_actuacion: ["resuelto"],
  resuelto: ["reabierto"],
  reabierto: ["asignado"],
};

// Los rechazos de la base, en palabras.
const MENSAJES: Record<string, string> = {
  sin_permiso: "No tienes permiso para esto, o ya no está pendiente.",
  ya_moderado: "Otra persona acaba de moderar este reporte. Recarga la página.",
  falta_titulo: "Pon un título al conflicto nuevo.",
  conflicto_no_valido: "Ese conflicto no es de la misma playa y categoría, o está descartado.",
  cita_no_valida: "Este texto no se puede publicar como cita (categoría sensible, sin texto o descartado).",
  estado_no_valido: "Ese cambio de estado no está permitido.",
  accion_no_valida: "Acción desconocida.",
};
export const mensajeDe = (error: { message?: string } | null | undefined) =>
  MENSAJES[error?.message ?? ""] ?? `No se ha podido guardar${error?.message ? ` (${error.message})` : ""}. Comprueba la conexión y vuelve a intentarlo.`;

// Cómo se sugiere un conflicto parecido a un reporte.
export const porque = (p: { unidad_codigo: string | null; distancia_m: number | null }, unidadReporte: string | null) =>
  p.distancia_m !== null && p.distancia_m <= 25 ? `a ${p.distancia_m} m` : p.unidad_codigo && p.unidad_codigo === unidadReporte ? "misma zona" : "parecido";
