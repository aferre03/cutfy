// Copia primero (v5.5.2): la app abre SIEMPRE al momento con la copia guardada
// en el movil, sin esperar a internet. Asi da igual que no haya cobertura en el
// gym o que Cloudflare este bloqueado durante los partidos (en iPhone, esperar
// a la red podia dejar la app en blanco). Las versiones nuevas llegan con un
// service worker nuevo (CACHE_NAME distinto), que guarda de golpe la copia
// completa de la version nueva: nunca se mezclan archivos de dos versiones.
// Se estrena la siguiente vez que se abre la app. Los datos reales viven en
// IndexedDB, no aqui.

const CACHE_NAME = "cutfy-cache-v5.5.3";
const ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./rescate.html",
  "./js/rescate.js",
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
  "./js/backup.js",
  "./js/mascot.js",
  "./js/summary.js",
  "./js/home.js",
  "./js/routine.js",
  "./js/routine-io.js",
  "./js/weight.js",
  "./js/charts.js",
  "./js/nutrition.js",
  "./js/league.js",
  "./js/groups.js",
  "./js/push.js",
  "./js/privacy.js",
  "./js/onboarding.js",
  "./js/tutorial.js",
  "./js/back-nav.js",
  "./js/app.js",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/yorki-base.webp",
  "./icons/yorki-ear-l.webp",
  "./icons/yorki-ear-r.webp",
  "./icons/yorki-tail.webp",
  "./icons/yorki-normal-base.webp",
  "./icons/yorki-normal-ear-l.webp",
  "./icons/yorki-normal-ear-r.webp",
  "./icons/yorki-normal-tail.webp",
  "./icons/yorki-sleep-base.webp",
  "./icons/yorki-sleep-ear.webp",
  "./icons/yorki-run-base.webp",
  "./icons/yorki-run-legs-back.webp",
  "./icons/yorki-run-legs-front.webp",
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

// --- Avisos de la liga (push) ---
// El servidor manda un aviso vacio; aqui se pide el texto con la clave de la
// liga (guardada en IndexedDB) y se muestra la notificacion.
function leagueToken() {
  return new Promise((resolve) => {
    const req = indexedDB.open("cutfy-db");
    req.onerror = () => resolve(null);
    req.onsuccess = () => {
      const db = req.result;
      try {
        const get = db.transaction("settings").objectStore("settings").get("main");
        get.onsuccess = () => resolve(get.result?.league?.token || null);
        get.onerror = () => resolve(null);
      } catch (e) {
        resolve(null);
      }
    };
  });
}

self.addEventListener("push", (event) => {
  event.waitUntil(
    (async () => {
      let item = null;
      try {
        const token = await leagueToken();
        if (token) {
          const res = await fetch("/api/push/pending", { headers: { authorization: `Bearer ${token}` } });
          if (res.ok) item = await res.json();
        }
      } catch (e) {
        // sin conexion: aviso generico
      }
      const n = item || { title: "Cutfy", body: "Tienes novedades en tu liga 🏆" };
      await self.registration.showNotification(n.title, {
        body: n.body,
        icon: "icons/icon-192.png",
        badge: "icons/icon-192.png",
        tag: n.tag || undefined,
        renotify: !!n.tag,
        data: { url: n.url || "./", league: true },
      });
      // Avisa a la app abierta (si lo esta) para que mire los toques ya.
      const open = await clients.matchAll({ type: "window", includeUncontrolled: true });
      open.forEach((c) => c.postMessage({ type: "league-push" }));
    })()
  );
});

// Tocar una notificacion (descanso terminado o aviso de la liga) vuelve a la
// app en vez de simplemente cerrarla.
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

// Si internet no responde en este tiempo (p. ej. Cloudflare bloqueado durante
// los partidos), se abre con la copia guardada y la descarga sigue por detras.
const NETWORK_TIMEOUT_MS = 3000;

/** Internet primero, pero sin quedarse colgada: si tarda, falla o devuelve
 *  un error, usa la copia guardada (si la hay). */
async function networkOrCache(request, { fetchFn, match, put, timeoutMs = NETWORK_TIMEOUT_MS, keepAlive = () => {} }) {
  const usable = (res) => res && (res.ok || res.type === "opaqueredirect");
  const network = Promise.resolve()
    .then(() => fetchFn(request))
    .then((res) => {
      if (res && res.ok) keepAlive(Promise.resolve().then(() => put(request, res.clone())).catch(() => {}));
      return res;
    });
  keepAlive(network.catch(() => {}));
  let timer;
  const slow = new Promise((resolve) => (timer = setTimeout(() => resolve("slow"), timeoutMs)));
  try {
    const first = await Promise.race([network, slow]);
    if (first !== "slow" && usable(first)) return first;
    const cached = await match(request);
    if (cached) return cached;
    return first === "slow" ? await network : first;
  } catch (e) {
    const cached = await match(request);
    if (cached) return cached;
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

/** Copia primero: si el archivo esta guardado se usa al momento, sin tocar
 *  internet. Solo lo que no esta guardado va a la red (con networkOrCache, que
 *  guarda copia y no se queda colgada). */
/** Cloudflare redirige /index.html a / (y /rescate.html a /rescate): la copia
 *  guardada de esas paginas es una respuesta "redirigida", y el navegador se
 *  niega a abrir una pagina asi (la app no cargaba, v5.5.2). Se entrega una
 *  copia limpia con el mismo contenido. */
function withoutRedirect(res) {
  if (!res || !res.redirected) return res;
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: res.headers });
}

async function cacheOrNetwork(request, deps) {
  const cached = await deps.match(request);
  if (cached) return cached;
  return networkOrCache(request, deps);
}

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  // La API de las ligas siempre en directo, nunca desde la copia guardada.
  if (new URL(event.request.url).pathname.startsWith("/api/")) return;

  const navigate = event.request.mode === "navigate";
  event.respondWith(
    cacheOrNetwork(event.request, {
      fetchFn: (req) => fetch(req),
      match: async (req) => {
        const res = (await caches.match(req, { ignoreSearch: navigate })) || (navigate ? await caches.match("./") : undefined);
        return navigate ? withoutRedirect(res) : res;
      },
      put: (req, res) => caches.open(CACHE_NAME).then((cache) => cache.put(req, res)),
      keepAlive: (p) => event.waitUntil(p),
    })
  );
});
