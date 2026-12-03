import { Suspense } from "react";
import { exigir, usuarioActual } from "@/lib/auth";
import { puede } from "@/lib/clave.ts";
import { rows } from "@/lib/db";
import { crearEquipo } from "../actions";

export default function Equipos() {
  return (
    <>
      <h1>Equipos (grupos generadores)</h1>
      <Suspense fallback={<p>Cargando…</p>}><Formulario /></Suspense>
      <Suspense fallback={<p className="mt-4">Cargando…</p>}><Lista /></Suspense>
    </>
  );
}

async function Formulario() {
  const u = await usuarioActual();
  if (!u || !puede(u.rol, "maestros")) return null;
  const [clientes, zonas, marcas] = await Promise.all([
    rows<{ id: number; nombre: string }>("select id, nombre from cliente where activo order by nombre"),
    rows<{ nombre: string }>("select nombre from zona order by nombre"),
    rows<{ nombre: string }>("select nombre from marca order by nombre"),
  ]);
  return (
    <form action={crearEquipo} className="grid-form rounded border bg-white p-4">
      <label>Cliente *
        <select name="cliente_id" required defaultValue="">
          <option value="" disabled>Elegir…</option>
          {clientes.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
        </select>
      </label>
      <label>Ubicación del equipo<input name="ubicacion" /></label>
      <label>Dirección<input name="direccion" /></label>
      <label>Zona<input name="zona" list="zonas" /></label>
      <label>Marca GG<input name="marca" list="marcas" /></label>
      <label>Potencia<input name="potencia" placeholder="100 kVA" /></label>
      <label>Serial<input name="serial" /></label>
      <label>Combustible
        <select name="combustible" defaultValue="Diesel"><option>Diesel</option><option>Gas</option></select>
      </label>
      <label>Cabina
        <select name="tipo_cabina" defaultValue=""><option value="">—</option><option>CAB. ORIGINAL</option><option>CAB. TESA</option><option>ABIERTO</option></select>
      </label>
      <label>Latitud<input name="lat" inputMode="decimal" placeholder="-25.2637" /></label>
      <label>Longitud<input name="lng" inputMode="decimal" placeholder="-57.5759" /></label>
      <label>Periodicidad
        <select name="periodicidad" defaultValue=""><option value="">—</option>{["MENSUAL", "TRIMESTRAL", "SEMESTRAL", "ANUAL"].map((t) => <option key={t}>{t}</option>)}</select>
      </label>
      <label>Puesta en servicio<input name="puesta_en_servicio" type="date" /></label>
      <div className="flex items-end"><button className="btn">Agregar equipo</button></div>
      <datalist id="zonas">{zonas.map((z) => <option key={z.nombre} value={z.nombre} />)}</datalist>
      <datalist id="marcas">{marcas.map((m) => <option key={m.nombre} value={m.nombre} />)}</datalist>
    </form>
  );
}

async function Lista() {
  await exigir();
  const data = await rows<{ id: number; cliente: string; ubicacion: string; zona: string; marca: string; potencia: string; serial: string; ultima: string | null }>(
    `select e.id, c.nombre as cliente, e.ubicacion, z.nombre as zona, m.nombre as marca, e.potencia, e.serial,
            (select max(p.fecha)::text from planilla p where p.equipo_id = e.id) as ultima
     from equipo e join cliente c on c.id = e.cliente_id
     left join zona z on z.id = e.zona_id left join marca m on m.id = e.marca_id
     where e.activo order by c.nombre, e.ubicacion`,
  );
  return (
    <table className="mt-6">
      <thead><tr><th>Cliente</th><th>Ubicación</th><th>Zona</th><th>Marca</th><th>Potencia</th><th>Serial</th><th>Última intervención</th></tr></thead>
      <tbody>
        {data.map((e) => (
          <tr key={e.id}><td>{e.cliente}</td><td>{e.ubicacion}</td><td>{e.zona}</td><td>{e.marca}</td><td>{e.potencia}</td><td>{e.serial}</td><td>{e.ultima ?? "—"}</td></tr>
        ))}
      </tbody>
    </table>
  );
}
