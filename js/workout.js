// Pantalla "Entreno de hoy": arriba y en grande el dia que toca segun el
// objetivo y los dias que vas a entrenar esta semana (ver js/programs.js);
// debajo, solo los ejercicios de ese dia, cada uno con su boton para
// cambiarlo por una alternativa. Tocando un ejercicio se registran sus series.

const workoutState = {
  activeExerciseId: null,
};

/** Series extra pedidas hoy por ejercicio (no persistidas: viven mientras
 * dura la sesion de la pestana). Clave `${exerciseId}|${date}`. */
const extraSetsRequested = {};
// Segundos para colocarse antes de que el cronometro de un ejercicio por tiempo cuente.
const HOLD_PREP_MS = 3000;

function extraSetsKey(exerciseId, date) {
  return `${exerciseId}|${date}`;
}

async function getDayExercises(dayId) {
  // Los anadidos "solo hoy" (onlyDate) solo salen ese dia.
  const today = todayISO();
  return (await DB.getByIndex("exercises", "byDay", dayId)).filter((e) => !e.onlyDate || e.onlyDate === today).sort((a, b) => a.order - b.order);
}

/** Al registrar una serie: apunta que dia se ha entrenado hoy y, si ese
 * dia era uno elegido a mano en "Cambiar dia", consume esa eleccion. */
async function updateDayCycleBookkeeping(dayId, today) {
  const settings = await DB.get("settings", "main");
  let changed = false;
  // Entrenar un dia en el que se sugeria descanso: la cuenta de dias
  // seguidos empieza hoy (no se vuelve a insistir manana).
  if (settings.restSuggestedDate === today && settings.restIgnoredDate !== today) {
    settings.restIgnoredDate = today;
    changed = true;
  }
  if (settings.suggestedDayOverride === dayId) {
    settings.suggestedDayOverride = null;
    changed = true;
  }
  if (settings.lastDayDate !== today || settings.lastDayId !== dayId) {
    settings.lastDayId = dayId;
    settings.lastDayDate = today;
    settings.dayFinished = false;
    changed = true;
  }
  if (changed) await DB.put("settings", settings);
}

/** Hoja para hacer hoy otro dia distinto del que toca. El resto de la
 * semana se reorganiza solo (cuenta lo que ya se ha hecho). */
function openChangeDaySheet(plan, onChanged) {
  // Dias de tu rutina, sin repetir (ni por id ni por nombre), con el que toca
  // hoy marcado: elegirlo es volver a lo que tocaba.
  const seenNames = new Set();
  const sameDay = (a, b) => Boolean(a && b) && dayLabel(a).trim().toLowerCase() === dayLabel(b).trim().toLowerCase();
  const ids = [...plan.routineDayIds, plan.scheduledDayId, plan.dayId].filter((id) => {
    if (!id) return false;
    const name = dayLabel(id).trim().toLowerCase();
    if (seenNames.has(name)) return false;
    seenNames.add(name);
    return true;
  });

  const overlay = openSheetOverlay(`
    <div class="sheet">
      <div class="sheet-title">¿Qué día quieres hacer hoy?</div>
      <p class="hint">El resto de la semana se reorganiza solo con lo que ya hayas hecho.</p>
      <div class="sheet-options">
        ${ids
          .map(
            (id) =>
              `<button class="secondary-btn burger-item ${sameDay(id, plan.dayId) ? "active" : ""}" data-day-id="${id}">${escapeHtml(
                dayLabel(id)
              )}${sameDay(id, plan.scheduledDayId) ? ` <span class="hint">· lo que toca hoy</span>` : ""}</button>`
          )
          .join("")}
      </div>
      <button class="secondary-btn" id="change-day-cancel">Cancelar</button>
    </div>
  `);

  async function setOverride(dayId) {
    const settings = await DB.get("settings", "main");
    // Elegir el dia que ya tocaba = quitar el cambio manual.
    // Elegir el dia que ya tocaba = quitar el cambio manual (salvo en un dia
    // de descanso, donde elegirlo es "entrenar igualmente").
    settings.suggestedDayOverride = sameDay(dayId, plan.scheduledDayId) && plan.status !== "restDay" ? null : dayId;
    await DB.put("settings", settings);
    overlay.remove();
    onChanged();
  }

  overlay.querySelector("#change-day-cancel").addEventListener("click", () => overlay.remove());
  overlay.querySelectorAll("[data-day-id]").forEach((btn) => {
    btn.addEventListener("click", () => setOverride(btn.dataset.dayId));
  });
}

/** Elegir cuantos dias se entrena esta semana (1-6). */
async function saveDaysThisWeek(n, weekStart) {
  const settings = await DB.get("settings", "main");
  settings.training.daysPerWeek = n;
  settings.training.weekAsked = weekStart;
  await DB.put("settings", settings);
}

// --- Tu semana (empieza el dia que tu digas; ver weekBlockOf) ---------------

/** Empezar una semana nueva: cuantos dias y desde que fecha (7 dias). */
async function startWeekBlock(days, start) {
  const settings = await DB.get("settings", "main");
  settings.training.daysPerWeek = days;
  settings.training.blockStart = start;
  settings.training.blockContinue = false;
  settings.training.weekAsked = start;
  settings.weekOverride = null;
  settings.suggestedDayOverride = null;
  await DB.put("settings", settings);
}

/** Seguir con lo que quedo de la semana anterior hasta acabarlo. */
async function continueWeekBlock() {
  const settings = await DB.get("settings", "main");
  settings.training.blockContinue = true;
  await DB.put("settings", settings);
}

/** Activar/desactivar "mi semana empieza el dia que yo diga". */
async function setOwnWeekStart(on) {
  const settings = await DB.get("settings", "main");
  settings.training.blockStart = on ? todayISO() : null;
  settings.training.blockContinue = false;
  settings.training.weekAsked = on ? todayISO() : weekStartISO(todayISO());
  settings.weekOverride = null;
  await DB.put("settings", settings);
}

function newWeekFormHtml(plan, title, text) {
  const today = todayISO();
  const n = plan.training.daysPerWeek;
  const starts = [
    [today, "Hoy"],
    [addDaysISO(today, 1), "Mañana"],
    [addDaysISO(today, 2), "Pasado mañana"],
  ];
  return `
    <div class="week-card-title">${title}</div>
    ${text ? `<p class="hint">${text}</p>` : ""}
    <div class="field-label">¿Cuántos días vas a ir estos 7 días?</div>
    <div class="choice-row">${[1, 2, 3, 4, 5, 6]
      .map((d) => `<button class="choice-chip ${d === n ? "active" : ""}" data-nb-days="${d}">${d}</button>`)
      .join("")}</div>
    <p class="hint" id="nb-split">${escapeHtml(splitDescription(plan.training, n))}</p>
    <div class="field-label">¿Qué día empiezas?</div>
    <div class="choice-row">${starts
      .map(([iso, label], i) => `<button class="choice-chip ${i === 0 ? "active" : ""}" data-nb-start="${iso}">${label}</button>`)
      .join("")}
    </div>
    <label class="hint nb-date-label">u otro día: <input type="date" id="nb-date" class="note-input nb-date" min="${today}" /></label>
    <button class="primary-btn" id="nb-save">Empezar</button>`;
}

function weekBlockCardHtml(plan) {
  const q = plan.blockQuestion;
  let inner = "";
  if (q === "notStarted") {
    inner = `<div class="week-card-title">🗓️ Tu semana empieza el ${formatDateLabel(plan.block.start)}</div>
      <p class="hint">Hasta entonces, descanso. Si quieres, puedes empezar ya.</p>
      <button class="secondary-btn" data-block="start-today">▶️ Empezar hoy</button>`;
  } else if (q === "ended") {
    inner = `<div class="week-card-title">⏰ Tu semana ha terminado</div>
      <p class="hint">Te quedó por hacer: <strong>${slotNames(plan, plan.prevRemaining)}</strong>. ¿Sigues con lo que falta o empiezas una semana nueva?</p>
      <button class="primary-btn" data-block="continue">▶️ Continuar con lo que falta</button>
      <button class="secondary-btn" data-block="new-form">🔄 Semana nueva</button>`;
  } else if (q === "next") {
    inner = newWeekFormHtml(plan, "🎉 Has terminado lo que te quedaba", "¿Cómo sigues ahora?");
  } else if (q === "new") {
    inner = newWeekFormHtml(plan, "👋 Nueva semana", "Has hecho todo lo de la semana pasada.");
  }
  return inner ? `<div class="week-card" id="block-card">${inner}</div>` : "";
}

function bindWeekBlockCard(plan, rerender, card = document.getElementById("block-card")) {
  if (!card) return;
  const bindForm = () => {
    let days = plan.training.daysPerWeek;
    let start = todayISO();
    card.querySelectorAll("[data-nb-days]").forEach((b) =>
      b.addEventListener("click", () => {
        days = Number(b.dataset.nbDays);
        card.querySelectorAll("[data-nb-days]").forEach((x) => x.classList.toggle("active", x === b));
        card.querySelector("#nb-split").textContent = splitDescription(plan.training, days);
      })
    );
    const dateInput = card.querySelector("#nb-date");
    card.querySelectorAll("[data-nb-start]").forEach((b) =>
      b.addEventListener("click", () => {
        start = b.dataset.nbStart;
        if (dateInput) dateInput.value = "";
        card.querySelectorAll("[data-nb-start]").forEach((x) => x.classList.toggle("active", x === b));
      })
    );
    dateInput?.addEventListener("change", () => {
      if (!dateInput.value || dateInput.value < todayISO()) return;
      start = dateInput.value;
      card.querySelectorAll("[data-nb-start]").forEach((x) => x.classList.remove("active"));
    });
    card.querySelector("#nb-save")?.addEventListener("click", async () => {
      await startWeekBlock(days, start);
      rerender();
    });
  };
  card.querySelector('[data-block="start-today"]')?.addEventListener("click", async () => {
    await startWeekBlock(plan.training.daysPerWeek, todayISO());
    rerender();
  });
  card.querySelector('[data-block="continue"]')?.addEventListener("click", async () => {
    await continueWeekBlock();
    rerender();
  });
  card.querySelector('[data-block="new-form"]')?.addEventListener("click", () => {
    card.innerHTML = newWeekFormHtml(plan, "🔄 Semana nueva", "Lo que quedó se olvida y empiezas de cero.");
    bindForm();
  });
  bindForm();
}

/** Reiniciar la semana propia: lo hecho se queda en el historial, pero la
 * semana vuelve a empezar (hoy u otro dia) con los dias que elijas. */
function openRestartWeekSheet(plan, onChanged) {
  const overlay = openSheetOverlay(`
    <div class="sheet">
      <div class="week-card restart-card">${newWeekFormHtml(plan, "🔄 Reiniciar la semana", "Tus entrenos se quedan en el historial, pero la semana empieza de cero.")}</div>
      <button class="secondary-btn" id="restart-cancel">Cancelar</button>
    </div>
  `);
  overlay.querySelector("#restart-cancel").addEventListener("click", () => overlay.remove());
  bindWeekBlockCard(plan, () => {
    overlay.remove();
    onChanged();
  }, overlay.querySelector(".restart-card"));
}

function weekDaysChipsHtml(plan) {
  return daysPerWeekPickerHtml(plan.training, plan.daysPerWeek, "data-week-days");
}

/** Botones 1-6 dias (★ = recomendados para tu nivel), el reparto y por que. */
function daysPerWeekPickerHtml(training, current, attr) {
  const [min, max] = RECOMMENDED_DAYS[training.level];
  const reason = splitReason(training, current);
  return `
    <div class="choice-row">
      ${[1, 2, 3, 4, 5, 6]
        .map(
          (n) =>
            `<button class="choice-chip ${n === current ? "active" : ""} ${
              isRecommendedDays(training, n) ? "recommended" : ""
            }" ${attr}="${n}">${n}</button>`
        )
        .join("")}
    </div>
    <p class="hint">★ = recomendado para tu nivel (${min}-${max} días). <strong>${current} ${current === 1 ? "día" : "días"}:</strong> ${splitDescription(
    training,
    current
  )}${reason ? `. ${reason}` : ""}</p>
  `;
}

function openWeekDaysSheet(plan, onChanged) {
  const overlay = openSheetOverlay(`
    <div class="sheet">
      <div class="sheet-title">${plan.cycle ? "¿Cuántos días tiene tu ciclo?" : "¿Cuántos días entrenas esta semana?"}</div>
      <p class="hint">Según los días, la app reparte los entrenos para trabajar cada músculo lo más a menudo posible.</p>
      ${weekDaysChipsHtml(plan)}
      <button class="secondary-btn" id="week-days-cancel">Cerrar</button>
    </div>
  `);
  overlay.querySelector("#week-days-cancel").addEventListener("click", () => overlay.remove());
  overlay.querySelectorAll("[data-week-days]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await saveDaysThisWeek(Number(btn.dataset.weekDays), plan.weekStart);
      overlay.remove();
      onChanged();
    });
  });
}

function todayHeroHtml(plan, zones = [], showFinish = false, time = null, cardioToday = []) {
  const dayText = plan.cycle
    ? `Día ${((plan.dayNumber - 1) % (new Set(plan.split).size || 1)) + 1} de ${new Set(plan.split).size || 1}`
    : plan.dayNumber <= plan.daysPerWeek
    ? `Día ${plan.dayNumber} de ${plan.daysPerWeek}`
    : "Día extra";

  let kicker = `Hoy toca · ${dayText}`;
  let title = plan.dayId ? escapeHtml(dayLabel(plan.dayId)) : "";
  // Una sola linea con lo esencial: zonas y duracion.
  const metaParts = [];
  if (zones.length) metaParts.push(zones.join(" · "));
  if (time) metaParts.push(`~${time.minutes} min${time.version ? " ⏱️" : ""}`);
  let meta = metaParts.join(" · ");
  if (plan.status === "override") {
    kicker = "Hoy (elegido por ti)";
  } else if (plan.status === "inProgress") {
    kicker = `En curso · ${dayText}`;
  } else if (plan.status === "finished") {
    kicker = "✅ Hecho por hoy";
    meta = plan.nextDayId ? `Próximo: ${escapeHtml(dayLabel(plan.nextDayId))}` : "¡Semana completada! 🎉";
  } else if (plan.status === "restDay") {
    kicker = "Descanso";
    title = "Hoy toca descansar 😴";
    meta = `Llevas ${plan.streakBefore} días seguidos (tu ritmo: ${plan.cycleTrain} y ${plan.cycleRest}). Un paseo o cardio suave está genial.`;
  } else if (plan.status === "weekDone") {
    kicker = `${plan.daysPerWeek} de ${plan.daysPerWeek} hechos`;
    title = "Semana completada 🎉";
    meta = plan.block?.own && plan.block.end ? `Tu semana acaba el ${formatDateLabel(plan.block.end)}. Hasta entonces, descanso o cardio suave.` : "Toca descansar o algo de cardio suave.";
  } else if (plan.status === "blockDone") {
    kicker = "Todo hecho";
    title = "Rutina completada 🎉";
    meta = "Elige arriba cuántos días vas y cuándo empiezas.";
  } else if (plan.status === "notStarted") {
    kicker = "Descanso";
    title = "Aún no empieza tu semana 😴";
    meta = `Empieza el ${formatDateLabel(plan.block.start)}.`;
  }

  // Cronometro del entreno: lo empiezas tu y sigue aunque salgas de la app.
  const clock = workoutClockOf(plan.settings);
  const canStart = plan.dayId && ["planned", "inProgress", "override"].includes(plan.status);
  const clockHtml = clock
    ? `<div class="hero-clock">⏱️ Entreno <strong data-clock-from="${clock.startedAt}">${fmtClock((Date.now() - clock.startedAt) / 1000)}</strong></div>`
    : canStart
    ? `<button class="secondary-btn start-workout-btn" id="start-workout-btn">▶️ Empezar entreno</button>`
    : "";
  const notes = [];
  if (plan.restSuggested) notes.push(`😮‍💨 Llevas ${plan.streak} días seguidos: hoy mejor descanso o cardio suave.`);
  if (plan.weekOverride) notes.push(`✂️ Semana cambiada: te quedan ${slotNames(plan, plan.remaining) || "0 días"}.`);
  if (plan.comeback) notes.push(`🔁 Modo vuelta hasta el ${formatDateLabel(plan.training.comebackUntil)}.`);
  if (plan.partnerNote) notes.push(plan.partnerNote);
  cardioToday.forEach((c) => notes.push(escapeHtml(cardioSummary(c))));

  return `
    <div class="today-hero ${plan.status === "finished" ? "done" : plan.trainedToday ? "live" : ""}">
      <div class="today-top">
        <div class="today-kicker">${kicker}</div>
        <button class="hero-more" id="hero-more" title="Más opciones" aria-label="Más opciones">⋯</button>
      </div>
      <div class="today-title">${title}</div>
      ${meta ? `<div class="today-meta">${meta}</div>` : ""}
      ${notes.length ? `<div class="today-notes">${notes.map((n) => `<div>${n}</div>`).join("")}</div>` : ""}
      ${clockHtml}
      ${showFinish ? `<button class="primary-btn finish-day-btn" id="finish-day-btn">✅ Hemos terminado</button>` : ""}
      ${
        plan.status === "restDay" && plan.scheduledDayId
          ? `<button class="primary-btn finish-day-btn" id="train-anyway-btn">💪 Entrenar igualmente (${escapeHtml(dayLabel(plan.scheduledDayId))})</button>`
          : ""
      }
    </div>
  `;
}

/** Nombres de los huecos del reparto ("fusion" = el dia exprés). */
function slotNames(plan, slots) {
  return slots.map((s) => escapeHtml(dayLabel(dayIdForSlot(plan.program, s)) || s)).join(" · ");
}

/** Cuanto le falta a la semana para llegar al volumen recomendado (los
 * grupos de tu enfoque pesan el doble) con estos dias. */
async function weekDeficit(plan, slots) {
  const days = [];
  for (const slot of slots) {
    const dayId = dayIdForSlot(plan.program, slot);
    if (dayId) days.push({ exercises: await getDayExercises(dayId) });
  }
  const vol = weeklyVolume(days, (ex) => ex.plannedSets || 0);
  const focus = FOCUS_VOLUME_GROUPS[plan.training.focus] || [];
  return VOLUME_GROUPS.reduce(
    (sum, g) => sum + Math.max(0, weeklySetTarget(plan.training, g) - vol[g]) * (focus.includes(g) ? 2 : 1),
    0
  );
}

/** "Voy a faltar un dia" (solo semana): quitar un dia, juntar dos en uno
 * exprés o rehacer la semana con un dia menos. Solo cambia esta semana. */
async function openSkipDaySheet(plan, onChanged) {
  const remaining = plan.remaining || [];
  const done = (plan.doneSlots || []).filter(Boolean);
  const unique = [...new Set(remaining.filter((s) => s !== "fusion"))];

  // Que dia quitar: el que, sin el, deja la semana con menos deficit.
  const scored = [];
  for (const slot of unique) {
    const rest = remaining.slice();
    rest.splice(rest.indexOf(slot), 1);
    scored.push({ slot, rest, deficit: await weekDeficit(plan, [...done, ...rest]) });
  }
  scored.sort((a, b) => a.deficit - b.deficit);

  const mergeSlots = remaining.filter((s) => s !== "fusion").slice(-2);
  const canMerge = mergeSlots.length === 2 && !plan.weekOverride;
  const mergeRest = remaining.slice();
  mergeSlots.forEach((s) => mergeRest.splice(mergeRest.indexOf(s), 1));
  const fewer = plan.daysPerWeek - 1;
  const replanRest = fewer >= Math.max(1, (plan.doneSlots || []).length) ? remainingAfter(splitFor(plan.training, fewer), plan.doneSlots || []) : null;

  const overlay = openSheetOverlay(`
    <div class="sheet">
      <div class="sheet-title">😕 Voy a faltar un día</div>
      ${
        plan.weekOverride
          ? `<p class="hint">Ya has cambiado esta semana. Te quedan: ${slotNames(plan, remaining) || "ninguno"}.</p>
             <div class="sheet-options">
               <button class="secondary-btn burger-item" data-skip="undo">↩️ Deshacer el cambio de esta semana<span class="hint burger-sub">Vuelves a tu reparto normal</span></button>
             </div>`
          : remaining.length < 2
          ? `<p class="hint">Solo te queda ${remaining.length ? "un día" : "ningún día"} esta semana: no hace falta reorganizar nada.</p>`
          : `<p class="hint">Te quedan: ${slotNames(plan, remaining)}. Elige cómo quedaría la semana (solo esta; la que viene vuelve a la normal).</p>
             <div class="field-label">✂️ Quitar un día</div>
             <div class="sheet-options">
               ${scored
                 .map(
                   (s, i) => `<button class="secondary-btn burger-item" data-skip="skip" data-slot="${s.slot}">Quitar ${slotNames(plan, [s.slot])}${
                     i === 0 ? " ★" : ""
                   }<span class="hint burger-sub">${i === 0 ? "El que menos falta hace esta semana. " : ""}Quedarían: ${slotNames(plan, s.rest)}</span></button>`
                 )
                 .join("")}
             </div>
             ${
               canMerge
                 ? `<div class="field-label">🔗 Juntar dos días en uno</div>
             <div class="sheet-options">
               <button class="secondary-btn burger-item" data-skip="merge">${slotNames(plan, mergeSlots).replace(" · ", " + ")} exprés<span class="hint burger-sub">Los ejercicios grandes de los dos y un accesorio de cada (máx. 7). Quedarían: ${slotNames(plan, mergeRest)}${mergeRest.length ? " · " : ""}exprés</span></button>
             </div>`
                 : ""
             }
             ${
               replanRest
                 ? `<div class="field-label">📅 Rehacer la semana</div>
             <div class="sheet-options">
               <button class="secondary-btn burger-item" data-skip="replan">Repartir como si fueran ${fewer} días<span class="hint burger-sub">Quedarían: ${slotNames(plan, replanRest) || "ninguno"}</span></button>
             </div>`
                 : ""
             }`
      }
      <button class="secondary-btn" id="skip-close">Cerrar</button>
    </div>
  `);
  overlay.querySelector("#skip-close").addEventListener("click", () => overlay.remove());
  overlay.querySelectorAll("[data-skip]").forEach((btn) =>
    btn.addEventListener("click", async () => {
      const type = btn.dataset.skip;
      if (type === "merge") await createFusionDay(plan.training, mergeSlots);
      const settings = await DB.get("settings", "main");
      if (type === "undo") delete settings.weekOverride;
      else if (type === "skip") settings.weekOverride = { weekStart: plan.weekStart, type, slot: btn.dataset.slot };
      else if (type === "merge") settings.weekOverride = { weekStart: plan.weekStart, type, slots: mergeSlots };
      else settings.weekOverride = { weekStart: plan.weekStart, type, days: fewer };
      await DB.put("settings", settings);
      overlay.remove();
      onChanged();
    })
  );
}

/** "⋯" de la tarjeta de hoy: todo lo secundario en una hoja. */
function openTodayOptions(plan, { time, onTime, onChanged }) {
  const overlay = openSheetOverlay(`
    <div class="sheet">
      <div class="sheet-title">Opciones de hoy</div>
      <div class="sheet-options">
        <button class="secondary-btn burger-item" data-opt="day">🔀 Cambiar día<span class="hint burger-sub">Hacer hoy otro día de tu rutina</span></button>
        ${
          plan.dayId
            ? `<button class="secondary-btn burger-item" data-opt="edit">✏️ Editar los ejercicios de hoy<span class="hint burger-sub">Series, reps, descanso, orden, añadir o quitar</span></button>`
            : ""
        }
        ${
          time
            ? `<button class="secondary-btn burger-item" data-opt="time">⏱️ ¿Tienes menos tiempo?<span class="hint burger-sub">Ahora ~${time.minutes} min${
                time.version ? ` (versión de ${time.version} min)` : ""
              }</span></button>`
            : ""
        }
        ${
          plan.cycle
            ? ""
            : `<button class="secondary-btn burger-item" data-opt="skip">😕 Voy a faltar un día<span class="hint burger-sub">${
                plan.weekOverride ? "Semana cambiada · deshacer" : "Quitar uno, juntar dos o rehacer la semana"
              }</span></button>`
        }
        ${
          plan.block?.own
            ? `<button class="secondary-btn burger-item" data-opt="restart">🔄 Reiniciar la semana<span class="hint burger-sub">Empezar de cero hoy u otro día, con los días que quieras</span></button>`
            : ""
        }
        <button class="secondary-btn burger-item" data-opt="partner">👥 ¿Con quién entrenas hoy?<span class="hint burger-sub">${
          todaySession(plan.settings)?.partner ? `Con ${escapeHtml(todaySession(plan.settings).partner)}` : "Solo · para saber cuánto tardáis juntos"
        }</span></button>
        <button class="secondary-btn burger-item" data-opt="summary">📊 Resumen de la semana<span class="hint burger-sub">Días, series, récords y tu peso</span></button>
        <button class="secondary-btn burger-item" data-opt="cardio">🏃 He hecho cardio<span class="hint burger-sub">No cuenta como día de entreno</span></button>
        <button class="secondary-btn burger-item" data-opt="days">${
          plan.cycle ? `🔁 Tu ritmo: entreno ${plan.cycleTrain} · descanso ${plan.cycleRest}` : `📅 ${plan.daysPerWeek} días esta semana`
        }<span class="hint burger-sub">${plan.cycle ? "Se cambia en Rutina" : "Cambiar cuántos días vas a ir"}</span></button>
        <button class="secondary-btn burger-item" data-opt="routine">📋 ${escapeHtml(programLabel(plan.training))}<span class="hint burger-sub">Ver o cambiar tu rutina</span></button>
      </div>
      <button class="secondary-btn" id="opt-close">Cerrar</button>
    </div>
  `);
  overlay.querySelector("#opt-close").addEventListener("click", () => overlay.remove());
  overlay.querySelectorAll("[data-opt]").forEach((btn) =>
    btn.addEventListener("click", () => {
      overlay.remove();
      const opt = btn.dataset.opt;
      if (opt === "day") openChangeDaySheet(plan, onChanged);
      else if (opt === "time") onTime();
      else if (opt === "cardio") openCardioSheet(onChanged);
      else if (opt === "summary") openWeekSummarySheet();
      else if (opt === "partner") openPartnerSheet(onChanged);
      else if (opt === "skip") openSkipDaySheet(plan, onChanged);
      else if (opt === "restart") openRestartWeekSheet(plan, onChanged);
      else if (opt === "days") plan.cycle ? switchToView("routine") : openWeekDaysSheet(plan, onChanged);
      else if (opt === "routine") switchToView("routine");
      else if (opt === "edit") {
        armBackTrap();
        routineEditState.tab = "exercises";
        routineEditState.selectedDayId = plan.dayId;
        switchToView("routineEdit");
      }
    })
  );
}

async function renderWorkoutView(container) {
  if (workoutState.activeExerciseId) {
    return renderLogSetScreen(container, workoutState.activeExerciseId);
  }

  const today = todayISO();
  const plan = await computeTodayPlan();
  plan.partnerNote = await partnerNoteFor(plan);
  // Ha entrenado antes del dia en que empezaba su semana: empieza hoy.
  if (plan.block?.startedEarly && plan.settings.training.blockStart !== today) {
    plan.settings.training.blockStart = today;
    plan.settings.training.weekAsked = today;
    await DB.put("settings", plan.settings);
  }
  // Se apunta que hoy se ha sugerido descanso (si luego se entrena, la cuenta
  // de dias seguidos empieza hoy; ver updateDayCycleBookkeeping).
  if ((plan.restSuggested || plan.status === "restDay") && plan.settings.restSuggestedDate !== today) {
    plan.settings.restSuggestedDate = today;
    await DB.put("settings", plan.settings);
  }
  let exercises = plan.dayId ? await getDayExercises(plan.dayId) : [];
  // Sesion conjunta (Grupos): los ejercicios compartidos en el tramo elegido.
  const joint = jointTodayOf(plan.settings);
  const jointHere = joint && joint.dayId === plan.dayId && plan.status !== "finished";
  if (jointHere) exercises = jointSortExercises(joint, exercises);
  const cardioToday = await DB.getByIndex("cardio", "byDate", today);

  // Series de hoy de cada ejercicio: las suyas + ajuste semanal (o menos en
  // modo vuelta), y encima el recorte por tiempo / pendientes sumados.
  const session = todaySession(plan.settings);
  const items = exercises.map((ex) => {
    const view = effectiveExercise(ex);
    return {
      id: ex.id,
      name: view.name,
      view,
      boost: plan.boosts.get(ex.id) || 0,
      sets: effectivePlannedSets(view.plannedSets, ex.id, plan.boosts, plan.comeback),
      rest: view.defaultRestSeconds,
    };
  });
  const setsToday = (it) => sessionSetsFor(it.id, it.sets, plan.settings);
  const minutes = sessionMinutes(items.map((it) => ({ sets: setsToday(it), rest: it.rest })));

  const rows = await Promise.all(
    items.map(async (it) => {
      const { view } = it;
      const sets = setsToday(it);
      const carry = session?.carry?.[it.id] || 0;
      const trimmed = session?.sets && it.id in session.sets;
      const done = (await getTodaySets(it.id, today)).length;
      if (isSkippedToday(plan.settings, it.id)) {
        return `
          <li class="exercise-row skipped" data-exercise-id="${it.id}">
            <div class="exercise-row-main">
              <div class="exercise-name">${escapeHtml(view.name)}</div>
              <div class="exercise-meta">🚫 Quitado hoy</div>
            </div>
            <div class="exercise-row-actions"><button class="secondary-btn unskip-btn" data-unskip="${it.id}">↩️ Recuperar</button></div>
          </li>
        `;
      }
      if (sets === 0) {
        return `
          <li class="exercise-row skipped" data-exercise-id="${it.id}">
            <div class="exercise-row-main">
              <div class="exercise-name">${escapeHtml(view.name)}</div>
              <div class="exercise-meta">Fuera hoy por tiempo · se guarda como pendiente</div>
            </div>
            <div class="exercise-row-actions"><div class="exercise-progress">${done}/0</div></div>
          </li>
        `;
      }
      const complete = done >= sets;
      const custom = todayCustom(plan.settings, it.id);
      const reps = custom ? custom : view;
      const tags = [];
      if (custom) tags.push(`<span class="swap-tag">✏️ solo hoy</span>`);
      if (exercises.find((x) => x.id === it.id)?.onlyDate) tags.push(`<span class="swap-tag">➕ solo hoy</span>`);
      const ss = supersetPartner(exercises.find((x) => x.id === it.id), exercises);
      if (it.boost && !trimmed && !custom) tags.push(`<button class="boost-tag boost-btn" data-boost-id="${it.id}" aria-label="+${it.boost} serie por tus días: qué es">+${it.boost} por tus días</button>`);
      if (carry) tags.push(`<span class="boost-tag">+${carry} pendiente${carry === 1 ? "" : "s"}</span>`);
      if (trimmed && sets < it.sets) tags.push(`<span class="swap-tag">⏱️ ${it.sets} → ${sets - carry}</span>`);
      return `
        <li class="exercise-row ${complete ? "complete" : done > 0 ? "partial" : ""} ${ss ? "ss-member" : ""}" data-exercise-id="${it.id}">
          <div class="exercise-row-main">
            ${ss ? `<div class="ss-tag">🔗 Superserie con ${escapeHtml(effectiveExercise(ss.partner).name)}</div>` : ""}
            <div class="exercise-name">${escapeHtml(view.name)}${
        view.isSwapped ? ' <span class="swap-tag">🔁 hoy</span>' : ""
      }</div>
            <div class="exercise-meta">${sets}×${repsText(reps.repsLow, reps.repsHigh, measureOf(view))} ${tags.join(" ")}${
        view.note ? " · " + escapeHtml(view.note) : ""
      }</div>
            ${view.isSwapped ? `<div class="exercise-meta">en vez de ${escapeHtml(view.originalName)}</div>` : ""}
          </div>
          <div class="exercise-row-actions">
            <button class="row-icon-btn" data-alt-id="${it.id}" title="Cambiar ejercicio">🔄</button>
            <div class="exercise-progress">${done}/${sets}</div>
          </div>
        </li>
      `;
    })
  );

  container.innerHTML = `
    ${
      plan.weekQuestionPending
        ? `<div class="week-card">
             <div class="week-card-title">👋 Nueva semana</div>
             <p class="hint">¿Cuántos días vas a poder entrenar esta semana?</p>
             ${weekDaysChipsHtml(plan)}
           </div>`
        : weekBlockCardHtml(plan)
    }
    ${todayHeroHtml(
      plan,
      zonesForExercises(exercises.map((ex) => effectiveExercise(ex).name)),
      exercises.length > 0 && plan.status !== "finished" && plan.trainedToday, // "Hemos terminado" solo tras la primera serie
      exercises.length && plan.status !== "finished" ? { minutes, version: session?.sets ? session.minutes : null } : null,
      cardioToday
    )}
    ${jointHere ? jointBannerHtml(joint, exercises) : ""}
    ${plan.status === "finished" ? "" : pendingCardHtml(plan.settings, items) + pendingUndoHtml(plan.settings)}
    ${
      exercises.length
        ? `<ul class="exercise-list">${rows.join("")}</ul>
           ${plan.status === "finished" ? "" : `<button class="link-btn add-exercise-today" id="add-exercise-today">+ Añadir ejercicio</button>`}${
            plan.status === "finished" || plan.settings.swipeHintSeen ? "" : `<p class="hint swipe-hint">👈 Desliza un ejercicio para quitarlo hoy · mantenlo pulsado para más opciones.</p>`
          }`
        : plan.dayId
        ? `<p class="hint">Este día no tiene ejercicios.</p><button class="secondary-btn" id="add-exercise-today">+ Añadir ejercicio</button>`
        : ""
    }
  `;

  const rerender = () => renderWorkoutView(container);

  const heroTime = exercises.length && plan.status !== "finished" ? { minutes, version: session?.sets ? session.minutes : null } : null;
  startClockTicker();
  document.getElementById("start-workout-btn")?.addEventListener("click", async () => {
    await startWorkoutClock();
    renderWorkoutView(container);
  });
  document.getElementById("hero-more").addEventListener("click", () =>
    openTodayOptions(plan, {
      time: heroTime,
      onTime: () => openTimeSheet(items, (id) => items.find((it) => it.id === id)?.name, rerender, Boolean(session?.sets)),
      onChanged: rerender,
    })
  );
  bindPendingCard(items, rerender);
  bindPendingUndo(rerender);

  const trainAnyway = document.getElementById("train-anyway-btn");
  if (trainAnyway) {
    trainAnyway.addEventListener("click", async () => {
      const settings = await DB.get("settings", "main");
      settings.suggestedDayOverride = plan.scheduledDayId;
      await DB.put("settings", settings);
      rerender();
    });
  }

  bindWeekBlockCard(plan, rerender);
  container.querySelectorAll(".week-card [data-week-days]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await saveDaysThisWeek(Number(btn.dataset.weekDays), plan.weekStart);
      rerender();
    });
  });

  container.querySelectorAll(".exercise-row").forEach((row) => {
    row.addEventListener("click", () => {
      if (row._swiped) return;
      workoutState.activeExerciseId = Number(row.dataset.exerciseId);
      armBackTrap();
      rerender();
    });
    if (!row.classList.contains("skipped") && plan.status !== "finished") {
      bindSwipeToSkip(row, async () => {
        await setSkippedToday(Number(row.dataset.exerciseId), true);
        const settings = await DB.get("settings", "main");
        if (!settings.swipeHintSeen) {
          settings.swipeHintSeen = true;
          await DB.put("settings", settings);
        }
        rerender();
      });
    }
    // Mantener pulsado: editar, cambiar, quitar hoy o eliminar.
    bindLongPress(row, () => {
      const it = items.find((x) => x.id === Number(row.dataset.exerciseId));
      openExerciseRowMenu(exercises.find((x) => x.id === it.id), it, setsToday(it), plan.settings, rerender, exercises);
    });
  });
  document.getElementById("add-exercise-today")?.addEventListener("click", () => openAddExerciseSheet(plan.dayId, rerender));
  bindBoostTags(container, rerender);
  document.getElementById("joint-cant")?.addEventListener("click", async () => {
    if (!confirm("¿No puedes ir hoy? Se avisa al grupo y vuelves a tu rutina normal.")) return;
    await cancelJointToday();
    rerender();
  });
  container.querySelectorAll("[data-unskip]").forEach((btn) =>
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      await setSkippedToday(Number(btn.dataset.unskip), false);
      rerender();
    })
  );

  container.querySelectorAll(".row-icon-btn[data-alt-id]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const ex = exercises.find((x) => x.id === Number(btn.dataset.altId));
      openAlternativesSheet(ex, rerender);
    });
  });

  const finishBtn = document.getElementById("finish-day-btn");
  if (finishBtn) {
    finishBtn.addEventListener("click", async () => {
      if (finishBtn.disabled) return;
      if (!plan.trainedToday) {
        alert("Aún no has apuntado ninguna serie hoy. Registra lo que hagas y luego dale a terminar.");
        return;
      }
      finishBtn.disabled = true;
      await finishDay(plan.dayId, today, rerender);
    });
  }
}

const PLATES = { kg: [25, 20, 15, 10, 5, 2.5, 1.25, 0.5], lb: [45, 35, 25, 10, 5, 2.5] };
const fmtPlateNum = (n) => (Math.round(n * 100) / 100).toLocaleString("es-ES");

// Discos que hay en tu gym ({ kg: [...], lb: [...] }, de Ajustes) y como se
// ven: "plates" = los discos (20 + 5) o "total" = solo lo que va por lado.
let gymPlates = null;
let plateDisplay = "plates";
function setPlateSettings(settings) {
  gymPlates = settings?.gymPlates || null;
  plateDisplay = settings?.plateDisplay === "total" ? "total" : "plates";
}

function availablePlates() {
  const list = gymPlates?.[wUnit()];
  return (list && list.length ? list : PLATES[wUnit()]).slice().sort((a, b) => b - a);
}

/** Discos para un lado con los que hay: los menos posibles que den el peso
 * exacto o, si no se puede, lo mas cerca por debajo. { plates, rest }. */
function splitPlates(side, plates) {
  const U = 4; // cuartos (0,25) para que 1,25 o 0,5 sean enteros
  // Hacia abajo: nunca discos que pasen del peso puesto.
  const target = Math.floor(side * U + 1e-9);
  const units = plates.map((p) => Math.round(p * U)).filter((p) => p > 0);
  const best = new Array(target + 1).fill(Infinity);
  const from = new Array(target + 1).fill(-1);
  best[0] = 0;
  for (let w = 1; w <= target; w++) {
    for (const p of units) {
      if (p <= w && best[w - p] + 1 < best[w]) {
        best[w] = best[w - p] + 1;
        from[w] = p;
      }
    }
  }
  let w = target;
  while (w > 0 && best[w] === Infinity) w--;
  const out = [];
  for (let x = w; x > 0; x -= from[x]) out.push(from[x] / U);
  return { plates: out.sort((a, b) => b - a), rest: Math.round((side - w / U) * 100) / 100 };
}

/** "🏋️ Por lado: 20 + 5 + 1,25" (o "🏋️ 26,25 kg por lado") para lo apuntado
 * (solo discos, en la unidad elegida), con los discos de tu gym. */
function platesText(total) {
  const side = total / 2;
  if (plateDisplay === "total") return `🏋️ ${fmtPlateNum(side)} ${wUnit()} por lado`;
  const { plates, rest } = splitPlates(side, availablePlates());
  if (!plates.length) return `🏋️ ${fmtPlateNum(side)} ${wUnit()} por lado (no tienes disco tan pequeño)`;
  return `🏋️ Por lado: ${plates.map(fmtPlateNum).join(" + ")}${rest > 0.01 ? ` <span class="hint">(+${fmtPlateNum(rest)} sin disco)</span>` : ""}`;
}

/** Series de calentamiento hacia el peso de trabajo (no se apuntan).
 * work = lo que se apunta (discos), base = barra/carro, ambos en la unidad elegida. */
function warmupHtml(work, base, plateLoaded, open, compound = true) {
  if (!(work > 0)) return "";
  const total = work + base;
  const step = wUnit() === "lb" ? 5 : 2.5;
  const light = kgToUnit(40) > total;
  const scheme = !compound ? [[0.5, 12]] : light ? [[0.5, 10], [0.75, 5]] : [[0.4, 10], [0.6, 6], [0.8, 3]];
  const rows = scheme.map(([pct, reps]) => {
    const t = Math.round((total * pct) / step) * step;
    const plates = Math.max(0, t - base);
    const what =
      base > 0 && plates <= 0
        ? `Solo la barra (${fmtPlateNum(base)} ${wUnit()})`
        : `${fmtPlateNum(plates)} ${wUnit()}${plateLoaded ? ` · ${platesText(plates).replace("🏋️ ", "")}` : ""}`;
    return `<div class="warmup-row"><span>${what}</span><strong>× ${reps}</strong></div>`;
  });
  return `
    <details class="warmup-box" ${open ? "open" : ""}>
      <summary>🔥 Calentamiento (${scheme.length === 1 ? "1 serie suave" : `${scheme.length} series suaves`})</summary>
      ${rows.join("")}
      <p class="hint">Antes de tu primera serie, sin llegar al fallo y descansando ~1 min. No se apuntan.</p>
    </details>`;
}

/** Mejor serie de una lista (1RM estimado; sin peso, la de mas reps).
 * Devuelve { kind, value, set } o null. */
function bestSetOf(sets, base) {
  let best = null;
  for (const s of sets) {
    const sc = setScore(s.segments, base);
    if (!best || (sc.kind === best.kind ? sc.value > best.value : sc.kind === "load")) best = { ...sc, set: s };
  }
  return best;
}

/** Hoja del "Objetivo ✏️": series y reps solo para hoy, o cambiarlo en la
 * rutina para siempre (con descanso, nombre...). */
function openTodayObjectiveSheet(rawExercise, exercise, hasCustom, onSaved) {
  const v = { sets: exercise.plannedSets, repsLow: exercise.repsLow, repsHigh: exercise.repsHigh };
  const timed = measureOf(exercise.isSwapped ? exercise : rawExercise) === "time";
  const limits = timed ? { sets: [1, 10], repsLow: [5, 600], repsHigh: [5, 600] } : { sets: [1, 10], repsLow: [1, 50], repsHigh: [1, 50] };
  const step = (k) => (timed && k !== "sets" ? 5 : 1);
  const overlay = openSheetOverlay(`<div class="sheet" id="objective-sheet"></div>`);
  const el = overlay.querySelector("#objective-sheet");
  const row = (key, label) => `
    <div class="stepper-row">
      <span class="stepper-title">${label}</span>
      <div class="stepper">
        <button class="stepper-btn" data-k="${key}" data-d="-1">−</button>
        <span class="stepper-value">${v[key]}</span>
        <button class="stepper-btn" data-k="${key}" data-d="1">+</button>
      </div>
    </div>`;
  function paint() {
    el.innerHTML = `
      <div class="sheet-title">Objetivo de hoy</div>
      <p class="hint">${escapeHtml(exercise.name)} · solo cambia hoy; mañana vuelve a lo de tu rutina.</p>
      <div class="objective-steppers">${row("sets", "Series")}${row("repsLow", timed ? "Seg. mín." : "Reps mín.")}${row("repsHigh", timed ? "Seg. máx." : "Reps máx.")}</div>
      <button class="primary-btn" id="obj-today">Guardar solo para hoy</button>
      ${hasCustom ? `<button class="secondary-btn" id="obj-reset">↩️ Volver a lo de la rutina</button>` : ""}
      <button class="secondary-btn" id="obj-always">✏️ Cambiarlo en la rutina (siempre)</button>
      <button class="secondary-btn" id="obj-close">Cerrar</button>`;
    el.querySelectorAll("[data-k]").forEach((btn) =>
      btn.addEventListener("click", () => {
        const k = btn.dataset.k;
        const [min, max] = limits[k];
        v[k] = Math.min(max, Math.max(min, v[k] + Number(btn.dataset.d) * step(k)));
        if (k === "repsLow" && v.repsHigh < v.repsLow) v.repsHigh = v.repsLow;
        if (k === "repsHigh" && v.repsLow > v.repsHigh) v.repsLow = v.repsHigh;
        paint();
      })
    );
    el.querySelector("#obj-close").addEventListener("click", () => overlay.remove());
    el.querySelector("#obj-today").addEventListener("click", async () => {
      await setTodayCustom(rawExercise.id, { ...v });
      overlay.remove();
      onSaved();
    });
    el.querySelector("#obj-reset")?.addEventListener("click", async () => {
      await setTodayCustom(rawExercise.id, null);
      overlay.remove();
      onSaved();
    });
    el.querySelector("#obj-always").addEventListener("click", () => {
      overlay.remove();
      openExerciseEditSheet(rawExercise, rawExercise.dayId, onSaved);
    });
  }
  paint();
}

/** "8-12" o "10" si el minimo y el maximo son iguales ("30-40 s" en los de tiempo). */
function repsText(low, high, measure) {
  return (low === high ? `${low}` : `${low}-${high}`) + (measure === "time" ? " s" : "");
}

// --- "+1 por tus dias": que es y como quitarlo ---
function bindBoostTags(container, onChanged) {
  container.querySelectorAll("[data-boost-id]").forEach((b) =>
    b.addEventListener("click", (e) => {
      e.stopPropagation(); // que no abra el ejercicio
      openBoostSheet(Number(b.dataset.boostId), b.textContent.trim(), onChanged);
    })
  );
}

async function openBoostSheet(exerciseId, tag, onChanged) {
  const ex = await DB.get("exercises", exerciseId);
  const settings = await DB.get("settings", "main");
  const groups = primaryGroupsOf(ex.name).join(", ") || "este músculo";
  const overlay = openSheetOverlay(`
    <div class="sheet">
      <div class="sheet-title">${escapeHtml(tag)}</div>
      <p>Con los <strong>${settings.training.daysPerWeek} días</strong> que entrenas a la semana, ${escapeHtml(groups)} se quedaba corto de las series que se recomiendan por semana. Por eso la app suma series a <strong>${escapeHtml(ex.name)}</strong>, todas las semanas mientras entrenes esos días.</p>
      <p class="hint">No es obligatorio: si prefieres hacer tus series de siempre, quítalo.</p>
      <div class="sheet-options">
        <button class="secondary-btn burger-item" data-boost-off="one">Quitarlo en este ejercicio<span class="hint burger-sub">Si hay otro ejercicio de ${escapeHtml(groups)}, se lo pasa a ese; si no, se queda sin él</span></button>
        <button class="secondary-btn burger-item" data-boost-off="all">Quitar el ajuste en toda la rutina<span class="hint burger-sub">Haces tus series tal cual, sin series extra por tus días</span></button>
      </div>
      <p class="hint">Se vuelve a activar en el ⚙️ del ejercicio o en Rutina → Editar rutina → Programa.</p>
      <button class="secondary-btn" id="boost-close">Dejarlo</button>
    </div>`);
  overlay.querySelector("#boost-close").addEventListener("click", () => overlay.remove());
  overlay.querySelectorAll("[data-boost-off]").forEach((b) =>
    b.addEventListener("click", async () => {
      const s = await DB.get("settings", "main");
      if (b.dataset.boostOff === "all") s.training.autoVolume = false;
      else s.training.noBoost = [...new Set([...(s.training.noBoost || []), exerciseId])];
      await DB.put("settings", s);
      overlay.remove();
      onChanged();
    })
  );
}

// --- Con quien entrenas ---
/** Companeros con los que ya has entrenado (los mas frecuentes primero). */
async function knownPartners() {
  const count = new Map();
  for (const s of await DB.getAll("sessions")) if (s.partner) count.set(s.partner, (count.get(s.partner) || 0) + 1);
  return [...count.entries()].sort((a, b) => b[1] - a[1]).map(([n]) => n);
}

/** Cuanto soleis tardar juntos: media de ese dia de la rutina con esa
 * persona (o de todos los dias con ella si aun no habeis hecho ese). */
async function partnerEstimate(dayId, partner) {
  const withThem = (await DB.getAll("sessions")).filter((s) => s.partner === partner && s.durationSec > 0);
  const sameDay = withThem.filter((s) => s.dayId === dayId);
  const list = sameDay.length ? sameDay : withThem;
  if (!list.length) return null;
  return { minutes: Math.round(list.reduce((a, s) => a + s.durationSec, 0) / list.length / 60), times: list.length, sameDay: sameDay.length > 0 };
}

async function partnerNoteFor(plan) {
  const partner = todaySession(plan.settings)?.partner;
  if (!partner) return "";
  const est = plan.dayId ? await partnerEstimate(plan.dayId, partner) : null;
  return `👥 Con ${escapeHtml(partner)}${
    est ? ` · soléis tardar ~${est.minutes} min${est.sameDay ? "" : " (otros días)"}` : " · aún no hay tiempos juntos"
  }`;
}

/** Elegir con quien entrenas hoy (o solo). */
async function openPartnerSheet(onChanged) {
  const settings = await DB.get("settings", "main");
  const current = todaySession(settings)?.partner || null;
  const names = await knownPartners();
  const overlay = openSheetOverlay(`
    <div class="sheet">
      <div class="sheet-title">👥 ¿Con quién entrenas hoy?</div>
      <div class="choice-row">
        <button class="choice-chip ${current ? "" : "active"}" data-partner="">Solo</button>
        ${names.map((n) => `<button class="choice-chip ${n === current ? "active" : ""}" data-partner="${escapeHtml(n)}">${escapeHtml(n)}</button>`).join("")}
      </div>
      <div class="plate-add">
        <input type="text" id="partner-new" class="note-input" maxlength="24" placeholder="Otro nombre" aria-label="Nombre de con quien entrenas" />
        <button class="secondary-btn" id="partner-add">Añadir</button>
      </div>
      <p class="hint">Se guarda solo en tu móvil. Con el tiempo la app sabe cuánto tardáis juntos en cada día.</p>
      <button class="secondary-btn" id="partner-close">Cerrar</button>
    </div>`);
  const choose = async (name) => {
    await updateTodaySession((s) => {
      if (name) s.partner = name;
      else delete s.partner;
    });
    overlay.remove();
    onChanged();
  };
  overlay.querySelector("#partner-close").addEventListener("click", () => overlay.remove());
  overlay.querySelectorAll("[data-partner]").forEach((b) => b.addEventListener("click", () => choose(b.dataset.partner || null)));
  overlay.querySelector("#partner-add").addEventListener("click", () => {
    const name = overlay.querySelector("#partner-new").value.trim().slice(0, 24);
    if (name) choose(name);
  });
}

/** Superserie: dos ejercicios del dia (los que quieras, en cualquier orden)
 * se hacen uno detras de otro y se descansa al final de los dos. Cada uno
 * guarda el id del otro en `supersetWith`. (Las antiguas, `superset: true`,
 * eran con el siguiente.) Devuelve { partner } o null. */
function supersetPartner(exercise, dayExercises) {
  if (!exercise) return null;
  let partner = exercise.supersetWith ? dayExercises.find((e) => e.id === exercise.supersetWith) : null;
  if (!partner) partner = dayExercises.find((e) => e.supersetWith === exercise.id) || null;
  if (!partner) {
    const i = dayExercises.findIndex((e) => e.id === exercise.id);
    if (i >= 0 && exercise.superset && dayExercises[i + 1]) partner = dayExercises[i + 1];
    else if (i > 0 && dayExercises[i - 1].superset) partner = dayExercises[i - 1];
  }
  return partner ? { partner } : null;
}

/** Junta dos ejercicios en superserie (deshace las que tuvieran antes). */
async function setSuperset(aId, bId) {
  const all = await DB.getAll("exercises");
  for (const ex of all) {
    const touched = ex.id === aId || ex.id === bId || ex.supersetWith === aId || ex.supersetWith === bId;
    if (!touched) continue;
    delete ex.superset;
    ex.supersetWith = ex.id === aId ? bId : ex.id === bId ? aId : null;
    if (!ex.supersetWith) delete ex.supersetWith;
    await DB.put("exercises", ex);
  }
  await markRoutineCustomized();
}

/** Deshace la superserie de un ejercicio (y la de su pareja). */
async function clearSuperset(exId, partnerId) {
  for (const id of [exId, partnerId]) {
    const ex = await DB.get("exercises", id);
    if (!ex) continue;
    delete ex.superset;
    delete ex.supersetWith;
    await DB.put("exercises", ex);
  }
  await markRoutineCustomized();
}

/** Elegir con que ejercicio del dia hacer la superserie. */
function openSupersetPicker(rawExercise, dayExercises, onChanged) {
  const others = dayExercises.filter((e) => e.id !== rawExercise.id);
  const overlay = openSheetOverlay(`
    <div class="sheet">
      <div class="sheet-title">🔗 Superserie con…</div>
      <p class="hint">${escapeHtml(effectiveExercise(rawExercise).name)} y el que elijas, uno detrás de otro (en el orden que quieras) y el descanso al final de los dos.</p>
      <div class="sheet-options">
        ${others
          .map((e) => {
            const busy = supersetPartner(e, dayExercises);
            return `<button class="secondary-btn burger-item" data-ss="${e.id}">${escapeHtml(effectiveExercise(e).name)}${
              busy ? `<span class="hint burger-sub">Ahora va con ${escapeHtml(effectiveExercise(busy.partner).name)} (se cambia)</span>` : ""
            }</button>`;
          })
          .join("")}
      </div>
      <button class="secondary-btn" id="ss-close">Cerrar</button>
    </div>`);
  overlay.querySelector("#ss-close").addEventListener("click", () => overlay.remove());
  overlay.querySelectorAll("[data-ss]").forEach((btn) =>
    btn.addEventListener("click", async () => {
      await setSuperset(rawExercise.id, Number(btn.dataset.ss));
      overlay.remove();
      onChanged();
    })
  );
}

/** Anadir un ejercicio desde Entrenar: solo hoy o para siempre en este dia. */
function openAddExerciseSheet(dayId, onChanged) {
  const overlay = openSheetOverlay(`
    <div class="sheet">
      <div class="sheet-title">+ Añadir ejercicio</div>
      <div class="sheet-options">
        <button class="secondary-btn burger-item" data-add="today">📅 Solo hoy<span class="hint burger-sub">Por si te animas a hacer algo más. Mañana ya no sale</span></button>
        <button class="secondary-btn burger-item" data-add="always">📌 Para siempre<span class="hint burger-sub">Se queda en ${escapeHtml(dayLabel(dayId))} de tu rutina</span></button>
      </div>
      <button class="secondary-btn" id="add-close">Cerrar</button>
    </div>`);
  overlay.querySelector("#add-close").addEventListener("click", () => overlay.remove());
  overlay.querySelectorAll("[data-add]").forEach((btn) =>
    btn.addEventListener("click", () => {
      overlay.remove();
      openExerciseEditSheet(null, dayId, onChanged, { onlyToday: btn.dataset.add === "today" });
    })
  );
}

async function supersetHasSetsLeft(ex, settings) {
  const boosts = await weeklySetBoosts(settings.training);
  const planned = sessionSetsFor(ex.id, effectivePlannedSets(effectiveExercise(ex).plannedSets, ex.id, boosts, comebackActive(settings.training)), settings);
  return (await getTodaySets(ex.id, todayISO())).length < planned;
}

/** Mantener pulsado ~0,5 s (o clic derecho en el ordenador). Si se mueve el
 * dedo (scroll o deslizar) se cancela. */
function bindLongPress(row, onLongPress) {
  let timer = null;
  let startX = 0;
  let startY = 0;
  let firedAt = 0;
  const fire = () => {
    if (Date.now() - firedAt < 800) return;
    firedAt = Date.now();
    row._swiped = true; // que el "click" de al soltar no abra el ejercicio
    setTimeout(() => (row._swiped = false), 600);
    if (navigator.vibrate) navigator.vibrate(30);
    onLongPress();
  };
  row.addEventListener("touchstart", (e) => {
    startX = e.touches[0].clientX;
    startY = e.touches[0].clientY;
    clearTimeout(timer);
    timer = setTimeout(fire, 500);
  }, { passive: true });
  row.addEventListener("touchmove", (e) => {
    if (Math.abs(e.touches[0].clientX - startX) > 8 || Math.abs(e.touches[0].clientY - startY) > 8) clearTimeout(timer);
  }, { passive: true });
  row.addEventListener("touchend", () => clearTimeout(timer));
  row.addEventListener("touchcancel", () => clearTimeout(timer));
  row.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    clearTimeout(timer);
    fire();
  });
}

/** Menu de un ejercicio de hoy (al mantenerlo pulsado). */
function openExerciseRowMenu(rawExercise, it, setsToday, settings, onChanged, dayExercises = []) {
  const skipped = isSkippedToday(settings, it.id);
  const ssInfo = supersetPartner(rawExercise, dayExercises);
  const canPair = dayExercises.length > 1;
  const custom = todayCustom(settings, it.id);
  const overlay = openSheetOverlay(`
    <div class="sheet">
      <div class="sheet-title">${escapeHtml(it.view.name)}</div>
      <div class="sheet-options">
        <button class="secondary-btn burger-item" data-menu="today">✏️ Series y reps solo hoy<span class="hint burger-sub">Mañana vuelve a lo de tu rutina</span></button>
        <button class="secondary-btn burger-item" data-menu="edit">🛠️ Editar en la rutina<span class="hint burger-sub">Series, reps, descanso, nombre o nota, para siempre</span></button>
        <button class="secondary-btn burger-item" data-menu="swap">🔄 Cambiar ejercicio<span class="hint burger-sub">Por una alternativa o el que quieras</span></button>
        ${
          ssInfo
            ? `<button class="secondary-btn burger-item" data-menu="unsuperset">✂️ Quitar superserie<span class="hint burger-sub">Con ${escapeHtml(effectiveExercise(ssInfo.partner).name)}</span></button>`
            : canPair
            ? `<button class="secondary-btn burger-item" data-menu="superset">🔗 Hacer superserie<span class="hint burger-sub">Con el ejercicio de hoy que quieras: uno detrás de otro y el descanso al final</span></button>`
            : ""
        }
        <button class="secondary-btn burger-item" data-menu="skip">${skipped ? "↩️ Recuperarlo hoy" : "🚫 Quitarlo solo hoy"}</button>
        <button class="secondary-btn burger-item danger-item" data-menu="delete">🗑️ Eliminar de la rutina<span class="hint burger-sub">Las series ya hechas se quedan en el historial</span></button>
      </div>
      <button class="secondary-btn" id="menu-close">Cerrar</button>
    </div>
  `);
  overlay.querySelector("#menu-close").addEventListener("click", () => overlay.remove());
  overlay.querySelectorAll("[data-menu]").forEach((btn) =>
    btn.addEventListener("click", async () => {
      const opt = btn.dataset.menu;
      if (opt === "delete" && !confirm(`¿Eliminar "${it.view.name}" de la rutina? Las series ya registradas se quedan en el historial.`)) return;
      overlay.remove();
      if (opt === "today") {
        const view = { ...it.view, plannedSets: setsToday, ...(custom ? { repsLow: custom.repsLow, repsHigh: custom.repsHigh } : {}) };
        openTodayObjectiveSheet(rawExercise, view, Boolean(custom), onChanged);
      } else if (opt === "edit") openExerciseEditSheet(rawExercise, rawExercise.dayId, onChanged);
      else if (opt === "swap") openAlternativesSheet(rawExercise, onChanged);
      else if (opt === "superset") openSupersetPicker(rawExercise, dayExercises, onChanged);
      else if (opt === "unsuperset") {
        await clearSuperset(rawExercise.id, ssInfo.partner.id);
        onChanged();
      }
      else if (opt === "skip") {
        await setSkippedToday(it.id, !skipped);
        onChanged();
      } else if (opt === "delete") {
        await DB.delete("exercises", it.id);
        await markRoutineCustomized();
        onChanged();
      }
    })
  );
}

/** Deslizar una fila de ejercicio a la izquierda: se ve "🚫 Hoy no" detras y,
 * si se suelta pasado el umbral, se quita solo hoy. */
function bindSwipeToSkip(row, onSkip) {
  const THRESHOLD = 90;
  let startX = 0;
  let startY = 0;
  let dx = 0;
  let dragging = false;
  let decided = false;
  const main = document.createElement("div");
  main.className = "swipe-content";
  while (row.firstChild) main.appendChild(row.firstChild);
  const back = document.createElement("div");
  back.className = "swipe-back";
  back.textContent = "🚫 Hoy no";
  row.classList.add("swipeable");
  row.append(back, main);

  row.addEventListener("touchstart", (e) => {
    startX = e.touches[0].clientX;
    startY = e.touches[0].clientY;
    dx = 0;
    dragging = false;
    decided = false;
    row._swiped = false;
    main.style.transition = "none";
  }, { passive: true });
  row.addEventListener("touchmove", (e) => {
    const mx = e.touches[0].clientX - startX;
    const my = e.touches[0].clientY - startY;
    if (!decided) {
      if (Math.abs(mx) < 8 && Math.abs(my) < 8) return;
      // Solo si es horizontal hacia la izquierda; si no, se deja hacer scroll.
      decided = true;
      dragging = mx < 0 && Math.abs(mx) > Math.abs(my);
    }
    if (!dragging) return;
    dx = Math.min(0, mx);
    main.style.transform = `translateX(${dx}px)`;
    row.classList.toggle("swipe-armed", dx < -THRESHOLD);
  }, { passive: true });
  row.addEventListener("touchend", () => {
    if (!dragging) return;
    row._swiped = true;
    main.style.transition = "transform 0.2s";
    if (dx < -THRESHOLD) {
      main.style.transform = "translateX(-100%)";
      setTimeout(onSkip, 180);
    } else {
      main.style.transform = "";
      row.classList.remove("swipe-armed");
      setTimeout(() => (row._swiped = false), 50);
    }
  });
}

/** Empieza el cronometro del entreno de hoy (si no estaba ya). */
async function startWorkoutClock(at = Date.now()) {
  const settings = await DB.get("settings", "main");
  if (workoutClockOf(settings)) return;
  settings.workoutClock = { date: todayISO(), startedAt: at };
  window.workoutStartedAt = at;
  await DB.put("settings", settings);
}

/** Cierra la sesion de hoy: la guarda en `sessions` (para que salga marcada
 * como completada en el Historial) y muestra un resumen. Las series ya
 * estaban guardadas desde que se registro cada una; esto solo anade el
 * cierre explicito. */
async function finishDay(dayId, date, onDone) {
  const allSets = await DB.getAll("sets");
  const todaySets = allSets.filter((s) => s.date === date);
  const exerciseIds = new Set(todaySets.map((s) => s.exerciseId));
  // Duracion: desde que se pulso Empezar (o la primera serie) hasta ahora.
  const startSettings = await DB.get("settings", "main");
  const clock = startSettings.workoutClock?.date === date ? startSettings.workoutClock : null;
  const firstTs = todaySets.map((s) => Date.parse(s.startedAt || s.timestamp)).sort((a, b) => a - b)[0];
  const startedAt = clock?.startedAt ?? firstTs ?? Date.now();
  const durationSec = Math.round((Date.now() - startedAt) / 1000);

  await DB.put("sessions", {
    id: `${dayId}_${date}`,
    dayId,
    date,
    finishedAt: new Date().toISOString(),
    setCount: todaySets.length,
    exerciseCount: exerciseIds.size,
    startedAt: new Date(startedAt).toISOString(),
    durationSec,
    partner: todaySession(startSettings)?.partner || null,
  });

  const settings = await DB.get("settings", "main");
  // Lo que se ha quedado sin hacer hoy pasa a ser el pendiente de esos musculos.
  const boosts = await weeklySetBoosts(settings.training);
  const comeback = comebackActive(settings.training);
  const session = todaySession(settings);
  const dayItems = (await getDayExercises(dayId)).map((ex) => {
    const view = effectiveExercise(ex);
    // Solo lo que tocaba de tu rutina: las series pendientes que aceptaste
    // hoy y no hiciste se pierden (no se arrastran otra vez).
    const planned = effectivePlannedSets(view.plannedSets, ex.id, boosts, comeback);
    return { name: view.name, planned, done: todaySets.filter((s) => s.exerciseId === ex.id).length };
  });
  pendingFromDay(settings, dayItems);
  settings.dayFinished = true;
  delete settings.workoutClock;
  window.workoutStartedAt = null;
  delete settings.setClock;
  await DB.put("settings", settings);
  syncAllLeagues(); // sube las marcas nuevas a las ligas (si hay conexion)
  autoCloudBackup({ force: true }); // copia en la nube (si esta activada)

  await showWorkoutComplete({ dayId, date, durationSec, onClose: onDone, onHistory: () => switchToView("history"), partner: todaySession(startSettings)?.partner || null });
}

async function renderLogSetScreen(container, exerciseId) {
  const rawExercise = await DB.get("exercises", exerciseId);
  const exercise = effectiveExercise(rawExercise);
  const today = todayISO();
  const todaySets = await getTodaySets(exerciseId, today);
  const settings = await DB.get("settings", "main");
  setPlateSettings(settings);
  const inCut = isInCut(settings);
  window.workoutStartedAt = workoutClockOf(settings)?.startedAt || null;
  // Series de hoy: las del ejercicio + el ajuste al volumen de la semana,
  // y una menos en modo "vuelvo tras un paron".
  const boosts = await weeklySetBoosts(settings.training);
  const boostExtra = boosts.get(exerciseId) || 0;
  exercise.plannedSets = effectivePlannedSets(exercise.plannedSets, exerciseId, boosts, comebackActive(settings.training));
  // Recorte por tiempo de hoy / series pendientes sumadas (si se quito por
  // tiempo pero se abre igualmente, se deja hacer con sus series normales).
  const sessionSets = sessionSetsFor(exerciseId, exercise.plannedSets, settings);
  if (sessionSets > 0) exercise.plannedSets = sessionSets;
  // Series/reps cambiadas solo para hoy.
  const custom = todayCustom(settings, exerciseId);
  if (custom) Object.assign(exercise, { repsLow: custom.repsLow, repsHigh: custom.repsHigh });
  // Peso y reps, solo reps o tiempo (segundos con cronometro).
  const measure = measureOf(exercise);
  const withWeight = measure === "weight";
  const timed = measure === "time";
  // Kg de la barra/maquina que se suman a lo apuntado (solo discos).
  const base = baseWeightFor(exercise.name, equipmentBaseFor(settings));
  const hintInfo = weightHintInfo(exercise.name, equipmentBaseFor(settings));
  // Historial por nombre (el ejercicio de hoy, aunque sea un sustituto).
  const history = await loadExerciseHistory(exercise.name, today);
  const lastSession = history.sessions[0] || null;
  const previousSets = lastSession ? lastSession.sets : [];
  // Aviso del peso: en ejercicios con barra o carro sale hasta que se da el OK
  // (o se pone el peso propio); en el resto, solo la primera vez.
  const baseKeyName = canonicalExerciseName(exercise.name).toLowerCase();
  const showWeightNotice = hintInfo.ok
    ? !settings.equipmentConfirmed?.[baseKeyName]
    : !hintInfo.canSet && !history.sessions.length && !todaySets.length;
  const advice = suggestForToday(exercise, history, { inCut, base, measure });
  const posNote = positionNote(history);
  const laterBy = lastSession && lastSession.position ? history.todayPosition - lastSession.position : 0;
  const setNumber = todaySets.length + 1;
  const extraKey = extraSetsKey(exerciseId, today);
  const targetSets = exercise.plannedSets + (extraSetsRequested[extraKey] || 0);
  const isComplete = todaySets.length >= targetSets;

  const dayExercises = await getDayExercises(rawExercise.dayId);
  const superset = supersetPartner(rawExercise, dayExercises);
  const currentIndex = dayExercises.findIndex((e) => e.id === exerciseId);
  const nextExercise = dayExercises[currentIndex + 1] || null;

  // Discos por lado (ejercicios de barra o de cargar discos) y calentamiento
  // (antes de la primera serie de un ejercicio grande).
  // Discos a dos lados: lo que digas tu en ⚙️ del ejercicio o, si no, lo que asume la app.
  const plateLoaded = typeof rawExercise.plateLoaded === "boolean" ? rawExercise.plateLoaded : Boolean(baseInfo(exercise.name));
  // Calentamiento en todos (plegado): tu decides si lo haces.
  const showWarmup = todaySets.length === 0 && withWeight;

  // Tu PR (mejor serie de siempre, contando las de hoy).
  const pr = bestSetOf([...history.sessions.flatMap((x) => x.sets), ...todaySets], base);

  const previousForThisSet = previousSets[setNumber - 1];
  const lastKnown = previousForThisSet || previousSets[previousSets.length - 1];

  // Nota de la serie: se conserva aunque se repinte la pantalla (+/-).
  const noteDraft = { open: false, value: "" };

  // Valores de partida: la serie anterior de hoy si ya hay; si no, el peso
  // sugerido (si toca subir) o lo de la ultima vez.
  const lastToday = todaySets[todaySets.length - 1];
  let start;
  if (lastToday) start = lastToday.segments[0];
  else if (advice.suggestedWeight) start = { reps: exercise.repsLow, weight: advice.suggestedWeight };
  else if (lastKnown) start = lastKnown.segments[0];
  else start = { reps: exercise.repsLow, weight: wUnit() === "lb" ? storeW(45) : 20 };
  // En pantalla el peso va en la unidad elegida (kg o lb); se guarda en kg.
  const segmentsState = [{ reps: start.reps, weight: withWeight ? displayW(start.weight) : 0 }];
  // Cronometro de los ejercicios por tiempo: unos segundos para colocarse y
  // luego cuenta hasta que se pulsa Parar.
  const hold = { startedAt: null, ticker: null, buzzed: false };

  function renderPreviousBox() {
    if (previousSets.length === 0) {
      return `<p class="hint">Aún no hay historial de este ejercicio.</p>`;
    }
    return `
      <div class="previous-box">
        <div class="previous-label">Última vez · ${formatDateLabel(lastSession.date)}${
      lastSession.position ? ` · lo hiciste el ${lastSession.position}º` : ""
    }</div>
        ${previousSets
          .map(
            (s) =>
              `<div class="previous-set">Serie ${s.setNumber}: ${formatSegments(s.segments, measure)}${
                s.note ? ` <span class="previous-note">(${escapeHtml(s.note)})</span>` : ""
              }</div>`
          )
          .join("")}
      </div>
    `;
  }

  function segmentDeltaLabel(i) {
    if (i === 0) return "";
    const diff = segmentsState[i].weight - segmentsState[i - 1].weight;
    if (diff === 0) return "";
    return ` · ${diff > 0 ? "+" : ""}${Math.round(diff * 10) / 10} ${wUnit()}`;
  }

  function holdHtml() {
    const target = repsText(exercise.repsLow, exercise.repsHigh, "time");
    return `
      <div class="hold-box">
        <div class="hold-display" id="hold-display" aria-live="polite">${hold.startedAt ? holdText() : `Objetivo ${target}`}</div>
        <button class="${hold.startedAt ? "secondary-btn" : "primary-btn"} hold-btn" id="hold-btn">${hold.startedAt ? "⏹ Parar" : "▶️ Empezar a contar"}</button>
      </div>`;
  }

  function holdText() {
    const ms = Date.now() - hold.startedAt;
    if (ms < 0) return `Colócate… ${Math.ceil(-ms / 1000)}`;
    return fmtSecs(Math.floor(ms / 1000));
  }

  function renderSegments() {
    if (timed) {
      const seg = segmentsState[0];
      return `
        <div class="segment-editor">
          ${holdHtml()}
          <div class="stepper-row">
            <span class="stepper-title">Segundos</span>
            <div class="stepper">
              <button class="stepper-btn" data-action="secs-dec" data-i="0" aria-label="5 segundos menos">−5</button>
              <input type="number" inputmode="numeric" pattern="[0-9]*" class="stepper-input" data-field="reps" aria-label="Segundos" data-i="0" value="${seg.reps}" />
              <button class="stepper-btn" data-action="secs-inc" data-i="0" aria-label="5 segundos más">+5</button>
            </div>
          </div>
        </div>`;
    }
    return segmentsState
      .map(
        (seg, i) => `
        <div class="segment-editor">
          ${
            segmentsState.length > 1
              ? `<div class="segment-label">Segmento ${i + 1}${segmentDeltaLabel(i)}</div>`
              : ""
          }
          <div class="stepper-row">
            <span class="stepper-title">Reps</span>
            <div class="stepper">
              <button class="stepper-btn" data-action="reps-dec" data-i="${i}" aria-label="Una rep menos">−</button>
              <input
                type="number"
                inputmode="numeric"
                pattern="[0-9]*"
                class="stepper-input"
                data-field="reps"
                aria-label="Repeticiones"
                data-i="${i}"
                value="${seg.reps}"
              />
              <button class="stepper-btn" data-action="reps-inc" data-i="${i}" aria-label="Una rep más">+</button>
            </div>
          </div>
          ${withWeight ? `<div class="stepper-row">
            <span class="stepper-title">Peso (${wUnit()})</span>
            <div class="stepper stepper-wide">
              <button class="stepper-btn" data-action="weight-dec5" data-i="${i}" aria-label="Quitar 5 de peso">−5</button>
              <button class="stepper-btn" data-action="weight-dec1" data-i="${i}" aria-label="Quitar 1 de peso">−1</button>
              <input
                type="text"
                inputmode="decimal"
                class="stepper-input"
                data-field="weight"
                aria-label="Peso (${wUnit()})"
                data-i="${i}"
                value="${seg.weight}"
              />
              <button class="stepper-btn" data-action="weight-inc1" data-i="${i}" aria-label="Sumar 1 de peso">+1</button>
              <button class="stepper-btn" data-action="weight-inc5" data-i="${i}" aria-label="Sumar 5 de peso">+5</button>
            </div>
          </div>` : ""}
          ${withWeight && plateLoaded && seg.weight > 0 ? `<div class="plate-line">${platesText(seg.weight)}</div>` : ""}
        </div>
      `
      )
      .join("");
  }

  function paint() {
    // Lo primero es apuntar la serie; lo de consulta (musculos, por que,
    // ultima vez detallada) va plegado en "Info del ejercicio".
    const lastLine = previousSets.length
      ? `<div class="strip-line"><span class="strip-label">Última vez · ${formatDateLabel(lastSession.date)}${
          lastSession.position ? ` · ${lastSession.position}º` : ""
        }</span>${previousSets
          .map((s) => formatSegments(s.segments, measure))
          .join(" · ")}</div>`
      : `<div class="strip-line"><span class="strip-label">Primera vez</span>Aún no hay historial de este ejercicio.</div>`;
    const prLine = pr
      ? `<div class="strip-line pr-line"><span class="strip-label">🏆 Tu PR · ${formatDateLabel(pr.set.date)}</span>${formatSegments(pr.set.segments, measure)}</div>`
      : "";
    container.innerHTML = `
      <div class="log-set-screen">
        <button class="back-btn" id="back-to-list">← ${dayLabel(exercise.dayId)}</button>
        <div class="title-row">
          <h2 class="exercise-title">${escapeHtml(exercise.name)}</h2>
          <button class="row-icon-btn" id="machine-gear-btn" title="Ajustes de máquina">⚙️</button>
        </div>
        ${
          exercise.isSwapped
            ? `<div class="swap-banner">🔁 Hoy en vez de ${escapeHtml(exercise.originalName)}</div>`
            : ""
        }
        ${
          superset
            ? `<div class="ss-banner">🔗 Superserie con <strong>${escapeHtml(effectiveExercise(superset.partner).name)}</strong> · una serie de cada uno y el descanso al final de los dos</div>`
            : ""
        }
        <div class="exercise-meta">
          <button class="link-btn objective-btn" id="edit-objective-btn" title="Cambiar series, reps y descanso">Objetivo: ${exercise.plannedSets}×${repsText(exercise.repsLow, exercise.repsHigh, measure)} ✏️</button>${
            custom ? ` <span class="swap-tag">solo hoy</span>` : boostExtra ? ` <button class="boost-tag boost-btn" data-boost-id="${exerciseId}" aria-label="+${boostExtra} serie por tus días: qué es">+${boostExtra} por tus días</button>` : ""
          }${
      exercise.note ? " · " + escapeHtml(exercise.note) : ""
    }
        </div>

        <div class="log-strip">${lastLine}${prLine}</div>
        <div class="advice-box advice-${advice.kind}">💡 ${advice.text}</div>
        ${showWarmup ? warmupHtml(segmentsState[0].weight, displayW(base), plateLoaded, false, isCompoundExercise(exercise.name)) : ""}

        ${renderMachineSettingsBox(rawExercise)}

        ${
          isComplete
            ? `<div class="complete-banner">✅ Ejercicio completo (${todaySets.length}/${exercise.plannedSets})</div>
               <button class="secondary-btn" id="extra-set-btn">Añadir serie extra</button>`
            : `<div class="set-counter">${
                setNumber <= exercise.plannedSets
                  ? `Serie ${setNumber} de ${exercise.plannedSets}`
                  : `Serie ${setNumber} · extra`
              }</div>
               <div id="segments-container">${renderSegments()}</div>
               ${
                 showWeightNotice && withWeight
                   ? `<div class="weight-notice"><div>⚖️ ${hintInfo.text}</div>${
                       hintInfo.canSet
                         ? `<div class="notice-actions"><button class="secondary-btn" id="base-weight-btn">${hintInfo.button}</button>${
                             hintInfo.ok ? `<button class="primary-btn" id="base-weight-ok">OK</button>` : ""
                           }</div>`
                         : ""
                     }</div>`
                   : ""
               }
               <button class="primary-btn" id="save-set-btn">Guardar serie</button>
               <div class="set-extras">
                 ${timed ? "" : `<button class="link-btn" id="add-segment-btn">+ Drop-set</button>`}
                 <button class="link-btn" id="note-toggle">📝 Añadir nota</button>
               </div>
               <input type="text" id="set-note" class="note-input" placeholder="Nota (opcional, ej. 'N' agarre neutro)" maxlength="40" value="${escapeHtml(noteDraft.value)}" ${noteDraft.open ? "" : "hidden"} />`
        }

        <div class="row-btn-pair">
          <button class="secondary-btn" id="swap-exercise-btn">🔄 Cambiar ejercicio</button>
          <button class="secondary-btn" id="next-exercise-btn">${
            nextExercise ? `Siguiente →` : `Volver a la lista`
          }</button>
        </div>

        <details class="info-box">
          <summary>ℹ️ Info del ejercicio</summary>
          ${musclesBoxHtml(exercise.name)}
          <button class="link-btn why-link" id="why-btn">❓ ¿Por qué este ejercicio?</button>
          ${posNote ? `<p class="hint">${posNote}</p>` : ""}
          ${renderPreviousBox()}
        </details>
      </div>
    `;

    document.getElementById("back-to-list").addEventListener("click", () => {
      workoutState.activeExerciseId = null;
      renderWorkoutView(container);
    });

    document.getElementById("why-btn").addEventListener("click", () =>
      openWhySheet(exercise.name, {
        position: currentIndex + 1,
        total: dayExercises.length,
        boost: boostExtra,
        dayExercises: dayExercises.map((e) => effectiveExercise(e)),
        slot: getDays().find((d) => d.id === rawExercise.dayId)?.slot,
      })
    );

    // Cambiar series, reps y descanso desde aqui mismo (para siempre).
    document.getElementById("edit-objective-btn").addEventListener("click", () =>
      openTodayObjectiveSheet(rawExercise, exercise, Boolean(custom), () => renderLogSetScreen(container, exerciseId))
    );

    bindBoostTags(container, () => renderLogSetScreen(container, exerciseId));
    document.getElementById("machine-gear-btn").addEventListener("click", () => {
      openMachineConfigSheet(rawExercise, () => renderLogSetScreen(container, exerciseId));
    });
    bindMachineSettingsBox(container, rawExercise);

    document.getElementById("swap-exercise-btn").addEventListener("click", () => {
      openAlternativesSheet(rawExercise, () => renderLogSetScreen(container, exerciseId));
    });

    document.getElementById("next-exercise-btn").addEventListener("click", () => {
      if (nextExercise) {
        workoutState.activeExerciseId = nextExercise.id;
        renderLogSetScreen(container, nextExercise.id);
      } else {
        workoutState.activeExerciseId = null;
        renderWorkoutView(container);
      }
    });

    if (isComplete) {
      document.getElementById("extra-set-btn").addEventListener("click", () => {
        extraSetsRequested[extraKey] = (extraSetsRequested[extraKey] || 0) + 1;
        renderLogSetScreen(container, exerciseId);
      });
      return;
    }

    container.querySelectorAll(".stepper-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const i = Number(btn.dataset.i);
        const action = btn.dataset.action;
        const seg = segmentsState[i];
        if (action === "reps-inc") seg.reps++;
        if (action === "reps-dec") seg.reps = Math.max(0, seg.reps - 1);
        if (action === "weight-inc1") seg.weight += 1;
        if (action === "weight-dec1") seg.weight = Math.max(0, seg.weight - 1);
        if (action === "weight-inc5") seg.weight += 5;
        if (action === "weight-dec5") seg.weight = Math.max(0, seg.weight - 5);
        if (action === "secs-inc") seg.reps += 5;
        if (action === "secs-dec") seg.reps = Math.max(0, seg.reps - 5);
        paint();
      });
    });

    document.getElementById("hold-btn")?.addEventListener("click", () => {
      if (hold.startedAt) {
        const secs = Math.max(0, Math.floor((Date.now() - hold.startedAt) / 1000));
        stopHold();
        segmentsState[0].reps = secs;
      } else {
        hold.startedAt = Date.now() + HOLD_PREP_MS;
        hold.buzzed = false;
        hold.ticker = setInterval(tickHold, 250);
      }
      paint();
    });

    // Al escribir directamente con el teclado (en vez de usar los botones
    // +/-), solo se actualiza al terminar (change), no en cada tecla, para
    // no perder el foco repintando la pantalla mientras se escribe.
    container.querySelectorAll(".stepper-input").forEach((input) => {
      input.addEventListener("change", () => {
        const i = Number(input.dataset.i);
        const field = input.dataset.field;
        const seg = segmentsState[i];
        // El teclado decimal en español usa coma; se normaliza antes de
        // convertir, si no un "82,5" se leería como 0.
        const val = Math.max(0, Number(input.value.replace(",", ".")) || 0);
        seg[field] = val;
        paint();
      });
    });

    const baseBtn = document.getElementById("base-weight-btn");
    if (baseBtn) {
      baseBtn.addEventListener("click", () =>
        openBaseWeightSheet(exercise.name, () => renderLogSetScreen(container, exerciseId))
      );
    }
    const baseOk = document.getElementById("base-weight-ok");
    if (baseOk) {
      baseOk.addEventListener("click", async () => {
        const fresh = await DB.get("settings", "main");
        fresh.equipmentConfirmed = { ...(fresh.equipmentConfirmed || {}), [baseKeyName]: true };
        await DB.put("settings", fresh);
        // En vez de quitar el aviso sin mas, se recuerda donde cambiarlo (se
        // va solo con la siguiente serie).
        baseOk.closest(".weight-notice").innerHTML =
          "✅ Perfecto. Si cambias de gimnasio, recuerda que puedes cambiarlo en <strong>⚙️ Ajustes → Barras y máquinas</strong>.";
      });
    }

    const noteInput = document.getElementById("set-note");
    noteInput.addEventListener("input", () => (noteDraft.value = noteInput.value));
    document.getElementById("note-toggle").addEventListener("click", () => {
      noteDraft.open = !noteDraft.open;
      noteInput.hidden = !noteDraft.open;
      if (noteDraft.open) noteInput.focus();
    });

    document.getElementById("add-segment-btn")?.addEventListener("click", () => {
      const last = segmentsState[segmentsState.length - 1];
      const suggestedWeight = Math.max(0, Math.round(last.weight * 0.8));
      segmentsState.push({ reps: last.reps, weight: suggestedWeight });
      paint();
    });


    document.getElementById("save-set-btn").addEventListener("click", async (e) => {
      const btn = e.currentTarget;
      if (btn.disabled) return;
      btn.disabled = true;
      // Guardar con el cronometro en marcha apunta lo que lleva.
      if (hold.startedAt) {
        segmentsState[0].reps = Math.max(0, Math.floor((Date.now() - hold.startedAt) / 1000));
        stopHold();
      }

      const note = document.getElementById("set-note").value.trim();
      const newSet = {
        exerciseId,
        date: today,
        setNumber,
        segments: segmentsState.map((s) =>
          timed ? { reps: s.reps, weight: 0, time: true } : { reps: s.reps, weight: withWeight ? storeW(s.weight) : 0 }
        ),
        note,
        timestamp: new Date().toISOString(),
        // Nombre del ejercicio hecho de verdad (puede ser un sustituto de
        // hoy): el progreso y el historial van por nombre.
        name: exercise.name,
      };
      // El cronometro del entreno arranca solo con la primera serie si no se pulso Empezar.
      await startWorkoutClock();
      await DB.add("sets", newSet);
      scheduleLeagueSync();
      await updateDayCycleBookkeeping(exercise.dayId, today);

      // Nuevo PR: supera la mejor serie de siempre (si ya habia alguna).
      const newScore = setScore(newSet.segments, base);
      const isPR = pr && newScore.kind === pr.kind && newScore.value > pr.value;
      const comparison = isPR
        ? { kind: "up", label: "🏆 ¡Nuevo PR!", detail: `Tu mejor serie hasta hoy: ${formatSegments(pr.set.segments, measure)}` }
        : compareSets(newSet.segments, previousForThisSet?.segments, {
        inCut,
        laterBy,
        repsLow: exercise.repsLow,
        base,
        measure,
      });
      // Superserie (en el orden que sea): si al otro le falta la serie de
      // esta vuelta, se pasa a el sin descanso; si ya la hizo, descanso y
      // vuelta al otro para empezar la siguiente.
      let backTo = exerciseId;
      if (superset) {
        const partnerDone = (await getTodaySets(superset.partner.id, today)).length;
        const partnerLeft = await supersetHasSetsLeft(superset.partner, settings);
        if (partnerLeft && partnerDone < setNumber) {
          workoutState.activeExerciseId = superset.partner.id;
          renderLogSetScreen(container, superset.partner.id);
          return;
        }
        if (partnerLeft) backTo = superset.partner.id;
      }
      showRestTimer(exercise.defaultRestSeconds, comparison, () => {
        // Si durante el descanso se ha ido a otra pestana (o a otro
        // ejercicio), no se le saca de donde esta.
        if (appState.view === "workout" && workoutState.activeExerciseId === exerciseId) {
          workoutState.activeExerciseId = backTo;
          renderLogSetScreen(container, backTo);
        }
      });
    });
  }

  function stopHold() {
    clearInterval(hold.ticker);
    hold.startedAt = null;
    hold.ticker = null;
  }

  function tickHold() {
    const el = document.getElementById("hold-display");
    if (!el) return stopHold(); // se ha salido de la pantalla
    el.textContent = holdText();
    const secs = (Date.now() - hold.startedAt) / 1000;
    // Vibra al empezar a contar y al llegar al minimo del objetivo.
    if (secs >= 0 && hold.buzzed === false) {
      hold.buzzed = "start";
      navigator.vibrate?.(150);
    }
    if (secs >= exercise.repsLow && hold.buzzed === "start") {
      hold.buzzed = "target";
      navigator.vibrate?.([200, 100, 200]);
    }
  }

  paint();
}
