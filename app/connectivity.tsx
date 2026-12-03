"use client";

import { useOffline } from "next/offline";
import { useEffect, useState } from "react";
import { pendientes, SIN_SESION, sincronizar } from "@/lib/outbox";

export function Connectivity() {
  const offline = useOffline();
  const [cola, setCola] = useState(0);
  const [sinSesion, setSinSesion] = useState(false);

  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js");
    }
    const contar = () => {
      setCola(pendientes().length);
      setSinSesion(!!localStorage.getItem(SIN_SESION));
    };
    const sync = () => sincronizar().finally(contar);
    contar();
    sync();
    window.addEventListener("outbox", contar);
    window.addEventListener("online", sync);
    const t = setInterval(sync, 30_000);
    return () => {
      window.removeEventListener("outbox", contar);
      window.removeEventListener("online", sync);
      clearInterval(t);
    };
  }, []);

  if (!offline && !cola) return null;
  return (
    <div role="status" className="no-print bg-amber-100 px-4 py-2 text-center text-sm text-amber-900">
      {offline && "Sin conexión. "}
      {cola > 0 && `${cola} planilla(s) pendientes de enviar; se envían solas al volver la señal.`}
      {cola > 0 && sinSesion && <> La sesión venció: <a className="underline" href="/login">ingresá de nuevo</a> para enviarlas.</>}
    </div>
  );
}
