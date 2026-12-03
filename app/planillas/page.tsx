import Link from "next/link";
import { Suspense } from "react";
import { exigir } from "@/lib/auth";
import { rows, TENANT } from "@/lib/db";

// Reemplaza los ~8 "Informe Planilla de GG …" de GesJet: mismos datos, filtros en la URL.
export default function Planillas(props: PageProps<"/planillas">) {
  return (
    <>
      <div className="flex items-center justify-between">
        <h1>Planillas</h1>
        <Link href="/planillas/nueva" className="btn">Nueva planilla</Link>
      </div>
      <Suspense fallback={<p>Cargando…</p>}>
        <Resultado searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

type Fila = { id: number; fecha: string; cliente: string; ubicacion: string | null; tecnico: string | null; tipo_formulario: string; tipo_servicio: string | null; emergencia: boolean; firmada: boolean; importada: boolean };

async function Resultado({ searchParams }: { searchParams: PageProps<"/planillas">["searchParams"] }) {
  await exigir();
  const sp = await searchParams;
  const f = (k: string) => (typeof sp[k] === "string" && sp[k] ? (sp[k] as string) : null);
  const tecnicos = await rows<{ id: number; nombre: string }>("select id, nombre from tecnico where tenant_id = $1 order by nombre", [TENANT]);
  const data = await rows<Fila>(
    `select p.id, p.fecha::text, c.nombre as cliente, e.ubicacion, t.nombre as tecnico, p.tipo_formulario, p.tipo_servicio::text,
            p.emergencia, exists (select 1 from adjunto a where a.entidad = 'planilla' and a.entidad_id = p.id and a.etiqueta = 'firma_cliente') as firmada,
            p.legacy_reg is not null as importada
     from planilla p
     join cliente c on c.id = p.cliente_id
     left join equipo e on e.id = p.equipo_id
     left join tecnico t on t.id = p.tecnico_id
     where p.tenant_id = $1
       and ($2::date is null or p.fecha >= $2) and ($3::date is null or p.fecha <= $3)
       and ($4::text is null or c.nombre ilike '%' || $4 || '%')
       and ($5::int is null or p.tecnico_id = $5)
       and ($6::text is null or p.tipo_formulario = $6)
       and ($7::text is null or p.emergencia)
       and ($8::text is null or p.legacy_reg is null and not exists (select 1 from adjunto a where a.entidad = 'planilla' and a.entidad_id = p.id and a.etiqueta = 'firma_cliente'))
     order by p.fecha desc, p.id desc limit 500`,
    [TENANT, f("desde"), f("hasta"), f("cliente"), f("tecnico"), f("tipo"), f("emergencia"), f("sin_firma")],
  );
  return (
    <>
      <form className="grid-form mb-4 rounded border bg-white p-3">
        <label>Desde<input type="date" name="desde" defaultValue={f("desde") ?? ""} /></label>
        <label>Hasta<input type="date" name="hasta" defaultValue={f("hasta") ?? ""} /></label>
        <label>Cliente<input name="cliente" defaultValue={f("cliente") ?? ""} /></label>
        <label>Técnico
          <select name="tecnico" defaultValue={f("tecnico") ?? ""}><option value="">Todos</option>{tecnicos.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}</select>
        </label>
        <label>Tipo
          <select name="tipo" defaultValue={f("tipo") ?? ""}><option value="">Todos</option><option value="VERIFICACION">Verificación</option><option value="SERVICIO">Servicio</option></select>
        </label>
        <div className="flex items-end gap-4">
          <label className="flex items-center gap-1"><input type="checkbox" name="emergencia" defaultChecked={!!f("emergencia")} /> Emergencia</label>
          <label className="flex items-center gap-1"><input type="checkbox" name="sin_firma" defaultChecked={!!f("sin_firma")} /> Sin firma del cliente</label>
          <button className="btn-light">Filtrar</button>
        </div>
      </form>
      <p className="mb-2 text-sm text-gray-600">{data.length} planilla(s){data.length === 500 && " (mostrando las primeras 500)"}</p>
      <table className="bg-white">
        <thead><tr><th>#</th><th>Fecha</th><th>Cliente</th><th>Equipo</th><th>Técnico</th><th>Tipo</th><th>Servicio</th><th></th></tr></thead>
        <tbody>
          {data.map((r) => (
            <tr key={r.id}>
              <td><Link className="text-blue-700 underline" href={`/planillas/${r.id}`}>{r.id}</Link></td>
              <td>{r.fecha}</td><td>{r.cliente}</td><td>{r.ubicacion ?? "Terceros"}</td><td>{r.tecnico}</td>
              <td>{r.tipo_formulario}</td><td>{r.tipo_servicio}</td>
              <td>{r.emergencia && <span className="rounded bg-red-100 px-1 text-xs text-red-800">emergencia</span>} {r.importada ? <span className="rounded bg-gray-100 px-1 text-xs text-gray-600">GesJet</span> : !r.firmada && <span className="rounded bg-amber-100 px-1 text-xs text-amber-800">sin firma</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
