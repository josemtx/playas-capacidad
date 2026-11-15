// Valida la configuración de una playa o de todas, y los cuestionarios: npm run playa:validar [id]
// Sale con error si hay errores; los avisos (p. ej. una cifra de la fuente que no cuadra) se muestran pero no bloquean.
import { validarPlaya } from "../src/nucleo/config.ts";
import { validarCuestionario } from "../src/nucleo/cuestionario.ts";
import { idsCuestionarios, idsPlayas, leerCuestionario, leerPlaya } from "./playas.ts";

const ids = process.argv[2] ? [process.argv[2]] : idsPlayas();
let conErrores = 0;
for (const id of ids) {
  const r = validarPlaya(leerPlaya(id));
  console.log(`${r.errores.length ? "✘" : "✔"} ${id}: ${r.errores.length} errores, ${r.avisos.length} avisos`);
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
