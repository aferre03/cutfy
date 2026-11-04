// Sesion de hoy segun el tiempo que se tenga:
//  - Se estima cuanto dura (series x ~45 s + descansos + ~1,5 min de
//    preparar cada ejercicio).
//  - Si no da tiempo, se PROPONE una version recortada (se acepta o no):
//    primero se quitan las series extra del ajuste semanal, luego se
//    recortan y quitan ejercicios de aislamiento (de los ultimos a los
//    primeros) y solo al final se tocan los principales.
//  - Al terminar el dia, lo que se ha quedado sin hacer HOY (por tiempo, por
//    quitar un ejercicio o por hacer menos series) es el "pendiente" de esos
//    musculos (sustituye al de antes). El proximo dia que se entrenen (en 7
//    dias) se OFRECE sumarlo una sola vez: con si o con no, se quita.
// Guardado en settings.sessionToday ({ date, minutes, sets, carry,
// carryAnswered, carryUndo, skipped, custom }) y settings.pendingVolume
// ({ since, groups }). `skipped` = ejercicios quitados solo hoy (deslizando)
// y `custom` = series/reps cambiadas solo hoy ({ id: { sets, repsLow, repsHigh } }).

const SET_WORK_SECONDS = 45;
const EXERCISE_SETUP_SECONDS = 90;
const TIME_OPTIONS = [30, 45, 60, 75, 90];
const PENDING_DAYS = 7;
const MAX_CARRY_PER_EXERCISE = 2;

function exerciseSeconds(sets, rest) {
  return sets > 0 ? EXERCISE_SETUP_SECONDS + sets * SET_WORK_SECONDS + (sets - 1) * rest : 0;
}

/** Minutos estimados de una sesion: items = [{ sets, rest }]. */
function sessionMinutes(items) {
  return Math.round(items.reduce((acc, it) => acc + exerciseSeconds(it.sets, it.rest), 0) / 60);
}

function isCompoundExercise(name) {
  const info = getExerciseInfo(name);
  return Boolean(info && COMPOUND_GROUPS.includes(info.group));
}

/** Grupos musculares principales de un ejercicio (pecho, espalda...). */
function primaryGroupsOf(name) {
  const info = getExerciseInfo(name);
  if (!info) return [];
  return [...new Set(info.primary.map((m) => VOLUME_GROUP_OF[m]).filter(Boolean))];
}

/** Recorta la sesion para que quepa en `minutes`. items = [{ id, name,
 * sets, boost, rest }] en el orden del dia. Devuelve { sets: {id: n}, cuts:
 * [{ id, name, from, to }] }. */
function trimSessionToTime(items, minutes) {
  const work = items.map((it) => ({ ...it, compound: isCompoundExercise(it.name) }));
  const fits = () => sessionMinutes(work) <= minutes;
  const fromEnd = (filter, step) => {
    let changed = true;
    while (!fits() && changed) {
      changed = false;
      for (let i = work.length - 1; i >= 0 && !fits(); i--) {
        if (filter(work[i], i) && step(work[i])) changed = true;
      }
    }
  };

  // 1. Las series extra del ajuste semanal.
  fromEnd((w) => w.boost > 0, (w) => (w.sets--, w.boost--, true));
  // 2. Recortar aislamiento hasta 2 series.
  fromEnd((w) => !w.compound && w.sets > 2, (w) => (w.sets--, true));
  // 3. Quitar ejercicios de aislamiento enteros.
  fromEnd((w) => !w.compound && w.sets > 0, (w) => ((w.sets = 0), true));
  // 4. Recortar los principales hasta 2 series.
  fromEnd((w) => w.compound && w.sets > 2, (w) => (w.sets--, true));
  // 5. Quitar principales (salvo el primero).
  fromEnd((w, i) => w.compound && w.sets > 0 && i > 0, (w) => ((w.sets = 0), true));

  const sets = {};
  const cuts = [];
  work.forEach((w, i) => {
    sets[w.id] = w.sets;
    if (w.sets < items[i].sets) cuts.push({ id: w.id, name: w.name, from: items[i].sets, to: w.sets });
  });
  return { sets, cuts };
}

/** Sesion de hoy guardada (o null si es de otro dia). */
function todaySession(settings) {
  const s = settings.sessionToday;
  return s && s.date === todayISO() ? s : null;
}

/** Series que tocan hoy a un ejercicio, con recorte por tiempo y pendientes. */
function sessionSetsFor(exerciseId, baseSets, settings) {
  const s = todaySession(settings);
  if (s?.skipped?.includes(exerciseId)) return 0;
  if (s?.custom?.[exerciseId]?.sets) return s.custom[exerciseId].sets;
  let sets = s?.sets && exerciseId in s.sets ? s.sets[exerciseId] : baseSets;
  if (s?.carry?.[exerciseId]) sets += s.carry[exerciseId];
  return sets;
}

/** Series/reps cambiadas solo para hoy (o null). */
function todayCustom(settings, exerciseId) {
  return todaySession(settings)?.custom?.[exerciseId] || null;
}

function isSkippedToday(settings, exerciseId) {
  return Boolean(todaySession(settings)?.skipped?.includes(exerciseId));
}

/** Cambia algo de la sesion de hoy y la guarda. */
async function updateTodaySession(change) {
  const settings = await DB.get("settings", "main");
  const s = { ...(todaySession(settings) || {}), date: todayISO() };
  change(s, settings);
  settings.sessionToday = s;
  await DB.put("settings", settings);
}

/** Quita (o devuelve) un ejercicio solo hoy. */
function setSkippedToday(exerciseId, skipped) {
  return updateTodaySession((s) => {
    const list = (s.skipped || []).filter((id) => id !== exerciseId);
    if (skipped) list.push(exerciseId);
    s.skipped = list;
  });
}

/** Series y reps solo para hoy (null = volver a las de la rutina). */
function setTodayCustom(exerciseId, custom) {
  return updateTodaySession((s) => {
    s.custom = { ...(s.custom || {}) };
    if (custom) s.custom[exerciseId] = custom;
    else delete s.custom[exerciseId];
  });
}

/** Pendiente de dias anteriores que aun vale (menos de 7 dias). */
function activePending(settings) {
  const p = settings.pendingVolume;
  if (!p || !p.groups || !Object.keys(p.groups).length) return null;
  const ageDays = (Date.parse(todayISO()) - Date.parse(p.since)) / 86400000;
  // Lo recortado hoy mismo no se ofrece hoy, y a los 7 dias caduca.
  if (ageDays > PENDING_DAYS || p.since >= todayISO()) return null;
  return p;
}

/** Al terminar el dia: lo que se quedo sin hacer HOY (por tiempo, por quitar
 * un ejercicio o por hacer menos series) pasa a ser el pendiente de esos
 * musculos, en lugar de lo que hubiera de antes. items = [{ name, planned,
 * done }]. Los musculos que no se han tocado hoy conservan lo suyo. */
function pendingFromDay(settings, items) {
  const missing = {};
  const trained = new Set();
  for (const it of items) {
    const groups = primaryGroupsOf(it.name);
    groups.forEach((g) => trained.add(g));
    const left = Math.max(0, it.planned - it.done);
    if (left) for (const g of groups) missing[g] = (missing[g] || 0) + left;
  }
  const old = activePendingAny(settings);
  const groups = {};
  if (old) for (const [g, n] of Object.entries(old.groups)) if (!trained.has(g)) groups[g] = n;
  Object.assign(groups, missing);
  settings.pendingVolume = Object.keys(groups).length ? { since: todayISO(), groups } : null;
}

/** Pendiente que aun no ha caducado (aunque sea de hoy). */
function activePendingAny(settings) {
  const p = settings.pendingVolume;
  if (!p?.groups) return null;
  return (Date.parse(todayISO()) - Date.parse(p.since)) / 86400000 <= PENDING_DAYS ? p : null;
}

/** Reparte las series pendientes entre los ejercicios de hoy que trabajan
 * esos musculos (max. +2 cada uno). Devuelve { carry: {id: n}, used: {grupo: n} }. */
function distributePending(pending, exercises) {
  const carry = {};
  const used = {};
  for (const [group, amount] of Object.entries(pending.groups)) {
    const targets = exercises.filter((ex) => primaryGroupsOf(ex.name).includes(group));
    let left = amount;
    for (let round = 0; round < MAX_CARRY_PER_EXERCISE && left > 0; round++) {
      for (const ex of targets) {
        if (left <= 0) break;
        if ((carry[ex.id] || 0) >= MAX_CARRY_PER_EXERCISE) continue;
        carry[ex.id] = (carry[ex.id] || 0) + 1;
        left--;
      }
    }
    if (amount - left > 0) used[group] = amount - left;
  }
  return { carry, used };
}

/** "Ayer" / "El 9 oct". */
function pendingWhen(dateISO) {
  const label = formatDateLabel(dateISO);
  return label === "Ayer" ? "Ayer" : `El ${label}`;
}

function groupsText(groups) {
  return Object.entries(groups)
    .filter(([, n]) => n > 0)
    .map(([g, n]) => `${n} de ${g}`)
    .join(", ");
}

/** Hoja "¿Cuanto tiempo tienes?": muestra la propuesta y la aplica si se acepta. */
function openTimeSheet(items, nameOf, onChanged, hasVersion = false) {
  const fullMinutes = sessionMinutes(items);
  let chosen = null;
  const overlay = openSheetOverlay(`<div class="sheet" id="time-sheet"></div>`);
  const sheetEl = overlay.querySelector("#time-sheet");

  function paint() {
    let proposal = "";
    let result = null;
    if (chosen) {
      result = trimSessionToTime(items, chosen);
      const after = sessionMinutes(items.map((it) => ({ ...it, sets: result.sets[it.id] })));
      proposal = result.cuts.length
        ? `
          <div class="program-summary routine-preview dirty">
            <div class="today-kicker">Versión de ${chosen} min (~${after} min)</div>
            <ul class="routine-day-list">${result.cuts
              .map((c) => `<li><span>${escapeHtml(c.name)}</span><span class="hint">${c.to === 0 ? "fuera hoy" : `${c.from} → ${c.to} series`}</span></li>`)
              .join("")}</ul>
            <p class="hint">Lo que se queda sin hacer se guarda: el próximo día de esta semana que trabajes esos músculos te preguntaré si quieres sumarlo (puedes decir que no).</p>
            <button class="primary-btn" id="time-accept">Aceptar esta versión</button>
            <button class="secondary-btn" id="time-full">Hacerlo completo igualmente</button>
          </div>`
        : `<p class="hint">✅ Con ${chosen} min te da tiempo a hacerlo entero.</p>`;
    }
    sheetEl.innerHTML = `
      <div class="sheet-title">⏱️ ¿Cuánto tiempo tienes hoy?</div>
      <p class="hint">El entreno completo dura unos <strong>${fullMinutes} min</strong> (contando descansos).</p>
      <div class="choice-row">
        ${TIME_OPTIONS.map((m) => `<button class="choice-chip ${m === chosen ? "active" : ""}" data-min="${m}">${m} min</button>`).join("")}
      </div>
      ${proposal}
      ${hasVersion && !chosen ? `<button class="secondary-btn" id="time-reset">↩️ Volver al entreno completo</button>` : ""}
      <button class="secondary-btn" id="time-cancel">Cerrar</button>
    `;
    sheetEl.querySelectorAll("[data-min]").forEach((btn) =>
      btn.addEventListener("click", () => {
        chosen = Number(btn.dataset.min);
        paint();
      })
    );
    sheetEl.querySelector("#time-cancel").addEventListener("click", () => overlay.remove());
    const resetBtn = sheetEl.querySelector("#time-reset");
    if (resetBtn) resetBtn.addEventListener("click", () => resetTodayTime(overlay, onChanged));
    const accept = sheetEl.querySelector("#time-accept");
    if (accept) {
      accept.addEventListener("click", async () => {
        const settings = await DB.get("settings", "main");
        settings.sessionToday = { ...(todaySession(settings) || {}), date: todayISO(), minutes: chosen, sets: result.sets, carry: {}, carryAnswered: true };
        await DB.put("settings", settings);
        overlay.remove();
        onChanged();
      });
    }
    const full = sheetEl.querySelector("#time-full");
    if (full) full.addEventListener("click", () => resetTodayTime(overlay, onChanged));
  }

  paint();
}

async function resetTodayTime(overlay, onChanged) {
  const settings = await DB.get("settings", "main");
  const s = todaySession(settings);
  if (s) {
    delete s.sets;
    delete s.minutes;
    await DB.put("settings", settings);
  }
  if (overlay) overlay.remove();
  onChanged();
}

/** Tarjeta "te faltaron X series de...": se muestra si hay pendiente que
 * trabajen los ejercicios de hoy y aun no se ha contestado hoy. */
function pendingCardHtml(settings, exercises) {
  const s = todaySession(settings);
  if (s?.carryAnswered || s?.sets) return "";
  const pending = activePending(settings);
  if (!pending) return "";
  const relevant = Object.fromEntries(
    Object.entries(pending.groups).filter(([g]) => exercises.some((ex) => primaryGroupsOf(ex.name).includes(g)))
  );
  if (!Object.keys(relevant).length) return "";
  return `
    <div class="week-card pending-card">
      <div class="week-card-title">↩️ Te quedaron series pendientes</div>
      <p class="hint">${pendingWhen(pending.since)} te faltaron ${groupsText(relevant)}. ¿Las sumamos hoy? Es opcional.</p>
      <div class="today-actions">
        <button class="primary-btn" id="pending-yes">Sí, sumarlas</button>
        <button class="secondary-btn" id="pending-no">No, olvídalas</button>
      </div>
    </div>
  `;
}

/** Tras contestar a la tarjeta de pendientes: linea para deshacerlo. */
function pendingUndoHtml(settings) {
  const s = todaySession(settings);
  if (!s?.carryAnswered || !("carryUndo" in s)) return "";
  const added = Object.values(s.carry || {}).reduce((a, n) => a + n, 0);
  return `<div class="pending-undo">↩️ ${
    added ? `Has sumado ${added} ${added === 1 ? "serie pendiente" : "series pendientes"}` : "Has descartado las series pendientes"
  } <button class="link-btn" id="pending-undo">Deshacer</button></div>`;
}

function bindPendingCard(exercises, onChanged) {
  const yes = document.getElementById("pending-yes");
  if (!yes) return;
  // Copia del pendiente de antes de contestar, para poder deshacerlo.
  const snapshot = (settings) => (settings.pendingVolume ? JSON.parse(JSON.stringify(settings.pendingVolume)) : null);
  yes.addEventListener("click", async () => {
    const settings = await DB.get("settings", "main");
    const carryUndo = snapshot(settings);
    const { carry } = distributePending(settings.pendingVolume, exercises);
    // Se ofrece una sola vez: lo de esos musculos sale del pendiente (lo que
    // no se haga hoy se vuelve a calcular al terminar, con lo hecho hoy).
    forgetPendingFor(settings, exercises);
    settings.sessionToday = { ...(todaySession(settings) || {}), date: todayISO(), carry, carryAnswered: true, carryUndo };
    await DB.put("settings", settings);
    onChanged();
  });
  // "No": se olvidan las de los musculos de hoy (ya no se vuelven a ofrecer).
  document.getElementById("pending-no").addEventListener("click", async () => {
    const settings = await DB.get("settings", "main");
    const carryUndo = snapshot(settings);
    forgetPendingFor(settings, exercises);
    settings.sessionToday = { ...(todaySession(settings) || {}), date: todayISO(), carry: {}, carryAnswered: true, carryUndo };
    await DB.put("settings", settings);
    onChanged();
  });
}

function forgetPendingFor(settings, exercises) {
  const groups = settings.pendingVolume?.groups || {};
  for (const g of Object.keys(groups)) {
    if (exercises.some((ex) => primaryGroupsOf(ex.name).includes(g))) delete groups[g];
  }
}

function bindPendingUndo(onChanged) {
  document.getElementById("pending-undo")?.addEventListener("click", async () => {
    const settings = await DB.get("settings", "main");
    const s = todaySession(settings);
    if (!s) return;
    settings.pendingVolume = s.carryUndo;
    delete s.carryUndo;
    delete s.carry;
    delete s.carryAnswered;
    await DB.put("settings", settings);
    onChanged();
  });
}

window.sessionMinutes = sessionMinutes;
window.sessionSetsFor = sessionSetsFor;
window.openTimeSheet = openTimeSheet;
window.pendingCardHtml = pendingCardHtml;
window.bindPendingCard = bindPendingCard;
window.pendingUndoHtml = pendingUndoHtml;
window.pendingFromDay = pendingFromDay;
window.bindPendingUndo = bindPendingUndo;
window.todayCustom = todayCustom;
window.isSkippedToday = isSkippedToday;
window.setSkippedToday = setSkippedToday;
window.setTodayCustom = setTodayCustom;
window.todaySession = todaySession;
window.resetTodayTime = resetTodayTime;
