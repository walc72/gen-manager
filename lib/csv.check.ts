// node lib/csv.check.ts
import assert from "node:assert/strict";
import { fecha, numero, parseCSV, texto } from "./csv.ts";

assert.deepEqual(parseCSV('"a";"b"\r\n"1";"x ""y"""\n"2";"línea\nnueva"\r\n'), [["a", "b"], ["1", 'x "y"'], ["2", "línea\nnueva"]]);
assert.deepEqual(parseCSV('"a";""\n\n'), [["a", ""]]);
assert.equal(numero("8,80"), 8.8);
assert.equal(numero(" 99,00"), 99);
assert.equal(numero("2.022"), 2022);
assert.equal(numero("1.234,5"), 1234.5);
assert.equal(numero(""), null);
assert.equal(numero("abc"), null);
assert.equal(fecha("14/02/2018"), "2018-02-14");
assert.equal(fecha("31/13/2018"), null);
assert.equal(fecha(""), null);
assert.equal(fecha("12/03/0000"), null);
assert.equal(texto("  GRUPO  NORTE "), "GRUPO NORTE");
console.log("csv.check ok");
