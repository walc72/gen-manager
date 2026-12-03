// node lib/clave.check.ts
import assert from "node:assert/strict";
process.env.AUTH_SECRET = "prueba";
const { DURACION_S, firmarSesion, hashClave, leerSesion, puede, verificarClave } = await import("./clave.ts");

const h = hashClave("secreta1");
assert.ok(verificarClave("secreta1", h));
assert.ok(!verificarClave("otra", h));
assert.ok(!verificarClave("secreta1", null));
assert.notEqual(hashClave("secreta1"), h); // sal distinta

const t = firmarSesion(7);
assert.equal(leerSesion(t), 7);
assert.equal(leerSesion(t.replace(/^7\./, "8.")), null); // id alterado
assert.equal(leerSesion(t + "x"), null);
assert.equal(leerSesion(undefined), null);
assert.equal(leerSesion(t, Date.now() + (DURACION_S + 1) * 1000), null); // vencido

assert.ok(puede("GERENCIA", "usuarios") && puede("OPERADOR", "maestros"));
assert.ok(!puede("OPERADOR", "usuarios") && !puede("TECNICOS", "maestros") && !puede("EMERGENCIA", "maestros"));
console.log("clave.check ok");
