// Network-first: con conexion siempre coge la version mas nueva al momento
// (y va guardando copia); sin conexion cae a esa copia guardada, para que
// Cutfy siga funcionando en el gym sin señal. Los datos reales viven en
// IndexedDB, no aqui.

const CACHE_NAME = "cutfy-cache-v3.5.1";
const ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./css/styles.css",
  "./js/db.js",
  "./js/util.js",
  "./js/seed.js",
  "./js/days.js",
  "./js/programs.js",
  "./js/progress.js",
  "./js/theme.js",
  "./js/timer.js",
  "./js/exercise-library.js",
  "./js/why.js",
  "./js/faq.js",
  "./js/session.js",
  "./js/cardio.js",
  "./js/exercise-options.js",
  "./js/workout.js",
  "./js/history.js",
  "./js/settings.js",
  "./js/routine.js",
  "./js/weight.js",
  "./js/charts.js",
  "./js/nutrition.js",
  "./js/league.js",
  "./js/privacy.js",
  "./js/tutorial.js",
  "./js/back-nav.js",
  "./js/app.js",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
  );
  self.clients.claim();
});

// Tocar la notificacion de "descanso terminado" vuelve a la app en vez de
// simplemente cerrarla.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ("focus" in client) return client.focus();
      }
      if (clients.openWindow) return clients.openWindow("./");
    })
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  // La API de las ligas siempre en directo, nunca desde la copia guardada.
  if (new URL(event.request.url).pathname.startsWith("/api/")) return;

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        const copy = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});
