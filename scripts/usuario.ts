// Crea un usuario o le cambia la contraseña. Es la forma de crear el primero (GERENCIA) y de recuperar acceso.
// Uso, con la app detenida:  node scripts/usuario.ts <login> [ROL] [nombre]
import { PGlite } from "@electric-sql/pglite";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { hashClave, ROLES, type Rol } from "../lib/clave.ts";

const [login, rol = "GERENCIA", ...nombre] = process.argv.slice(2);
if (!login || !ROLES.includes(rol as Rol)) {
  console.error(`Uso: node scripts/usuario.ts <login> [${ROLES.join("|")}] [nombre]`);
  process.exit(1);
}
const rl = createInterface({ input: process.stdin, output: process.stdout });
const clave = (await rl.question("Contraseña (mín. 8): ")).trim();
rl.close();
if (clave.length < 8) {
  console.error("Muy corta");
  process.exit(1);
}

const db = new PGlite(path.join(process.cwd(), "data", "pg"));
await db.query(
  `insert into usuario (tenant_id, login, nombre, rol, password_hash) values (1, $1, $2, $3, $4)
   on conflict (login) do update set rol = excluded.rol, password_hash = excluded.password_hash, activo = true,
     nombre = coalesce(excluded.nombre, usuario.nombre)`,
  [login.toLowerCase(), nombre.join(" ") || null, rol, hashClave(clave)],
);
await db.close();
console.log(`Usuario ${login.toLowerCase()} (${rol}) listo.`);
