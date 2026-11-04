// Tutorial de bienvenida: la primera vez que se abre la app se pregunta si
// se quiere hacer; si si, va paso a paso por cada seccion (cambiando la app
// de fondo a esa seccion para verla mientras se explica), con un mini
// glosario para quien no va al gym. Siempre se puede saltar con la ✕ y
// repetir desde Ajustes. Se marca como visto en settings.tutorialSeen.

const TUTORIAL_STEPS = [
  {
    view: "home",
    title: "👋 Bienvenido a Cutfy",
    body: `
      <p>Cutfy te dice <strong>qué entrenar cada día</strong>, apunta lo que levantas y te avisa de cuándo subir de peso. También lleva tu peso, tu dieta, tus gráficas de progreso y una liga con amigos.</p>
      <p>Abajo tienes las 5 secciones: <strong>Inicio, Entrenar, Progreso, Comida y Liga</strong>. En <strong>Inicio</strong> ves de un vistazo qué toca hoy, tu semana, tu último récord y tu peso. Con <strong>⚙️</strong> (arriba a la derecha) van los ajustes, las preguntas y la privacidad. Las ventanas se cierran con la <strong>✕</strong>.</p>
      <p class="hint">🩺 Cutfy da orientaciones generales, no consejo médico. Si tienes una lesión o dudas, consulta a un profesional. Tus datos se quedan en tu móvil (más en ⚙️ → Privacidad).</p>
    `,
  },
  {
    view: "routineEdit",
    title: "🛠️ Primero, elige tu rutina",
    body: `
      <p>En <strong>Entrenar → Rutina → 🛠️ Editar rutina</strong> eliges tu objetivo (músculo, fuerza, definirte…), si quieres priorizar una zona, tu nivel y dónde entrenas. Si entrenas <strong>en casa</strong>, marca el material que tienes (o nada) y los ejercicios se adaptan.</p>
      <p>¿Ya tienes tu rutina? En <strong>Rutina → 📋 Importar</strong> la pegas tal cual (o con un código si la escribiste en el ordenador), o elige <strong>✍️ La creo yo</strong> para hacerla desde cero.</p>
      <p>No cambia nada hasta que le das a <strong>💾 Guardar cambios</strong>. ¿No sabes qué poner? <strong>Atlético + Principiante</strong> es un buen comienzo. En la pestaña <strong>Ejercicios</strong> puedes cambiar los ejercicios de cada día.</p>
    `,
  },
  {
    view: "routine",
    title: "📋 Tu rutina",
    body: `
      <p>En <strong>Entrenar → Rutina</strong> ves tu semana: qué toca cada día y sus ejercicios. Te organizas <strong>por semanas</strong> (cada lunes eliges cuántos días) o en <strong>ciclo seguido</strong> (p.ej. entreno 3, descanso 1).</p>
      <p>Toca <strong>❓</strong> en un ejercicio para saber por qué está; dentro de cada día tienes las <strong>dudas de ese día</strong>.</p>
    `,
  },
  {
    view: "workout",
    title: "🏋️ Entrenar → Hoy",
    body: `
      <p>La tarjeta te dice <strong>qué toca hoy</strong>, qué zonas trabajas y cuánto dura. Se pone <strong>naranja</strong> cuando empiezas y <strong>verde</strong> al terminar.</p>
      <p>En el botón <strong>⋯</strong> tienes lo demás: <strong>cambiar de día</strong>, <strong>¿tienes menos tiempo?</strong> (te propone una versión más corta) , <strong>📊 resumen de la semana</strong> (los lunes también te sale en Hoy), <strong>🏃 he hecho cardio</strong> y <strong>😕 voy a faltar un día</strong> (quitar el día que menos falta, juntar dos en uno exprés o rehacer la semana). Pulsa <strong>▶️ Empezar entreno</strong> y el cronómetro sigue aunque cierres la app. Toca un ejercicio para apuntar tus series, <strong>mantenlo pulsado</strong> para editarlo, cambiarlo, eliminarlo o hacer una 🔗 superserie con el que quieras, y <strong>deslízalo a la izquierda</strong> para quitarlo solo hoy. Con <strong>+ Añadir ejercicio</strong> metes uno más, solo hoy o para siempre.</p>
    `,
  },
  {
    view: "workout",
    openExercise: true,
    title: "✍️ Apuntar una serie",
    body: `
      <p>Para cambiar series o reps <strong>solo hoy</strong> (o en la rutina para siempre) toca el <strong>Objetivo ✏️</strong>. </p>
      <p>Pones <strong>repeticiones y peso</strong> (solo los discos: la barra o la máquina la suma la app) y le das a <strong>Guardar serie</strong>. Empieza solo el descanso.</p>
      <p>Arriba ves lo que hiciste la última vez, tu <strong>🏆 PR</strong> (tu mejor serie), el <strong>🔥 calentamiento</strong> en los ejercicios grandes, los <strong>🏋️ discos por lado</strong> en los de barra y el <strong>💡 consejo</strong> (subir, mantener o bajar). En <strong>ℹ️ Info del ejercicio</strong> están los músculos que trabajas y el porqué del ejercicio.</p>
      <p>Al acabar el día, <strong>✅ Hemos terminado</strong>: te sale el resumen del entreno y se guarda tu copia en la nube (si la tienes activada en Ajustes).</p>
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
    view: "charts",
    title: "📈 Progreso",
    body: `
      <p>En <strong>Progreso → Gráficas</strong> ves cómo evolucionas: tu peso (con la media de 7 días), la fuerza de cada ejercicio, <strong>tus récords</strong>, las series por músculo y un <strong>calendario del año</strong> (toca un día para ver qué hiciste, o 🔎 Buscar fecha para ir a cualquier día). Toca una gráfica o un día para ver el valor.</p>
      <p>En <strong>Historial</strong> está cada entreno (puedes corregir series o añadir un día) y en <strong>Peso</strong> apuntas tu peso corporal.</p>
    `,
  },
  {
    view: "nutrition",
    title: "🍽️ Nutrición",
    body: `
      <p>Eliges si quieres bajar, mantener o subir, y la app calcula <strong>cuántas calorías y proteína</strong> te tocan al día. Se ajusta sola con cada peso nuevo que apuntes.</p>
    `,
  },
  {
    view: "league",
    title: "🏆 Liga con amigos",
    body: `
      <p>Crea una liga y pásale el enlace a tus amigos. Cada mes compiten <strong>quién levanta más para su peso</strong>, <strong>quién progresa más</strong> y <strong>quién va más al gym</strong>. Hay chat y puedes darle un <strong>🔔 toque</strong> al que no está yendo. Al unirte eliges cómo participar: <strong>adaptar tu rutina</strong> (toda o una parte) o competir <strong>solo en lo que ya haces</strong>, y puedes compartir tus ejercicios. Activa los <strong>avisos</strong> para enterarte de los toques al momento.</p>
    `,
  },
  {
    view: "settings",
    title: "⚙️ Más",
    body: `
      <p>En <strong>⚙️ Ajustes</strong>: <strong>kilos o libras</strong>, colores, el peso de tus <strong>barras y máquinas</strong> (si tu gimnasio es distinto), copia de seguridad y este tutorial. Tus datos se guardan <strong>solo en este móvil</strong>: haz de vez en cuando una <strong>📤 copia</strong>.</p>
      <p>En <strong>⚙️ → Preguntas</strong> tienes dudas de entreno, nutrición y la app, con buscador. ¡A entrenar! 💪</p>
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
