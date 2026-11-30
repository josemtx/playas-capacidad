// Envío de las respuestas, con cola sin conexión: cada respuesta se guarda primero en el
// dispositivo (IndexedDB) y se borra cuando la base confirma que la tiene. Si no hay cobertura, se
// queda en la cola y se reintenta al volver la red o al volver a abrir la página.
// ponytail: solo reintenta con la página abierta; para enviar con ella cerrada haría falta un
// service worker con sincronización en segundo plano (y no todos los navegadores lo tienen).
import type { DatosEncuesta, Envio } from "../../nucleo/encuesta.ts";

export type Estado = "enviada" | "pendiente" | "rechazada";
type Api = NonNullable<DatosEncuesta["api"]>;

const ALMACEN = "cola";
let memoria: Envio[] | undefined; // si el navegador no deja usar IndexedDB (modo privado), la cola vive en memoria

const abrir = () =>
  new Promise<IDBDatabase>((bien, mal) => {
    const p = indexedDB.open("encuesta", 1);
    p.onupgradeneeded = () => p.result.createObjectStore(ALMACEN, { keyPath: "envio" });
    p.onsuccess = () => bien(p.result);
    p.onerror = () => mal(p.error);
  });

async function almacen<T>(modo: IDBTransactionMode, hacer: (a: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const bd = await abrir();
  try {
    return await new Promise<T>((bien, mal) => {
      const p = hacer(bd.transaction(ALMACEN, modo).objectStore(ALMACEN));
      p.onsuccess = () => bien(p.result);
      p.onerror = () => mal(p.error);
    });
  } finally {
    bd.close();
  }
}

export async function encolar(e: Envio) {
  if (memoria) return void memoria.push(e);
  try {
    await almacen("readwrite", (a) => a.put(e));
  } catch {
    memoria = [e];
  }
}
export const pendientes = async (): Promise<Envio[]> => memoria ?? (await almacen("readonly", (a) => a.getAll() as IDBRequest<Envio[]>).catch(() => []));
const quitar = async (e: Envio) => {
  if (memoria) memoria = memoria.filter((x) => x.envio !== e.envio);
  else await almacen("readwrite", (a) => a.delete(e.envio)).catch(() => undefined);
};

// Un intento. La base rechaza para siempre (400 con el código P0001 de responder()) lo que no
// cumple el cuestionario o llega a una campaña cerrada; todo lo demás (sin red, tope diario,
// servidor caído, clave mal puesta) se reintenta: mejor esperar que perder una respuesta.
async function intentar(api: Api, e: Envio): Promise<Estado> {
  let r: Response;
  try {
    r = await fetch(`${api.url}/rest/v1/rpc/responder`, { method: "POST", headers: { apikey: api.clave, "content-type": "application/json" }, body: JSON.stringify(e) });
  } catch {
    return "pendiente";
  }
  if (r.ok || r.status === 409) return "enviada"; // 409: ya estaba guardada (un reintento que se cruzó)
  if (r.status !== 400) return "pendiente";
  const error = (await r.json().catch(() => ({}))) as { code?: string; message?: string };
  if (error.code !== "P0001") return "pendiente";
  // El código del cartel no vale en la base: la respuesta cuenta igual, sin cartel. El de quien
  // encuesta, no: sin él no es una respuesta presencial (se rechaza y se avisa).
  if (error.message === "canal_no_valido" && e.canal && e.modo !== "presencial") return intentar(api, { ...e, canal: null });
  return "rechazada";
}

// Intenta enviar todo lo que hay en la cola. Devuelve el estado de cada envío.
let enMarcha: Promise<Map<string, Estado>> | undefined;
export function vaciar(api: Api | null): Promise<Map<string, Estado>> {
  enMarcha ??= (async () => {
    const estados = new Map<string, Estado>();
    for (const e of await pendientes()) {
      const estado = api ? await intentar(api, e) : "pendiente";
      estados.set(e.envio, estado);
      if (estado !== "pendiente") await quitar(e);
    }
    return estados;
  })().finally(() => (enMarcha = undefined));
  return enMarcha;
}
