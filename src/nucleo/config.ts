// Configuración de una playa (config/playas/<id>/): todo lo propio de cada playa vive en datos,
// no en el código (auditoría H-11, ADR-006). Este módulo define su forma y la valida.
import { capacidadEfectiva, capacidadFisica, capacidadReal, type Factor } from "./capacidad.ts";

export type Playa = {
  id: string;
  prefijo?: string; // 2 a 4 letras para los códigos de sus carteles (p. ej. "CF" → CF-D-01-v1)
  nombre: string;
  municipio: string;
  isla: string;
  centro: [number, number]; // lon, lat (WGS84)
  tipo: string[];
  espacioProtegido?: string;
  idiomas: string[];
  modulos: string[];
  estudio?: { descripcion: string; cierreEncuesta?: string; articulo?: string };
  zonasCompuestas?: { id: string; nombre: string; usos: string[] }[];
  encuadreSin?: string[]; // unidades que se salen del encuadre de los mapas pequeños (p. ej. una pista muy larga)
  // Portada del informe mensual: quién lo firma (también, autor del PDF), logo (ruta en la web) y créditos
  informe?: { autoria: string; logo?: string; participantes?: string[]; instituciones?: string[] };
  conteos?: { periodos: string[]; franjas: string; picos: Record<string, string[]> };
  pie?: { fuentes?: string }; // pie de sus páginas: origen de los datos
  enPortada?: boolean; // false: no sale en la portada (la playa ficticia de las pruebas)
  // Su página corta (ADR-023): estado del estudio, textos propios y la respuesta de capacidad.
  // Sin textos, la página usa los genéricos de cada apartado.
  pagina?: {
    estado?: "estudio" | "demostracion";
    periodo?: string;
    lugar?: string; // barrio o zona: «La Isleta»
    resumen?: string; // una línea, en su ficha de la portada
    entrada?: string;
    apartados?: Partial<Record<"cabe" | "opina" | "mejorar" | "proponemos", string>>;
    estudio?: string; // de qué trata su estudio completo
    // La respuesta para la playa entera (auditoría A1): la pregunta, su respuesta corta y las zonas que
    // la explican, en ese orden (id de una zona compuesta o de un uso). Sin ella, la página enseña las
    // zonas que más gente acogen, sin respuesta.
    capacidad?: { pregunta: string; respuesta: string; texto?: string; zonas: string[] };
  };
  // Su foto aérea con las zonas dibujadas encima (portada de la web, si es la destacada). La foto se pide
  // al WMS de GRAFCAN en EPSG:3857 y «bbox» es su encuadre en metros (oeste, sur, este, norte); «movil»,
  // una copia más pequeña. «etiquetas»: las zonas que llevan su capacidad escrita, con la posición de la
  // etiqueta en % de la foto.
  aerea?: { imagen: string; versiones?: string[]; bbox: [number, number, number, number]; texto: string; etiquetas?: { zona: string; x: number; y: number }[] };
  // Reporte ciudadano de conflictos (ADR-020): si se admite (no abrirlo antes de validar el texto
  // legal, B-04), cuántos al día como mucho (50 por defecto) y el canal municipal de avisos, si lo hay.
  reportes?: { abierto: boolean; topeDiario?: number; avisos?: { nombre: string; url: string } };
};

export type Uso = {
  id: string;
  nombre: string;
  ccf: number;
  ccr: number;
  cce: number;
  capacidadManejo: number;
  calculo?: { superficie: number; unidadSuperficie: string; espacioPorPersona: number; factores: Factor[] };
};
export type Unidad = { codigo: string; nombre: string; color: string; usos: Uso[]; nota?: string; articulo?: "el" | "la" | "los" | "las" }; // artículo: «el área de reposo», «las canchas» (si no, «la»)
export type Capacidad = { metodo: string; unidades: Unidad[] };

export type Categoria = { codigo: string; nombre: string; responsable: string; sensible?: boolean; color?: string }; // color: el de sus conflictos en el mapa público
export type Taxonomia = { categorias: Categoria[]; conflictosEstudio?: { id: string; categoria: string; corto: string; color: string; fotos: number }[] };

export type Unidades = { type: "FeatureCollection"; features: { properties: { codigo: string; nombre: string }; geometry: { type: string; coordinates: unknown } }[] };

// Interpretaciones del equipo que el panel muestra junto a las cifras (panel.json): solo valen para esa playa.
export type TextosPanel = { nota?: string; intros?: Record<string, string>; frases?: Record<string, string> };
export type ConfigPlaya = { playa: Playa; capacidad: Capacidad; taxonomia: Taxonomia; unidades: Unidades; panel?: TextosPanel };
export type Resultado = { errores: string[]; avisos: string[] };

export const HEX = /^#[0-9a-f]{6}$/i;
// «Las Palmas de Gran Canaria» → «las-palmas-de-gran-canaria» (ids de municipio y archivos de lugares).
export const slug = (t: string) =>
  t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const ID = /^[a-z0-9_-]+$/;

export function validarPlaya(c: ConfigPlaya): Resultado {
  const errores: string[] = [];
  const avisos: string[] = [];
  const error = (cond: unknown, texto: string) => void (cond || errores.push(texto));
  const { playa, capacidad, taxonomia, unidades } = c;

  // Playa
  error(ID.test(playa.id ?? ""), `playa.id «${playa.id}»: solo minúsculas, números, - y _`);
  error(playa.prefijo === undefined || /^[A-Z]{2,4}$/.test(playa.prefijo), `playa.prefijo «${playa.prefijo}»: de 2 a 4 letras mayúsculas`);
  if (playa.reportes) {
    const r = playa.reportes;
    error(typeof r.abierto === "boolean", "playa.reportes.abierto: true o false");
    error(r.topeDiario === undefined || (Number.isInteger(r.topeDiario) && r.topeDiario > 0), "playa.reportes.topeDiario: un entero mayor que 0");
    error(!r.avisos || (r.avisos.nombre?.trim() && /^https:\/\/\S+$/.test(r.avisos.url ?? "")), "playa.reportes.avisos: nombre y una dirección https://");
  }
  for (const campo of ["nombre", "municipio", "isla"] as const) error(typeof playa[campo] === "string" && playa[campo].trim(), `playa.${campo} vacío`);
  const [lon, lat] = playa.centro ?? [];
  error(Math.abs(lon) <= 180 && Math.abs(lat) <= 90, "playa.centro debe ser [lon, lat] en WGS84");
  error(Array.isArray(playa.idiomas) && playa.idiomas.includes("es"), "playa.idiomas debe incluir «es»");

  // Unidades: la geometría y la capacidad hablan de las mismas unidades
  const enMapa = new Set(unidades.features.map((f) => f.properties.codigo));
  const enCapacidad = new Set(capacidad.unidades.map((u) => u.codigo));
  for (const cod of enMapa) error(enCapacidad.has(cod), `Unidad ${cod}: está en unidades.geojson pero no en capacidad.json`);
  for (const cod of enCapacidad) error(enMapa.has(cod), `Unidad ${cod}: está en capacidad.json pero no en unidades.geojson`);
  for (const f of unidades.features) error(/Polygon$/.test(f.geometry?.type ?? ""), `Unidad ${f.properties.codigo}: la geometría debe ser un polígono`);

  // Capacidades: coherentes entre sí y con su cálculo, si lo hay
  const usos = new Set<string>();
  for (const u of capacidad.unidades) {
    error(HEX.test(u.color), `Unidad ${u.codigo}: color «${u.color}» no es #rrggbb`);
    if (!u.usos.length) error(u.nota, `Unidad ${u.codigo}: sin usos ni nota que lo explique`);
    for (const x of u.usos) {
      const q = `${u.codigo}/${x.nombre}`;
      error(!usos.has(x.id), `Uso ${x.id} repetido`);
      usos.add(x.id);
      error(x.ccf >= x.ccr && x.ccr >= x.cce && x.cce >= 0, `${q}: debe cumplirse CCF ≥ CCR ≥ CCE ≥ 0 (${x.ccf}, ${x.ccr}, ${x.cce})`);
      error(x.capacidadManejo > 0 && x.capacidadManejo <= 1, `${q}: capacidadManejo debe estar entre 0 y 1`);
      if (x.capacidadManejo > 0 && x.capacidadManejo <= 1) {
        const esperada = capacidadEfectiva(x.ccr, x.capacidadManejo);
        if (esperada !== x.cce) avisos.push(`${q}: CCE publicada ${x.cce}, pero CCR × capacidad de manejo = ${x.ccr} × ${x.capacidadManejo} = ${esperada}. Revisar con la fuente.`);
      }
      if (x.calculo) {
        const ccf = capacidadFisica(x.calculo.superficie, x.calculo.espacioPorPersona);
        error(ccf === x.ccf, `${q}: CCF ${x.ccf} no coincide con superficie / espacio = ${ccf}`);
        const ccr = capacidadReal(x.ccf, x.calculo.factores);
        error(ccr === x.ccr, `${q}: CCR ${x.ccr} no coincide con el cálculo con sus factores = ${ccr}`);
      }
    }
  }
  for (const z of playa.zonasCompuestas ?? []) for (const id of z.usos) error(usos.has(id), `Zona ${z.id}: el uso ${id} no existe en capacidad.json`);
  const zonaValida = (id: string) => usos.has(id) || !!playa.zonasCompuestas?.some((z) => z.id === id);
  for (const id of playa.pagina?.capacidad?.zonas ?? []) error(zonaValida(id), `pagina.capacidad: la zona ${id} no es un uso ni una zona compuesta`);
  for (const e of playa.aerea?.etiquetas ?? []) error(zonaValida(e.zona), `aerea.etiquetas: la zona ${e.zona} no es un uso ni una zona compuesta`);
  error(!playa.pagina?.estado || ["estudio", "demostracion"].includes(playa.pagina.estado), `pagina.estado «${playa.pagina?.estado}»: «estudio» o «demostracion»`);
  for (const cod of playa.encuadreSin ?? []) error(enMapa.has(cod), `encuadreSin: la unidad ${cod} no está en unidades.geojson`);

  // Taxonomía de conflictos
  const cats = new Set(taxonomia.categorias.map((x) => x.codigo));
  error(cats.has("OTR"), "La taxonomía debe tener la categoría «OTR» (otro)");
  for (const c of taxonomia.categorias) error(c.color === undefined || HEX.test(c.color), `Categoría ${c.codigo}: color «${c.color}» no es #rrggbb`);
  for (const k of taxonomia.conflictosEstudio ?? []) {
    error(cats.has(k.categoria), `Conflicto ${k.id}: la categoría ${k.categoria} no existe`);
    error(HEX.test(k.color), `Conflicto ${k.id}: color «${k.color}» no es #rrggbb`);
    const cat = taxonomia.categorias.find((x) => x.codigo === k.categoria);
    if (cat?.sensible && k.fotos > 0) avisos.push(`Conflicto ${k.id} (${cat.nombre}): categoría sensible con ${k.fotos} fotos. No publicarlas sin revisión ni difuminado.`);
  }
  return { errores, avisos };
}

// El nombre de la playa dentro de una frase: «El Confital» → «el Confital», «del Confital», «al Confital».
export const enFrase = (nombre: string) => {
  const el = nombre.replace(/^(El|La|Los|Las) /, (m) => m.toLowerCase());
  const masculino = el.startsWith("el ");
  return { el, del: masculino ? `del ${el.slice(3)}` : `de ${el}`, al: masculino ? `al ${el.slice(3)}` : `a ${el}` };
};

// Una zona de la respuesta de capacidad: una zona compuesta (su nombre y la suma de sus usos) o un uso
// (con el nombre de su unidad, si es su único uso). «codigos»: las unidades que ocupa, para dibujarla.
export const zonaCapacidad = (c: ConfigPlaya, id: string) => {
  const compuesta = c.playa.zonasCompuestas?.find((z) => z.id === id);
  if (compuesta) {
    const codigos = [...new Set(c.capacidad.unidades.filter((u) => u.usos.some((x) => compuesta.usos.includes(x.id))).map((u) => u.codigo))];
    return { id, nombre: compuesta.nombre, cce: capacidadZona(c, id), codigos };
  }
  const unidad = c.capacidad.unidades.find((u) => u.usos.some((x) => x.id === id));
  const uso = unidad?.usos.find((x) => x.id === id);
  if (!unidad || !uso) throw new Error(`Zona desconocida: ${id}`);
  return { id, nombre: unidad.usos.length === 1 ? unidad.nombre : `${unidad.nombre} (${uso.nombre.toLowerCase()})`, cce: uso.cce, codigos: [unidad.codigo] };
};

// Capacidad efectiva de una zona compuesta (p. ej. el área de reposo: C.1 + C.2).
export const capacidadZona = (c: ConfigPlaya, zonaId: string) => {
  const zona = c.playa.zonasCompuestas?.find((z) => z.id === zonaId);
  if (!zona) throw new Error(`Zona desconocida: ${zonaId}`);
  const usos = c.capacidad.unidades.flatMap((u) => u.usos);
  return zona.usos.reduce((suma, id) => suma + (usos.find((x) => x.id === id)?.cce ?? 0), 0);
};
