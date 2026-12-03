// Contrato entre el formulario (cliente) y /api/planillas (servidor).
export type PlanillaPayload = {
  client_uuid: string;
  tipo_formulario: "VERIFICACION" | "SERVICIO";
  gg_proveido: "PROPIO" | "TERCEROS";
  tipo_servicio?: string;
  formulario?: string;
  ot?: string;
  tecnico_id?: number;
  cliente_id: number;
  equipo_id?: number;
  equipo_terceros?: { marca?: string; tipo?: string; serie?: string };
  fecha: string;
  hora_ini?: string;
  hora_fin?: string;
  horometro?: number;
  nivel_diesel?: string;
  carga_combustible_l?: number;
  bateria_anio?: number;
  emergencia?: boolean;
  mediciones?: Record<string, Record<string, string>>;
  tiempos?: Record<string, string>;
  observacion?: string;
  firmante_tecnico?: string;
  firmante_cliente?: string;
  respuestas: Record<string, string>; // checklist_item.id -> valor
  materiales: { cantidad?: string; unidad?: string; descripcion?: string }[];
  fotos: string[]; // data URLs (jpeg comprimido)
  firmas: { tecnico?: string; cliente?: string }; // data URLs (png)
};

/** Devuelve el primer error o null. Corre en ambos lados. */
export function validar(p: Partial<PlanillaPayload>): string | null {
  if (!p.client_uuid || !/^[0-9a-f-]{36}$/i.test(p.client_uuid)) return "Identificador inválido";
  if (p.tipo_formulario !== "VERIFICACION" && p.tipo_formulario !== "SERVICIO") return "Elegí el tipo de formulario";
  if (p.gg_proveido !== "PROPIO" && p.gg_proveido !== "TERCEROS") return "Elegí quién provee el GG";
  if (!p.cliente_id) return "Elegí el cliente";
  if (p.gg_proveido === "PROPIO" && !p.equipo_id) return "Elegí el equipo";
  if (!p.fecha || !/^\d{4}-\d{2}-\d{2}$/.test(p.fecha)) return "Falta la fecha";
  return null;
}
