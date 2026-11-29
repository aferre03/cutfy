// Dos pantallas para la rutina:
//  - "Mi rutina": lo que haces - tu programa, cuantos dias esta semana y
//    que toca cada dia con sus ejercicios. Solo para ver (y elegir los dias).
//  - "Editar rutina": cambiar el programa (objetivo, enfoque, nivel, donde;
//    ver js/programs.js) y los ejercicios de cada dia. Los cambios de
//    programa son un borrador hasta darle a Guardar; si se sale sin
//    guardar, se pregunta (ver isRoutineEditDirty en switchToView).

const routineEditState = { tab: "exercises", draft: null, selectedDayId: null, showAllDays: false };

const TRAINING_FIELDS = ["goal", "focus", "level", "place"];

/** Copia editable del programa guardado (+ si esta en modo vuelta). */
function trainingDraftFrom(training) {
  const draft = {};
  for (const f of TRAINING_FIELDS) draft[f] = training[f];
  draft.comeback = comebackActive(training);
  draft.autoVolume = training.autoVolume !== false;
  draft.homeEquipment = [...homeEquipmentOf(training)];
  draft.mode = training.mode === "custom" ? "custom" : "auto";
  return draft;
}

let savedTrainingSnapshot = null;

function isRoutineEditDirty() {
  const { draft } = routineEditState;
  if (!draft || !savedTrainingSnapshot) return false;
  const sameEquipment =
    [...draft.homeEquipment].sort().join() === [...savedTrainingSnapshot.homeEquipment].sort().join();
  return [...TRAINING_FIELDS, "comeback", "autoVolume", "mode"].some((f) => draft[f] !== savedTrainingSnapshot[f]) || !sameEquipment;
}

function resetRoutineEdit() {
  routineEditState.draft = null;
  savedTrainingSnapshot = null;
}

async function saveDaysPerWeek(n) {
  const settings = await DB.get("settings", "main");
  settings.training.daysPerWeek = n;
  settings.training.weekAsked = weekStartISO(todayISO());
  await DB.put("settings", settings);
}

/** Linea de un ejercicio en Mi rutina: series de esta semana (con el ajuste
 * por dias) y boton ❓ para saber por que esta. */
function exerciseLineHtml(ex, i, total, boosts) {
  const extra = boosts.get(ex.id) || 0;
  return `
    <li>
      <span>${escapeHtml(ex.name)} <span class="hint">${ex.plannedSets + extra}×${ex.repsLow}-${ex.repsHigh}${
    extra ? ` (+${extra} por tus días)` : ""
  }</span></span>
      <button class="why-mini" data-why="${escapeHtml(ex.name)}" data-pos="${i + 1}" data-total="${total}" data-boost="${extra}" title="¿Por qué este ejercicio?">❓</button>
    </li>`;
}

// --- Mi rutina -------------------------------------------------------------

/** Ciclo seguido: el ritmo (entreno X dias seguidos, descanso Y) y que dias
 * se rotan (por nombre, no por numero). */
function cycleSettingsHtml(training) {
  const train = training.cycleTrain || 3;
  const rest = training.cycleRest || 1;
  const perWeek = Math.round(((7 * train) / (train + rest)) * 10) / 10;
  // Rotaciones distintas posibles (sin repetir dias: PPL x2 = PPL).
  const rotationKey = (n) => [...new Set(splitFor(training, n))].join(",");
  const rotationName = (n) => [...new Set(splitDescription(training, n).split(" · "))].join(" · ");
  const seen = new Set();
  const rotations = [1, 2, 3, 4, 5, 6].filter((n) => {
    const key = rotationKey(n);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const currentKey = rotationKey(training.daysPerWeek);

  return `
    <h2 class="section-title">⏳ Tu ritmo</h2>
    <div class="rhythm-row"><span>Entreno</span><div class="choice-row">${[1, 2, 3, 4, 5, 6]
      .map((d) => `<button class="choice-chip ${d === train ? "active" : ""}" data-cycle-train="${d}">${d}</button>`)
      .join("")}</div><span>${train === 1 ? "día" : "días seguidos"}</span></div>
    <div class="rhythm-row"><span>Descanso</span><div class="choice-row">${[1, 2, 3]
      .map((d) => `<button class="choice-chip ${d === rest ? "active" : ""}" data-cycle-rest="${d}">${d}</button>`)
      .join("")}</div><span>${rest === 1 ? "día" : "días"}</span></div>
    <p class="hint">Entrenas ${train} ${train === 1 ? "día" : "días seguidos"} y descansas ${rest} (unos ${perWeek.toLocaleString(
      "es-ES"
    )} días de entreno por semana). Cuando toque descansar, Entreno de hoy te lo dirá (y podrás entrenar igualmente).</p>

    <h2 class="section-title">🔁 Qué días rotas</h2>
    <div class="choice-list">
      ${rotations
        .map(
          (n) => `
        <button class="choice-item ${rotationKey(n) === currentKey ? "active" : ""}" data-days="${n}">
          <span class="choice-item-label">${rotationName(n)}</span>
        </button>`
        )
        .join("")}
    </div>
    <p class="hint">Se hacen en ese orden, uno detrás de otro, y al acabar vuelves a empezar.</p>
  `;
}

async function renderMyRoutineView(container) {
  const settings = await DB.get("settings", "main");
  const training = settings.training;
  const n = training.daysPerWeek;
  const key = programKey(training);
  // En ciclo se ensena la rotacion sin repetir (PPL x2 = Push, Pull, Leg).
  const split = training.schedule === "cycle" ? [...new Set(splitFor(training, n))] : splitFor(training, n);
  // Dias sin hueco en el reparto: los creados a mano y, en tu rutina propia,
  // los que con estos dias no tocan (p.ej. Torso si solo sale con 5).
  const customDays = getDays().filter((d) => d.program === key && (!d.slot || (training.mode === "custom" && !split.includes(d.slot))));

  const boosts = await weeklySetBoosts(training);
  const weekDays = await Promise.all(
    split.map(async (slot) => {
      const day = getDays().find((d) => d.program === key && d.slot === slot);
      return { day, exercises: day ? await getDayExercises(day.id) : [] };
    })
  );
  const custom = await Promise.all(customDays.map(async (day) => ({ day, exercises: await getDayExercises(day.id) })));

  function dayCardHtml({ day, exercises }, label) {
    if (!day) return "";
    const zones = zonesForExercises(exercises.map((e) => e.name));
    return `
      <details class="routine-day">
        <summary>
          <span class="routine-day-label">${label}</span>
          <strong>${escapeHtml(day.name)}</strong>
          <span class="hint">· ${exercises.length} ejercicios${zones.length ? ` · ${zones.join(", ")}` : ""}</span>
        </summary>
        <ul class="routine-day-list" data-day="${day.id}">${exercises
          .map((ex, i) => exerciseLineHtml(ex, i, exercises.length, boosts))
          .join("")}</ul>
        ${(() => {
          const items = dayFaqItems(exercises, day.slot, exercises.some((ex) => boosts.get(ex.id)));
          return items.length ? `<div class="day-faq"><div class="day-faq-title">❓ Dudas de este día</div>${faqItemsHtml(items)}</div>` : "";
        })()}
      </details>
    `;
  }

  container.innerHTML = `
    <div class="program-summary">
      <div class="today-kicker">Tu programa</div>
      <div class="program-summary-title">${programLabel(training)}</div>
      ${comebackActive(training) ? `<p class="hint">🔁 Modo vuelta hasta el ${formatDateLabel(training.comebackUntil)}.</p>` : ""}
      <button class="secondary-btn" id="go-edit-routine">🛠️ Editar rutina</button>
      <button class="secondary-btn" id="go-routine-io">📋 Importar, guardar o compartir</button>
    </div>

    <details class="fold" id="week-settings">
    <summary>🗓️ Organizar la semana <span class="hint">${training.schedule === "cycle" ? "Ciclo seguido" : `Por semanas · ${n} ${n === 1 ? "día" : "días"}`}</span></summary>
    <div class="choice-row">
      <button class="choice-chip ${training.schedule === "cycle" ? "" : "active"}" data-schedule="week">📅 Por semanas</button>
      <button class="choice-chip ${training.schedule === "cycle" ? "active" : ""}" data-schedule="cycle">🔁 Ciclo seguido</button>
    </div>
    <p class="hint">${
      training.schedule === "cycle"
        ? "Rotas tus días sin fijarte en el calendario (p.ej. 3 de entreno y 1 de descanso): la app sigue por donde lo dejaste, descanses cuando descanses."
        : training.blockStart
        ? `Tu semana empieza el día que tú eliges y dura 7 días (la actual: desde el ${formatDateLabel(training.blockStart)}). Al acabar te pregunta cuántos días vas, o si sigues con lo que te quedó.`
        : "Cada lunes eliges cuántos días vas a ir esa semana y la app reparte los entrenos."
    }</p>
    ${
      training.schedule === "cycle"
        ? ""
        : `<h3 class="section-subtitle">Mi semana empieza</h3>
           <div class="choice-row">
             <button class="choice-chip ${training.blockStart ? "" : "active"}" data-own-week="0">Los lunes</button>
             <button class="choice-chip ${training.blockStart ? "active" : ""}" data-own-week="1">El día que yo elija</button>
           </div>`
    }

    ${training.schedule === "cycle" ? cycleSettingsHtml(training) : `<h3 class="section-subtitle">📅 Días esta semana</h3>${daysPerWeekPickerHtml(training, n, "data-days")}`}
    ${
      training.mode === "custom" && training.schedule !== "cycle" && getDays().filter((d) => d.program === CUSTOM_PROGRAM && d.slot).length > 1
        ? `<button class="secondary-btn" id="edit-variant">✏️ Qué días hacer con ${n} ${n === 1 ? "día" : "días"}</button>`
        : ""
    }
    </details>

    <h2 class="section-title">${training.schedule === "cycle" ? "🔁 Tu ciclo" : "🗓️ Tu semana"}</h2>
    ${weekDays.map((w, i) => dayCardHtml(w, `Día ${i + 1}`)).join("")}
    ${
      custom.length
        ? `<h3 class="section-subtitle">Tus otros días</h3>
           <p class="hint">No entran en el reparto de esta semana, pero puedes elegirlos en "Cambiar día".</p>
           ${custom.map((w) => dayCardHtml(w, "Extra")).join("")}`
        : ""
    }

    <button class="secondary-btn" id="go-faq">❓ Más preguntas (⚙️ → Preguntas)</button>
  `;

  document.getElementById("go-routine-io").addEventListener("click", () => openRoutineIOSheet(() => renderMyRoutineView(container)));
  document.getElementById("go-edit-routine").addEventListener("click", () => {
    armBackTrap(); // el gesto de atras de Android vuelve aqui
    routineEditState.tab = "exercises";
    switchToView("routineEdit");
  });
  document.getElementById("go-faq").addEventListener("click", () => switchToView("faq"));
  const allDays = [...weekDays, ...custom].filter((w) => w.day);
  container.querySelectorAll("[data-why]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const w = allDays.find((x) => x.day.id === btn.closest("[data-day]").dataset.day);
      openWhySheet(btn.dataset.why, {
        position: Number(btn.dataset.pos),
        total: Number(btn.dataset.total),
        boost: Number(btn.dataset.boost),
        dayExercises: w?.exercises,
        slot: w?.day.slot,
      });
    });
  });
  container.querySelectorAll("[data-cycle-train], [data-cycle-rest]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const settings = await DB.get("settings", "main");
      if (btn.dataset.cycleTrain) settings.training.cycleTrain = Number(btn.dataset.cycleTrain);
      if (btn.dataset.cycleRest) settings.training.cycleRest = Number(btn.dataset.cycleRest);
      await DB.put("settings", settings);
      renderMyRoutineView(container);
    });
  });
  container.querySelectorAll("[data-schedule]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const settings = await DB.get("settings", "main");
      settings.training.schedule = btn.dataset.schedule;
      await DB.put("settings", settings);
      renderMyRoutineView(container);
    });
  });
  container.querySelectorAll("[data-days]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await saveDaysPerWeek(Number(btn.dataset.days));
      renderMyRoutineView(container);
    });
  });
  container.querySelectorAll("[data-own-week]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const on = btn.dataset.ownWeek === "1";
      if (on === Boolean(training.blockStart)) return;
      await setOwnWeekStart(on);
      renderMyRoutineView(container);
    });
  });
  document.getElementById("edit-variant")?.addEventListener("click", () => openVariantSheet(n, () => renderMyRoutineView(container)));
}

/** Rutina propia: que dia hacer en cada hueco cuando vas N dias (p.ej. con
 * 5: Push · Pull · Pierna A · Torso · Pierna B). Se guarda en customSplits. */
async function openVariantSheet(n, onDone) {
  const settings = await DB.get("settings", "main");
  const own = getDays().filter((d) => d.program === CUSTOM_PROGRAM && d.slot);
  const current = splitFor(settings.training, n);
  const hasOwn = Boolean(settings.training.customSplits?.[n]);
  const overlay = openSheetOverlay(`
    <div class="sheet">
      <div class="sheet-title">✏️ Con ${n} ${n === 1 ? "día" : "días"}</div>
      <p class="hint">Elige qué toca cada día cuando vas ${n} ${n === 1 ? "día" : "días"}. Puedes tener un orden distinto para cada número de días.</p>
      ${current
        .map(
          (slot, i) => `
        <label class="field-label" for="variant-${i}">Día ${i + 1}</label>
        <select id="variant-${i}" class="note-input" data-variant="${i}">
          ${own.map((d) => `<option value="${d.slot}" ${d.slot === slot ? "selected" : ""}>${escapeHtml(d.name)}</option>`).join("")}
        </select>`
        )
        .join("")}
      <button class="primary-btn" id="variant-save">Guardar</button>
      ${hasOwn ? `<button class="secondary-btn" id="variant-reset">Volver al orden normal</button>` : ""}
      <button class="secondary-btn" id="variant-cancel">Cancelar</button>
    </div>
  `);
  const save = async (value) => {
    const s = await DB.get("settings", "main");
    s.training.customSplits = { ...(s.training.customSplits || {}) };
    if (value) s.training.customSplits[n] = value;
    else delete s.training.customSplits[n];
    await DB.put("settings", s);
    overlay.remove();
    onDone();
  };
  overlay.querySelector("#variant-save").addEventListener("click", () => save([...overlay.querySelectorAll("[data-variant]")].map((sel) => sel.value)));
  overlay.querySelector("#variant-reset")?.addEventListener("click", () => save(null));
  overlay.querySelector("#variant-cancel").addEventListener("click", () => overlay.remove());
}

// --- Editar rutina ---------------------------------------------------------

async function renderRoutineEditView(container) {
  const settings = await DB.get("settings", "main");
  const training = settings.training;
  if (!routineEditState.draft) {
    routineEditState.draft = trainingDraftFrom(training);
    savedTrainingSnapshot = trainingDraftFrom(training);
  }

  const tabs = [
    ["exercises", "🏋️ Ejercicios"],
    ["program", "🎯 Programa"],
  ];
  container.innerHTML = `
    <button class="back-btn" id="edit-back">← Volver a tu rutina</button>
    <div class="choice-row">
      ${tabs
        .map(([id, label]) => `<button class="choice-chip ${routineEditState.tab === id ? "active" : ""}" data-edit-tab="${id}">${label}</button>`)
        .join("")}
    </div>
    <div id="routine-edit-tab"></div>
  `;
  // Salir de Editar: si hay cambios sin guardar, switchToView pregunta.
  document.getElementById("edit-back").addEventListener("click", () => switchToView("routine"));
  container.querySelectorAll("[data-edit-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.dataset.editTab === routineEditState.tab) return;
      if (
        routineEditState.tab === "program" &&
        isRoutineEditDirty() &&
        !confirm("No has guardado los cambios del programa. ¿Seguro que quieres salir sin guardar?")
      ) {
        return;
      }
      if (routineEditState.tab === "program") resetRoutineEdit();
      routineEditState.tab = btn.dataset.editTab;
      renderRoutineEditView(container);
    });
  });

  const tabEl = document.getElementById("routine-edit-tab");
  if (routineEditState.tab === "exercises") await renderRoutineExercisesTab(tabEl, training);
  else renderRoutineProgramTab(tabEl, training);
}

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

function renderRoutineProgramTab(el, training) {
  const draft = routineEditState.draft;
  const dirty = isRoutineEditDirty();
  const rerenderTab = () => renderRoutineProgramTab(el, training);
  // Quien hace la rutina: la app (con tus respuestas) o tu desde cero.
  const modeChooser = `
    <h2 class="section-title">🧭 ¿Quién crea tu rutina?</h2>
    <div class="choice-row">
      <button class="choice-chip ${draft.mode === "auto" ? "active" : ""}" data-mode-pick="auto">🤖 La app, con mis respuestas</button>
      <button class="choice-chip ${draft.mode === "custom" ? "active" : ""}" data-mode-pick="custom">✍️ La creo yo</button>
    </div>`;
  const bindModeChooser = () =>
    el.querySelectorAll("[data-mode-pick]").forEach((btn) =>
      btn.addEventListener("click", () => {
        draft.mode = btn.dataset.modePick;
        rerenderTab();
      })
    );
  if (draft.mode === "custom") {
    const customDays = getDays().filter((d) => d.program === CUSTOM_PROGRAM).length;
    el.innerHTML = `
      ${modeChooser}
      <p class="hint">Tú decides los días y los ejercicios, con sus series, reps y descanso. ${
        customDays ? `Tu rutina propia tiene ${customDays} ${customDays === 1 ? "día" : "días"}.` : "Empiezas con un día vacío y vas añadiendo."
      } Los días y ejercicios se cambian en la pestaña <strong>Ejercicios</strong> (📅 para los días).</p>
      <button class="secondary-btn" id="custom-import">📋 Importar una rutina escrita</button>
      ${
        dirty
          ? `<button class="primary-btn" id="custom-save">💾 Usar mi rutina propia</button>
             <button class="secondary-btn" id="routine-discard">Descartar</button>`
          : ""
      }
      <p class="hint">Tu historial no se toca, y puedes volver a la rutina de la app cuando quieras.</p>
    `;
    bindModeChooser();
    el.querySelector("#custom-import").addEventListener("click", () =>
      openRoutineIOSheet(async () => {
        resetRoutineEdit();
        routineEditState.tab = "exercises";
        routineEditState.selectedDayId = null;
        await renderView();
      })
    );
    el.querySelector("#routine-discard")?.addEventListener("click", () => {
      routineEditState.draft = { ...savedTrainingSnapshot };
      rerenderTab();
    });
    el.querySelector("#custom-save")?.addEventListener("click", async () => {
      await useCustomRoutine();
      resetRoutineEdit();
      routineEditState.tab = "exercises";
      routineEditState.selectedDayId = null;
      await renderView();
    });
    return;
  }
  const preview = { ...training, ...draft };
  const n = training.daysPerWeek;
  const reason = splitReason(preview, n);

  el.innerHTML = `
    ${modeChooser}
    <h2 class="section-title">🎯 Objetivo</h2>
    <div class="choice-list">
      ${Object.entries(TRAINING_GOALS)
        .map(
          ([id, g]) => `
        <button class="choice-item ${id === draft.goal ? "active" : ""}" data-tr-field="goal" data-value="${id}">
          <span class="choice-item-label">${g.emoji} ${g.label}</span>
          <span class="choice-item-hint">${g.desc}</span>
        </button>
      `
        )
        .join("")}
    </div>

    <h2 class="section-title">🔍 Enfoque</h2>
    ${trainingChipsHtml("focus", TRAINING_FOCUSES, draft.focus)}

    <h2 class="section-title">📈 Nivel</h2>
    ${trainingChipsHtml("level", TRAINING_LEVELS, draft.level)}
    <label class="check-row comeback-row">
      <input type="checkbox" id="comeback-toggle" ${draft.comeback ? "checked" : ""} />
      <span>🔁 Vuelvo tras un parón<br /><span class="hint">Durante ${COMEBACK_DAYS / 7} semanas, una serie menos por ejercicio para volver sin lesionarte.</span></span>
    </label>
    <label class="check-row comeback-row">
      <input type="checkbox" id="autovolume-toggle" ${draft.autoVolume ? "checked" : ""} />
      <span>📊 Ajustar las series a mis días (recomendado)<br /><span class="hint">Si con los días que entrenas un músculo se queda corto de series a la semana, la app le suma alguna (verás "+1 por tus días").</span></span>
    </label>

    <h2 class="section-title">📍 Dónde entrenas</h2>
    ${trainingChipsHtml("place", TRAINING_PLACES, draft.place)}
    ${
      draft.place === "home"
        ? `<h3 class="section-subtitle">🧰 ¿Qué tienes en casa?</h3>
           <div class="choice-row">
             <button class="choice-chip ${draft.homeEquipment.length ? "" : "active"}" data-home-eq="none">🙌 Nada (solo mi cuerpo)</button>
             ${Object.entries(HOME_EQUIPMENT)
               .map(([id, e]) => `<button class="choice-chip ${draft.homeEquipment.includes(id) ? "active" : ""}" data-home-eq="${id}">${e.emoji} ${e.label}</button>`)
               .join("")}
           </div>
           <p class="hint">Los ejercicios se eligen con lo que marques: sin nada, flexiones, sentadillas, remo bajo una mesa…</p>`
        : ""
    }

    <div class="program-summary routine-preview ${dirty ? "dirty" : ""}">
      <div class="today-kicker">${dirty ? "Así quedaría tu rutina" : "Tu rutina ahora"}</div>
      <div class="program-summary-title">${programLabel(preview)}</div>
      <p class="hint"><strong>${n} ${n === 1 ? "día" : "días"}:</strong> ${splitDescription(preview, n)}${reason ? `. ${reason}` : ""}</p>
      ${
        isRecommendedDays(preview, n)
          ? ""
          : `<p class="hint">⚠️ Para nivel ${TRAINING_LEVELS[preview.level].label.toLowerCase()} se recomiendan ${RECOMMENDED_DAYS[
              preview.level
            ].join("-")} días por semana (lo cambias en Entrenar → Rutina).</p>`
      }
      <button class="primary-btn" id="routine-save" ${dirty ? "" : "disabled"}>💾 Guardar cambios</button>
      ${dirty ? `<button class="secondary-btn" id="routine-discard">Descartar cambios</button>` : ""}
    </div>
    <p class="hint">Cada combinación tiene sus propios días: si vuelves a una anterior, la recuperas tal cual la dejaste. Tu historial y el progreso de cada ejercicio se mantienen.</p>
  `;

  const rerender = () => renderRoutineProgramTab(el, training);
  bindModeChooser();

  el.querySelectorAll("[data-tr-field]").forEach((btn) => {
    btn.addEventListener("click", () => {
      draft[btn.dataset.trField] = btn.dataset.value;
      rerender();
    });
  });
  el.querySelectorAll("[data-home-eq]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const id = btn.dataset.homeEq;
      if (id === "none") draft.homeEquipment = [];
      else if (draft.homeEquipment.includes(id)) draft.homeEquipment = draft.homeEquipment.filter((x) => x !== id);
      else draft.homeEquipment = [...draft.homeEquipment, id];
      rerender();
    })
  );
  el.querySelector("#comeback-toggle").addEventListener("change", (e) => {
    draft.comeback = e.target.checked;
    rerender();
  });
  el.querySelector("#autovolume-toggle").addEventListener("change", (e) => {
    draft.autoVolume = e.target.checked;
    rerender();
  });

  const discard = el.querySelector("#routine-discard");
  if (discard) {
    discard.addEventListener("click", () => {
      routineEditState.draft = { ...savedTrainingSnapshot };
      rerender();
    });
  }

  el.querySelector("#routine-save").addEventListener("click", async (e) => {
    if (!isRoutineEditDirty()) return;
    e.currentTarget.disabled = true;
    const next = { ...training };
    next.mode = "auto";
    for (const f of TRAINING_FIELDS) next[f] = draft[f];
    next.homeEquipment = draft.homeEquipment;
    await ensureProgramDays(next);
    const fresh = await DB.get("settings", "main");
    for (const f of TRAINING_FIELDS) fresh.training[f] = draft[f];
    if (draft.comeback !== savedTrainingSnapshot.comeback) {
      fresh.training.comebackUntil = draft.comeback
        ? new Date(Date.now() + COMEBACK_DAYS * 86400000).toISOString().slice(0, 10)
        : null;
    }
    fresh.training.autoVolume = draft.autoVolume;
    fresh.training.mode = "auto";
    fresh.training.homeEquipment = draft.homeEquipment;
    fresh.suggestedDayOverride = null;
    await DB.put("settings", fresh);
    await loadDays();
    resetRoutineEdit();
    routineEditState.selectedDayId = null;
    await switchToView("routine");
  });
}

async function renderRoutineExercisesTab(el, training) {
  // Rutina propia: todos sus dias; si no, los de tu semana.
  const routineIds = training.mode === "custom" ? getDayIds() : routineDayIds(training, training.daysPerWeek);
  const dayIds = routineEditState.showAllDays ? [...new Set([...routineIds, ...getDayIds()])] : routineIds;
  const dayId =
    routineEditState.selectedDayId && dayIds.includes(routineEditState.selectedDayId)
      ? routineEditState.selectedDayId
      : dayIds[0];
  routineEditState.selectedDayId = dayId;
  const exercises = dayId ? await getDayExercises(dayId) : [];

  const rows = exercises
    .map(
      (ex, i) => `
      <li class="exercise-row" data-exercise-id="${ex.id}">
        <div class="exercise-row-main">
          <div class="exercise-name">${escapeHtml(ex.name)}</div>
          <div class="exercise-meta">${ex.plannedSets}×${ex.repsLow}-${ex.repsHigh} · descanso ${formatRest(
        ex.defaultRestSeconds
      )}${ex.note ? " · " + escapeHtml(ex.note) : ""}</div>
        </div>
        <div class="exercise-row-actions">
          <button class="row-icon-btn" data-move-ex="-1" data-ex-id="${ex.id}" title="Subir" ${i === 0 ? "disabled" : ""}>↑</button>
          <button class="row-icon-btn" data-move-ex="1" data-ex-id="${ex.id}" title="Bajar" ${i === exercises.length - 1 ? "disabled" : ""}>↓</button>
          <button class="row-icon-btn" data-edit-id="${ex.id}" title="Editar series, reps y descanso">✏️</button>
          <button class="row-icon-btn" data-delete-id="${ex.id}" title="Borrar">🗑️</button>
        </div>
      </li>
    `
    )
    .join("");

  el.innerHTML = `
    <p class="hint">Los días de tu semana (${training.daysPerWeek} ${training.daysPerWeek === 1 ? "día" : "días"}). Toca ✏️ para cambiar series, reps y descanso, y ↑↓ para el orden. Se guarda al momento.</p>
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
    ${training.mode === "custom" ? "" : `<button class="link-btn show-all-days" id="toggle-all-days">${
      routineEditState.showAllDays ? "Ver solo los días de esta semana" : "Ver también los días para otras semanas"
    }</button>`}
    <ul class="exercise-list">${rows || `<p class="hint">Sin ejercicios en ${escapeHtml(dayLabel(dayId))} todavía.</p>`}</ul>
    ${dayId ? `<button class="primary-btn" id="add-exercise-btn">+ Añadir ejercicio a ${escapeHtml(dayLabel(dayId))}</button>` : ""}
  `;

  const rerender = () => renderRoutineExercisesTab(el, training);

  el.querySelector("#toggle-all-days")?.addEventListener("click", () => {
    routineEditState.showAllDays = !routineEditState.showAllDays;
    rerender();
  });
  el.querySelector("#manage-days-btn").addEventListener("click", () => openManageDaysSheet(rerender));

  el.querySelectorAll(".day-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      routineEditState.selectedDayId = btn.dataset.dayId;
      rerender();
    });
  });

  el.querySelectorAll("[data-edit-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const ex = exercises.find((e) => e.id === Number(btn.dataset.editId));
      openExerciseEditSheet(ex, dayId, rerender);
    });
  });

  // Orden de los ejercicios del dia (el mismo en que salen en Hoy).
  el.querySelectorAll("[data-move-ex]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const i = exercises.findIndex((e) => e.id === Number(btn.dataset.exId));
      const j = i + Number(btn.dataset.moveEx);
      if (i < 0 || j < 0 || j >= exercises.length) return;
      const list = exercises.slice();
      [list[i], list[j]] = [list[j], list[i]];
      for (let k = 0; k < list.length; k++) {
        if (list[k].order !== k) {
          list[k].order = k;
          await DB.put("exercises", list[k]);
        }
      }
      await markRoutineCustomized();
      rerender();
    });
  });

  el.querySelectorAll("[data-delete-id]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const ex = exercises.find((e) => e.id === Number(btn.dataset.deleteId));
      if (!confirm(`¿Borrar "${ex.name}"? Las series ya registradas se quedan en el historial.`)) return;
      await DB.delete("exercises", ex.id);
      await markRoutineCustomized();
      rerender();
    });
  });

  const addBtn = el.querySelector("#add-exercise-btn");
  if (addBtn) addBtn.addEventListener("click", () => openExerciseEditSheet(null, dayId, rerender));
}

window.renderMyRoutineView = renderMyRoutineView;
window.renderRoutineEditView = renderRoutineEditView;
window.isRoutineEditDirty = isRoutineEditDirty;
window.resetRoutineEdit = resetRoutineEdit;
