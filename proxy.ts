import { NextResponse, type NextRequest } from "next/server";
import { leerSesion } from "./lib/clave.ts";

// Chequeo optimista (solo la firma del cookie, sin base). La verificación real está en lib/auth.ts.
export function proxy(req: NextRequest) {
  if (leerSesion(req.cookies.get("gesjet_sesion")?.value) != null) return NextResponse.next();
  if (req.nextUrl.pathname.startsWith("/api/")) return new Response("Sesión requerida", { status: 401 });
  const login = new URL("/login", req.url);
  login.searchParams.set("volver", req.nextUrl.pathname + req.nextUrl.search);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ["/((?!login|_next/|sw\\.js|manifest\\.webmanifest|favicon\\.ico|.*\\.svg$).*)"],
};
