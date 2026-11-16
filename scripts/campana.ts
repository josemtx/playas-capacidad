// Campañas de encuesta (config/playas/<id>/campanas/<campaña>.json; ver src/nucleo/campana.ts).
//
//   npm run campana:nueva <playa> <campaña> <inicio AAAA-MM-DD> [nombre]
//       Crea el archivo de la campaña con un cartel por zona, un canal para quien encuesta y uno
//       para el enlace web. Después se edita a mano (fechas, carteles de más o de menos…).
//   npm run campana:sql <playa> <campaña> <archivo.sql>
//       Escribe el SQL que la crea o la pone al día en la base (se ejecuta en el editor SQL del
//       proveedor: docs/nube.md). No contiene datos personales.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { canalesPorDefecto, validarCampana, type Campana } from "../src/nucleo/campana.ts";
import { validarLugares } from "../src/nucleo/lugares.ts";
import { idsCuestionarios, leerCampana, leerCuestionario, leerLugares, leerPlaya, RAIZ_PLAYAS } from "./playas.ts";
import { sqlCampana } from "./sql.ts";

// La campaña ya comprobada, con todo lo que hace falta para crearla.
export function campanaLista(playa: string, id: string) {
  const config = leerPlaya(playa), campana = leerCampana(playa, id);
  const lugares = leerLugares(config.playa);
  const errores = [...validarCampana(campana, config, idsCuestionarios()), ...validarLugares(lugares)];
  if (errores.length) throw new Error(`La campaña ${id} tiene errores:\n${errores.join("\n")}`);
  return { config, campana, cuestionario: leerCuestionario(campana.cuestionario), lugares };
}

if (import.meta.main) {
  const [orden, playa, id, ...resto] = process.argv.slice(2);
  if (orden === "nueva" && playa && id && resto[0]) {
    const ruta = join(RAIZ_PLAYAS, playa, "campanas", `${id}.json`);
    if (existsSync(ruta)) throw new Error(`Ya existe ${ruta}`);
    const config = leerPlaya(playa);
    const campana: Campana = { id, nombre: resto[1] ?? `Encuesta de ${config.playa.nombre}`, cuestionario: "troncal-1.0", inicio: resto[0], fin: null, modo: "mixto", canales: canalesPorDefecto(config) };
    const errores = validarCampana(campana, config, idsCuestionarios());
    if (errores.length) throw new Error(errores.join("\n"));
    mkdirSync(dirname(ruta), { recursive: true });
    writeFileSync(ruta, JSON.stringify(campana, null, 2) + "\n");
    console.log(`${ruta}: ${campana.canales.length} canales. Revísala y ejecuta npm run campana:sql ${playa} ${id} <archivo.sql>`);
  } else if (orden === "sql" && playa && id && resto[0]) {
    const { config, campana, cuestionario, lugares } = campanaLista(playa, id);
    writeFileSync(resto[0], sqlCampana(config, campana, cuestionario, lugares));
    console.log(`${resto[0]}: campaña ${id} (${campana.canales.length} canales). Pégalo en el editor SQL y bórralo después.`);
  } else {
    console.error("Uso: npm run campana:nueva <playa> <campaña> <inicio AAAA-MM-DD> [nombre]\n     npm run campana:sql <playa> <campaña> <archivo.sql>");
    process.exitCode = 1;
  }
}
