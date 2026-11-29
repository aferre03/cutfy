// Inicio: lo primero al abrir la app. Poco y claro: la mascota, que toca hoy
// (con un solo boton para ir), como va la semana, tu ultimo record y tu peso.
// El resumen de la semana pasada (lunes a miercoles) y el aviso de la copia
// tambien salen aqui, para que Entrenar quede solo para entrenar.

/** Estado de animo de la mascota segun como vas. */
function mascotMood(plan, lastTrainedISO, prToday) {
  if (prToday) return "party";
  if (plan.trainedToday && plan.status !== "finished") return "train";
  if (["restDay", "weekDone", "blockDone", "notStarted"].includes(plan.status)) return "sleep";
  if (lastTrainedISO) {
    const days = Math.round((Date.parse(todayISO()) - Date.parse(lastTrainedISO)) / 86400000);
    if (days >= 4) return "sad";
  }
  return "idle";
}

function greeting() {
  const h = new Date().getHours();
  return h < 6 ? "¡Buenas noches!" : h < 13 ? "¡Buenos días!" : h < 21 ? "¡Buenas tardes!" : "¡Buenas noches!";
}

function mascotLine(mood, plan, daysOff) {
  if (mood === "party") return "¡Récord hoy! Eres una máquina 🏆";
  if (mood === "sleep") return plan.status === "weekDone" ? "Semana completada. Toca descansar 😴" : "Hoy toca descansar. Recargamos pilas.";
  if (mood === "sad") return `Llevas ${daysOff} días sin entrenar… ¿hoy sí?`;
  if (plan.status === "finished") return "¡Entreno hecho! Así me gusta.";
  if (plan.trainedToday) return "¡Vamos, que ya has empezado!";
  return `${greeting()} ¿Entrenamos?`;
}

/** La serie mas reciente (desde `since`) que supero a todas las anteriores
 * de su ejercicio. { name, set } o null. */
function lastRecordSince(sets, since) {
  const best = new Map();
  let last = null;
  const ordered = sets.filter((s) => s.exName).sort((a, b) => a.date.localeCompare(b.date) || String(a.timestamp).localeCompare(String(b.timestamp)));
  for (const s of ordered) {
    const sc = setScore(s.segments, s.base);
    if (sc.kind !== "load") continue;
    const prev = best.get(s.exName);
    if (prev === undefined || sc.value > prev) {
      if (prev !== undefined && s.date >= since) last = { name: s.exName, set: s };
      best.set(s.exName, sc.value);
    }
  }
  return last;
}

/** Tarjetas que no son imprescindibles: si fallan, no salen (Inicio sigue). */
async function optionalCard(make) {
  try {
    return (await make()) || "";
  } catch (e) {
    console.error("Tarjeta de Inicio:", e);
    return "";
  }
}

async function renderHomeView(container) {
  const [plan, { sets }, weights] = await Promise.all([computeTodayPlan(), loadSetsForStats(), DB.getAll("bodyWeights")]);
  const today = todayISO();
  const dates = [...new Set(sets.map((s) => s.date))].sort();
  const lastTrained = dates.filter((d) => d < today).pop() || null;
  const prsToday = prsBetween(sets, today, today);
  const mood = mascotMood(plan, plan.trainedToday ? today : lastTrained, prsToday.length > 0);
  const daysOff = lastTrained ? Math.round((Date.parse(today) - Date.parse(lastTrained)) / 86400000) : 0;

  // Hoy
  const exercises = plan.dayId ? await getDayExercises(plan.dayId) : [];
  const zones = zonesForExercises(exercises.map((ex) => effectiveExercise(ex).name));
  let todayTitle = plan.dayId ? escapeHtml(dayLabel(plan.dayId)) : "Sin entreno";
  let todayMeta = zones.join(" · ");
  let cta = plan.trainedToday ? "▶️ Seguir entreno" : "▶️ Empezar entreno";
  if (plan.status === "finished") {
    todayTitle = "✅ Hecho por hoy";
    todayMeta = plan.nextDayId ? `Próximo: ${escapeHtml(dayLabel(plan.nextDayId))}` : "¡Semana completada! 🎉";
    cta = "Ver lo de hoy";
  } else if (plan.status === "restDay") {
    todayTitle = "Día de descanso 😴";
    todayMeta = "Un paseo o cardio suave está genial.";
    cta = "Ver entreno";
  } else if (plan.status === "weekDone") {
    todayTitle = "Semana completada 🎉";
    todayMeta = "Toca descansar o algo de cardio suave.";
    cta = "Ver entreno";
  } else if (plan.status === "blockDone") {
    todayTitle = "Rutina completada 🎉";
    todayMeta = "Elige cuántos días vas y cuándo empiezas.";
    cta = "Elegir";
  } else if (plan.status === "notStarted") {
    todayTitle = "Aún no empieza tu semana 😴";
    todayMeta = `Empieza el ${formatDateLabel(plan.block.start)}.`;
    cta = "Ver entreno";
  }
  if (plan.blockQuestion === "ended") {
    todayMeta = "Tu semana ha terminado: ¿continúas con lo que falta o empiezas otra?";
    cta = "Elegir";
  }

  // Semana
  const weekStart = weekStartISO(today);
  const weekDays = new Set(sets.filter((s) => s.date >= weekStart && s.date <= today).map((s) => s.date)).size;
  const goal = plan.daysPerWeek || plan.training?.daysPerWeek || 0;
  const streak = weekStreak(sets, today);

  // Ultimo record (30 dias)
  const lastPr = lastRecordSince(sets, addDaysISO(today, -30));

  // Peso: ultimo y cambio frente a hace ~7 dias
  const ws = weights.slice().sort((a, b) => a.date.localeCompare(b.date));
  const lastW = ws[ws.length - 1];
  const weekAgo = ws.filter((w) => w.date <= addDaysISO(today, -7)).pop();
  const wDiff = lastW && weekAgo ? lastW.weightKg - weekAgo.weightKg : null;

  const settings = plan.settings;
  container.innerHTML = `
    <section class="home-mascot mood-${mood}" aria-label="Tu compañero">
      <div class="mascot-face" id="home-mascot">${await optionalCard(() => mascotSvg(mood))}</div>
      <p class="mascot-bubble">${mascotLine(mood, plan, daysOff)}</p>
    </section>

    <section class="home-today" aria-labelledby="home-today-title">
      <div class="home-kicker">Hoy</div>
      <h2 class="home-today-title" id="home-today-title">${todayTitle}</h2>
      ${todayMeta ? `<p class="home-today-meta">${todayMeta}</p>` : ""}
      <button class="primary-btn" id="home-go">${cta}</button>
    </section>

    <div class="home-grid">
      <button class="home-tile" id="home-week" aria-label="Esta semana: ${weekDays} de ${goal} días">
        <span class="home-tile-label">Esta semana</span>
        <span class="home-tile-value">${weekDays}${goal ? `<small>/${goal}</small>` : ""}</span>
        <span class="sum-dots" aria-hidden="true">${Array.from({ length: Math.max(goal, weekDays) }, (_, i) => `<i class="${i < weekDays ? "on" : ""}"></i>`).join("")}</span>
        <span class="home-tile-sub">${streak >= 2 ? `🔥 ${streak} semanas seguidas` : "Días entrenados"}</span>
      </button>
      <button class="home-tile" id="home-pr">
        <span class="home-tile-label">Último récord</span>
        ${
          lastPr
            ? `<span class="home-tile-value small">🏆 ${formatSegments(lastPr.set.segments)}</span><span class="home-tile-sub">${escapeHtml(lastPr.name)} · ${formatDateLabel(lastPr.set.date)}</span>`
            : `<span class="home-tile-value small">—</span><span class="home-tile-sub">Aún sin récords este mes</span>`
        }
      </button>
      <button class="home-tile" id="home-weight">
        <span class="home-tile-label">Tu peso</span>
        ${
          lastW
            ? `<span class="home-tile-value small">${fmtW(lastW.weightKg)}</span><span class="home-tile-sub">${
                wDiff === null ? formatDateLabel(lastW.date) : Math.abs(wDiff) < 0.05 ? "Igual que hace una semana" : `${wDiff > 0 ? "▲" : "▼"} ${fmtW(Math.abs(wDiff))} en 7 días`
              }</span>`
            : `<span class="home-tile-value small">—</span><span class="home-tile-sub">Toca para apuntarlo</span>`
        }
      </button>
      <button class="home-tile" id="home-summary">
        <span class="home-tile-label">Resumen</span>
        <span class="home-tile-value small">📊</span>
        <span class="home-tile-sub">Tu semana en tarjetas</span>
      </button>
    </div>

    ${await optionalCard(() => weekSummaryHtml(settings))}
    ${await optionalCard(() => backupNudgeHtml(settings, settings.cloudBackup ? 0 : sets.length))}
    ${await optionalCard(() => codeReminderHtml(settings))}
  `;

  const rerender = () => renderHomeView(container);
  container.querySelector("#home-go").addEventListener("click", () => switchToView("workout"));
  container.querySelector("#home-week").addEventListener("click", () => switchToView("history"));
  container.querySelector("#home-pr").addEventListener("click", () => switchToView("charts"));
  container.querySelector("#home-weight").addEventListener("click", () => switchToView("weight"));
  container.querySelector("#home-summary").addEventListener("click", () => openWeekSummarySheet());
  bindWeekSummary(rerender);
  bindBackupNudge(rerender);
  bindCodeReminder(rerender);
}

window.renderHomeView = renderHomeView;
