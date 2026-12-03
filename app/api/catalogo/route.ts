import { connection } from "next/server";
import { usuarioActual } from "@/lib/auth";
import { run, TENANT } from "@/lib/db";

// Todo lo que la planilla necesita para completarse sin señal. El cliente lo guarda en localStorage.
export async function GET() {
  await connection();
  if (!(await usuarioActual())) return new Response("Sesión requerida", { status: 401 });
  const [clientes, equipos, tecnicos, checklist] = await Promise.all([
    run("select id, nombre, contacto, telefono, email from cliente where tenant_id = $1 and activo order by nombre", [TENANT]),
    run(
      `select e.id, e.cliente_id, e.ubicacion, e.potencia, e.serial, m.nombre as marca,
              (select p.horometro from planilla p where p.equipo_id = e.id order by p.fecha desc, p.id desc limit 1) as ultimo_horometro
       from equipo e left join marca m on m.id = e.marca_id where e.tenant_id = $1 and e.activo order by e.ubicacion`,
      [TENANT],
    ),
    run("select id, nombre, sigla from tecnico where tenant_id = $1 and activo order by nombre", [TENANT]),
    run("select id, seccion, codigo, texto, tipo, unidad, opciones from checklist_item where tenant_id = $1 and activo order by orden", [TENANT]),
  ]);
  return Response.json({ clientes, equipos, tecnicos, checklist, generado: new Date().toISOString() });
}
