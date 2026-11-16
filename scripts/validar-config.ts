// Valida la configuración de una playa o de todas (con sus campañas y sus lugares), y los cuestionarios: npm run playa:validar [id]
// Sale con error si hay errores; los avisos (p. ej. una cifra de la fuente que no cuadra) se muestran pero no bloquean.
import { validarCampana } from "../src/nucleo/campana.ts";
import { validarPlaya } from "../src/nucleo/config.ts";
import { validarCuestionario } from "../src/nucleo/cuestionario.ts";
import { validarLugares } from "../src/nucleo/lugares.ts";
import { idsCampanas, idsCuestionarios, idsPlayas, leerCampana, leerCuestionario, leerLugares, leerPlaya } from "./playas.ts";

const ids = process.argv[2] ? [process.argv[2]] : idsPlayas();
let conErrores = 0;
const canales = new Map<string, string>(); // el código de un canal es único entre todas las playas
for (const id of ids) {
  const config = leerPlaya(id);
  const r = validarPlaya(config);
  r.errores.push(...validarLugares(leerLugares(config.playa)));
  for (const c of idsCampanas(id)) {
    const campana = leerCampana(id, c);
    r.errores.push(...validarCampana(campana, config, idsCuestionarios()));
    if (campana.id !== c) r.errores.push(`Campaña ${c}: el archivo debe llamarse como su id (${campana.id}.json)`);
    for (const k of campana.canales ?? []) {
      if (canales.has(k.codigo) && canales.get(k.codigo) !== id) r.errores.push(`Canal ${k.codigo}: ya es de la playa ${canales.get(k.codigo)}`);
      canales.set(k.codigo, id);
    }
  }
  console.log(`${r.errores.length ? "✘" : "✔"} ${id}: ${r.errores.length} errores, ${r.avisos.length} avisos${idsCampanas(id).length ? ` (campañas: ${idsCampanas(id).join(", ")})` : ""}`);
  for (const e of r.errores) console.log(`   error: ${e}`);
  for (const a of r.avisos) console.log(`   aviso: ${a}`);
  if (r.errores.length) conErrores++;
}
if (!process.argv[2])
  for (const id of idsCuestionarios()) {
    const errores = validarCuestionario(leerCuestionario(id));
    console.log(`${errores.length ? "✘" : "✔"} cuestionario ${id}: ${errores.length} errores`);
    for (const e of errores) console.log(`   error: ${e}`);
    if (errores.length) conErrores++;
  }
process.exitCode = conErrores ? 1 : 0;
