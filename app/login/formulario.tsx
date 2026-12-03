"use client";

import { useActionState } from "react";

export function Formulario({ action, volver }: { action: (s: string | null, f: FormData) => Promise<string | null>; volver: string }) {
  const [error, enviar, pendiente] = useActionState(action, null);
  return (
    <form action={enviar} className="flex flex-col gap-3">
      <input type="hidden" name="volver" value={volver} />
      <label className="flex flex-col">Usuario<input name="login" autoComplete="username" required autoFocus /></label>
      <label className="flex flex-col">Contraseña<input name="clave" type="password" autoComplete="current-password" required /></label>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <button className="btn" disabled={pendiente}>{pendiente ? "Ingresando…" : "Ingresar"}</button>
    </form>
  );
}
