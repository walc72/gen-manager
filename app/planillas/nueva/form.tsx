"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { enviar } from "@/lib/outbox";
import { validar, type PlanillaPayload } from "@/lib/planilla";

type Item = { id: number; seccion: string; codigo: string; texto: string; tipo: "check" | "radio" | "numero" | "texto"; unidad: string | null; opciones: string[] | null };
type Catalogo = {
  clientes: { id: number; nombre: string; contacto: string | null; telefono: string | null }[];
  equipos: { id: number; cliente_id: number; ubicacion: string | null; potencia: string | null; serial: string | null; marca: string | null; ultimo_horometro: string | null }[];
  tecnicos: { id: number; nombre: string; sigla: string | null }[];
  checklist: Item[];
  generado: string;
};
type Borrador = Partial<PlanillaPayload> & { respuestas: Record<string, string>; materiales: PlanillaPayload["materiales"]; fotos: string[]; firmas: PlanillaPayload["firmas"] };

const K_CAT = "gesjet.catalogo";
const K_BORRADOR = "gesjet.borrador";
const SERVICIOS = ["PREVENTIVO", "CORRECTIVO", "ASISTENCIA", "ASIST. TECNICA", "VISITA", "GARANTIA", "INSTALACION", "MANTENIMIENTO", "CONTRATO", "RECLAMO", "P. EN SERVICIO", "ENT. MATERIALES", "RET. MATERIALES", "OTROS"];
const NIVELES = ["< 25 %", "25 %", "50 %", "75 %", "100 %"];
const MEDICIONES: [string, string][] = [["rs", "R-S (V)"], ["st", "S-T (V)"], ["tr", "T-R (V)"], ["hz", "Frecuencia (Hz)"], ["r", "R (A)"], ["s", "S (A)"], ["t", "T (A)"], ["n", "N (A)"], ["min", "Minutos"]];
const TIEMPOS: [string, string][] = [["partida", "Partida"], ["entrada_servicio", "Entrada en servicio"], ["salida_servicio", "Salida de servicio"], ["parada", "Parada (enfriamiento)"]];

// crypto.randomUUID solo existe en HTTPS/localhost; esto también anda por http en la red local.
function uuid() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

const nuevo = (): Borrador => ({
  client_uuid: uuid(),
  tipo_formulario: "VERIFICACION",
  gg_proveido: "PROPIO",
  fecha: new Date().toLocaleDateString("sv"), // YYYY-MM-DD en hora local
  respuestas: {},
  materiales: [{}],
  fotos: [],
  firmas: {},
  mediciones: { con_carga: {}, sin_carga: {} },
  tiempos: {},
});

/** Achica la foto a 1280px JPEG para que entre en la cola offline. */
async function comprimir(file: File): Promise<string> {
  const img = await createImageBitmap(file);
  const k = Math.min(1, 1280 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.7);
}

export function PlanillaForm() {
  const [cat, setCat] = useState<Catalogo | null>(null);
  const [p, setP] = useState<Borrador | null>(null);
  const [estado, setEstado] = useState<{ tipo: "ok" | "cola" | "error"; texto: string; id?: number } | null>(null);
  const [enviando, setEnviando] = useState(false);

  // Carga borrador + catálogo guardado, y refresca el catálogo si hay red.
  useEffect(() => {
    setP(JSON.parse(localStorage.getItem(K_BORRADOR) || "null") ?? nuevo());
    const guardado = localStorage.getItem(K_CAT);
    if (guardado) setCat(JSON.parse(guardado));
    fetch("/api/catalogo")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((c: Catalogo) => {
        localStorage.setItem(K_CAT, JSON.stringify(c));
        setCat(c);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!p) return;
    try {
      localStorage.setItem(K_BORRADOR, JSON.stringify(p));
    } catch {
      /* sin espacio: el borrador sin guardar no bloquea el formulario */
    }
  }, [p]);

  if (!p) return <p>Cargando…</p>;
  if (!cat) return <p>Sin catálogo todavía: abrí esta pantalla una vez con conexión para poder usarla sin señal.</p>;

  const set = <K extends keyof Borrador>(k: K, v: Borrador[K]) => setP((x) => ({ ...x!, [k]: v }));
  const resp = (id: number, v: string) => set("respuestas", { ...p.respuestas, [id]: v });
  const med = (grupo: string, k: string, v: string) => set("mediciones", { ...p.mediciones, [grupo]: { ...p.mediciones?.[grupo], [k]: v } });
  const equipos = cat.equipos.filter((e) => e.cliente_id === p.cliente_id);
  const equipo = cat.equipos.find((e) => e.id === p.equipo_id);
  const secciones = [...new Set(cat.checklist.map((i) => i.seccion))];

  function elegirCliente(id: number) {
    const c = cat!.clientes.find((x) => x.id === id);
    setP((x) => ({ ...x!, cliente_id: id, equipo_id: undefined, firmante_cliente: x!.firmante_cliente || c?.contacto || "" }));
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    const err = validar(p!);
    if (err) return setEstado({ tipo: "error", texto: err });
    setEnviando(true);
    try {
      const id = await enviar(p as PlanillaPayload);
      setEstado(id ? { tipo: "ok", texto: `Planilla #${id} guardada.`, id } : { tipo: "cola", texto: "Sin conexión: la planilla quedó guardada en este dispositivo y se envía sola al volver la señal." });
      localStorage.removeItem(K_BORRADOR);
      setP(nuevo());
      window.scrollTo(0, 0);
    } catch (e) {
      setEstado({ tipo: "error", texto: (e as Error).message });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={guardar} className="space-y-2">
      {estado && (
        <div className={`rounded p-3 text-sm ${estado.tipo === "error" ? "bg-red-100 text-red-900" : estado.tipo === "cola" ? "bg-amber-100 text-amber-900" : "bg-green-100 text-green-900"}`}>
          {estado.texto} {estado.id && <Link className="underline" href={`/planillas/${estado.id}`}>Ver / imprimir</Link>}
        </div>
      )}

      <h2>Tipo de atención</h2>
      <div className="grid-form">
        <fieldset className="flex gap-4">
          {(["VERIFICACION", "SERVICIO"] as const).map((t) => (
            <label key={t} className="flex items-center gap-1"><input type="radio" checked={p.tipo_formulario === t} onChange={() => set("tipo_formulario", t)} /> Planilla de {t.toLowerCase()}</label>
          ))}
        </fieldset>
        <fieldset className="flex gap-4">
          <span className="text-sm">GG provisto por:</span>
          {(["PROPIO", "TERCEROS"] as const).map((t) => (
            <label key={t} className="flex items-center gap-1"><input type="radio" checked={p.gg_proveido === t} onChange={() => set("gg_proveido", t)} /> {t.toLowerCase()}</label>
          ))}
        </fieldset>
        <label className="flex items-center gap-2"><input type="checkbox" checked={!!p.emergencia} onChange={(e) => set("emergencia", e.target.checked)} /> Emergencia</label>
        <label>Servicio
          <select value={p.tipo_servicio ?? ""} onChange={(e) => set("tipo_servicio", e.target.value)}>
            <option value="">—</option>{SERVICIOS.map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
        <label>Técnico
          <select value={p.tecnico_id ?? ""} onChange={(e) => set("tecnico_id", Number(e.target.value) || undefined)}>
            <option value="">—</option>{cat.tecnicos.map((t) => <option key={t.id} value={t.id}>{t.sigla ? `${t.sigla} · ` : ""}{t.nombre}</option>)}
          </select>
        </label>
        <label>Nº formulario<input value={p.formulario ?? ""} onChange={(e) => set("formulario", e.target.value)} /></label>
        <label>OT<input value={p.ot ?? ""} onChange={(e) => set("ot", e.target.value)} /></label>
      </div>

      <h2>Cliente y equipo</h2>
      <div className="grid-form">
        <label>Cliente *
          <select required value={p.cliente_id ?? ""} onChange={(e) => elegirCliente(Number(e.target.value))}>
            <option value="" disabled>Elegir…</option>{cat.clientes.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select>
        </label>
        {p.gg_proveido === "PROPIO" ? (
          <label>Equipo *
            <select required value={p.equipo_id ?? ""} onChange={(e) => set("equipo_id", Number(e.target.value))} disabled={!p.cliente_id}>
              <option value="" disabled>{p.cliente_id && !equipos.length ? "El cliente no tiene equipos" : "Elegir…"}</option>
              {equipos.map((e) => <option key={e.id} value={e.id}>{e.ubicacion || `Equipo ${e.id}`} {e.potencia ? `· ${e.potencia}` : ""}</option>)}
            </select>
          </label>
        ) : (
          <>
            <label>Marca GG<input value={p.equipo_terceros?.marca ?? ""} onChange={(e) => set("equipo_terceros", { ...p.equipo_terceros, marca: e.target.value })} /></label>
            <label>Tipo<input value={p.equipo_terceros?.tipo ?? ""} onChange={(e) => set("equipo_terceros", { ...p.equipo_terceros, tipo: e.target.value })} /></label>
            <label>Serie<input value={p.equipo_terceros?.serie ?? ""} onChange={(e) => set("equipo_terceros", { ...p.equipo_terceros, serie: e.target.value })} /></label>
          </>
        )}
        {equipo && (
          <p className="text-sm text-gray-600 sm:col-span-2">
            {equipo.marca} · {equipo.potencia} · Serie {equipo.serial ?? "—"} · Último horómetro: {equipo.ultimo_horometro ?? "—"}
          </p>
        )}
      </div>

      <h2>Datos de la visita</h2>
      <div className="grid-form">
        <label>Fecha *<input type="date" required value={p.fecha ?? ""} onChange={(e) => set("fecha", e.target.value)} /></label>
        <label>Hora inicio<input type="time" value={p.hora_ini ?? ""} onChange={(e) => set("hora_ini", e.target.value)} /></label>
        <label>Hora fin<input type="time" value={p.hora_fin ?? ""} onChange={(e) => set("hora_fin", e.target.value)} /></label>
        <label>Horómetro<input inputMode="decimal" value={p.horometro ?? ""} onChange={(e) => set("horometro", e.target.value as unknown as number)} /></label>
        <label>Nivel diésel
          <select value={p.nivel_diesel ?? ""} onChange={(e) => set("nivel_diesel", e.target.value)}><option value="">—</option>{NIVELES.map((n) => <option key={n}>{n}</option>)}</select>
        </label>
        <label>Combustible cargado (L)<input inputMode="decimal" value={p.carga_combustible_l ?? ""} onChange={(e) => set("carga_combustible_l", e.target.value as unknown as number)} /></label>
        <label>Año de batería<input inputMode="numeric" maxLength={4} value={p.bateria_anio ?? ""} onChange={(e) => set("bateria_anio", e.target.value as unknown as number)} /></label>
      </div>

      {secciones.map((sec) => {
        const items = cat.checklist.filter((i) => i.seccion === sec);
        const checks = items.filter((i) => i.tipo === "check");
        const todos = checks.length > 0 && checks.every((i) => p.respuestas[i.id] === "true");
        return (
          <section key={sec}>
            <h2 className="flex items-center justify-between">
              {sec}
              {checks.length > 1 && (
                <label className="flex items-center gap-1 text-xs font-normal">
                  <input type="checkbox" checked={todos} onChange={() => set("respuestas", { ...p.respuestas, ...Object.fromEntries(checks.map((i) => [i.id, todos ? "" : "true"])) })} /> todos
                </label>
              )}
            </h2>
            <div className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
              {items.map((i) => (
                <div key={i.id} className="flex items-center gap-2 text-sm">
                  <span className="w-8 shrink-0 text-gray-500">{i.codigo}</span>
                  {i.tipo === "check" && (
                    <label className="flex items-center gap-2"><input type="checkbox" checked={p.respuestas[i.id] === "true"} onChange={(e) => resp(i.id, e.target.checked ? "true" : "")} /> {i.texto}</label>
                  )}
                  {(i.tipo === "numero" || i.tipo === "texto") && (
                    <label className="flex flex-1 items-center gap-2">
                      <span className="flex-1">{i.texto}</span>
                      <input className="!w-28" inputMode={i.tipo === "numero" ? "decimal" : "text"} value={p.respuestas[i.id] ?? ""} onChange={(e) => resp(i.id, e.target.value)} />
                      <span className="w-12 text-gray-500">{i.unidad}</span>
                    </label>
                  )}
                  {i.tipo === "radio" && (
                    <span className="flex flex-wrap items-center gap-3">{i.texto}:
                      {i.opciones?.map((o) => (
                        <label key={o} className="flex items-center gap-1"><input type="radio" checked={p.respuestas[i.id] === o} onChange={() => resp(i.id, o)} /> {o}</label>
                      ))}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </section>
        );
      })}

      <h2>Mediciones</h2>
      <div className="overflow-x-auto">
        <table>
          <thead><tr><th></th>{MEDICIONES.map(([k, l]) => <th key={k}>{l}</th>)}</tr></thead>
          <tbody>
            {(["con_carga", "sin_carga"] as const).map((g) => (
              <tr key={g}>
                <td className="whitespace-nowrap">{g === "con_carga" ? "Con carga" : "Sin carga"}</td>
                {MEDICIONES.map(([k]) => (
                  <td key={k}><input className="!w-20" inputMode="decimal" value={p.mediciones?.[g]?.[k] ?? ""} onChange={(e) => med(g, k, e.target.value)} /></td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="grid-form">
        {TIEMPOS.map(([k, l]) => (
          <label key={k}>Tiempo de {l.toLowerCase()} (seg)<input inputMode="numeric" value={p.tiempos?.[k] ?? ""} onChange={(e) => set("tiempos", { ...p.tiempos, [k]: e.target.value })} /></label>
        ))}
      </div>

      <h2>Materiales utilizados</h2>
      {p.materiales.map((m, i) => {
        const upd = (k: keyof typeof m, v: string) => set("materiales", p.materiales.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
        return (
          <div key={i} className="flex gap-2">
            <input className="!w-20" placeholder="Cant." inputMode="decimal" value={m.cantidad ?? ""} onChange={(e) => upd("cantidad", e.target.value)} />
            <input className="!w-20" placeholder="Unidad" value={m.unidad ?? ""} onChange={(e) => upd("unidad", e.target.value)} />
            <input placeholder="Descripción" value={m.descripcion ?? ""} onChange={(e) => upd("descripcion", e.target.value)} />
          </div>
        );
      })}
      <button type="button" className="btn-light" onClick={() => set("materiales", [...p.materiales, {}])}>+ material</button>

      <h2>Fotos</h2>
      <input type="file" accept="image/*" capture="environment" multiple
        onChange={async (e) => {
          const nuevas = await Promise.all([...(e.target.files ?? [])].map(comprimir));
          set("fotos", [...p.fotos, ...nuevas]);
          e.target.value = "";
        }} />
      <div className="flex flex-wrap gap-2">
        {p.fotos.map((f, i) => (
          <button type="button" key={i} title="Quitar" onClick={() => set("fotos", p.fotos.filter((_, j) => j !== i))}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={f} alt={`Foto ${i + 1}`} className="h-24 rounded border" />
          </button>
        ))}
      </div>

      <h2>Observaciones</h2>
      <textarea rows={4} value={p.observacion ?? ""} onChange={(e) => set("observacion", e.target.value)} />

      <h2>Firmas</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <Firma etiqueta="Técnico" nombre={p.firmante_tecnico ?? ""} valor={p.firmas.tecnico}
          onNombre={(v) => set("firmante_tecnico", v)} onFirma={(v) => set("firmas", { ...p.firmas, tecnico: v })} />
        <Firma etiqueta="Cliente" nombre={p.firmante_cliente ?? ""} valor={p.firmas.cliente}
          onNombre={(v) => set("firmante_cliente", v)} onFirma={(v) => set("firmas", { ...p.firmas, cliente: v })} />
      </div>

      <div className="sticky bottom-0 flex gap-3 border-t bg-gray-50 py-3">
        <button className="btn" disabled={enviando}>{enviando ? "Guardando…" : "Guardar planilla"}</button>
        <button type="button" className="btn-light" onClick={() => confirm("¿Descartar el borrador?") && setP(nuevo())}>Descartar</button>
      </div>
    </form>
  );
}

function Firma(props: { etiqueta: string; nombre: string; valor?: string; onNombre: (v: string) => void; onFirma: (v?: string) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const dibujando = useRef(false);

  // Repinta la firma guardada (borrador) al montar.
  useEffect(() => {
    const c = ref.current!;
    if (!props.valor) return;
    const img = new Image();
    img.onload = () => c.getContext("2d")!.drawImage(img, 0, 0);
    img.src = props.valor;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pos = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    return [((e.clientX - r.left) * ref.current!.width) / r.width, ((e.clientY - r.top) * ref.current!.height) / r.height];
  };

  return (
    <div>
      <label>{props.etiqueta}: aclaración<input value={props.nombre} onChange={(e) => props.onNombre(e.target.value)} /></label>
      <canvas ref={ref} width={500} height={160} className="mt-1 w-full touch-none rounded border bg-white"
        onPointerDown={(e) => {
          dibujando.current = true;
          const ctx = ref.current!.getContext("2d")!;
          ctx.lineWidth = 2;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(...(pos(e) as [number, number]));
          ref.current!.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!dibujando.current) return;
          const ctx = ref.current!.getContext("2d")!;
          ctx.lineTo(...(pos(e) as [number, number]));
          ctx.stroke();
        }}
        onPointerUp={() => {
          dibujando.current = false;
          props.onFirma(ref.current!.toDataURL("image/png"));
        }} />
      <button type="button" className="btn-light mt-1" onClick={() => {
        const c = ref.current!;
        c.getContext("2d")!.clearRect(0, 0, c.width, c.height);
        props.onFirma(undefined);
      }}>Borrar firma</button>
    </div>
  );
}
