// Parser CSV mínimo para los exports de ScriptCase: separador ';', comillas dobles,
// saltos de línea dentro de campos entre comillas y "" como comilla escapada.
export function parseCSV(text: string, sep = ";"): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], field = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else q = false;
      } else field += c;
    } else if (c === '"') q = true;
    else if (c === sep) { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((f) => f.trim()));
}

/** "8,80" → 8.8 · " 99,00" → 99 · "2.022" → 2022 · "" / "abc" → null */
export function numero(v: string | undefined): number | null {
  const s = (v ?? "").trim();
  if (!s) return null;
  const n = Number(s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : /^\d{1,3}(\.\d{3})+$/.test(s) ? s.replace(/\./g, "") : s);
  return Number.isFinite(n) ? n : null;
}

/** "14/02/2018" → "2018-02-14"; cualquier otra cosa → null */
export function fecha(v: string | undefined): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec((v ?? "").trim());
  if (!m) return null;
  const [, d, mo, y] = m;
  const iso = `${y}-${mo}-${d}`;
  // GesJet tiene fechas basura como 12/03/0000: fuera de 1980–2100 se descartan.
  return Number(y) >= 1980 && Number(y) <= 2100 && Number(mo) >= 1 && Number(mo) <= 12 && Number(d) >= 1 && Number(d) <= 31 ? iso : null;
}

/** Texto limpio o null; colapsa espacios. */
export const texto = (v: string | undefined) => (v ?? "").replace(/\s+/g, " ").trim() || null;
