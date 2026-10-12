// Pantalla Rutina: el programa de entreno (objetivo, enfoque, nivel y donde
// se entrena; ver js/programs.js), cuantos dias se entrena por semana (y
// como se reparten), y el editor de dias y ejercicios del programa activo.

const routineState = { selectedDayId: null };

function trainingChipsHtml(field, options, current) {
  return `
    <div class="choice-row">
      ${Object.entries(options)
        .map(
          ([id, o]) =>
            `<button class="choice-chip ${id === current ? "active" : ""}" data-tr-field="${field}" data-value="${id}">${
              o.emoji ? `${o.emoji} ` : ""
            }${o.label}</button>`
        )
        .join("")}
    </div>
    <p class="hint">${options[current].desc}</p>
  `;
}

async function renderRoutineView(container) {
  const settings = await DB.get("settings", "main");
  const training = settings.training;
  const { daysPerWeek } = training;
  const weekStart = weekStartISO(todayISO());
  const comeback = comebackActive(training);

  const dayIds = getDayIds();
  const dayId = routineState.selectedDayId && dayIds.includes(routineState.selectedDayId)
    ? routineState.selectedDayId
    : dayIds[0];
  routineState.selectedDayId = dayId;
  const exercises = dayId ? await getDayExercises(dayId) : [];

  const rows = exercises
    .map(
      (ex) => `
      <li class="exercise-row" data-exercise-id="${ex.id}">
        <div class="exercise-row-main">
          <div class="exercise-name">${escapeHtml(ex.name)}</div>
          <div class="exercise-meta">${ex.plannedSets}×${ex.repsLow}-${ex.repsHigh} · descanso ${formatRest(
        ex.defaultRestSeconds
      )}${ex.note ? " · " + escapeHtml(ex.note) : ""}</div>
        </div>
        <div class="exercise-row-actions">
          <button class="row-icon-btn" data-edit-id="${ex.id}" title="Editar">✏️</button>
          <button class="row-icon-btn" data-delete-id="${ex.id}" title="Borrar">🗑️</button>
        </div>
      </li>
    `
    )
    .join("");

  container.innerHTML = `
    <div class="program-summary">
      <div class="today-kicker">Tu programa</div>
      <div class="program-summary-title">${programLabel(training)}</div>
      <p class="hint">Cambia lo que quieras: cada combinación tiene sus propios días, y si vuelves a una anterior la recuperas tal cual la dejaste. Tu historial y el progreso de cada ejercicio se mantienen.</p>
    </div>

    <h2 class="section-title">🎯 Objetivo</h2>
    <div class="choice-list">
      ${Object.entries(TRAINING_GOALS)
        .map(
          ([id, g]) => `
        <button class="choice-item ${id === training.goal ? "active" : ""}" data-tr-field="goal" data-value="${id}">
          <span class="choice-item-label">${g.emoji} ${g.label}</span>
          <span class="choice-item-hint">${g.desc}</span>
        </button>
      `
        )
        .join("")}
    </div>

    <h2 class="section-title">🔍 Enfoque</h2>
    ${trainingChipsHtml("focus", TRAINING_FOCUSES, training.focus)}

    <h2 class="section-title">📈 Nivel</h2>
    ${trainingChipsHtml("level", TRAINING_LEVELS, training.level)}
    <label class="check-row comeback-row">
      <input type="checkbox" id="comeback-toggle" ${comeback ? "checked" : ""} />
      <span>🔁 Vuelvo tras un parón${
        comeback ? ` <span class="hint">(hasta el ${formatDateLabel(training.comebackUntil)})</span>` : ""
      }<br /><span class="hint">Durante ${COMEBACK_DAYS / 7} semanas, una serie menos por ejercicio para volver sin lesionarte.</span></span>
    </label>

    <h2 class="section-title">📍 Dónde entrenas</h2>
    ${trainingChipsHtml("place", TRAINING_PLACES, training.place)}

    <h2 class="section-title">📅 Días esta semana</h2>
    <div class="choice-row">
      ${[1, 2, 3, 4, 5, 6]
        .map((n) => `<button class="choice-chip ${n === daysPerWeek ? "active" : ""}" data-days="${n}">${n}</button>`)
        .join("")}
    </div>
    <ul class="split-list">
      ${[1, 2, 3, 4, 5, 6]
        .map(
          (n) =>
            `<li class="${n === daysPerWeek ? "active" : ""}"><strong>${n} ${n === 1 ? "día" : "días"}:</strong> ${splitDescription(n)}</li>`
        )
        .join("")}
    </ul>
    <p class="hint">Cada semana te pregunta cuántos días vas a poder ir. Más de 6 no se recomienda: el descanso también hace músculo.</p>

    <h2 class="section-title">Días y ejercicios</h2>
    <div class="day-tabs-row">
      <div class="day-tabs day-tabs-scroll">
        ${dayIds
          .map(
            (id) => `<button class="day-tab ${id === dayId ? "active" : ""}" data-day-id="${id}">${escapeHtml(dayLabel(id))}</button>`
          )
          .join("")}
      </div>
      <button class="row-icon-btn" id="manage-days-btn" title="Gestionar días">📅</button>
    </div>
    <ul class="exercise-list">${rows || `<p class="hint">Sin ejercicios en ${escapeHtml(dayLabel(dayId))} todavía.</p>`}</ul>
    ${dayId ? `<button class="primary-btn" id="add-exercise-btn">+ Añadir ejercicio a ${escapeHtml(dayLabel(dayId))}</button>` : ""}
  `;

  const rerender = () => renderRoutineView(container);

  container.querySelectorAll("[data-tr-field]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const field = btn.dataset.trField;
      const value = btn.dataset.value;
      if (training[field] === value) return;
      const next = { ...training, [field]: value };
      await ensureProgramDays(next);
      const fresh = await DB.get("settings", "main");
      fresh.training = { ...fresh.training, [field]: value };
      fresh.suggestedDayOverride = null;
      await DB.put("settings", fresh);
      await loadDays();
      routineState.selectedDayId = null;
      rerender();
    });
  });

  document.getElementById("comeback-toggle").addEventListener("change", async (e) => {
    const fresh = await DB.get("settings", "main");
    fresh.training.comebackUntil = e.target.checked
      ? new Date(Date.now() + COMEBACK_DAYS * 86400000).toISOString().slice(0, 10)
      : null;
    await DB.put("settings", fresh);
    rerender();
  });

  container.querySelectorAll("[data-days]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const fresh = await DB.get("settings", "main");
      fresh.training.daysPerWeek = Number(btn.dataset.days);
      fresh.training.weekAsked = weekStart;
      await DB.put("settings", fresh);
      rerender();
    });
  });

  document.getElementById("manage-days-btn").addEventListener("click", () => openManageDaysSheet(rerender));

  container.querySelectorAll(".day-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      routineState.selectedDayId = btn.dataset.dayId;
      rerender();
    });
  });

  container.querySelectorAll("[data-edit-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const ex = exercises.find((e) => e.id === Number(btn.dataset.editId));
      openExerciseEditSheet(ex, dayId, rerender);
    });
  });

  container.querySelectorAll("[data-delete-id]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const ex = exercises.find((e) => e.id === Number(btn.dataset.deleteId));
      if (!confirm(`¿Borrar "${ex.name}"? Las series ya registradas se quedan en el historial.`)) return;
      await DB.delete("exercises", ex.id);
      await markRoutineCustomized();
      rerender();
    });
  });

  const addBtn = document.getElementById("add-exercise-btn");
  if (addBtn) addBtn.addEventListener("click", () => openExerciseEditSheet(null, dayId, rerender));
}

window.renderRoutineView = renderRoutineView;
