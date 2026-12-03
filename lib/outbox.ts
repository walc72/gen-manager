// Cola de planillas que no se pudieron enviar (sin señal). Vive en localStorage del dispositivo.
// ponytail: localStorage (~5 MB); las fotos se comprimen antes. Si los técnicos cargan muchas fotos offline, pasar a IndexedDB.
const KEY = "gesjet.outbox";
export const SIN_SESION = "gesjet.sinSesion";

export type Envio = { client_uuid: string; error?: string; [k: string]: unknown };

export const pendientes = (): Envio[] => JSON.parse(localStorage.getItem(KEY) || "[]");

function guardar(lista: Envio[]) {
  localStorage.setItem(KEY, JSON.stringify(lista));
  window.dispatchEvent(new Event("outbox"));
}

async function post(p: Envio): Promise<{ ok: true; id: number } | { ok: false; error?: string }> {
  try {
    const r = await fetch("/api/planillas", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(p),
    });
    localStorage.setItem(SIN_SESION, r.status === 401 ? "1" : "");
    if (r.ok) return { ok: true, id: (await r.json()).id };
    if (r.status === 401) return { ok: false }; // sesión vencida: queda en cola hasta volver a ingresar
    if (r.status < 500) return { ok: false, error: await r.text() }; // dato inválido: no reintentar a ciegas
    return { ok: false };
  } catch {
    return { ok: false }; // sin red
  }
}

/** Envía; si no hay red queda en cola. Devuelve el id, null si quedó en cola, o lanza si el servidor la rechazó. */
export async function enviar(p: Envio): Promise<number | null> {
  const r = await post(p);
  if (r.ok) return r.id;
  if (r.error) throw new Error(r.error);
  guardar([...pendientes().filter((x) => x.client_uuid !== p.client_uuid), p]);
  return null;
}

export async function sincronizar() {
  for (const p of pendientes()) {
    const r = await post(p);
    if (r.ok) guardar(pendientes().filter((x) => x.client_uuid !== p.client_uuid));
    else if (r.error) guardar(pendientes().map((x) => (x.client_uuid === p.client_uuid ? { ...x, error: r.error } : x)));
    else return; // sigue sin red
  }
}
