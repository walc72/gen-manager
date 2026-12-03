// Contraseñas y token de sesión. Solo node:crypto, sin Next: lo usan proxy, actions y scripts/usuario.ts.
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

export const ROLES = ["GERENCIA", "OPERADOR", "TECNICOS", "EMERGENCIA"] as const;
export type Rol = (typeof ROLES)[number];

export function hashClave(clave: string) {
  const sal = randomBytes(16);
  return `scrypt$${sal.toString("hex")}$${scryptSync(clave, sal, 32).toString("hex")}`;
}

export function verificarClave(clave: string, hash: string | null) {
  const [alg, sal, h] = (hash ?? "").split("$");
  if (alg !== "scrypt" || !sal || !h) return false;
  const esperado = Buffer.from(h, "hex");
  return timingSafeEqual(scryptSync(clave, Buffer.from(sal, "hex"), esperado.length), esperado);
}

// Secreto: AUTH_SECRET o uno generado en data/secret la primera vez (cambiarlo cierra todas las sesiones).
let secreto: string | undefined;
function clave() {
  if (secreto) return secreto;
  if (process.env.AUTH_SECRET) return (secreto = process.env.AUTH_SECRET);
  const f = path.join(process.cwd(), "data", "secret");
  if (!existsSync(f)) {
    mkdirSync(path.dirname(f), { recursive: true });
    writeFileSync(f, randomBytes(32).toString("hex"), { flag: "wx" });
  }
  return (secreto = readFileSync(f, "utf8").trim());
}

const firma = (s: string) => createHmac("sha256", clave()).update(s).digest("base64url");

/** Token "usuarioId.vence.firma". Largo a propósito: el técnico puede pasar días sin señal. */
export const DURACION_S = 30 * 24 * 3600;
export function firmarSesion(usuarioId: number, ahora = Date.now()) {
  const s = `${usuarioId}.${Math.floor(ahora / 1000) + DURACION_S}`;
  return `${s}.${firma(s)}`;
}

/** Devuelve el id de usuario si el token es auténtico y no venció. */
export function leerSesion(token: string | undefined, ahora = Date.now()): number | null {
  const [id, vence, f] = (token ?? "").split(".");
  if (!id || !vence || !f) return null;
  const a = Buffer.from(f), b = Buffer.from(firma(`${id}.${vence}`));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  if (Number(vence) * 1000 < ahora) return null;
  return Number(id);
}

/** Qué puede hacer cada rol. GERENCIA administra usuarios; técnicos y emergencia solo cargan y ven planillas. */
export const puede = (rol: Rol, que: "maestros" | "usuarios") =>
  que === "usuarios" ? rol === "GERENCIA" : rol === "GERENCIA" || rol === "OPERADOR";
