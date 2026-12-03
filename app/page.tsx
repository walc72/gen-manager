import Link from "next/link";

// Los <Link> prefetchean el shell de cada pantalla: así la navegación funciona aunque se corte la señal.
export default function Inicio() {
  const accesos = [
    ["/planillas/nueva", "Nueva planilla", "Cargar una verificación o servicio en campo (funciona sin señal)"],
    ["/planillas", "Planillas", "Buscar, filtrar e imprimir planillas"],
    ["/equipos", "Equipos", "Grupos generadores por cliente"],
    ["/clientes", "Clientes", "Alta y listado de clientes"],
    ["/tecnicos", "Técnicos", "Personal de campo"],
  ];
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {accesos.map(([href, t, d]) => (
        <Link key={href} href={href} className="rounded border bg-white p-4 hover:border-blue-600">
          <div className="font-semibold">{t}</div>
          <div className="text-sm text-gray-600">{d}</div>
        </Link>
      ))}
    </div>
  );
}
