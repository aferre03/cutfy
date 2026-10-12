// Punto de entrada: siembra datos, dibuja la cabecera con el menu
// hamburguesa (la unica navegacion de la app) y registra el service worker.

const TABS = [
  { id: "workout", label: "Entreno de hoy", icon: "🏋️" },
  { id: "history", label: "Historial", icon: "📈" },
  { id: "nutrition", label: "Nutrición", icon: "🍽️" },
  { id: "weight", label: "Peso", icon: "⚖️" },
  { id: "league", label: "Liga", icon: "🏆" },
  { id: "routine", label: "Mi rutina", icon: "📋" },
  { id: "routineEdit", label: "Editar rutina", icon: "🛠️" },
  { id: "faq", label: "Preguntas frecuentes", icon: "❓" },
  { id: "settings", label: "Ajustes", icon: "⚙️" },
];

// Version de la app (sale en Ajustes): vGRANDE.MEDIANO.PEQUENO. Cambio
// grande = rediseno; mediano = algo nuevo; pequeno = arreglos. Tiene que
// coincidir con CACHE_NAME en service-worker.js (se cambian los dos en cada
// publicacion, para que los moviles descarguen la version nueva).
const APP_VERSION = "v2.9.1";

const appState = { view: "workout" };

async function init() {
  await ensureSeeded();
  setCustomExerciseTypes((await DB.get("settings", "main")).customExercises);
  await initTheme();
  await loadDays();
  initBackNavigation();
  // Abierta con un enlace de invitacion a una liga: directa a la seccion Liga.
  const openedFromInvite = consumeJoinLinkFromUrl();
  if (openedFromInvite) appState.view = "league";
  renderNav();
  await renderView();

  document.getElementById("burger-btn").addEventListener("click", openBurgerMenu);
  syncAllLeagues();
  // Primero el tutorial (solo la primera vez); despues los avisos, para que
  // no se pisen las hojas. Si se entra con una invitacion a una liga, el
  // tutorial se ofrece la proxima vez.
  const afterIntro = () => {
    maybeShowRestDayNotice();
    checkNudges();
  };
  if (openedFromInvite) afterIntro();
  else maybeOfferTutorial(afterIntro);

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("service-worker.js").catch(() => {});
  }
}

const STREAK_REST_AFTER = 3;

/** Dias seguidos con alguna serie registrada que terminan ayer (hoy aun no
 * se ha entrenado). Usa el mismo formato de fecha que guardan las series. */
function trainingStreakUntilYesterday(trainedDates) {
  const dayISO = (daysAgo) => new Date(Date.now() - daysAgo * 86400000).toISOString().slice(0, 10);
  if (trainedDates.has(dayISO(0))) return 0;
  let streak = 0;
  while (trainedDates.has(dayISO(streak + 1))) streak++;
  return streak;
}

/** Al abrir la app despues de 3+ dias seguidos entrenando, recomienda
 * descansar. Sale como mucho una vez al dia y no si hoy ya se ha entrenado. */
async function maybeShowRestDayNotice() {
  const settings = await DB.get("settings", "main");
  const today = todayISO();
  if (settings.restNoticeDate === today) return;
  // En ciclo seguido el descanso lo marca tu ritmo (entreno X, descanso Y).
  if (settings.training?.schedule === "cycle") return;

  const sets = await DB.getAll("sets");
  const streak = trainingStreakUntilYesterday(new Set(sets.map((s) => s.date)));
  if (streak < STREAK_REST_AFTER) return;

  settings.restNoticeDate = today;
  await DB.put("settings", settings);

  const overlay = openSheetOverlay(`
    <div class="sheet">
      <div class="sheet-title">😮‍💨 Ya van ${streak} días seguidos</div>
      <p class="hint">Hoy toca descanso o algo de cardio suave (caminar, bici, nadar...). El músculo crece mientras descansas, no mientras entrenas.</p>
      <button class="primary-btn" id="rest-notice-ok">Entendido</button>
    </div>
  `);
  overlay.querySelector("#rest-notice-ok").addEventListener("click", () => overlay.remove());
}

/** Cambia a otra seccion desde el menu hamburguesa - siempre lleva a la
 * pantalla principal de esa seccion, aunque se estuviera dentro de un
 * sub-detalle (una serie, un dia del historial...). */
async function switchToView(viewId) {
  // Saliendo de Editar rutina con cambios sin guardar: se pregunta.
  if (appState.view === "routineEdit" && viewId !== "routineEdit") {
    if (isRoutineEditDirty() && !confirm("No has guardado los cambios de tu rutina. ¿Seguro que quieres salir sin guardar?")) return;
    resetRoutineEdit();
  }
  minimizeRestTimer();
  appState.view = viewId;
  workoutState.activeExerciseId = null;
  historyState.openDate = null;
  leagueState.openId = null;
  renderNav();
  document.getElementById("view-container").scrollTop = 0;
  await renderView();
}

/** Pone en la cabecera el nombre de la seccion actual. */
function renderNav() {
  const tab = TABS.find((t) => t.id === appState.view);
  document.getElementById("topbar-section").textContent = tab ? `${tab.icon} ${tab.label}` : "";
}

/** Menu hamburguesa: la navegacion de toda la app, accesible desde
 * cualquier pantalla (tambien con el descanso en marcha). */
function openBurgerMenu() {
  const overlay = openSheetOverlay(`
    <div class="sheet">
      <div class="sheet-title">Menú</div>
      <div class="sheet-options">
        ${TABS.map(
          (tab) => `
          <button class="secondary-btn burger-item ${tab.id === appState.view ? "active" : ""}" data-view="${tab.id}">
            ${tab.icon} ${tab.label}
          </button>
        `
        ).join("")}
      </div>
      <button class="secondary-btn" id="burger-cancel">Cerrar</button>
    </div>
  `);

  overlay.querySelector("#burger-cancel").addEventListener("click", () => overlay.remove());

  overlay.querySelectorAll(".burger-item").forEach((btn) => {
    btn.addEventListener("click", async () => {
      overlay.remove();
      await switchToView(btn.dataset.view);
    });
  });
}

const VIEW_RENDERERS = {
  workout: renderWorkoutView,
  history: renderHistoryView,
  nutrition: renderNutritionView,
  weight: renderWeightView,
  league: renderLeagueView,
  routine: renderMyRoutineView,
  routineEdit: renderRoutineEditView,
  faq: renderFaqView,
  settings: renderSettingsView,
};

async function renderView() {
  const container = document.getElementById("view-container");
  const render = VIEW_RENDERERS[appState.view];
  if (render) await render(container);
}

document.addEventListener("DOMContentLoaded", init);
