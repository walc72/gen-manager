"use client";

import { salir } from "./login/actions";

// Al salir se borran las pantallas guardadas y el catálogo (pueden ser de otro usuario en un equipo compartido).
// La cola de planillas sin enviar NO se borra: se envía cuando alguien vuelva a ingresar.
export function Salir() {
  return (
    <form
      action={salir}
      onSubmit={() => {
        localStorage.removeItem("gesjet.catalogo");
        if ("caches" in window) caches.keys().then((ks) => ks.forEach((k) => caches.delete(k)));
      }}
    >
      <button className="hover:underline">Salir</button>
    </form>
  );
}
