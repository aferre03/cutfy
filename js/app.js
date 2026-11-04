// Punto de entrada: siembra datos, dibuja la cabecera con el menu
// hamburguesa (5 secciones) y las pestanas de cada seccion, y registra el
// service worker.

/** Secciones del menu y sus pestanas (vistas). La primera es la que se abre
 * por defecto; luego se recuerda la ultima usada de cada seccion. */
const SECTIONS = [
  {
    id: "train",
    label: "Entrenar",
    icon: "🏋️",
    views: [
      { id: "workout", label: "Hoy" },
      { id: "routine", label: "Rutina" },
    ],
  },
  {
    id: "progress",
    label: "Progreso",
    icon: "📈",
    views: [
      { id: "charts", label: "Gráficas" },
      { id: "history", label: "Historial" },
      { id: "weight", label: "Peso" },
    ],
  },
  { id: "nutrition", label: "Nutrición", icon: "🍽️", views: [{ id: "nutrition", label: "Nutrición" }] },
  { id: "league", label: "Liga", icon: "🏆", views: [{ id: "league", label: "Liga" }] },
  {
    id: "more",
    label: "Más",
    icon: "⚙️",
    views: [
      { id: "settings", label: "Ajustes" },
      { id: "faq", label: "Preguntas" },
      { id: "privacy", label: "Privacidad" },
    ],
  },
];

/** Vistas que no son pestaña pero pertenecen a una seccion (y a que pestaña
 * se marcan). */
const HIDDEN_VIEWS = { routineEdit: { section: "train", tab: "routine" } };

function sectionOf(viewId) {
  if (HIDDEN_VIEWS[viewId]) return SECTIONS.find((s) => s.id === HIDDEN_VIEWS[viewId].section);
  return SECTIONS.find((s) => s.views.some((v) => v.id === viewId));
}

// Version de la app (sale en Ajustes): vGRANDE.MEDIANO.PEQUENO. Cambio
// grande = rediseno; mediano = algo nuevo; pequeno = arreglos. Tiene que
// coincidir con CACHE_NAME en service-worker.js (se cambian los dos en cada
// publicacion, para que los moviles descarguen la version nueva).
const APP_VERSION = "v3.13.0";

const appState = { view: "workout", lastView: {} };

async function init() {
  await ensureSeeded();
  const startSettings = await DB.get("settings", "main");
  setCustomExerciseTypes(startSettings.customExercises);
  setWeightUnit(startSettings.weightUnit);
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
    checkNudges();
    startNudgeWatch();
  };
  autoCloudBackup(); // si toca (cada 14 dias), en segundo plano
  if (openedFromInvite) afterIntro();
  else if (await needsOnboarding()) {
    // Primera vez: lo primero es crear la rutina; despues, el tutorial.
    runOnboarding(async (goTo) => {
      if (goTo === "routineEdit") routineEditState.tab = "exercises";
      await switchToView(goTo || "workout");
      maybeOfferTutorial(afterIntro);
    });
  } else maybeOfferTutorial(afterIntro);

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("service-worker.js").catch(() => {});
  }
}

/** Cambia a otra seccion desde el menu hamburguesa - siempre lleva a la
 * pantalla principal de esa seccion, aunque se estuviera dentro de un
 * sub-detalle (una serie, un dia del historial...). */
async function switchToView(viewId) {
  // Saliendo de Editar rutina con cambios sin guardar: se pregunta.
  if (appState.view === "routineEdit" && viewId !== "routineEdit") {
    if (
      isRoutineEditDirty() &&
      !confirm("No has guardado los cambios de tu rutina.\n\nAceptar = salir sin guardar · Cancelar = seguir editando")
    ) {
      return;
    }
    resetRoutineEdit();
  }
  minimizeRestTimer();
  appState.view = viewId;
  const section = sectionOf(viewId);
  if (section && !HIDDEN_VIEWS[viewId]) appState.lastView[section.id] = viewId;
  workoutState.activeExerciseId = null;
  historyState.openDate = null;
  leagueState.openId = null;
  renderNav();
  document.getElementById("view-container").scrollTop = 0;
  await renderView();
}

/** Cabecera (seccion actual) y pestanas de la seccion. */
function renderNav() {
  const section = sectionOf(appState.view);
  document.getElementById("topbar-section").textContent = section ? `${section.icon} ${section.label}` : "";
  const nav = document.getElementById("subtabs");
  if (!section || section.views.length < 2) {
    nav.hidden = true;
    nav.innerHTML = "";
    return;
  }
  const activeTab = HIDDEN_VIEWS[appState.view]?.tab || appState.view;
  nav.hidden = false;
  nav.innerHTML = section.views
    .map((v) => `<button class="subtab ${v.id === activeTab ? "active" : ""}" data-view="${v.id}">${v.label}</button>`)
    .join("");
  nav.querySelectorAll("[data-view]").forEach((btn) => btn.addEventListener("click", () => switchToView(btn.dataset.view)));
}

/** Menu hamburguesa: las 5 secciones. Cada una abre la ultima pestana que se
 * uso de ella. */
function openBurgerMenu() {
  const current = sectionOf(appState.view)?.id;
  const overlay = openSheetOverlay(`
    <div class="sheet">
      <div class="sheet-title">Menú</div>
      <div class="sheet-options">
        ${SECTIONS.map(
          (s) => `
          <button class="secondary-btn burger-item ${s.id === current ? "active" : ""}" data-section="${s.id}">
            ${s.icon} ${s.label}<span class="hint burger-sub">${s.views.length > 1 ? s.views.map((v) => v.label).join(" · ") : ""}</span>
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
      const section = SECTIONS.find((s) => s.id === btn.dataset.section);
      await switchToView(appState.lastView[section.id] || section.views[0].id);
    });
  });
}

const VIEW_RENDERERS = {
  workout: renderWorkoutView,
  history: renderHistoryView,
  nutrition: renderNutritionView,
  weight: renderWeightView,
  charts: renderChartsView,
  league: renderLeagueView,
  routine: renderMyRoutineView,
  routineEdit: renderRoutineEditView,
  faq: renderFaqView,
  privacy: renderPrivacyView,
  settings: renderSettingsView,
};

async function renderView() {
  const container = document.getElementById("view-container");
  const render = VIEW_RENDERERS[appState.view];
  if (render) await render(container);
}

document.addEventListener("DOMContentLoaded", init);
