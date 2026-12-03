// Network-first con respaldo en caché: la app abre sin señal con lo último que vio.
const CACHE = "gesjet-v2";
// Sin sesión el servidor redirige a /login: esa respuesta no se guarda en lugar de la página pedida.
const guardable = (res) => res.ok && !res.redirected;

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) =>
      Promise.all(["/", "/planillas/nueva", "/api/catalogo"].map((u) =>
        fetch(u).then((res) => guardable(res) && c.put(u, res)).catch(() => {}))),
    ),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  ),
);

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (guardable(res)) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(async () => (await caches.match(req)) || (req.mode === "navigate" ? caches.match("/planillas/nueva") : Response.error())),
  );
});
