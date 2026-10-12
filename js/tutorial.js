// Tutorial de bienvenida: la primera vez que se abre la app se pregunta si
// se quiere hacer; si si, va paso a paso por cada seccion (cambiando la app
// de fondo a esa seccion para verla mientras se explica), con un mini
// glosario para quien no va al gym. Siempre se puede saltar con la ✕ y
// repetir desde Ajustes. Se marca como visto en settings.tutorialSeen.

const TUTORIAL_STEPS = [
  {
    view: "workout",
    title: "👋 Bienvenido a Cutfy",
    body: `
      <p>Cutfy te dice <strong>qué entrenar cada día</strong>, apunta lo que levantas y te avisa de cuándo subir de peso. También lleva tu peso corporal, tu dieta y una liga con tus amigos.</p>
      <p>Todo se mueve con el botón <strong>☰</strong> de arriba a la derecha. Las ventanas que se abren se cierran con la <strong>✕</strong> de su esquina.</p>
    `,
  },
  {
    view: "routineEdit",
    title: "🛠️ Primero, elige tu rutina",
    body: `
      <p>En <strong>☰ → Editar rutina</strong>, pestaña <strong>🎯 Programa</strong>, eliges:</p>
      <ul>
        <li><strong>Objetivo:</strong> qué buscas (músculo, fuerza, definirte…).</li>
        <li><strong>Enfoque:</strong> si quieres priorizar una zona (glúteo, brazos…).</li>
        <li><strong>Nivel</strong> y <strong>dónde</strong> entrenas (gimnasio o casa).</li>
      </ul>
      <p>Abajo ves cómo quedaría. No cambia nada hasta que le das a <strong>💾 Guardar cambios</strong>. ¿No sabes qué poner? <strong>Atlético + Principiante</strong> es un buen comienzo.</p>
      <p>En la pestaña <strong>🏋️ Ejercicios</strong> puedes cambiar, añadir o quitar ejercicios de cada día.</p>
    `,
  },
  {
    view: "routine",
    title: "📋 Mi rutina",
    body: `
      <p>En <strong>☰ → Mi rutina</strong> ves tu semana: qué toca cada día y sus ejercicios (toca un día para verlos).</p>
      <p>Puedes organizarte <strong>por semanas</strong> (cada lunes eliges cuántos días) o en <strong>ciclo seguido</strong>: eliges tu ritmo (p.ej. <strong>entreno 3, descanso 1</strong>) y qué días rotas, y la app te dice cuándo toca descansar.</p>
      <p>Aquí también eliges <strong>cuántos días vas a entrenar</strong>. Los que llevan <strong>★</strong> son los recomendados para tu nivel, y la app reparte los entrenos según tu programa (por ejemplo, con enfoque glúteo hay más días de pierna).</p>
      <p>Si con tus días un músculo se queda corto, la app le suma alguna serie (verás <strong>"+1 por tus días"</strong>). Toca <strong>❓</strong> en cualquier ejercicio para saber por qué está; dentro de cada día tienes además las <strong>dudas de ese día</strong>.</p>
    `,
  },
  {
    view: "workout",
    title: "🏋️ Entreno de hoy",
    body: `
      <p>Es la pantalla principal. La tarjeta grande te dice <strong>qué toca hoy</strong> y qué zonas trabajas. Cuando empiezas se pone en <strong>naranja</strong> (en curso) y al terminar en <strong>verde</strong>; los colores se cambian en Ajustes.</p>
      <ul>
        <li>Cada lunes te pregunta <strong>cuántos días vas a poder ir</strong> esa semana.</li>
        <li><strong>🔀 Cambiar día</strong> te deja hacer hoy otro día de tu rutina.</li>
        <li><strong>🏃 He hecho cardio</strong>: apunta cinta, bici, elíptica, caminar… con su velocidad, inclinación o kcal. No cuenta como día de entreno: un día de descanso con cardio sigue siendo descanso.</li>
        <li><strong>⏱️ ¿Tienes menos tiempo?</strong> Dile cuánto tienes y te propone una versión más corta. Lo que no hagas se guarda y otro día te pregunta si quieres recuperarlo (opcional).</li>
        <li><strong>🔄</strong> cambia un ejercicio por otro parecido (si la máquina está ocupada, por ejemplo): te los ordena del más parecido al menos.</li>
        <li><strong>Toca un ejercicio</strong> para apuntar tus series.</li>
      </ul>
    `,
  },
  {
    view: "workout",
    openExercise: true,
    title: "✍️ Apuntar una serie",
    body: `
      <p>Pones <strong>las repeticiones</strong> que has hecho y <strong>el peso</strong>, y le das a <strong>Guardar serie</strong>. Empieza solo el temporizador de descanso.</p>
      <ul>
        <li><strong>💡 Consejo:</strong> te dice si toca subir peso, mantener o bajar, según cómo te fue la última vez.</li>
        <li><strong>🎯 Trabajas:</strong> qué músculos mueve ese ejercicio, y <strong>❓ ¿Por qué este ejercicio?</strong> te explica para qué está en tu rutina y por qué va en ese orden.</li>
        <li><strong>⚖️ Peso:</strong> apunta solo los discos; la barra o la máquina la suma la app.</li>
      </ul>
      <p>Al acabar el día, dale a <strong>✅ Hemos terminado</strong>.</p>
    `,
  },
  {
    view: "workout",
    title: "📖 Mini glosario",
    body: `
      <ul class="glossary">
        <li><strong>Repetición (rep):</strong> subir y bajar el peso una vez.</li>
        <li><strong>Serie:</strong> un grupo de repeticiones seguidas. "3×8-12" = 3 series de entre 8 y 12 reps.</li>
        <li><strong>Descanso:</strong> lo que esperas entre series para recuperar.</li>
        <li><strong>Al fallo:</strong> hasta que no puedes hacer ni una rep más con buena técnica.</li>
        <li><strong>Dejar reps en recámara:</strong> parar cuando aún podrías hacer 1-2 más. Ideal al empezar.</li>
        <li><strong>Subir de peso:</strong> cuando haces todas las series al máximo de reps, la próxima vez pon un poco más.</li>
      </ul>
    `,
  },
  {
    view: "history",
    title: "📈 Historial",
    body: `
      <p>Aquí está cada día que has entrenado, con el <strong>% completado</strong> y los ejercicios en el orden en que los hiciste. Puedes corregir una serie o añadir un día que se te olvidó apuntar.</p>
    `,
  },
  {
    view: "weight",
    title: "⚖️ Peso y 🍽️ Nutrición",
    body: `
      <p>En <strong>Peso</strong> apuntas tu peso corporal para ver la tendencia.</p>
      <p>En <strong>Nutrición</strong> eliges si quieres bajar, mantener o subir, y la app calcula <strong>cuántas calorías y proteína</strong> te tocan al día. Se ajusta sola con cada peso nuevo.</p>
    `,
  },
  {
    view: "league",
    title: "🏆 Liga con amigos",
    body: `
      <p>Crea una liga y pásale el enlace a tus amigos. Cada mes compiten <strong>quién levanta más para su peso</strong>, <strong>quién progresa más</strong> y <strong>quién va más al gym</strong>. Hay chat y puedes darle un <strong>🔔 toque</strong> al que no está yendo.</p>
    `,
  },
  {
    view: "settings",
    title: "⚙️ Ajustes y una cosa importante",
    body: `
      <p>Tus datos se guardan <strong>solo en este móvil</strong>. Haz de vez en cuando una <strong>📤 copia de seguridad</strong> en Ajustes, por si lo pierdes o cambias de móvil.</p>
      <p>¿Dudas de entreno, nutrición, peso o de la app? Tienes <strong>☰ → ❓ Preguntas frecuentes</strong>, con buscador.</p>
      <p>Este tutorial lo puedes volver a ver desde Ajustes. ¡A entrenar! 💪</p>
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
