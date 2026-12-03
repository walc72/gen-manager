"use server";

import { refresh } from "next/cache";
import { exigir } from "@/lib/auth";
import { hashClave, ROLES, type Rol } from "@/lib/clave.ts";
import { run } from "@/lib/db";

const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

function claveValida(clave: string) {
  if (clave.length < 8) throw new Error("La contraseña debe tener al menos 8 caracteres");
}

/** Crea el usuario, o si el login ya existe le cambia rol/nombre y, si se escribió, la contraseña. */
export async function guardarUsuario(f: FormData) {
  const yo = await exigir("usuarios");
  const login = s(f, "login").toLowerCase();
  const rol = s(f, "rol") as Rol;
  const clave = s(f, "clave");
  if (!/^[a-z0-9._-]{2,40}$/.test(login)) throw new Error("Login inválido (letras, números, punto, guion)");
  if (!ROLES.includes(rol)) throw new Error("Rol inválido");
  if (clave) claveValida(clave);
  const [existe] = await run<{ id: number }>("select id from usuario where login = $1", [login]);
  if (!existe && !clave) throw new Error("Falta la contraseña");
  if (existe?.id === yo.id && rol !== "GERENCIA") throw new Error("No podés quitarte el rol de gerencia");
  await run(
    `insert into usuario (tenant_id, login, nombre, email, rol, password_hash) values ($1,$2,$3,$4,$5,$6)
     on conflict (login) do update set nombre = excluded.nombre, email = excluded.email, rol = excluded.rol,
       password_hash = coalesce(excluded.password_hash, usuario.password_hash), activo = true`,
    [yo.tenant_id, login, s(f, "nombre") || null, s(f, "email") || null, rol, clave ? hashClave(clave) : null],
  );
  refresh();
}

export async function cambiarActivo(f: FormData) {
  const yo = await exigir("usuarios");
  const id = Number(f.get("id"));
  if (id === yo.id) throw new Error("No podés desactivarte a vos mismo");
  await run("update usuario set activo = not activo where id = $1 and tenant_id = $2", [id, yo.tenant_id]);
  refresh();
}
