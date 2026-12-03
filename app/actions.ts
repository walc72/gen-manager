"use server";

import { refresh } from "next/cache";
import { exigir } from "@/lib/auth";
import { run, TENANT } from "@/lib/db";

const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim() || null;
const n = (f: FormData, k: string) => (s(f, k) == null ? null : Number(s(f, k)));

/** Busca por nombre (sin distinguir mayúsculas) o lo crea. */
async function catalogo(tabla: "zona" | "marca", nombre: string | null) {
  if (!nombre) return null;
  const [r] = await run<{ id: number }>(
    `select id from ${tabla} where tenant_id = $1 and upper(nombre) = upper($2)`,
    [TENANT, nombre],
  );
  if (r) return r.id;
  return (await run<{ id: number }>(`insert into ${tabla} (tenant_id, nombre) values ($1, $2) returning id`, [TENANT, nombre]))[0].id;
}

function requerido(v: string | null, campo: string): asserts v is string {
  if (!v) throw new Error(`Falta ${campo}`);
}

export async function crearCliente(f: FormData) {
  await exigir("maestros");
  const nombre = s(f, "nombre");
  requerido(nombre, "el nombre");
  await run(
    `insert into cliente (tenant_id, nombre, ruc, direccion, telefono, email, contacto, con_contrato, tipo_contrato)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [TENANT, nombre, s(f, "ruc"), s(f, "direccion"), s(f, "telefono"), s(f, "email"), s(f, "contacto"),
     f.get("con_contrato") === "on", s(f, "tipo_contrato")],
  );
  refresh();
}

export async function crearTecnico(f: FormData) {
  await exigir("maestros");
  const nombre = s(f, "nombre");
  requerido(nombre, "el nombre");
  await run(`insert into tecnico (tenant_id, nombre, sigla, celular, mail) values ($1,$2,$3,$4,$5)`,
    [TENANT, nombre, s(f, "sigla"), s(f, "celular"), s(f, "mail")]);
  refresh();
}

export async function crearEquipo(f: FormData) {
  await exigir("maestros");
  const cliente = n(f, "cliente_id");
  if (!cliente) throw new Error("Falta el cliente");
  await run(
    `insert into equipo (tenant_id, cliente_id, ubicacion, direccion, zona_id, marca_id, potencia, serial,
                         combustible, tipo_cabina, lat, lng, periodicidad, puesta_en_servicio)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
    [TENANT, cliente, s(f, "ubicacion"), s(f, "direccion"), await catalogo("zona", s(f, "zona")),
     await catalogo("marca", s(f, "marca")), s(f, "potencia"), s(f, "serial"), s(f, "combustible"),
     s(f, "tipo_cabina"), n(f, "lat"), n(f, "lng"), s(f, "periodicidad"), s(f, "puesta_en_servicio")],
  );
  refresh();
}
