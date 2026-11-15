// Lo que necesita cada sección de la historia: configuración, textos y datos públicos de la playa.
import type { Agregados, DatosPlaya } from "../../datos/agregados.ts";
import type { Historia } from "../../datos/historia.ts";
import type { ConfigPlaya } from "../../nucleo/config.ts";

export type Contexto = { id: string; config: ConfigPlaya; historia: Historia; datos: DatosPlaya; ag?: Agregados };
