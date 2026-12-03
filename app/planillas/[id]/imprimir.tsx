"use client";

export function Imprimir() {
  return <button className="btn no-print" onClick={() => window.print()}>Imprimir / PDF</button>;
}
