import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { usuarioActual } from "@/lib/auth";
import { puede } from "@/lib/clave.ts";
import { Connectivity } from "./connectivity";
import { Salir } from "./salir";
import "./globals.css";

export const metadata: Metadata = { title: "GesJet", description: "Mantenimiento de grupos generadores" };
export const viewport: Viewport = { themeColor: "#1d4ed8" };

const nav = [
  ["/planillas", "Planillas"],
  ["/planillas/nueva", "Nueva planilla"],
  ["/clientes", "Clientes"],
  ["/equipos", "Equipos"],
  ["/tecnicos", "Técnicos"],
];

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es">
      <body className="min-h-screen bg-gray-50 text-gray-900">
        <header className="no-print bg-blue-700 text-white">
          <nav className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 px-4 py-3 text-sm">
            <Link href="/" className="font-bold">GesJet</Link>
            {nav.map(([href, label]) => (
              <Link key={href} href={href} className="hover:underline">{label}</Link>
            ))}
            <Suspense>
              <Sesion />
            </Suspense>
          </nav>
        </header>
        <Connectivity />
        <main className="mx-auto max-w-6xl p-4">{children}</main>
      </body>
    </html>
  );
}

async function Sesion() {
  const u = await usuarioActual();
  if (!u) return null;
  return (
    <>
      {puede(u.rol, "usuarios") && <Link href="/usuarios" className="hover:underline">Usuarios</Link>}
      <span className="ml-auto opacity-80">{u.nombre || u.login} · {u.rol.toLowerCase()}</span>
      <Salir />
    </>
  );
}
