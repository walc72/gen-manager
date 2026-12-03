import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { leerSesion, puede, type Rol } from "./clave.ts";
import { run } from "./db";

export const COOKIE = "gesjet_sesion";
export type Usuario = { id: number; tenant_id: number; login: string; nombre: string | null; rol: Rol };

/** Usuario de la sesión, verificado contra la base (un usuario desactivado pierde acceso al instante). */
export async function usuarioActual(): Promise<Usuario | null> {
  const id = leerSesion((await cookies()).get(COOKIE)?.value);
  if (id == null) return null;
  const [u] = await run<Usuario>("select id, tenant_id, login, nombre, rol from usuario where id = $1 and activo", [id]);
  return u ?? null;
}

/** Para pages y actions: sin sesión → /login; sin permiso → inicio. */
export async function exigir(que?: "maestros" | "usuarios") {
  const u = await usuarioActual();
  if (!u) redirect("/login");
  if (que && !puede(u.rol, que)) redirect("/");
  return u;
}
