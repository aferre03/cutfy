// Funciones compartidas por las distintas pantallas.

/** Accesibilidad: los botones que solo tienen un icono (🗑️, 🔄, ⋯...) toman
 * su nombre del title, para que el lector de pantalla diga que hacen. */
function nameIconButtons(root = document) {
  root.querySelectorAll("button:not([aria-label])").forEach((b) => {
    if (/[A-Za-zÁÉÍÓÚáéíóúñÑ0-9]/.test(b.textContent)) return;
    if (b.title) b.setAttribute("aria-label", b.title);
  });
}
if (typeof MutationObserver !== "undefined") {
  let pending = false;
  new MutationObserver(() => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      nameIconButtons();
    });
  }).observe(document.documentElement, { childList: true, subtree: true });
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str ?? "";
  return div.innerHTML;
}

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

const DATE_LABEL_FORMATTER = new Intl.DateTimeFormat("es-ES", {
  day: "numeric",
  month: "short",
});

/** "Hoy", "Ayer" o "9 sept" para una fecha ISO (YYYY-MM-DD). */
function formatDateLabel(dateISO) {
  const today = todayISO();
  if (dateISO === today) return "Hoy";
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  if (dateISO === yesterday) return "Ayer";
  return DATE_LABEL_FORMATTER.format(new Date(`${dateISO}T00:00:00`));
}

/** "10×60 kg + 8×50 kg". measure (ver measureOf): en los de tiempo, segundos
 * ("45 s"); en los de solo reps, "12 reps". */
function formatSegments(segments, measure) {
  return segments
    .map((s) =>
      s.time || measure === "time" ? fmtSecs(s.reps) : measure === "reps" && !s.weight ? `${s.reps} reps` : `${s.reps}×${fmtW(s.weight)}`
    )
    .join(" + ");
}

/** Segundos de un ejercicio por tiempo: "45 s" o "1:30 min". */
function fmtSecs(sec) {
  const n = Math.max(0, Math.round(Number(sec) || 0));
  return n < 60 ? `${n} s` : `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")} min`;
}

async function getTodaySets(exerciseId, today) {
  const sets = await DB.getSetsForExercise(exerciseId);
  return sets.filter((s) => s.date === today).sort((a, b) => a.setNumber - b.setNumber);
}

/** Crea una hoja modal (.sheet-overlay) con el HTML dado: quita cualquier
 * otra hoja que hubiera quedado abierta (p.ej. por un doble tap) y permite
 * cerrarla tocando fuera del panel, para que nunca se quede algo invisible
 * bloqueando la pantalla. Devuelve el overlay para que el que la abre le
 * anada sus propios listeners a los botones de dentro. */
function openSheetOverlay(innerHtml) {
  document.querySelectorAll(".sheet-overlay").forEach((el) => el.remove());
  const overlay = document.createElement("div");
  overlay.className = "sheet-overlay";
  overlay.innerHTML = innerHtml;
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) overlay.remove();
  });
  // ✕ arriba a la derecha (se queda fija al hacer scroll) para cerrar sin
  // tener que bajar hasta el boton de Cerrar/Cancelar.
  // Algunas hojas reescriben su contenido al actualizarse (pasos, listas);
  // el observer vuelve a poner la ✕ si desaparece.
  const sheet = overlay.querySelector(".sheet");
  if (sheet) {
    const addCloseX = () => {
      if (sheet.querySelector(":scope > .sheet-close-x")) return;
      const closeBtn = document.createElement("button");
      closeBtn.className = "sheet-close-x";
      closeBtn.title = "Cerrar";
      closeBtn.textContent = "✕";
      closeBtn.addEventListener("click", () => overlay.remove());
      sheet.prepend(closeBtn);
    };
    addCloseX();
    new MutationObserver(addCloseX).observe(sheet, { childList: true });
  }
  document.body.appendChild(overlay);
  armBackTrap();
  return overlay;
}


// --- Unidad de peso (kg / lb) ---
// Todo se guarda SIEMPRE en kg (series, peso corporal, barras); solo se
// convierte al mostrarlo y al apuntarlo. Asi cambiar de unidad no toca datos.
const LB_PER_KG = 2.20462;
let weightUnit = "kg";
function setWeightUnit(unit) {
  weightUnit = unit === "lb" ? "lb" : "kg";
}
function wUnit() {
  return weightUnit;
}
function kgToUnit(kg) {
  return weightUnit === "lb" ? kg * LB_PER_KG : kg;
}
function unitToKg(value) {
  return weightUnit === "lb" ? value / LB_PER_KG : value;
}
/** kg -> numero en la unidad elegida, redondeado a 0,1. */
function displayW(kg) {
  return Math.round(kgToUnit(kg) * 10) / 10;
}
/** Lo apuntado en la unidad elegida -> kg para guardar. */
function storeW(value) {
  return Math.round(unitToKg(value) * 1000) / 1000;
}
/** "102,5 kg" / "226 lb" (sin unidad si withUnit es false). */
function fmtW(kg, withUnit = true) {
  return `${displayW(kg).toLocaleString("es-ES")}${withUnit ? ` ${weightUnit}` : ""}`;
}

// --- Cronometros del entreno ---
// Se guarda la HORA de inicio (no un contador): asi siguen contando aunque
// cierres la app, bloquees el movil o te pongas a hablar en el gym.

/** "1:16:37" o "4:05". */
function fmtClock(totalSec) {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

/** "1 h 12 min" o "35 min". */
function fmtDuration(totalSec) {
  const min = Math.round(totalSec / 60);
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")} min`;
}

/** Cronometro del entreno de hoy (o null si no ha empezado). */
function workoutClockOf(settings) {
  const c = settings.workoutClock;
  return c && c.date === todayISO() ? c : null;
}

/** Actualiza cada segundo los elementos [data-clock-from] (ms de inicio)
 * mientras esten en pantalla. */
let clockTicker = null;
function startClockTicker() {
  if (clockTicker) return;
  const tick = () => {
    const els = document.querySelectorAll("[data-clock-from]");
    if (!els.length) {
      clearInterval(clockTicker);
      clockTicker = null;
      return;
    }
    els.forEach((el) => (el.textContent = fmtClock((Date.now() - Number(el.dataset.clockFrom)) / 1000)));
  };
  tick();
  clockTicker = setInterval(tick, 1000);
}

// El servidor (ligas, grupos, copia) puede no responder, p. ej. con Cloudflare
// bloqueado durante el futbol: mejor un aviso a los 10 s que cargar para siempre.
const SERVER_TIMEOUT_MS = 10000;
const SERVER_DOWN_TEXT = "El servidor no responde ahora mismo (a veces pasa durante el fútbol). Tus entrenos funcionan igual; prueba más tarde.";

/** fetch con limite de espera. Si se pasa, lanza un error con nombre "TimeoutError". */
async function fetchWithTimeout(url, options = {}, ms = SERVER_TIMEOUT_MS) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...options, signal: ctrl.signal });
  } catch (e) {
    if (ctrl.signal.aborted) {
      const err = new Error(SERVER_DOWN_TEXT);
      err.name = "TimeoutError";
      throw err;
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }
}
