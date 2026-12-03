// Importa los CSV exportados de GesJet (ScriptCase) a la base nueva.
//   node scripts/importar.ts [carpeta]      (por defecto ./import)
// Con la app DETENIDA: PGlite es un solo proceso, dos procesos sobre data/pg la corrompen.
// Re-ejecutable: clientes por "N° Cliente"/nombre, equipos por cliente+ubicación, planillas por "Reg".
import { PGlite, type Transaction } from "@electric-sql/pglite";
import { existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fecha, numero, parseCSV, texto } from "../lib/csv.ts";

const T = 1; // tenant 1 (única base migrada)
const DIR = path.resolve(process.argv[2] ?? "import");
const SERVICIOS = new Set(["ASIST. TECNICA", "ASISTENCIA", "CONTRATO", "CORRECTIVO", "ENT. MATERIALES", "GARANTIA", "INSTALACION", "MANTENIMIENTO", "OTROS", "P. EN SERVICIO", "PREVENTIVO", "RECLAMO", "RET. MATERIALES", "VISITA"]);
const key = (...p: (string | null | undefined)[]) => p.map((x) => (x ?? "").replace(/\s+/g, " ").trim().toUpperCase()).join("|");

/** Primer CSV de import/ cuyo nombre empieza con el prefijo (GesJet agrega el nombre de la base al archivo). */
function leer(prefijo: string) {
  const f = existsSync(DIR) && readdirSync(DIR).find((n) => n.startsWith(prefijo) && n.endsWith(".csv"));
  return f ? parseCSV(readFileSync(path.join(DIR, f), "utf8").replace(/^﻿/, "")) : null;
}

/** Cachés nombre→id que crean el registro si no existe. */
function catalogos(tx: Transaction) {
  const memo = new Map<string, number>();
  const conCod = new Set<number>(); // clientes que ya tienen legacy_cod
  const one = async (sql: string, params: unknown[]) => (await tx.query<{ id: number }>(sql, params)).rows[0]?.id;
  return {
    async cargar() {
      for (const t of ["zona", "marca"] as const)
        for (const r of (await tx.query<{ id: number; nombre: string }>(`select id, nombre from ${t} where tenant_id = $1`, [T])).rows) memo.set(key(t, r.nombre), r.id);
      for (const r of (await tx.query<{ id: number; sigla: string | null; nombre: string }>("select id, sigla, nombre from tecnico where tenant_id = $1", [T])).rows) memo.set(key("tecnico", r.sigla ?? r.nombre), r.id);
      for (const r of (await tx.query<{ id: number; nombre: string; legacy_cod: number | null }>("select id, nombre, legacy_cod from cliente where tenant_id = $1", [T])).rows) {
        memo.set(key("cliente", r.nombre), r.id);
        if (r.legacy_cod != null) { memo.set(key("cod", String(r.legacy_cod)), r.id); conCod.add(r.id); }
      }
    },
    async catalogo(t: "zona" | "marca", nombre: string | null) {
      if (!nombre || nombre === "0") return null;
      const k = key(t, nombre);
      if (!memo.has(k)) memo.set(k, (await one(`insert into ${t} (tenant_id, nombre) values ($1, $2) returning id`, [T, nombre]))!);
      return memo.get(k)!;
    },
    async tecnico(sigla: string | null) {
      if (!sigla) return null;
      const k = key("tecnico", sigla);
      if (!memo.has(k)) memo.set(k, (await one("insert into tecnico (tenant_id, nombre, sigla) values ($1, $2, $2) returning id", [T, sigla]))!);
      return memo.get(k)!;
    },
    async cliente(nombre: string | null, cod?: number | null) {
      if (!nombre) return null;
      const kc = cod != null ? key("cod", String(cod)) : null;
      const kn = key("cliente", nombre);
      let id = kc ? memo.get(kc) : undefined;
      // Por nombre solo si ese cliente no tiene ya otro "N° Cliente": GesJet tiene homónimos distintos.
      const porNombre = memo.get(kn);
      if (!id && porNombre && (cod == null || !conCod.has(porNombre))) id = porNombre;
      if (!id) id = (await one("insert into cliente (tenant_id, nombre, legacy_cod) values ($1, $2, $3) returning id", [T, nombre, cod ?? null]))!;
      else if (cod != null && !conCod.has(id)) await tx.query("update cliente set legacy_cod = $2 where id = $1", [id, cod]);
      if (cod != null) conCod.add(id);
      if (!porNombre) memo.set(kn, id);
      if (kc) memo.set(kc, id);
      return id;
    },
  };
}

async function main() {
  mkdirSync("data", { recursive: true });
  const db = new PGlite(path.resolve("data", "pg"));
  const { rows } = await db.query<{ t: string | null }>("select to_regclass('tenant') as t");
  if (!rows[0].t) await db.exec(readFileSync(path.resolve("db", "schema.sql"), "utf8"));
  // Bases creadas antes de agregar las claves legacy.
  await db.exec(`
    alter table cliente add column if not exists legacy_cod int;
    alter table planilla add column if not exists legacy_reg int;
    create unique index if not exists cliente_legacy on cliente (tenant_id, legacy_cod);
    create unique index if not exists planilla_legacy on planilla (tenant_id, legacy_reg);`);

  const equiposCsv = leer("grid_sitio_equipos_");
  const planillasCsv = leer("grid_planilla_mantenimiento_de_equipos_");
  const componentesCsv = leer("grid_gg_componentes");
  const clientesCsv = leer("gesjet_clientes");
  if (!equiposCsv && !planillasCsv) throw new Error(`No hay CSV de GesJet en ${DIR}`);

  const res = { clientes: 0, clientesActualizados: 0, equipos: 0, equiposDesdePlanilla: 0, planillas: 0, planillasExistentes: 0, componentes: 0, avisos: [] as string[] };
  const antes = (await db.query<{ n: number }>("select count(*)::int as n from cliente")).rows[0].n;

  await db.transaction(async (tx) => {
    const c = catalogos(tx);
    await c.cargar();

    // equipo por cliente+ubicación y por serial, para enlazar planillas.
    const equipos = new Map<string, number>();
    for (const r of (await tx.query<{ id: number; cliente_id: number; ubicacion: string | null; serial: string | null }>("select id, cliente_id, ubicacion, serial from equipo where tenant_id = $1", [T])).rows) {
      equipos.set(key(String(r.cliente_id), r.ubicacion), r.id);
      if (r.serial) equipos.set(key("serial", r.serial), r.id);
    }

    // ── Clientes (gesjet_clientes.csv, con encabezado). GesJet no exporta esta grilla
    // (su zip sale vacío); el CSV se arma leyendo la grilla paginada en el navegador.
    if (clientesCsv) {
      const [h, ...data] = clientesCsv;
      const v = (r: string[], n: string) => r[h.indexOf(n)];
      for (const r of data) {
        const cod = numero(v(r, "cod_cliente"));
        const id = await c.cliente(texto(v(r, "nombre_cliente")), cod);
        if (!id) continue;
        const cat = v(r, "cod_categoria");
        const tipo = texto(v(r, "tipo_contrato"));
        await tx.query(
          `update cliente set telefono = $2, email = $3, direccion = $4, referencia_direccion = $5, observacion = $6,
                              con_contrato = $7, tipo_contrato = $8, ini_contrato = $9, fin_contrato = $10, activo = $11
           where id = $1`,
          [id, texto(v(r, "telefono")), texto(v(r, "email")), texto(v(r, "direccion")), texto(v(r, "refc1_direccion")), texto(v(r, "observacion")),
           cat === "Con contrato" ? true : cat === "Sin contrato" ? false : null,
           tipo && ["MENSUAL", "TRIMESTRAL", "SEMESTRAL", "ANUAL"].includes(tipo) ? tipo : null,
           fecha(v(r, "ini_contrato")), fecha(v(r, "fin_contrato")), v(r, "activo") !== "NO"],
        );
        res.clientesActualizados++;
      }
    }

    // ── Equipos (sin encabezado; columnas del grid "Informe Puesta en Servicio GG") ──
    // 0 Zona · 1 Cliente · 2 N° Cliente · 3 Ubicación · 4 Marca · 5 Serial · 6 Potencia · 7 Carpeta · 8 Puesta en servicio
    // 9 Fecha programación · 10-17 derivados de planillas (no se importan) · 18 Venc. garantía · 19 google maps
    for (const r of equiposCsv ?? []) {
      if (r.length !== 20) { res.avisos.push(`equipo con ${r.length} columnas: ${r.slice(0, 4).join(" / ")}`); continue; }
      const clienteId = await c.cliente(texto(r[1]), numero(r[2]));
      const ubic = texto(r[3]);
      const k = key(String(clienteId), ubic);
      if (equipos.has(k)) continue;
      const { rows } = await tx.query<{ id: number }>(
        `insert into equipo (tenant_id, cliente_id, ubicacion, zona_id, marca_id, serial, potencia, carpeta, puesta_en_servicio, venc_garantia, nota)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`,
        [T, clienteId, ubic, await c.catalogo("zona", texto(r[0])), await c.catalogo("marca", texto(r[4])), texto(r[5]), texto(r[6]),
         texto(r[7]), fecha(r[8]), fecha(r[18]), texto(r[9]) && `Programación: ${texto(r[9])}`],
      );
      equipos.set(k, rows[0].id);
      if (texto(r[5])) equipos.set(key("serial", texto(r[5])), rows[0].id);
      res.equipos++;
    }

    // ── Planillas (con encabezado) ──
    if (planillasCsv) {
      const [h, ...data] = planillasCsv;
      const col = (n: string) => { const i = h.indexOf(n); if (i < 0) throw new Error(`Falta la columna "${n}" en el CSV de planillas`); return i; };
      const I = Object.fromEntries(["Reg", "Zona Geografica", "Tipo Mantenimiento", "Tecnico", "Formulario", "Fecha", "Cliente", "Ubicacion Equipo", "Horometro", "Nivel Combustible A", "Carga Combustible", "Tipo Combustible", "GG Marca", "Tipo", "Gg Serie", "Motor Marca", "Motor Tipo", "Motor Serie", "Alternador Marca", "Alternador Tipo", "Alternador Serie"].map((n) => [n, col(n)]));
      const existentes = new Set((await tx.query<{ legacy_reg: number }>("select legacy_reg from planilla where tenant_id = $1 and legacy_reg is not null", [T])).rows.map((r) => r.legacy_reg));

      for (const r of data) {
        const reg = numero(r[I.Reg]);
        const f = fecha(r[I.Fecha]);
        if (reg == null || !f) { res.avisos.push(`planilla sin Reg/fecha válida: ${r.slice(0, 7).join(" / ")}`); continue; }
        if (existentes.has(reg)) { res.planillasExistentes++; continue; }
        const clienteId = await c.cliente(texto(r[I.Cliente]) ?? "(sin cliente)");
        const ubic = texto(r[I["Ubicacion Equipo"]]);
        const serie = texto(r[I["Gg Serie"]]);
        let equipoId = equipos.get(key(String(clienteId), ubic)) ?? (serie && serie !== "0" ? equipos.get(key("serial", serie)) : undefined);
        const zonaId = await c.catalogo("zona", texto(r[I["Zona Geografica"]]));

        if (!equipoId && ubic) {
          // Sitio que aparece en planillas viejas pero ya no en el listado de equipos: se crea inactivo para no perder el historial.
          const tipo = texto(r[I.Tipo]);
          const { rows } = await tx.query<{ id: number }>(
            `insert into equipo (tenant_id, cliente_id, ubicacion, zona_id, marca_id, serial, combustible, tipo_cabina, motor, alternador, activo)
             values ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10::jsonb,false) returning id`,
            [T, clienteId, ubic, zonaId, await c.catalogo("marca", texto(r[I["GG Marca"]])), serie,
             ["Diesel", "Gas"].includes(r[I["Tipo Combustible"]]) ? r[I["Tipo Combustible"]] : null,
             tipo === "ORIGINAL" ? "CAB. ORIGINAL" : tipo === "TESA" ? "CAB. TESA" : null,
             JSON.stringify({ marca: texto(r[I["Motor Marca"]]), tipo: texto(r[I["Motor Tipo"]]), serie: texto(r[I["Motor Serie"]]) }),
             JSON.stringify({ marca: texto(r[I["Alternador Marca"]]), tipo: texto(r[I["Alternador Tipo"]]), serie: texto(r[I["Alternador Serie"]]) })],
          );
          equipoId = rows[0].id;
          equipos.set(key(String(clienteId), ubic), equipoId);
          res.equiposDesdePlanilla++;
        }

        const servicio = texto(r[I["Tipo Mantenimiento"]]);
        const nivel = numero(r[I["Nivel Combustible A"]]);
        await tx.query(
          `insert into planilla (tenant_id, legacy_reg, tipo_formulario, gg_proveido, tipo_servicio, formulario, tecnico_id, cliente_id, equipo_id,
                                 zona_id, fecha, horometro, nivel_diesel, carga_combustible_l)
           values ($1,$2,'VERIFICACION',$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
          [T, reg, equipoId ? "PROPIO" : "TERCEROS", servicio && SERVICIOS.has(servicio) ? servicio : null, texto(r[I.Formulario]),
           await c.tecnico(texto(r[I.Tecnico])), clienteId, equipoId ?? null, zonaId, f, numero(r[I.Horometro]),
           nivel != null ? `${nivel} %` : null, numero(r[I["Carga Combustible"]])],
        );
        res.planillas++;
      }
    }

    // ── Componentes GG: Reg · GG · Motor · Marca (catálogo chico, se reemplaza entero) ──
    if (componentesCsv) {
      await tx.query("delete from componente_gg where tenant_id = $1", [T]);
      for (const r of componentesCsv) {
        await tx.query("insert into componente_gg (tenant_id, gg, motor, marca_id) values ($1,$2,$3,$4)", [T, texto(r[1]), texto(r[2]), await c.catalogo("marca", texto(r[3]))]);
        res.componentes++;
      }
    }
  });

  res.clientes = (await db.query<{ n: number }>("select count(*)::int as n from cliente")).rows[0].n - antes;
  await db.close();
  const { avisos, ...resumen } = res;
  console.log("Importación terminada:", resumen);
  if (avisos.length) console.log(`${avisos.length} aviso(s):\n  ` + avisos.slice(0, 20).join("\n  ") + (avisos.length > 20 ? "\n  …" : ""));
}

main().catch((e) => { console.error(e); process.exit(1); });
