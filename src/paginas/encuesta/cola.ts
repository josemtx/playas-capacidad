// Envío a la base con cola sin conexión (la usan la encuesta y el reporte de conflictos): cada envío
// se guarda primero en el dispositivo (IndexedDB) y se borra cuando la base confirma que lo tiene.
// Si no hay cobertura, se queda en la cola y se reintenta al volver la red o al volver a la página.
// ponytail: solo reintenta con la página abierta; para enviar con ella cerrada haría falta un
// service worker con sincronización en segundo plano (y no todos los navegadores lo tienen).
export type Estado = "enviada" | "pendiente" | "rechazada";
type Api = { url: string; clave: string };
type Envio = { envio: string; canal?: string | null; modo?: string };

// funcion: la de la base que recibe el envío (responder, reportar); bd: dónde se guarda en el
// dispositivo; cabeceras: las que lleve cada envío (p. ej. la sesión de quien encuesta). Si no se
// pueden obtener (sin red, sesión caducada), el envío espera.
export function crearCola<T extends Envio>(funcion: string, bd: string, cabeceras: (e: T) => Promise<Record<string, string>> = async () => ({})) {
  const ALMACEN = "cola";
  let memoria: T[] | undefined; // si el navegador no deja usar IndexedDB (modo privado), la cola vive en memoria

  const abrir = () =>
    new Promise<IDBDatabase>((bien, mal) => {
      const p = indexedDB.open(bd, 1);
      p.onupgradeneeded = () => p.result.createObjectStore(ALMACEN, { keyPath: "envio" });
      p.onsuccess = () => bien(p.result);
      p.onerror = () => mal(p.error);
    });

  async function almacen<R>(modo: IDBTransactionMode, hacer: (a: IDBObjectStore) => IDBRequest<R>): Promise<R> {
    const base = await abrir();
    try {
      return await new Promise<R>((bien, mal) => {
        const p = hacer(base.transaction(ALMACEN, modo).objectStore(ALMACEN));
        p.onsuccess = () => bien(p.result);
        p.onerror = () => mal(p.error);
      });
    } finally {
      base.close();
    }
  }

  async function encolar(e: T) {
    if (memoria) return void memoria.push(e);
    try {
      await almacen("readwrite", (a) => a.put(e));
    } catch {
      memoria = [e];
    }
  }
  const pendientes = async (): Promise<T[]> => memoria ?? (await almacen("readonly", (a) => a.getAll() as IDBRequest<T[]>).catch(() => []));
  const quitar = async (e: T) => {
    if (memoria) memoria = memoria.filter((x) => x.envio !== e.envio);
    else await almacen("readwrite", (a) => a.delete(e.envio)).catch(() => undefined);
  };

  // Un intento. La base rechaza para siempre (400 con el código P0001) lo que no cumple sus reglas o
  // llega a una campaña cerrada; todo lo demás (sin red, tope diario, servidor caído, clave mal
  // puesta) se reintenta: mejor esperar que perder un envío.
  async function intentar(api: Api, e: T): Promise<Estado> {
    let r: Response;
    try {
      r = await fetch(`${api.url}/rest/v1/rpc/${funcion}`, { method: "POST", headers: { apikey: api.clave, "content-type": "application/json", ...(await cabeceras(e)) }, body: JSON.stringify(e) });
    } catch {
      return "pendiente";
    }
    if (r.ok || r.status === 409) return "enviada"; // 409: ya estaba guardado (un reintento que se cruzó)
    if (r.status !== 400) return "pendiente";
    const error = (await r.json().catch(() => ({}))) as { code?: string; message?: string };
    if (error.code !== "P0001") return "pendiente";
    // El código del cartel no vale en la base: el envío cuenta igual, sin cartel. El de quien
    // encuesta, no: sin él no es una respuesta presencial (se rechaza y se avisa).
    if (error.message === "canal_no_valido" && e.canal && e.modo !== "presencial") return intentar(api, { ...e, canal: null });
    return "rechazada";
  }

  // Intenta enviar todo lo que hay en la cola. Devuelve el estado de cada envío.
  let enMarcha: Promise<Map<string, Estado>> | undefined;
  function vaciar(api: Api | null): Promise<Map<string, Estado>> {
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

  return { encolar, pendientes, vaciar };
}
