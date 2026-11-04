// Bienvenida (solo la primera vez que se abre la app): lo primero es crear
// tu rutina, a pantalla completa y paso a paso.
//  - 🤖 Que la cree la app: objetivo, enfoque, nivel, donde (y material en
//    casa), dias por semana y como te organizas; y, si quieres, unidad, peso
//    y altura. Al final se ve como queda la semana antes de empezar.
//  - 📋 Ya tengo una: pegarla, abrir un archivo o un codigo (ver routine-io.js).
//  - ✍️ Desde cero: eliges cuantos dias y los rellenas tu.
// Quien ya usaba la app (tiene series o vio el tutorial) no la ve.

async function needsOnboarding() {
  const settings = await DB.get("settings", "main");
  if (settings.onboarded) return false;
  const hasSets = (await DB.getAll("sets")).length > 0;
  if (hasSets || settings.tutorialSeen) {
    settings.onboarded = true;
    await DB.put("settings", settings);
    return false;
  }
  return true;
}

async function markOnboarded() {
  const settings = await DB.get("settings", "main");
  settings.onboarded = true;
  await DB.put("settings", settings);
}

/** Muestra la bienvenida; onDone(goTo) al terminar (goTo: vista a abrir). */
async function runOnboarding(onDone) {
  const settings = await DB.get("settings", "main");
  const t = settings.training;
  const answers = {
    goal: t.goal,
    focus: t.focus,
    level: t.level,
    place: t.place,
    homeEquipment: [...homeEquipmentOf(t)],
    daysPerWeek: t.daysPerWeek || 3,
    schedule: t.schedule === "cycle" ? "cycle" : "week",
    cycleTrain: t.cycleTrain || 3,
    cycleRest: t.cycleRest || 1,
    unit: wUnit(),
    weight: "",
    height: settings.heightCm || "",
    scratchDays: 3,
  };
  const STEPS = ["welcome", "goal", "focus", "level", "place", "days", "about", "preview"];
  let step = "welcome";

  const overlay = document.createElement("div");
  overlay.className = "onboarding";
  document.body.appendChild(overlay);
  const finish = async (goTo) => {
    await markOnboarded();
    overlay.remove();
    onDone(goTo);
  };

  const choiceList = (field, options) => `
    <div class="choice-list">
      ${Object.entries(options)
        .map(
          ([id, o]) => `
        <button class="choice-item ${answers[field] === id ? "active" : ""}" data-pick="${field}" data-value="${id}">
          <span class="choice-item-label">${o.emoji ? `${o.emoji} ` : ""}${o.label}</span>
          <span class="choice-item-hint">${o.desc || ""}</span>
        </button>`
        )
        .join("")}
    </div>`;

  async function paint() {
    const i = STEPS.indexOf(step);
    const progress = i > 0 ? `<div class="onb-progress"><span style="width:${Math.round((i / (STEPS.length - 1)) * 100)}%"></span></div>` : "";
    let body = "";
    let next = `<button class="primary-btn" id="onb-next">Siguiente</button>`;
    const draft = { ...t, ...answers, mode: "auto" };

    if (step === "welcome") {
      body = `
        <div class="onb-hero">💪</div>
        <h1 class="onb-title">¡Bienvenido a Cutfy!</h1>
        <p class="onb-lead">Lo primero: tu rutina. ¿Cómo quieres hacerla?</p>
        <div class="choice-list">
          <button class="choice-item" data-path="auto"><span class="choice-item-label">🤖 Créamela tú</span><span class="choice-item-hint">Te hago unas preguntas (1 minuto) y te preparo la mejor rutina para ti.</span></button>
          <button class="choice-item" data-path="import"><span class="choice-item-label">📋 Ya tengo una</span><span class="choice-item-hint">Pégala o escríbela, ábrela de un archivo o usa un código (p. ej. si la escribiste en el ordenador).</span></button>
          <button class="choice-item" data-path="scratch"><span class="choice-item-label">✍️ La creo yo desde cero</span><span class="choice-item-hint">Eliges cuántos días y vas añadiendo los ejercicios.</span></button>
        </div>
        <button class="link-btn onb-restore" data-path="restore">🔑 Ya usaba Cutfy: recuperar mi copia</button>
        <p class="hint">🩺 Cutfy da orientaciones generales, no consejo médico. Tus datos se quedan en tu móvil.</p>`;
      next = "";
    } else if (step === "scratch") {
      body = `
        <h1 class="onb-title">✍️ ¿Cuántos días tiene tu rutina?</h1>
        <p class="onb-lead">Luego les pones nombre y añades los ejercicios (con sus series, reps y descanso).</p>
        <div class="choice-row">${[1, 2, 3, 4, 5, 6]
          .map((n) => `<button class="choice-chip ${answers.scratchDays === n ? "active" : ""}" data-scratch="${n}">${n}</button>`)
          .join("")}</div>`;
      next = `<button class="primary-btn" id="onb-scratch-go">Crear mis ${answers.scratchDays} días</button>`;
    } else if (step === "goal") {
      body = `<h1 class="onb-title">🎯 ¿Qué quieres conseguir?</h1>${choiceList("goal", TRAINING_GOALS)}`;
    } else if (step === "focus") {
      body = `<h1 class="onb-title">🔍 ¿Quieres priorizar alguna zona?</h1>${choiceList("focus", TRAINING_FOCUSES)}`;
    } else if (step === "level") {
      body = `<h1 class="onb-title">📈 ¿Cuánto llevas entrenando?</h1>${choiceList("level", TRAINING_LEVELS)}`;
    } else if (step === "place") {
      body = `<h1 class="onb-title">📍 ¿Dónde vas a entrenar?</h1>${choiceList("place", TRAINING_PLACES)}
        ${
          answers.place === "home"
            ? `<h3 class="section-subtitle">🧰 ¿Qué tienes en casa?</h3>
               <div class="choice-row">
                 <button class="choice-chip ${answers.homeEquipment.length ? "" : "active"}" data-home-eq="none">🙌 Nada</button>
                 ${Object.entries(HOME_EQUIPMENT)
                   .map(([id, e]) => `<button class="choice-chip ${answers.homeEquipment.includes(id) ? "active" : ""}" data-home-eq="${id}">${e.emoji} ${e.label}</button>`)
                   .join("")}
               </div>`
            : ""
        }`;
    } else if (step === "days") {
      body = `<h1 class="onb-title">📅 ¿Cuántos días a la semana?</h1>
        ${daysPerWeekPickerHtml(draft, answers.daysPerWeek, "data-onb-days")}
        <h3 class="section-subtitle">¿Cómo te organizas?</h3>
        <div class="choice-list">
          <button class="choice-item ${answers.schedule === "week" ? "active" : ""}" data-pick="schedule" data-value="week"><span class="choice-item-label">📅 Por semanas</span><span class="choice-item-hint">Cada lunes eliges cuántos días vas a poder ir.</span></button>
          <button class="choice-item ${answers.schedule === "cycle" ? "active" : ""}" data-pick="schedule" data-value="cycle"><span class="choice-item-label">🔁 Ciclo seguido</span><span class="choice-item-hint">Entreno X días y descanso Y, sin mirar el día de la semana.</span></button>
        </div>
        ${
          answers.schedule === "cycle"
            ? `<p class="hint">Entreno <strong>${answers.cycleTrain}</strong> días y descanso <strong>${answers.cycleRest}</strong>:</p>
               <div class="choice-row">${[
                 [2, 1],
                 [3, 1],
                 [4, 1],
                 [5, 2],
               ]
                 .map(([a, b]) => `<button class="choice-chip ${answers.cycleTrain === a && answers.cycleRest === b ? "active" : ""}" data-cycle="${a},${b}">${a} + ${b}</button>`)
                 .join("")}</div>`
            : ""
        }`;
    } else if (step === "about") {
      body = `<h1 class="onb-title">🙋 Sobre ti <span class="hint">(opcional)</span></h1>
        <p class="onb-lead">Sirve para la fuerza relativa, la dieta y las gráficas. Puedes dejarlo en blanco.</p>
        <label class="field-label">Unidad de peso</label>
        <div class="choice-row">
          <button class="choice-chip ${answers.unit === "kg" ? "active" : ""}" data-unit="kg">Kilos (kg)</button>
          <button class="choice-chip ${answers.unit === "lb" ? "active" : ""}" data-unit="lb">Libras (lb)</button>
        </div>
        <label class="field-label" for="onb-weight">Tu peso (${answers.unit})</label>
        <input type="text" inputmode="decimal" id="onb-weight" class="note-input" value="${escapeHtml(String(answers.weight))}" placeholder="ej. ${answers.unit === "lb" ? 170 : 75}" />
        <label class="field-label" for="onb-height">Tu altura (cm)</label>
        <input type="number" inputmode="numeric" id="onb-height" class="note-input" value="${escapeHtml(String(answers.height))}" placeholder="ej. 175" />`;
      next = `<button class="primary-btn" id="onb-next">Crear mi rutina</button>`;
    } else if (step === "preview") {
      const fresh = await DB.get("settings", "main");
      const ft = fresh.training;
      const ids = routineDayIds(ft, ft.daysPerWeek);
      const days = [];
      for (const id of ids) days.push({ id, exercises: await getDayExercises(id) });
      body = `<h1 class="onb-title">🎉 ¡Tu rutina está lista!</h1>
        <p class="onb-lead">${escapeHtml(programLabel(ft))} · ${ft.daysPerWeek} ${ft.daysPerWeek === 1 ? "día" : "días"}: ${escapeHtml(
        splitDescription(ft, ft.daysPerWeek)
      )}</p>
        ${days
          .map(
            (d) => `<div class="import-day"><div class="field-label">${escapeHtml(dayLabel(d.id))}</div>
              <ul class="tips-list">${d.exercises
                .map((e) => `<li>${escapeHtml(e.name)} <span class="hint">${e.plannedSets}×${e.repsLow}-${e.repsHigh}</span></li>`)
                .join("")}</ul></div>`
          )
          .join("")}
        <p class="hint">Puedes cambiar cualquier ejercicio, series o reps cuando quieras (Rutina → Editar rutina, o tocando el objetivo dentro de un ejercicio).</p>`;
      next = `<button class="primary-btn" id="onb-start">¡Empezar! 💪</button>`;
    }

    overlay.innerHTML = `
      <div class="onb-inner">
        ${progress}
        ${step !== "welcome" ? `<button class="back-btn" id="onb-back">← Atrás</button>` : ""}
        ${body}
        <div class="onb-actions">${next}</div>
      </div>`;
    overlay.scrollTop = 0;
    bind();
  }

  function goBack() {
    if (step === "scratch" || step === "goal") step = "welcome";
    else step = STEPS[STEPS.indexOf(step) - 1];
    paint();
  }

  async function createAutoRoutine() {
    const fresh = await DB.get("settings", "main");
    Object.assign(fresh.training, {
      mode: "auto",
      goal: answers.goal,
      focus: answers.focus,
      level: answers.level,
      place: answers.place,
      homeEquipment: answers.homeEquipment,
      daysPerWeek: answers.daysPerWeek,
      schedule: answers.schedule,
      cycleTrain: answers.cycleTrain,
      cycleRest: answers.cycleRest,
      weekAsked: weekStartISO(todayISO()), // ya ha dicho cuantos dias: no se pregunta este lunes
    });
    fresh.weightUnit = answers.unit;
    setWeightUnit(answers.unit);
    const height = Number(String(answers.height).replace(",", "."));
    if (height >= 100 && height <= 250) fresh.heightCm = height;
    await DB.put("settings", fresh);
    const weight = Number(String(answers.weight).replace(",", "."));
    if (weight > 0) {
      const kg = storeW(weight);
      if (kg >= 25 && kg <= 350) await DB.add("bodyWeights", { date: todayISO(), weightKg: kg });
    }
    await ensureProgramDays(fresh.training);
    await loadDays();
  }

  function bind() {
    overlay.querySelector("#onb-back")?.addEventListener("click", goBack);
    overlay.querySelectorAll("[data-path]").forEach((b) =>
      b.addEventListener("click", () => {
        const path = b.dataset.path;
        if (path === "auto") step = "goal";
        else if (path === "scratch") step = "scratch";
        else if (path === "restore") {
          openRestoreBackupSheet();
          return;
        } else {
          // Importar: la hoja de importar se abre encima de la bienvenida.
          openRoutineIOSheet(() => finish("routine"), { tab: "import" });
          return;
        }
        paint();
      })
    );
    overlay.querySelectorAll("[data-pick]").forEach((b) =>
      b.addEventListener("click", () => {
        answers[b.dataset.pick] = b.dataset.value;
        // Elegir una opcion de una sola respuesta pasa al siguiente paso.
        if (["goal", "focus", "level"].includes(b.dataset.pick)) step = STEPS[STEPS.indexOf(step) + 1];
        paint();
      })
    );
    overlay.querySelectorAll("[data-home-eq]").forEach((b) =>
      b.addEventListener("click", () => {
        const id = b.dataset.homeEq;
        if (id === "none") answers.homeEquipment = [];
        else if (answers.homeEquipment.includes(id)) answers.homeEquipment = answers.homeEquipment.filter((x) => x !== id);
        else answers.homeEquipment = [...answers.homeEquipment, id];
        paint();
      })
    );
    overlay.querySelectorAll("[data-onb-days]").forEach((b) =>
      b.addEventListener("click", () => {
        answers.daysPerWeek = Number(b.dataset.onbDays);
        paint();
      })
    );
    overlay.querySelectorAll("[data-cycle]").forEach((b) =>
      b.addEventListener("click", () => {
        [answers.cycleTrain, answers.cycleRest] = b.dataset.cycle.split(",").map(Number);
        paint();
      })
    );
    overlay.querySelectorAll("[data-unit]").forEach((b) =>
      b.addEventListener("click", () => {
        answers.weight = overlay.querySelector("#onb-weight").value;
        answers.height = overlay.querySelector("#onb-height").value;
        answers.unit = b.dataset.unit;
        paint();
      })
    );
    overlay.querySelectorAll("[data-scratch]").forEach((b) =>
      b.addEventListener("click", () => {
        answers.scratchDays = Number(b.dataset.scratch);
        paint();
      })
    );
    overlay.querySelector("#onb-scratch-go")?.addEventListener("click", async () => {
      await useCustomRoutine();
      for (let n = getActiveDays().length + 1; n <= answers.scratchDays; n++) await addDay(`Día ${n}`);
      finish("routineEdit");
    });
    overlay.querySelector("#onb-next")?.addEventListener("click", async (e) => {
      if (step === "about") {
        answers.weight = overlay.querySelector("#onb-weight").value;
        answers.height = overlay.querySelector("#onb-height").value;
        e.currentTarget.disabled = true;
        await createAutoRoutine();
      }
      step = STEPS[STEPS.indexOf(step) + 1];
      paint();
    });
    overlay.querySelector("#onb-start")?.addEventListener("click", () => finish("workout"));
  }

  paint();
}

window.needsOnboarding = needsOnboarding;
window.runOnboarding = runOnboarding;
