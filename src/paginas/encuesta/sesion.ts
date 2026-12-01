// La sesión de una cuenta del panel de gestión (encuestador o personal técnico) en este dispositivo,
// para enviar las respuestas presenciales con ella (ADR-021). La guarda el panel (la librería de
// Supabase) y aquí solo se lee y, si va a caducar, se renueva: sin cargar la librería en la encuesta.
type Api = { url: string; clave: string };
type Sesion = { access_token: string; refresh_token: string; expires_at: number };

const clave = (api: Api) => `sb-${new URL(api.url).hostname.split(".")[0]}-auth-token`; // la de la librería de Supabase
function leer(api: Api): Sesion | null {
  try {
    const s = JSON.parse(localStorage.getItem(clave(api)) ?? "null");
    return typeof s?.access_token === "string" && typeof s?.refresh_token === "string" ? s : null;
  } catch {
    return null;
  }
}
export const haySesion = (api: Api | null) => !!api && !!leer(api);

// La cabecera para enviar con la sesión. Si no se puede (sin red, o hay que volver a entrar), lanza
// un error: el envío se queda en la cola y se reintenta, en vez de llegar sin cuenta y perderse.
// ponytail: si el panel está abierto en otra pestaña y renueva a la vez, una de las dos falla (la
// renovación es de un solo uso) y se reintenta con la que quedó guardada.
export async function cabeceraSesion(api: Api): Promise<Record<string, string>> {
  let s = leer(api);
  if (!s) throw new Error("sin sesión");
  if (s.expires_at * 1000 < Date.now() + 60_000) {
    const r = await fetch(`${api.url}/auth/v1/token?grant_type=refresh_token`, {
      method: "POST",
      headers: { apikey: api.clave, "content-type": "application/json" },
      body: JSON.stringify({ refresh_token: s.refresh_token }),
    });
    if (!r.ok) throw new Error("sesión caducada");
    const nueva = (await r.json()) as Partial<Sesion> & { expires_in?: number };
    s = { ...s, ...nueva, expires_at: nueva.expires_at ?? Math.floor(Date.now() / 1000) + (nueva.expires_in ?? 3600) } as Sesion;
    localStorage.setItem(clave(api), JSON.stringify(s));
  }
  return { authorization: `Bearer ${s.access_token}` };
}
