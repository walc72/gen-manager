import { Suspense } from "react";
import { exigir } from "@/lib/auth";
import { rows } from "@/lib/db";
import { crearCliente } from "../actions";
import { SoloSi } from "../solo-si";

export default function Clientes() {
  return (
    <>
      <h1>Clientes</h1>
      <Suspense><SoloSi que="maestros">
      <form action={crearCliente} className="grid-form rounded border bg-white p-4">
        <label>Nombre *<input name="nombre" required maxLength={100} /></label>
        <label>RUC<input name="ruc" /></label>
        <label>Teléfono<input name="telefono" type="tel" /></label>
        <label>Email<input name="email" type="email" /></label>
        <label>Contacto<input name="contacto" /></label>
        <label>Dirección<input name="direccion" /></label>
        <label className="flex items-center gap-2"><input type="checkbox" name="con_contrato" /> Con contrato</label>
        <label>Tipo de contrato
          <select name="tipo_contrato" defaultValue="">
            <option value="">—</option>
            {["MENSUAL", "TRIMESTRAL", "SEMESTRAL", "ANUAL"].map((t) => <option key={t}>{t}</option>)}
          </select>
        </label>
        <div className="flex items-end"><button className="btn">Agregar cliente</button></div>
      </form>
      </SoloSi></Suspense>
      <Suspense fallback={<p className="mt-4">Cargando…</p>}><Lista /></Suspense>
    </>
  );
}

async function Lista() {
  await exigir();
  const data = await rows<{ id: number; nombre: string; ruc: string; telefono: string; contacto: string; tipo_contrato: string; equipos: number }>(
    `select c.*, (select count(*)::int from equipo e where e.cliente_id = c.id) as equipos
     from cliente c where c.activo order by c.nombre`,
  );
  return (
    <table className="mt-6">
      <thead><tr><th>Cliente</th><th>RUC</th><th>Teléfono</th><th>Contacto</th><th>Contrato</th><th>Equipos</th></tr></thead>
      <tbody>
        {data.map((c) => (
          <tr key={c.id}><td>{c.nombre}</td><td>{c.ruc}</td><td>{c.telefono}</td><td>{c.contacto}</td><td>{c.tipo_contrato}</td><td>{c.equipos}</td></tr>
        ))}
      </tbody>
    </table>
  );
}
