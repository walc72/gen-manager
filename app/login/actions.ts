"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE } from "@/lib/auth";
import { DURACION_S, firmarSesion, verificarClave } from "@/lib/clave.ts";
import { run } from "@/lib/db";

export async function entrar(_: string | null, f: FormData) {
  const login = String(f.get("login") ?? "").trim().toLowerCase();
  const [u] = await run<{ id: number; password_hash: string | null }>(
    "select id, password_hash from usuario where lower(login) = $1 and activo", [login]);
  if (!u || !verificarClave(String(f.get("clave") ?? ""), u.password_hash)) {
    // ponytail: demora fija contra fuerza bruta; un bloqueo por intentos hace falta recién si se expone a internet.
    await new Promise((r) => setTimeout(r, 800));
    return "Usuario o contraseña incorrectos";
  }
  (await cookies()).set(COOKIE, firmarSesion(u.id), {
    httpOnly: true, sameSite: "lax", path: "/", maxAge: DURACION_S,
    secure: (await headers()).get("x-forwarded-proto") === "https",
  });
  const volver = String(f.get("volver") ?? "/");
  redirect(/^\/(?![/\\])/.test(volver) ? volver : "/"); // solo rutas propias: "//x" y "/\x" irían a otro sitio
}

export async function salir() {
  (await cookies()).delete(COOKIE);
  redirect("/login");
}
