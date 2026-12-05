// Pantalla de historial: tarjetas por dia (rutina + fecha + % completado)
// que al pulsarlas abren el detalle de que se hizo en cada ejercicio. Los
// dias cerrados con "Hemos terminado" llevan una insignia. Tambien permite
// borrar un dia entero o anadir uno retroactivo (p.ej. si se entreno sin
// el movil a mano).

const historyState = { openDate: null };

function percentClass(percent) {
  if (percent >= 100) return "pct-up";
  if (percent >= 50) return "pct-equal";
  return "pct-down";
}

/** Resumen de un dia: ejercicios planificados en ese dia (segun la rutina
 * actual), series hechas por ejercicio y % completado = series hechas
 * (topadas al objetivo) entre series planificadas. */
function summarizeDay(date, daySets, exercises, sessionByDate) {
  const session = sessionByDate.get(date);
  const byExercise = new Map();
  for (const s of daySets) {
    if (!byExercise.has(s.exerciseId)) byExercise.set(s.exerciseId, []);
    byExercise.get(s.exerciseId).push(s);
  }

  const dayId = session?.dayId ?? exercises.find((e) => e.id === daySets[0].exerciseId)?.dayId;
  const planExercises = exercises.filter((e) => e.dayId === dayId).sort((a, b) => a.order - b.order);

  let totalPlanned = 0;
  let totalDoneCapped = 0;
  for (const ex of planExercises) {
    const done = (byExercise.get(ex.id) || []).length;
    totalPlanned += ex.plannedSets;
    totalDoneCapped += Math.min(done, ex.plannedSets);
  }
  const percent = totalPlanned > 0 ? Math.round((totalDoneCapped / totalPlanned) * 100) : 0;

  return { dayId, session, percent, planExercises, byExercise, exercises };
}

async function deleteHistoryDate(date) {
  const [allSets, allSessions] = await Promise.all([DB.getAll("sets"), DB.getAll("sessions")]);
  for (const s of allSets.filter((s) => s.date === date)) await DB.delete("sets", s.id);
  for (const sess of allSessions.filter((s) => s.date === date)) await DB.delete("sessions", sess.id);
}

async function renderHistoryView(container) {
  const [sets, exercises, sessions, cardio] = await Promise.all([
    DB.getAll("sets"),
    DB.getAll("exercises"),
    DB.getAll("sessions"),
    DB.getAll("cardio"),
  ]);

  const sessionByDate = new Map(sessions.map((s) => [s.date, s]));
  const byDate = new Map();
  for (const s of sets) {
    if (!byDate.has(s.date)) byDate.set(s.date, []);
    byDate.get(s.date).push(s);
  }
  const cardioByDate = new Map();
  for (const c of cardio) {
    if (!cardioByDate.has(c.date)) cardioByDate.set(c.date, []);
    cardioByDate.get(c.date).push(c);
  }
  const dates = [...new Set([...byDate.keys(), ...cardioByDate.keys()])].sort((a, b) => b.localeCompare(a));

  if (historyState.openDate && byDate.has(historyState.openDate)) {
    const date = historyState.openDate;
    const summary = summarizeDay(date, byDate.get(date), exercises, sessionByDate);
    renderHistoryDetail(container, date, summary, cardioByDate.get(date) || []);
    return;
  }

  const cardioLines = (date) =>
    (cardioByDate.get(date) || [])
      .map(
        (c) => `
        <div class="history-cardio">
          <span>${escapeHtml(cardioSummary(c))}</span>
          <button class="row-icon-btn" data-delete-cardio="${c.id}" title="Borrar cardio">🗑️</button>
        </div>`
      )
      .join("");

  const cards = dates
    .map((date) => {
      if (!byDate.has(date)) {
        // Dia solo de cardio (descanso activo).
        return `
          <div class="history-day history-day-cardio">
            <div class="history-day-main">
              <div class="history-day-label">🏃 Cardio</div>
              <div class="history-day-date">${formatDateLabel(date)}</div>
              ${cardioLines(date)}
            </div>
          </div>
        `;
      }
      const { dayId, session, percent } = summarizeDay(date, byDate.get(date), exercises, sessionByDate);
      const hasCardio = cardioByDate.has(date);
      const daySec = session?.durationSec ?? loggedSeconds(byDate.get(date));
      return `
        <div class="history-day" data-date="${date}">
          <div class="history-day-main">
            <div class="history-day-label">${dayLabel(dayId)}${
        session ? ' <span class="history-done-badge">✅</span>' : ""
      }${hasCardio ? ' <span class="hint">+ 🏃 cardio</span>' : ""}</div>
            <div class="history-day-date">${formatDateLabel(date)}${daySec ? ` · ⏱️ ${fmtDuration(daySec)}` : ""}</div>
          </div>
          <div class="history-day-actions">
            <div class="history-day-percent ${percentClass(percent)}">${percent}%</div>
            <button class="row-icon-btn" data-delete-date="${date}" title="Borrar día">🗑️</button>
          </div>
        </div>
      `;
    })
    .join("");

  container.innerHTML = `
    <div class="history-view">
      <h2 class="section-title">Historial</h2>
      <div class="today-actions history-top-actions">
        <button class="secondary-btn" id="add-day-btn">+ Añadir día</button>
        <button class="secondary-btn" id="add-cardio-btn">🏃 Añadir cardio</button>
      </div>
      ${
        dates.length === 0
          ? `<p class="hint">Aún no hay entrenos registrados. En cuanto guardes tu primera serie aparecerá aquí.</p>`
          : cards
      }
    </div>
  `;

  document.getElementById("add-day-btn").addEventListener("click", () => {
    openAddDaySheet(container);
  });
  document.getElementById("add-cardio-btn").addEventListener("click", () => openCardioSheet(() => renderHistoryView(container)));
  container.querySelectorAll("[data-delete-cardio]").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      if (!confirm("¿Borrar este cardio?")) return;
      await DB.delete("cardio", Number(btn.dataset.deleteCardio));
      renderHistoryView(container);
    });
  });

  container.querySelectorAll(".history-day[data-date]").forEach((card) => {
    card.addEventListener("click", () => {
      historyState.openDate = card.dataset.date;
      armBackTrap();
      renderHistoryView(container);
    });
  });

  container.querySelectorAll("[data-delete-date]").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const date = btn.dataset.deleteDate;
      if (!confirm(`¿Borrar el entreno del ${formatDateLabel(date)}? No se puede deshacer.`)) return;
      await deleteHistoryDate(date);
      renderHistoryView(container);
    });
  });
}

/** Tiempo de un ejercicio (o de un dia): desde que empezo la primera serie
 * (o se guardo) hasta que se guardo la ultima. 0 si no hay dato util. */
function loggedSeconds(sets) {
  if (!sets.length) return 0;
  const start = Math.min(...sets.map((s) => Date.parse(s.startedAt || s.timestamp)));
  const end = Math.max(...sets.map((s) => Date.parse(s.timestamp)));
  const sec = (end - start) / 1000;
  // Series anadidas a mano en el historial (todas a las 12:00): sin tiempo.
  return sec >= 60 && sec < 6 * 3600 ? sec : 0;
}

function renderHistoryDetail(container, date, summary, cardio = []) {
  const { dayId, session, percent, planExercises, byExercise, exercises } = summary;
  const totalSec = session?.durationSec ?? loggedSeconds([...byExercise.values()].flat());
  const exById = new Map(exercises.map((e) => [e.id, e]));

  function setRowsHtml(exSets) {
    return exSets
      .map(
        (s) => `
        <div class="history-set-row">
          <div class="history-set-text">Serie ${s.setNumber}: ${formatSegments(s.segments)}${s.durationSec ? ` <span class="hint">· ⏱️ ${fmtClock(s.durationSec)}</span>` : ""}</div>
          <div class="history-set-actions">
            <button class="row-icon-btn" data-edit-set="${s.id}" title="Editar">✏️</button>
            <button class="row-icon-btn" data-delete-set="${s.id}" title="Borrar">🗑️</button>
          </div>
        </div>
      `
      )
      .join("");
  }

  // Ejercicios hechos, en el orden real en que se hicieron (segun la primera
  // serie de cada uno), y al final los del plan que no se hicieron.
  const doneGroups = Array.from(byExercise.entries())
    .map(([exId, exSets]) => {
      const sorted = exSets.slice().sort((a, b) => a.setNumber - b.setNumber);
      const first = exSets.reduce((min, s) => (s.timestamp < min ? s.timestamp : min), exSets[0].timestamp);
      return { exId, sets: sorted, first };
    })
    .sort((a, b) => a.first.localeCompare(b.first));

  function addSetBtn(exId, nextNumber) {
    if (!exById.has(exId)) return "";
    return `<button class="link-btn history-add-set-btn" data-add-set-exercise="${exId}" data-add-set-number="${nextNumber}">+ Añadir serie</button>`;
  }

  const doneRows = doneGroups
    .map(({ exId, sets: exSets }, i) => {
      const name = exSets.find((s) => s.name)?.name || exById.get(exId)?.name || "Ejercicio eliminado";
      const mins = loggedSeconds(exSets);
      return `
        <div class="history-exercise">
          <div class="history-exercise-name"><span class="order-badge">${i + 1}º</span>${escapeHtml(name)}${mins ? ` <span class="hint">· ${fmtDuration(mins)}</span>` : ""}</div>
          ${setRowsHtml(exSets)}
          ${addSetBtn(exId, exSets.length + 1)}
        </div>
      `;
    })
    .join("");

  // Los que no se hicieron, juntos y plegados (una linea cada uno).
  const notDone = planExercises.filter((ex) => !byExercise.has(ex.id));
  const notDoneRows = notDone.length
    ? `<details class="fold history-not-done"><summary>No hechos <span class="hint">${notDone.length}</span></summary>${notDone
        .map((ex) => `<div class="history-not-done-row"><span>${escapeHtml(ex.name)}</span>${addSetBtn(ex.id, 1)}</div>`)
        .join("")}</details>`
    : "";

  container.innerHTML = `
    <div class="history-view">
      <button class="back-btn" id="history-back">← Historial</button>
      <h2 class="exercise-title">${dayLabel(dayId)}</h2>
      <div class="exercise-meta">
        ${formatDateLabel(date)} · <span class="${percentClass(percent)}">${percent}% completado</span>${
    session ? " · ✅ cerrado" : ""
  }${totalSec ? ` · ⏱️ ${fmtDuration(totalSec)}` : ""}${session?.partner ? ` · 👥 ${escapeHtml(session.partner)}` : ""}
      </div>
      ${doneGroups.length > 1 ? `<p class="hint">En el orden en que los hiciste.</p>` : ""}
      ${doneRows}
      ${notDoneRows}
      ${
        cardio.length
          ? `<div class="history-exercise"><div class="history-exercise-name">🏃 Cardio</div>${cardio
              .map(
                (c) => `<div class="history-set-row"><div class="history-set-text">${escapeHtml(cardioSummary(c))}</div><div class="history-set-actions"><button class="row-icon-btn" data-delete-cardio="${c.id}" title="Borrar">🗑️</button></div></div>`
              )
              .join("")}</div>`
          : ""
      }
      <button class="secondary-btn" id="history-delete-day">🗑️ Borrar este día</button>
    </div>
  `;

  document.getElementById("history-back").addEventListener("click", () => {
    historyState.openDate = null;
    renderHistoryView(container);
  });

  container.querySelectorAll("[data-delete-cardio]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!confirm("¿Borrar este cardio?")) return;
      await DB.delete("cardio", Number(btn.dataset.deleteCardio));
      renderHistoryView(container);
    });
  });

  document.getElementById("history-delete-day").addEventListener("click", async () => {
    if (!confirm(`¿Borrar el entreno del ${formatDateLabel(date)}? No se puede deshacer.`)) return;
    await deleteHistoryDate(date);
    historyState.openDate = null;
    renderHistoryView(container);
  });

  const allSets = [...byExercise.values()].flat();

  container.querySelectorAll("[data-edit-set]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const set = allSets.find((s) => s.id === Number(btn.dataset.editSet));
      const exercise = exById.get(set.exerciseId) || null;
      openSetEditorSheet({
        mode: "edit",
        set,
        exercise,
        setNumber: set.setNumber,
        onSaved: () => renderHistoryView(container),
      });
    });
  });

  container.querySelectorAll("[data-delete-set]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!confirm("¿Borrar esta serie? No se puede deshacer.")) return;
      await DB.delete("sets", Number(btn.dataset.deleteSet));
      renderHistoryView(container);
    });
  });

  container.querySelectorAll("[data-add-set-exercise]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const exercise = exById.get(Number(btn.dataset.addSetExercise));
      openSetEditorSheet({
        mode: "add",
        exercise,
        date,
        setNumber: Number(btn.dataset.addSetNumber),
        onSaved: () => renderHistoryView(container),
      });
    });
  });
}

/** Hoja para editar una serie ya registrada (arreglar reps/peso mal
 * metidos, borrarla) o anadir una que faltaba (un ejercicio que se te
 * olvido ese dia). Los segmentos se editan igual que al entrenar en
 * directo, con soporte de drop-sets. */
function openSetEditorSheet({ mode, set, exercise, date, setNumber, onSaved }) {
  // En pantalla en la unidad elegida (kg o lb); se guarda en kg.
  const segments = set ? set.segments.map((s) => ({ ...s, weight: displayW(s.weight) })) : [{ reps: exercise?.repsLow ?? 8, weight: 0 }];
  // Por tiempo: segundos y sin peso; solo reps: sin peso.
  const measure = set?.segments.some((s) => s.time) ? "time" : measureOf(exercise);
  const timed = measure === "time";
  const withWeight = measure === "weight" || segments.some((s) => s.weight > 0);

  const overlay = openSheetOverlay(`<div class="sheet" id="set-editor-sheet"></div>`);
  const sheetEl = overlay.querySelector("#set-editor-sheet");

  function paint() {
    sheetEl.innerHTML = `
      <div class="sheet-title">${mode === "edit" ? `Editar serie ${setNumber}` : "Añadir serie"} — ${escapeHtml(
      exercise?.name || "Ejercicio eliminado"
    )}</div>
      ${segments
        .map(
          (seg, i) => `
        <div class="segment-editor">
          ${segments.length > 1 ? `<div class="segment-label">Segmento ${i + 1}</div>` : ""}
          <div class="stepper-row">
            <span class="stepper-title">${timed ? "Segundos" : "Reps"}</span>
            <div class="stepper">
              <button class="stepper-btn" data-action="reps-dec" data-i="${i}">−</button>
              <input type="number" inputmode="numeric" pattern="[0-9]*" class="stepper-input" data-field="reps" data-i="${i}" value="${
            seg.reps
          }" />
              <button class="stepper-btn" data-action="reps-inc" data-i="${i}">+</button>
            </div>
          </div>
          ${!withWeight || timed ? "" : `<div class="stepper-row">
            <span class="stepper-title">Peso (${wUnit()})</span>
            <div class="stepper stepper-wide">
              <button class="stepper-btn" data-action="weight-dec5" data-i="${i}">−5</button>
              <button class="stepper-btn" data-action="weight-dec1" data-i="${i}">−1</button>
              <input type="text" inputmode="decimal" class="stepper-input" data-field="weight" data-i="${i}" value="${
            seg.weight
          }" />
              <button class="stepper-btn" data-action="weight-inc1" data-i="${i}">+1</button>
              <button class="stepper-btn" data-action="weight-inc5" data-i="${i}">+5</button>
            </div>
          </div>`}
        </div>
      `
        )
        .join("")}
      ${timed ? "" : `<button class="secondary-btn" id="set-editor-add-segment">+ Añadir segmento (drop-set)</button>`}
      <button class="primary-btn" id="set-editor-save">Guardar</button>
      ${mode === "edit" ? `<button class="secondary-btn" id="set-editor-delete">Borrar serie</button>` : ""}
      <button class="secondary-btn" id="set-editor-cancel">Cancelar</button>
    `;

    sheetEl.querySelectorAll(".stepper-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const i = Number(btn.dataset.i);
        const action = btn.dataset.action;
        const seg = segments[i];
        if (action === "reps-inc") seg.reps++;
        if (action === "reps-dec") seg.reps = Math.max(0, seg.reps - 1);
        if (action === "weight-inc1") seg.weight += 1;
        if (action === "weight-dec1") seg.weight = Math.max(0, seg.weight - 1);
        if (action === "weight-inc5") seg.weight += 5;
        if (action === "weight-dec5") seg.weight = Math.max(0, seg.weight - 5);
        paint();
      });
    });

    sheetEl.querySelectorAll(".stepper-input").forEach((input) => {
      input.addEventListener("change", () => {
        const i = Number(input.dataset.i);
        const field = input.dataset.field;
        const seg = segments[i];
        seg[field] = Math.max(0, Number(input.value.replace(",", ".")) || 0);
        paint();
      });
    });

    sheetEl.querySelector("#set-editor-add-segment")?.addEventListener("click", () => {
      const last = segments[segments.length - 1];
      segments.push({ reps: last.reps, weight: Math.max(0, Math.round(last.weight * 0.8)) });
      paint();
    });

    sheetEl.querySelector("#set-editor-cancel").addEventListener("click", () => overlay.remove());

    if (mode === "edit") {
      sheetEl.querySelector("#set-editor-delete").addEventListener("click", async () => {
        if (!confirm("¿Borrar esta serie? No se puede deshacer.")) return;
        await DB.delete("sets", set.id);
        overlay.remove();
        onSaved();
      });
    }

    sheetEl.querySelector("#set-editor-save").addEventListener("click", async () => {
      const cleanSegments = segments.map((s) => (timed ? { reps: s.reps, weight: 0, time: true } : { ...s, weight: storeW(s.weight) }));
      if (mode === "edit") {
        set.segments = cleanSegments;
        await DB.put("sets", set);
      } else {
        await DB.add("sets", {
          exerciseId: exercise.id,
          name: exercise.name,
          date,
          setNumber,
          segments: cleanSegments,
          note: "",
          timestamp: `${date}T12:00:00.000Z`,
        });
      }
      overlay.remove();
      onSaved();
    });
  }

  paint();
}

/** Hoja para meter un dia retroactivo (p.ej. entrenaste sin el movil a
 * mano). Primero se elige que rutina se hizo; despues la fecha y cuantas
 * series de cada ejercicio. No pide peso/reps exactos por serie, solo el
 * recuento - queda marcado en el historial y cuenta para el % completado
 * igual que un dia normal. */
async function openAddDaySheet(container) {
  const today = todayISO();
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  let selectedDay = null;
  let dayExercises = [];
  let date = yesterday;
  const counts = {};

  const overlay = openSheetOverlay(`<div class="sheet" id="add-day-sheet"></div>`);
  const sheetEl = overlay.querySelector("#add-day-sheet");

  async function paintPickDay() {
    const days = await Promise.all(
      getDayIds().map(async (id) => ({ id, count: (await getDayExercises(id)).length }))
    );
    sheetEl.innerHTML = `
      <div class="sheet-title">¿Qué rutina hiciste?</div>
      <p class="hint">Para apuntar un entreno que hiciste sin el móvil.</p>
      <div class="sheet-options">
        ${days
          .map(
            (d) => `
          <button class="secondary-btn burger-item" data-day-id="${d.id}">
            ${escapeHtml(dayLabel(d.id))} <span class="hint">· ${d.count} ejercicios</span>
          </button>`
          )
          .join("")}
      </div>
      <button class="secondary-btn" id="add-day-cancel">Cancelar</button>
    `;
    sheetEl.querySelector("#add-day-cancel").addEventListener("click", () => overlay.remove());
    sheetEl.querySelectorAll("[data-day-id]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        selectedDay = btn.dataset.dayId;
        dayExercises = await getDayExercises(selectedDay);
        for (const ex of dayExercises) if (!(ex.id in counts)) counts[ex.id] = ex.plannedSets;
        paintDetails();
      });
    });
  }

  function paintDetails() {
    sheetEl.innerHTML = `
      <button class="back-btn" id="add-day-back">← Elegir otra rutina</button>
      <div class="sheet-title">${escapeHtml(dayLabel(selectedDay))}</div>
      <label class="field-label" for="add-day-date">Fecha</label>
      <input type="date" id="add-day-date" class="note-input" max="${today}" value="${date}" />

      <label class="field-label">Series que hiciste de cada ejercicio</label>
      <div class="sheet-options">
        ${dayExercises
          .map(
            (ex) => `
          <div class="alt-option">
            <div class="alt-name">${escapeHtml(ex.name)}</div>
            <div class="stepper">
              <button class="stepper-btn" data-action="dec" data-ex-id="${ex.id}">−</button>
              <span class="stepper-value" data-count-value="${ex.id}">${counts[ex.id]}</span>
              <button class="stepper-btn" data-action="inc" data-ex-id="${ex.id}">+</button>
            </div>
          </div>
        `
          )
          .join("")}
      </div>

      <button class="primary-btn" id="add-day-save">Guardar día</button>
      <button class="secondary-btn" id="add-day-cancel">Cancelar</button>
    `;

    sheetEl.querySelector("#add-day-date").addEventListener("change", (e) => {
      date = e.target.value;
    });
    sheetEl.querySelector("#add-day-back").addEventListener("click", paintPickDay);
    sheetEl.querySelector("#add-day-cancel").addEventListener("click", () => overlay.remove());

    sheetEl.querySelectorAll(".stepper-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const exId = Number(btn.dataset.exId);
        const delta = btn.dataset.action === "inc" ? 1 : -1;
        counts[exId] = Math.max(0, (counts[exId] || 0) + delta);
        sheetEl.querySelector(`[data-count-value="${exId}"]`).textContent = counts[exId];
      });
    });

    sheetEl.querySelector("#add-day-save").addEventListener("click", async () => {
      if (!date) return;

      const existingSets = await DB.getAll("sets");
      const hasExisting = existingSets.some((s) => s.date === date);
      if (hasExisting && !confirm(`Ya hay series registradas el ${formatDateLabel(date)}. ¿Añadir estas de todas formas?`)) {
        return;
      }

      let totalSets = 0;
      for (const ex of dayExercises) {
        const n = counts[ex.id] || 0;
        for (let i = 1; i <= n; i++) {
          await DB.add("sets", {
            exerciseId: ex.id,
            name: ex.name,
            date,
            setNumber: i,
            segments: [{ reps: ex.repsLow, weight: 0 }],
            note: "",
            timestamp: `${date}T12:00:00.000Z`,
          });
          totalSets++;
        }
      }

      await DB.put("sessions", {
        id: `${selectedDay}_${date}`,
        dayId: selectedDay,
        date,
        finishedAt: new Date().toISOString(),
        setCount: totalSets,
        exerciseCount: dayExercises.filter((ex) => (counts[ex.id] || 0) > 0).length,
      });

      overlay.remove();
      renderHistoryView(container);
    });
  }

  paintPickDay();
}

window.renderHistoryView = renderHistoryView;
