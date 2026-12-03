import { Suspense } from "react";
import { exigir } from "@/lib/auth";
import { rows } from "@/lib/db";
import { crearTecnico } from "../actions";
import { SoloSi } from "../solo-si";

export default function Tecnicos() {
  return (
    <>
      <h1>Técnicos</h1>
      <Suspense><SoloSi que="maestros">
      <form action={crearTecnico} className="grid-form rounded border bg-white p-4">
        <label>Nombre completo *<input name="nombre" required /></label>
        <label>Sigla<input name="sigla" placeholder="FG" maxLength={6} /></label>
        <label>Celular<input name="celular" type="tel" /></label>
        <label>Email<input name="mail" type="email" /></label>
        <div className="flex items-end"><button className="btn">Agregar técnico</button></div>
      </form>
      </SoloSi></Suspense>
      <Suspense fallback={<p className="mt-4">Cargando…</p>}><Lista /></Suspense>
    </>
  );
}

async function Lista() {
  await exigir();
  const data = await rows<{ id: number; nombre: string; sigla: string; celular: string; mail: string }>(
    "select * from tecnico where activo order by nombre",
  );
  return (
    <table className="mt-6">
      <thead><tr><th>Nombre</th><th>Sigla</th><th>Celular</th><th>Email</th></tr></thead>
      <tbody>{data.map((t) => <tr key={t.id}><td>{t.nombre}</td><td>{t.sigla}</td><td>{t.celular}</td><td>{t.mail}</td></tr>)}</tbody>
    </table>
  );
}
