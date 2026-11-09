// Tarjetitas: la pantalla de "¡Entreno completado!" (al pulsar Hemos
// terminado) y el resumen de la semana (al empezar una nueva, o desde Hoy → ⋯).
// Todo se calcula en el movil con lo que ya hay guardado.

/** Fecha ISO sumando dias. */
function addDaysISO(dateISO, days) {
  const d = new Date(`${dateISO}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Datos comunes: todas las series con su nombre y el peso de la barra. */
async function loadSetsForStats() {
  const [sets, exercises, settings] = await Promise.all([DB.getAll("sets"), DB.getAll("exercises"), DB.get("settings", "main")]);
  const nameById = new Map(exercises.map((e) => [e.id, e.name]));
  const bases = equipmentBaseFor(settings);
  return {
    settings,
    sets: sets.map((s) => {
      const name = canonicalExerciseName(s.name || nameById.get(s.exerciseId) || "");
      return { ...s, exName: name, base: baseWeightFor(name, bases) };
    }),
  };
}

/** Kg movidos (reps x peso total, barra incluida). */
function volumeOf(sets) {
  return sets.reduce((acc, s) => acc + s.segments.reduce((a, seg) => a + seg.reps * ((seg.weight || 0) + (seg.weight > 0 ? s.base : 0)), 0), 0);
}

/** PRs entre `from` y `to` (incluidos): ejercicios cuya mejor serie supera la
 * de antes de `from`. Devuelve [{ name, set }]. */
function prsBetween(sets, from, to) {
  const before = new Map();
  const during = new Map();
  for (const s of sets) {
    if (!s.exName || s.date > to) continue;
    const sc = setScore(s.segments, s.base);
    if (sc.kind !== "load") continue;
    const map = s.date < from ? before : during;
    const cur = map.get(s.exName);
    if (!cur || sc.value > cur.value) map.set(s.exName, { value: sc.value, set: s });
  }
  const prs = [];
  for (const [name, d] of during) {
    const b = before.get(name);
    if (b && d.value > b.value) prs.push({ name, set: d.set });
  }
  return prs;
}

/** Semanas seguidas (hasta esta) con al menos un entreno. */
function weekStreak(sets, todayIso) {
  const weeks = new Set(sets.map((s) => weekStartISO(s.date)));
  let streak = 0;
  for (let w = weekStartISO(todayIso); weeks.has(w); w = addDaysISO(w, -7)) streak++;
  return streak;
}

function fmtTons(kg) {
  return kg >= 1000 ? `${(kgToUnit(kg) / 1000).toLocaleString("es-ES", { maximumFractionDigits: 1 })} t` : `${Math.round(kgToUnit(kg)).toLocaleString("es-ES")} ${wUnit()}`;
}

function statCard(icon, value, label, extra = "") {
  return `<div class="stat-card ${extra}"><div class="stat-icon">${icon}</div><div class="stat-value">${value}</div><div class="stat-label">${label}</div></div>`;
}

/** Pantalla de fin de entreno. */
async function showWorkoutComplete({ dayId, date, durationSec, onClose, onHistory, partner = null }) {
  const { settings, sets } = await loadSetsForStats();
  const today = sets.filter((s) => s.date === date);
  const prs = prsBetween(sets, date, date);
  const weekStart = weekStartISO(date);
  const weekDays = new Set(sets.filter((s) => s.date >= weekStart && s.date <= date).map((s) => s.date)).size;
  const goal = settings.training?.daysPerWeek || 0;
  const streak = weekStreak(sets, date);
  const exercises = new Set(today.map((s) => s.exName)).size;

  const overlay = document.createElement("div");
  overlay.className = "celebrate-overlay";
  overlay.innerHTML = `
    <div class="confetti" aria-hidden="true">${Array.from({ length: 24 }, (_, i) => `<i style="--i:${i}"></i>`).join("")}</div>
    <div class="celebrate-body">
      <div class="celebrate-hero">${mascotSvg(prs.length ? "party" : "idle", prs.length ? "El yorki celebra tu récord" : "El yorki contento por tu entreno")}</div>
      <h1 class="celebrate-title">${prs.length ? "¡Entreno con récord!" : "¡Entreno completado!"}</h1>
      <p class="celebrate-sub">${escapeHtml(dayLabel(dayId))} · ${formatDateLabel(date)}${partner ? ` · 👥 con ${escapeHtml(partner)}` : ""}</p>
      <div class="stat-grid">
        ${statCard("⏱️", fmtDuration(durationSec), "duración")}
        ${statCard("🏋️", today.length, `series · ${exercises} ejercicios`)}
        ${statCard("📦", fmtTons(volumeOf(today)), "movidos hoy")}
        ${statCard("📅", goal ? `${weekDays}/${goal}` : weekDays, "días esta semana", goal && weekDays >= goal ? "good" : "")}
        ${streak >= 2 ? statCard("🔥", streak, "semanas seguidas", "good") : ""}
        ${statCard("🏆", prs.length, prs.length === 1 ? "récord hoy" : "récords hoy", prs.length ? "good" : "")}
      </div>
      ${
        prs.length
          ? `<div class="celebrate-prs">${prs.map((p) => `<div>🏆 <strong>${escapeHtml(p.name)}</strong> · ${formatSegments(p.set.segments)}</div>`).join("")}</div>`
          : ""
      }
      <button class="primary-btn" id="cel-close">¡Genial!</button>
      <button class="secondary-btn" id="cel-history">Ver historial</button>
    </div>`;
  document.body.appendChild(overlay);
  if (navigator.vibrate) navigator.vibrate([60, 40, 60]);
  overlay.querySelector("#cel-close").addEventListener("click", () => {
    overlay.remove();
    onClose();
  });
  overlay.querySelector("#cel-history").addEventListener("click", () => {
    overlay.remove();
    onHistory();
  });
}

/** Numeros de una semana (lunes `weekStart`). */
async function weekStats(weekStart) {
  const { settings, sets } = await loadSetsForStats();
  const end = addDaysISO(weekStart, 6);
  const week = sets.filter((s) => s.date >= weekStart && s.date <= end);
  const prev = sets.filter((s) => s.date >= addDaysISO(weekStart, -7) && s.date < weekStart);
  const sessions = (await DB.getAll("sessions")).filter((x) => x.date >= weekStart && x.date <= end);
  const weights = (await DB.getAll("bodyWeights")).sort((a, b) => a.date.localeCompare(b.date));
  const avg = (list) => (list.length ? list.reduce((a, w) => a + w.weightKg, 0) / list.length : null);
  const wNow = avg(weights.filter((w) => w.date >= weekStart && w.date <= end));
  const wPrev = avg(weights.filter((w) => w.date >= addDaysISO(weekStart, -7) && w.date < weekStart));
  // Ejercicio mas mejorado: mayor subida de la mejor serie frente a la semana anterior.
  const bestBy = (list) => {
    const m = new Map();
    for (const s of list) {
      const sc = setScore(s.segments, s.base);
      if (sc.kind === "load") m.set(s.exName, Math.max(m.get(s.exName) || 0, sc.value));
    }
    return m;
  };
  const bNow = bestBy(week);
  const bPrev = bestBy(prev);
  let top = null;
  for (const [name, v] of bNow) {
    const p = bPrev.get(name);
    if (p && v > p && (!top || v / p > top.ratio)) top = { name, ratio: v / p };
  }
  return {
    weekStart,
    days: new Set(week.map((s) => s.date)).size,
    goal: settings.training?.daysPerWeek || 0,
    sets: week.length,
    prevSets: prev.length,
    volume: volumeOf(week),
    prevVolume: volumeOf(prev),
    seconds: sessions.reduce((a, x) => a + (x.durationSec || 0), 0),
    prs: prsBetween(sets, weekStart, end),
    weightNow: wNow,
    weightDiff: wNow !== null && wPrev !== null ? wNow - wPrev : null,
    top,
    streak: weekStreak(sets.filter((s) => s.date <= end), end),
  };
}

function diffText(now, prev, fmt) {
  if (!prev) return "";
  const d = now - prev;
  if (Math.abs(d) < 0.5) return `<span class="hint">igual que la anterior</span>`;
  return `<span class="${d > 0 ? "pct-up" : "pct-down"}">${d > 0 ? "▲" : "▼"} ${fmt(Math.abs(d))}</span>`;
}

/** Tarjetitas del resumen (se deslizan de lado). */
function weekCardsHtml(st) {
  const cards = [];
  cards.push(`
    <div class="sum-card sum-main">
      <div class="sum-kicker">Días entrenados</div>
      <div class="sum-big">${st.days}${st.goal ? `<span class="sum-of">/${st.goal}</span>` : ""}</div>
      <div class="sum-dots">${Array.from({ length: Math.max(st.goal, st.days) }, (_, i) => `<i class="${i < st.days ? "on" : ""}"></i>`).join("")}</div>
      <div class="hint">${st.goal && st.days >= st.goal ? "¡Semana cumplida! 🎉" : st.days ? "¡Cada día cuenta!" : "Esta semana aún no has entrenado."}${st.streak >= 2 ? ` · 🔥 ${st.streak} semanas seguidas` : ""}</div>
    </div>`);
  cards.push(`
    <div class="sum-card">
      <div class="sum-kicker">Trabajo hecho</div>
      <div class="sum-big">${st.sets}<span class="sum-of"> series</span></div>
      <div>${diffText(st.sets, st.prevSets, (n) => `${Math.round(n)} series`)}</div>
      <div class="sum-line">📦 ${fmtTons(st.volume)} movidos ${diffText(st.volume, st.prevVolume, fmtTons)}</div>
      ${st.seconds ? `<div class="sum-line">⏱️ ${fmtDuration(st.seconds)} entrenando</div>` : ""}
    </div>`);
  cards.push(`
    <div class="sum-card ${st.prs.length ? "sum-gold" : ""}">
      <div class="sum-kicker">Récords</div>
      <div class="sum-big">🏆 ${st.prs.length}</div>
      ${
        st.prs.length
          ? st.prs.slice(0, 3).map((p) => `<div class="sum-line">${escapeHtml(p.name)} · ${formatSegments(p.set.segments)}</div>`).join("") +
            (st.prs.length > 3 ? `<div class="hint">y ${st.prs.length - 3} más</div>` : "")
          : `<div class="hint">Esta semana sin récords. ¡La próxima cae alguno!</div>`
      }
    </div>`);
  if (st.top) {
    cards.push(`
      <div class="sum-card">
        <div class="sum-kicker">El que más ha subido</div>
        <div class="sum-mid">📈 ${escapeHtml(st.top.name)}</div>
        <div class="pct-up">+${Math.round((st.top.ratio - 1) * 100)} % de fuerza estimada</div>
      </div>`);
  }
  if (st.weightNow !== null) {
    cards.push(`
      <div class="sum-card">
        <div class="sum-kicker">Tu peso (media)</div>
        <div class="sum-big">${fmtW(st.weightNow)}</div>
        <div>${st.weightDiff === null ? `<span class="hint">sin datos de la semana anterior</span>` : Math.abs(st.weightDiff) < 0.05 ? `<span class="hint">igual que la anterior</span>` : `${st.weightDiff > 0 ? "▲" : "▼"} ${fmtW(Math.abs(st.weightDiff))}`}</div>
      </div>`);
  }
  return `<div class="sum-cards">${cards.join("")}</div>`;
}

/** Tarjeta en Hoy al empezar la semana: resumen de la anterior (hasta que se cierra). */
async function weekSummaryHtml(settings) {
  const thisWeek = weekStartISO(todayISO());
  const last = addDaysISO(thisWeek, -7);
  if (settings.weekSummarySeen === last) return "";
  if (addDaysISO(thisWeek, 3) <= todayISO()) return ""; // solo lunes a miercoles
  const st = await weekStats(last);
  if (!st.sets) return "";
  return `
    <div class="week-card sum-wrap" id="week-summary">
      <div class="today-top"><div class="week-card-title">📊 Tu semana pasada</div><button class="hero-more" id="sum-close" aria-label="Cerrar">✕</button></div>
      ${weekCardsHtml(st)}
      <p class="hint sum-hint">👉 Desliza para ver más</p>
    </div>`;
}

function bindWeekSummary(onChanged) {
  document.getElementById("sum-close")?.addEventListener("click", async () => {
    const s = await DB.get("settings", "main");
    s.weekSummarySeen = addDaysISO(weekStartISO(todayISO()), -7);
    await DB.put("settings", s);
    onChanged();
  });
}

/** Hoja con el resumen de esta semana (o la anterior). */
async function openWeekSummarySheet() {
  const thisWeek = weekStartISO(todayISO());
  let which = thisWeek;
  const overlay = openSheetOverlay(`<div class="sheet" id="sum-sheet"></div>`);
  const el = overlay.querySelector("#sum-sheet");
  async function paint() {
    const st = await weekStats(which);
    el.innerHTML = `
      <div class="sheet-title">📊 Resumen de la semana</div>
      <div class="choice-row">
        <button class="choice-chip ${which === thisWeek ? "active" : ""}" data-w="${thisWeek}">Esta semana</button>
        <button class="choice-chip ${which !== thisWeek ? "active" : ""}" data-w="${addDaysISO(thisWeek, -7)}">La anterior</button>
      </div>
      ${weekCardsHtml(st)}
      <button class="secondary-btn" id="sum-sheet-close">Cerrar</button>`;
    el.querySelectorAll("[data-w]").forEach((b) => b.addEventListener("click", () => ((which = b.dataset.w), paint())));
    el.querySelector("#sum-sheet-close").addEventListener("click", () => overlay.remove());
  }
  paint();
}

window.showWorkoutComplete = showWorkoutComplete;
window.weekSummaryHtml = weekSummaryHtml;
window.bindWeekSummary = bindWeekSummary;
window.openWeekSummarySheet = openWeekSummarySheet;
