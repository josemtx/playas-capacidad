// SQL para dar de alta una playa en la base de datos: node scripts/cargar-playa.ts <id> > alta.sql
// (se ejecuta en el editor SQL del proveedor o con psql). No contiene datos personales.
import { validarPlaya } from "../src/nucleo/config.ts";
import { leerPlaya } from "./playas.ts";
import { sqlPlaya } from "./sql.ts";

const id = process.argv[2];
if (!id) throw new Error("Uso: node scripts/cargar-playa.ts <id>");
const config = leerPlaya(id);
const { errores } = validarPlaya(config);
if (errores.length) throw new Error(`La configuración de ${id} tiene errores:\n${errores.join("\n")}`);
process.stdout.write(sqlPlaya(config));
