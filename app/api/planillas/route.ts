import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { usuarioActual } from "@/lib/auth";
import { db, run, TENANT, UPLOADS } from "@/lib/db";
import { validar, type PlanillaPayload } from "@/lib/planilla";

const MAX_IMG = 3 * 1024 * 1024;
const num = (v: unknown) => (v === "" || v == null || isNaN(Number(v)) ? null : Number(v));
const txt = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

function decodificar(dataUrl: string) {
  const m = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!m) throw new Error("Imagen inválida");
  const buf = Buffer.from(m[2], "base64");
  if (buf.length > MAX_IMG) throw new Error("Imagen demasiado grande");
  return { buf, ext: m[1] === "png" ? "png" : "jpg" };
}

export async function POST(req: Request) {
  const usuario = await usuarioActual();
  if (!usuario) return new Response("Sesión requerida", { status: 401 }); // el cliente la deja en cola
  let p: PlanillaPayload;
  try {
    p = await req.json();
  } catch {
    return new Response("JSON inválido", { status: 400 });
  }
  const error = validar(p);
  if (error) return new Response(error, { status: 400 });

  // Reintento de un envío offline que ya llegó: devolver el mismo id.
  const [previa] = await run<{ id: number }>("select id from planilla where client_uuid = $1", [p.client_uuid]);
  if (previa) return Response.json({ id: previa.id });

  // Decodificar antes de tocar la base: una imagen rota rechaza todo el envío.
  let archivos: { tipo: "imagen" | "firma"; etiqueta: string; buf: Buffer; ext: string }[];
  try {
    archivos = [
      ...(p.fotos ?? []).map((f, i) => ({ tipo: "imagen" as const, etiqueta: `foto${i + 1}`, ...decodificar(f) })),
      ...Object.entries(p.firmas ?? {}).filter(([, v]) => v).map(([k, v]) => ({ tipo: "firma" as const, etiqueta: `firma_${k}`, ...decodificar(v!) })),
    ];
  } catch (e) {
    return new Response((e as Error).message, { status: 400 });
  }

  try {
    const id = await (await db()).transaction(async (tx) => {
      const [eq] = p.equipo_id
        ? (await tx.query<{ zona_id: number | null }>("select zona_id from equipo where id = $1 and tenant_id = $2", [p.equipo_id, TENANT])).rows
        : [];
      if (p.equipo_id && !eq) throw new Error("Equipo inexistente");

      const { rows } = await tx.query<{ id: number }>(
        `insert into planilla (client_uuid, tenant_id, tipo_formulario, gg_proveido, tipo_servicio, formulario, ot,
           tecnico_id, cliente_id, equipo_id, equipo_terceros, zona_id, fecha, hora_ini, hora_fin, horometro,
           nivel_diesel, carga_combustible_l, bateria_anio, emergencia, mediciones, tiempos, observacion,
           firmante_tecnico, firmante_cliente, creado_por)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21::jsonb,$22::jsonb,$23,$24,$25,$26)
         returning id`,
        [p.client_uuid, TENANT, p.tipo_formulario, p.gg_proveido, txt(p.tipo_servicio), txt(p.formulario), txt(p.ot),
         num(p.tecnico_id), p.cliente_id, p.gg_proveido === "PROPIO" ? p.equipo_id : null,
         p.gg_proveido === "TERCEROS" ? JSON.stringify(p.equipo_terceros ?? {}) : null, eq?.zona_id ?? null,
         p.fecha, txt(p.hora_ini), txt(p.hora_fin), num(p.horometro), txt(p.nivel_diesel), num(p.carga_combustible_l),
         num(p.bateria_anio), !!p.emergencia, JSON.stringify(p.mediciones ?? {}), JSON.stringify(p.tiempos ?? {}),
         txt(p.observacion), txt(p.firmante_tecnico), txt(p.firmante_cliente), usuario.id],
      );
      const id = rows[0].id;

      for (const [item, valor] of Object.entries(p.respuestas ?? {})) {
        if (valor === "" || valor == null) continue;
        await tx.query("insert into planilla_respuesta (planilla_id, item_id, valor) values ($1,$2,$3)", [id, Number(item), String(valor)]);
      }
      for (const m of p.materiales ?? []) {
        if (!txt(m.descripcion)) continue;
        await tx.query("insert into planilla_material (planilla_id, cantidad, unidad, descripcion) values ($1,$2,$3,$4)",
          [id, num(m.cantidad), txt(m.unidad), txt(m.descripcion)]);
      }
      await mkdir(UPLOADS, { recursive: true });
      for (const a of archivos) {
        const key = `${p.client_uuid}-${a.etiqueta}.${a.ext}`;
        await writeFile(path.join(UPLOADS, key), a.buf);
        await tx.query(
          "insert into adjunto (tenant_id, entidad, entidad_id, tipo, etiqueta, storage_key) values ($1,'planilla',$2,$3,$4,$5)",
          [TENANT, id, a.tipo, a.etiqueta, key],
        );
      }
      return id;
    });
    return Response.json({ id });
  } catch (e) {
    // Violaciones de constraints = dato inválido (400); lo demás es error del servidor (500, el cliente reintenta).
    const msg = (e as Error).message;
    const esDato = /violates|invalid input|inexistente/i.test(msg);
    return new Response(esDato ? `Dato inválido: ${msg}` : "Error del servidor", { status: esDato ? 400 : 500 });
  }
}
