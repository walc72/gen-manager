import { Suspense } from "react";
import { exigir } from "@/lib/auth";
import { ROLES } from "@/lib/clave.ts";
import { rows } from "@/lib/db";
import { cambiarActivo, guardarUsuario } from "./actions";

export default function Usuarios() {
  return (
    <>
      <h1>Usuarios</h1>
      <Suspense fallback={<p>Cargando…</p>}><Contenido /></Suspense>
    </>
  );
}

async function Contenido() {
  const yo = await exigir("usuarios");
  const data = await rows<{ id: number; login: string; nombre: string | null; email: string | null; rol: string; activo: boolean }>(
    "select id, login, nombre, email, rol, activo from usuario where tenant_id = $1 order by activo desc, login", [yo.tenant_id]);
  return (
    <>
      <form action={guardarUsuario} className="grid-form rounded border bg-white p-4">
        <label>Login *<input name="login" required pattern="[A-Za-z0-9._\-]{2,40}" autoComplete="off" /></label>
        <label>Nombre<input name="nombre" /></label>
        <label>Email<input name="email" type="email" /></label>
        <label>Rol *
          <select name="rol" required defaultValue="TECNICOS">{ROLES.map((r) => <option key={r}>{r}</option>)}</select>
        </label>
        <label>Contraseña<input name="clave" type="password" minLength={8} autoComplete="new-password" placeholder="vacío = no cambiar" /></label>
        <div className="flex items-end"><button className="btn">Guardar</button></div>
      </form>
      <p className="mt-2 text-sm text-gray-600">Con un login existente se actualizan nombre, rol y (si se escribe) la contraseña. GERENCIA administra usuarios; OPERADOR carga maestros; TECNICOS y EMERGENCIA cargan y consultan planillas.</p>
      <table className="mt-4 bg-white">
        <thead><tr><th>Login</th><th>Nombre</th><th>Email</th><th>Rol</th><th>Estado</th><th></th></tr></thead>
        <tbody>
          {data.map((u) => (
            <tr key={u.id} className={u.activo ? "" : "text-gray-400"}>
              <td>{u.login}</td><td>{u.nombre}</td><td>{u.email}</td><td>{u.rol}</td><td>{u.activo ? "activo" : "inactivo"}</td>
              <td>{u.id !== yo.id && (
                <form action={cambiarActivo}><input type="hidden" name="id" value={u.id} /><button className="btn-light">{u.activo ? "Desactivar" : "Activar"}</button></form>
              )}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
