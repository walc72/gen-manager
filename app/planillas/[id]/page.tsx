import { notFound } from "next/navigation";
import { Suspense } from "react";
import { exigir } from "@/lib/auth";
import { rows, TENANT } from "@/lib/db";
import { Imprimir } from "./imprimir";

// Vista imprimible: "Imprimir / PDF" usa el diálogo del navegador (Guardar como PDF).
// ponytail: PDF del lado del cliente; generar en servidor (Playwright) cuando haya que mandarlo por mail automáticamente.
export default function Planilla(props: PageProps<"/planillas/[id]">) {
  return (
    <Suspense fallback={<p>Cargando…</p>}>
      <Detalle params={props.params} />
    </Suspense>
  );
}

type P = {
  id: number; legacy_reg: number | null; fecha: string; tipo_formulario: string; gg_proveido: string; tipo_servicio: string | null; formulario: string | null; ot: string | null;
  hora_ini: string | null; hora_fin: string | null; horometro: string | null; nivel_diesel: string | null; carga_combustible_l: string | null; bateria_anio: number | null;
  emergencia: boolean; mediciones: Record<string, Record<string, string>>; tiempos: Record<string, string>; observacion: string | null;
  firmante_tecnico: string | null; firmante_cliente: string | null; equipo_terceros: Record<string, string> | null;
  cliente: string; ruc: string | null; direccion_cliente: string | null; tecnico: string | null;
  ubicacion: string | null; potencia: string | null; serial: string | null; marca: string | null; zona: string | null;
};

async function Detalle({ params }: { params: Promise<{ id: string }> }) {
  await exigir();
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const [p] = await rows<P>(
    `select p.*, p.fecha::text, p.hora_ini::text, p.hora_fin::text, c.nombre as cliente, c.ruc, c.direccion as direccion_cliente,
            t.nombre as tecnico, e.ubicacion, e.potencia, e.serial, m.nombre as marca, z.nombre as zona
     from planilla p join cliente c on c.id = p.cliente_id
     left join tecnico t on t.id = p.tecnico_id left join equipo e on e.id = p.equipo_id
     left join marca m on m.id = e.marca_id left join zona z on z.id = p.zona_id
     where p.id = $1 and p.tenant_id = $2`,
    [id, TENANT],
  );
  if (!p) notFound();
  const [respuestas, materiales, adjuntos] = await Promise.all([
    rows<{ seccion: string; codigo: string; texto: string; tipo: string; unidad: string | null; valor: string | null }>(
      `select i.seccion, i.codigo, i.texto, i.tipo, i.unidad, r.valor from checklist_item i
       left join planilla_respuesta r on r.item_id = i.id and r.planilla_id = $1
       where i.tenant_id = $2 order by i.orden`,
      [id, TENANT],
    ),
    rows<{ cantidad: string | null; unidad: string | null; descripcion: string }>("select * from planilla_material where planilla_id = $1 order by id", [id]),
    rows<{ tipo: string; etiqueta: string; storage_key: string }>("select tipo, etiqueta, storage_key from adjunto where entidad = 'planilla' and entidad_id = $1 order by id", [id]),
  ]);
  const secciones = [...new Set(respuestas.map((r) => r.seccion))];
  const firma = (k: string) => adjuntos.find((a) => a.etiqueta === `firma_${k}`);
  const fotos = adjuntos.filter((a) => a.tipo === "imagen");
  const Dato = ({ l, v }: { l: string; v: unknown }) => <div><span className="text-gray-500">{l}: </span>{v == null || v === "" ? "—" : String(v)}</div>;

  return (
    <article className="rounded bg-white p-6 text-sm print:p-0">
      <header className="mb-4 flex items-start justify-between border-b pb-2">
        <div>
          <h1 className="!mb-1">Planilla de {p.tipo_formulario === "SERVICIO" ? "servicio" : "verificación"} GG · #{p.id}</h1>
          <p>{p.fecha} {p.hora_ini && `· ${p.hora_ini.slice(0, 5)}`}{p.hora_fin && `–${p.hora_fin.slice(0, 5)}`} {p.emergencia && <b className="text-red-700">· EMERGENCIA</b>}</p>
        </div>
        <Imprimir />
      </header>
      {p.legacy_reg != null && (
        <p className="no-print mb-4 rounded bg-blue-50 p-2 text-blue-900">
          Importada de GesJet (Reg {p.legacy_reg}). El export de GesJet no incluye checklist, mediciones ni firmas: solo los datos de cabecera.
        </p>
      )}

      <div className="grid grid-cols-2 gap-x-6 gap-y-1 md:grid-cols-3">
        <Dato l="Cliente" v={p.cliente} /><Dato l="RUC" v={p.ruc} /><Dato l="Dirección" v={p.direccion_cliente} />
        <Dato l="Técnico" v={p.tecnico} /><Dato l="Servicio" v={p.tipo_servicio} /><Dato l="Zona" v={p.zona} />
        <Dato l="Nº formulario" v={p.formulario} /><Dato l="OT" v={p.ot} /><Dato l="GG provisto por" v={p.gg_proveido} />
        {p.gg_proveido === "PROPIO" ? (
          <><Dato l="Equipo" v={p.ubicacion} /><Dato l="Marca / potencia" v={[p.marca, p.potencia].filter(Boolean).join(" · ")} /><Dato l="Serie" v={p.serial} /></>
        ) : (
          <><Dato l="Marca" v={p.equipo_terceros?.marca} /><Dato l="Tipo" v={p.equipo_terceros?.tipo} /><Dato l="Serie" v={p.equipo_terceros?.serie} /></>
        )}
        <Dato l="Horómetro" v={p.horometro} /><Dato l="Nivel diésel" v={p.nivel_diesel} /><Dato l="Combustible cargado (L)" v={p.carga_combustible_l} />
        <Dato l="Año batería" v={p.bateria_anio} />
      </div>

      <div className="mt-4 columns-1 gap-6 md:columns-2">
        {secciones.map((s) => (
          <div key={s} className="mb-3 break-inside-avoid">
            <h2 className="!mt-0">{s}</h2>
            {respuestas.filter((r) => r.seccion === s).map((r) => (
              <div key={r.codigo} className="flex gap-2">
                <span className="w-8 text-gray-500">{r.codigo}</span>
                <span className="flex-1">{r.texto}</span>
                <span className="font-medium">{r.tipo === "check" ? (r.valor === "true" ? "✔" : "—") : r.valor ? `${r.valor} ${r.unidad ?? ""}` : "—"}</span>
              </div>
            ))}
          </div>
        ))}
      </div>

      <h2>Mediciones</h2>
      <table>
        <thead><tr><th></th>{["min", "rs", "st", "tr", "hz", "r", "s", "t", "n"].map((k) => <th key={k}>{k.toUpperCase()}</th>)}</tr></thead>
        <tbody>
          {(["con_carga", "sin_carga"] as const).map((g) => (
            <tr key={g}><td>{g === "con_carga" ? "Con carga" : "Sin carga"}</td>{["min", "rs", "st", "tr", "hz", "r", "s", "t", "n"].map((k) => <td key={k}>{p.mediciones?.[g]?.[k] || "—"}</td>)}</tr>
          ))}
        </tbody>
      </table>
      <p className="mt-1">Tiempos (seg): partida {p.tiempos?.partida || "—"} · entrada {p.tiempos?.entrada_servicio || "—"} · salida {p.tiempos?.salida_servicio || "—"} · parada {p.tiempos?.parada || "—"}</p>

      {materiales.length > 0 && (
        <>
          <h2>Materiales utilizados</h2>
          <table><thead><tr><th>Cant.</th><th>Unidad</th><th>Descripción</th></tr></thead>
            <tbody>{materiales.map((m, i) => <tr key={i}><td>{m.cantidad}</td><td>{m.unidad}</td><td>{m.descripcion}</td></tr>)}</tbody></table>
        </>
      )}

      {p.observacion && (<><h2>Observaciones</h2><p className="whitespace-pre-wrap">{p.observacion}</p></>)}

      {fotos.length > 0 && (
        <>
          <h2>Fotos</h2>
          <div className="grid grid-cols-3 gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {fotos.map((f) => <img key={f.storage_key} src={`/api/archivo/${f.storage_key}`} alt={f.etiqueta} className="w-full rounded border" />)}
          </div>
        </>
      )}

      <div className="mt-8 grid grid-cols-2 gap-8 break-inside-avoid">
        {(["tecnico", "cliente"] as const).map((k) => (
          <div key={k} className="text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {firma(k) ? <img src={`/api/archivo/${firma(k)!.storage_key}`} alt={`Firma ${k}`} className="mx-auto h-24" /> : <div className="h-24" />}
            <div className="border-t pt-1">{(k === "tecnico" ? p.firmante_tecnico : p.firmante_cliente) || "—"}<br /><span className="text-gray-500">{k === "tecnico" ? "Técnico" : "Cliente"}</span></div>
          </div>
        ))}
      </div>
    </article>
  );
}
