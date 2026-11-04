// Punto de entrada: siembra datos, dibuja la cabecera (con ⚙️ para Ajustes),
// la barra de 5 pestanas de abajo y las pestanas de cada seccion, y registra
// el service worker.

/** Secciones y sus pestanas (vistas). Las que tienen `tab` salen en la barra
 * de abajo; "Mas" se abre con ⚙️. La primera vista es la que se abre por
 * defecto; luego se recuerda la ultima usada de cada seccion. */
const SECTIONS = [
  { id: "home", label: "Inicio", short: "Inicio", icon: "🏠", tab: true, views: [{ id: "home", label: "Inicio" }] },
  {
    id: "train",
    label: "Entrenar",
    short: "Entrenar",
    icon: "🏋️",
    tab: true,
    views: [
      { id: "workout", label: "Hoy" },
      { id: "routine", label: "Rutina" },
    ],
  },
  {
    id: "progress",
    label: "Progreso",
    short: "Progreso",
    icon: "📈",
    tab: true,
    views: [
      { id: "charts", label: "Gráficas" },
      { id: "history", label: "Historial" },
      { id: "weight", label: "Peso" },
    ],
  },
  { id: "nutrition", label: "Nutrición", short: "Comida", icon: "🍽️", tab: true, views: [{ id: "nutrition", label: "Nutrición" }] },
  { id: "league", label: "Liga", short: "Liga", icon: "🏆", tab: true, views: [{ id: "league", label: "Liga" }] },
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
const APP_VERSION = "v4.4.0";

const appState = { view: "home", lastView: {} };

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

  document.getElementById("settings-btn").addEventListener("click", () => switchToView(appState.lastView.more || "settings"));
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
      await switchToView(goTo || "home");
      maybeOfferTutorial(afterIntro);
    });
  } else maybeOfferTutorial(afterIntro);

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("service-worker.js").catch(() => {});
  }
}

/** Cambia a otra seccion (barra de abajo, ⚙️...) - siempre lleva a la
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

/** Cabecera (seccion actual), barra de abajo y pestanas de la seccion. */
function renderNav() {
  const section = sectionOf(appState.view);
  document.getElementById("topbar-section").textContent = section && section.id !== "home" ? section.label : "";
  const gear = document.getElementById("settings-btn");
  if (section?.id === "more") gear.setAttribute("aria-current", "page");
  else gear.removeAttribute("aria-current");
  const bar = document.getElementById("tabbar");
  bar.innerHTML = SECTIONS.filter((s) => s.tab)
    .map(
      (s) => `<button class="tabbar-btn" data-section="${s.id}" ${s.id === section?.id ? 'aria-current="page"' : ""}>
        <span class="tabbar-icon" aria-hidden="true">${s.icon}</span><span class="tabbar-label">${s.short}</span></button>`
    )
    .join("");
  bar.querySelectorAll("[data-section]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const s = SECTIONS.find((x) => x.id === btn.dataset.section);
      // Tocar la pestana en la que ya estas vuelve a su pantalla principal.
      const target = s.id === section?.id ? s.views[0].id : appState.lastView[s.id] || s.views[0].id;
      switchToView(target);
    })
  );
  const nav = document.getElementById("subtabs");
  if (!section || section.views.length < 2) {
    nav.hidden = true;
    nav.innerHTML = "";
    return;
  }
  const activeTab = HIDDEN_VIEWS[appState.view]?.tab || appState.view;
  nav.hidden = false;
  nav.innerHTML = section.views
    .map((v) => `<button class="subtab ${v.id === activeTab ? "active" : ""}" data-view="${v.id}" ${v.id === activeTab ? 'aria-current="page"' : ""}>${v.label}</button>`)
    .join("");
  nav.querySelectorAll("[data-view]").forEach((btn) => btn.addEventListener("click", () => switchToView(btn.dataset.view)));
}

const VIEW_RENDERERS = {
  home: renderHomeView,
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
