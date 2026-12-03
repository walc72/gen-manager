// node lib/planilla.check.ts  (Node 24 ejecuta TypeScript directo)
import assert from "node:assert/strict";
import { validar } from "./planilla.ts";

const ok = { client_uuid: "11111111-2222-4333-8444-555555555555", tipo_formulario: "VERIFICACION", gg_proveido: "PROPIO", cliente_id: 1, equipo_id: 1, fecha: "2026-12-02" } as const;

assert.equal(validar(ok), null);
assert.equal(validar({ ...ok, gg_proveido: "TERCEROS", equipo_id: undefined }), null);
assert.match(validar({ ...ok, equipo_id: undefined })!, /equipo/);
assert.match(validar({ ...ok, cliente_id: undefined })!, /cliente/);
assert.match(validar({ ...ok, fecha: "02/12/2026" })!, /fecha/);
assert.match(validar({ ...ok, client_uuid: "x" })!, /Identificador/);
console.log("planilla.check ok");
