// Tutorial de bienvenida: la primera vez que se abre la app se pregunta si
// se quiere hacer; si si, 5 pasos cortos con solo lo esencial (cambiando la
// app de fondo a esa seccion). El detalle esta en ⚙️ → Preguntas. Siempre
// se puede saltar con la ✕ y repetir desde Ajustes. Se marca como visto en
// settings.tutorialSeen.

const TUTORIAL_STEPS = [
  {
    view: "home",
    title: "👋 Bienvenido a Cutfy",
    body: `
      <p>Cutfy te dice <strong>qué entrenar cada día</strong>, apunta lo que levantas y te avisa de cuándo subir de peso.</p>
      <p>Abajo tienes las secciones. Con <strong>⚙️</strong> (arriba) van los ajustes y las preguntas.</p>
      <p class="hint">🩺 Orientación general, no consejo médico. Tus datos se quedan en tu móvil.</p>
    `,
  },
  {
    view: "routine",
    title: "📋 Tu rutina",
    body: `
      <p>En <strong>Entrenar → Rutina</strong> ves tu semana. La cambias en <strong>🛠️ Editar rutina</strong> o importas la tuya con <strong>📋 Importar</strong>.</p>
    `,
  },
  {
    view: "workout",
    title: "🏋️ Hoy",
    body: `
      <p><strong>Toca</strong> un ejercicio para apuntar tus series. <strong>Mantenlo pulsado</strong> para más opciones y <strong>deslízalo</strong> para quitarlo solo hoy.</p>
      <p>El resto (cambiar de día, menos tiempo, cardio…) está en <strong>⋯</strong>.</p>
    `,
  },
  {
    view: "workout",
    openExercise: true,
    title: "✍️ Apuntar una serie",
    body: `
      <p>Pon <strong>reps y peso</strong> (solo los discos: la barra la suma la app) y <strong>Guardar serie</strong>. Empieza el descanso solo.</p>
      <p>El <strong>💡</strong> te dice si toca subir. Al acabar, <strong>✅ Hemos terminado</strong>.</p>
    `,
  },
  {
    view: "charts",
    title: "📈 Y además",
    body: `
      <p>En <strong>Progreso</strong> ves tus gráficas y récords; en <strong>Comida</strong>, tus calorías; en <strong>Amigos</strong>, quedas para entrenar juntos y compites en ligas.</p>
      <p>¿Dudas? <strong>⚙️ → Preguntas</strong>. ¡A entrenar! 💪</p>
    `,
  },
];

async function markTutorialSeen() {
  const settings = await DB.get("settings", "main");
  settings.tutorialSeen = true;
  await DB.put("settings", settings);
}

/** Primera vez: pregunta si se quiere hacer el tutorial. onDone se llama al
 * terminar (lo haga o no), para seguir con lo demas del arranque. */
async function maybeOfferTutorial(onDone) {
  const settings = await DB.get("settings", "main");
  if (settings.tutorialSeen) {
    onDone();
    return;
  }
  const overlay = openSheetOverlay(`
    <div class="sheet">
      <div class="sheet-title">👋 ¡Hola! ¿Te enseño cómo funciona Cutfy?</div>
      <p class="hint">Un tutorial rápido (1 minuto) con todo lo que tiene la app y lo básico si no has ido nunca al gym. Puedes saltarlo cuando quieras y repetirlo desde Ajustes.</p>
      <button class="primary-btn" id="tut-yes">Sí, enséñame</button>
      <button class="secondary-btn" id="tut-no">No, gracias</button>
    </div>
  `);
  overlay.querySelector("#tut-yes").addEventListener("click", () => {
    overlay.remove();
    startTutorial(onDone);
  });
  overlay.querySelector("#tut-no").addEventListener("click", async () => {
    overlay.remove();
    await markTutorialSeen();
    onDone();
  });
}

/** En el paso de "apuntar una serie" abre la pantalla de series del primer
 * ejercicio de hoy; en los demas, vuelve a la lista. */
async function showExerciseScreen(open) {
  if (appState.view !== "workout") return;
  if (open) {
    const plan = await computeTodayPlan();
    const first = plan.dayId ? (await getDayExercises(plan.dayId))[0] : null;
    if (!first || workoutState.activeExerciseId === first.id) return;
    workoutState.activeExerciseId = first.id;
  } else {
    if (!workoutState.activeExerciseId) return;
    workoutState.activeExerciseId = null;
  }
  await renderView();
}

/** Tutorial paso a paso, en una tarjeta abajo (la app se ve detras). */
function startTutorial(onDone = () => {}) {
  document.querySelectorAll(".tutorial-card").forEach((el) => el.remove());
  let step = 0;
  const card = document.createElement("div");
  card.className = "tutorial-card";
  document.body.appendChild(card);

  async function finish() {
    card.remove();
    await markTutorialSeen();
    await switchToView("workout");
    onDone();
  }

  async function paint() {
    const s = TUTORIAL_STEPS[step];
    if (appState.view !== s.view) await switchToView(s.view);
    await showExerciseScreen(Boolean(s.openExercise));
    const last = step === TUTORIAL_STEPS.length - 1;
    card.innerHTML = `
      <div class="tutorial-top">
        <span class="tutorial-step">Paso ${step + 1} de ${TUTORIAL_STEPS.length}</span>
        <button class="tutorial-skip" id="tut-skip" title="Saltar tutorial">Saltar ✕</button>
      </div>
      <div class="tutorial-dots">${TUTORIAL_STEPS.map((_, i) => `<span class="${i === step ? "active" : ""}"></span>`).join("")}</div>
      <div class="sheet-title">${s.title}</div>
      <div class="tutorial-body">${s.body}</div>
      <div class="tutorial-nav">
        ${step > 0 ? `<button class="secondary-btn" id="tut-prev">← Atrás</button>` : ""}
        <button class="primary-btn" id="tut-next">${last ? "¡Empezar! 💪" : "Siguiente →"}</button>
      </div>
    `;
    card.querySelector("#tut-skip").addEventListener("click", finish);
    card.querySelector("#tut-next").addEventListener("click", () => {
      if (last) finish();
      else {
        step++;
        paint();
      }
    });
    const prev = card.querySelector("#tut-prev");
    if (prev) {
      prev.addEventListener("click", () => {
        step--;
        paint();
      });
    }
  }

  paint();
}

window.maybeOfferTutorial = maybeOfferTutorial;
window.startTutorial = startTutorial;
