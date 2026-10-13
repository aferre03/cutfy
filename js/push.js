// Avisos push de la liga (toques, quien entra, ejercicios compartidos...):
// llegan aunque la app este cerrada. En iPhone solo funcionan con Cutfy
// anadida a la pantalla de inicio. Se activan desde Liga (hace falta tocar un
// boton: el movil pide permiso). Solo se guarda en el servidor la direccion de
// avisos de este movil; el texto lo pide el propio movil al llegar el aviso.

function pushSupported() {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
}

function isIOS() {
  return /iPhone|iPad|iPod/.test(navigator.userAgent);
}

/** "on" | "off" | "denied" | "needs-install" | "unsupported" */
async function pushState() {
  if (isIOS() && !isStandalone()) return "needs-install";
  if (!pushSupported()) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  if (Notification.permission !== "granted") return "off";
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = reg && (await reg.pushManager.getSubscription());
  return sub ? "on" : "off";
}

function b64urlToBytes(s) {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (s.length % 4)) % 4);
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

async function enablePush() {
  await ensureLeagueProfile();
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("Sin permiso no se pueden mandar avisos. Puedes darlo en los ajustes del móvil.");
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    const { publicKey } = await api("push/key");
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64urlToBytes(publicKey) });
  }
  await api("push/subscribe", { method: "POST", body: { endpoint: sub.endpoint } });
}

async function disablePush() {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = reg && (await reg.pushManager.getSubscription());
  if (!sub) return;
  try {
    await api("push/unsubscribe", { method: "POST", body: { endpoint: sub.endpoint } });
  } catch (e) {
    // sin conexion: el servidor la borrara cuando falle
  }
  await sub.unsubscribe();
}

/** Al abrir la app: si los avisos estan activos, se recuerda al servidor
 * (por si la suscripcion ha cambiado). */
async function refreshPushSubscription() {
  try {
    if ((await pushState()) !== "on" || !(await getLeagueProfile())) return;
    const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
    await api("push/subscribe", { method: "POST", body: { endpoint: sub.endpoint } });
  } catch (e) {
    // sin conexion
  }
}

/** Tarjeta de Liga para activar los avisos (o por que no se puede). */
async function pushCardHtml() {
  const state = await pushState();
  if (state === "on") return "";
  const text = {
    off: "Activa los avisos para enterarte al momento de los toques y de quién entra en tus ligas, aunque tengas la app cerrada.",
    denied: "Tienes los avisos de Cutfy bloqueados. Para recibir los toques, actívalos en los ajustes del móvil (Notificaciones → Cutfy).",
    "needs-install": "Para recibir avisos en iPhone, añade Cutfy a la pantalla de inicio (Compartir → Añadir a pantalla de inicio) y ábrela desde ahí.",
    unsupported: "Este navegador no admite avisos. Los toques te saldrán al abrir la app.",
  }[state];
  return `
    <div class="privacy-box push-card">
      🔔 ${text}
      ${state === "off" ? `<button class="primary-btn" id="push-enable">Activar avisos</button>` : ""}
    </div>`;
}

function bindPushCard(container, onChange) {
  container.querySelector("#push-enable")?.addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      await enablePush();
      onChange();
    } catch (err) {
      alert(err.message);
      btn.disabled = false;
    }
  });
}

window.pushState = pushState;
window.enablePush = enablePush;
window.disablePush = disablePush;
window.refreshPushSubscription = refreshPushSubscription;
window.pushCardHtml = pushCardHtml;
window.bindPushCard = bindPushCard;
