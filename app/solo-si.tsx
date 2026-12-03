import { usuarioActual } from "@/lib/auth";
import { puede } from "@/lib/clave.ts";

/** Muestra el contenido solo si el rol del usuario lo permite. Va dentro de <Suspense> (lee el cookie). */
export async function SoloSi({ que, children }: { que: "maestros" | "usuarios"; children: React.ReactNode }) {
  const u = await usuarioActual();
  return u && puede(u.rol, que) ? children : null;
}
