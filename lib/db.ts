import { PGlite } from "@electric-sql/pglite";
import { connection } from "next/server";
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";

// ponytail: PGlite embebido (Postgres real en WASM, un solo proceso).
// Para producción con varios procesos: cambiar por `pg` contra un Postgres; el SQL no cambia.
export const TENANT = 1; // ponytail: tenant fijo hasta que haya login

const DATA = path.join(process.cwd(), "data");

async function init() {
  await mkdir(DATA, { recursive: true });
  const db = new PGlite(path.join(DATA, "pg"));
  await db.waitReady;
  const { rows } = await db.query<{ t: string | null }>("select to_regclass('tenant') as t");
  if (!rows[0].t) await db.exec(await readFile(path.join(process.cwd(), "db", "schema.sql"), "utf8"));
  return db;
}

const g = globalThis as unknown as { __db?: Promise<PGlite> };
export const db = () => (g.__db ??= init());

/** Para Server Components: marca el render como dinámico (por request). */
export async function rows<T>(sql: string, params: unknown[] = []) {
  await connection();
  return (await (await db()).query<T>(sql, params)).rows;
}

/** Para Server Actions y Route Handlers. */
export async function run<T>(sql: string, params: unknown[] = []) {
  return (await (await db()).query<T>(sql, params)).rows;
}

export const UPLOADS = path.join(DATA, "uploads");
