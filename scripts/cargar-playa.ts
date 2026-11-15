// SQL para dar de alta una playa en la base de datos: npm run playa:sql <id> [archivo.sql]
// (se ejecuta en el editor SQL del proveedor o con psql; docs/nube.md). No contiene datos personales.
// Con un archivo, lo escribe en UTF-8: redirigir la salida en PowerShell (>) la estropearía.
import { writeFileSync } from "node:fs";
import { validarPlaya } from "../src/nucleo/config.ts";
import { leerPlaya } from "./playas.ts";
import { sqlPlaya } from "./sql.ts";

const [id, archivo] = process.argv.slice(2);
if (!id) throw new Error("Uso: npm run playa:sql <id> [archivo.sql]");
const config = leerPlaya(id);
const { errores } = validarPlaya(config);
if (errores.length) throw new Error(`La configuración de ${id} tiene errores:\n${errores.join("\n")}`);
if (archivo) writeFileSync(archivo, sqlPlaya(config));
else process.stdout.write(sqlPlaya(config));
