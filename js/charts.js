// Progreso → Graficas. Graficas sencillas en SVG (sin librerias, para que
// funcionen sin conexion): una sola serie cada una, en el color de la app,
// cuadricula discreta y el valor al tocar un punto o una barra.
//  - Numeros destacados: peso, entrenos del mes, series de la semana, racha.
//  - Series por musculo esta semana frente a lo recomendado.
//  - Peso corporal (con rango 1M / 3M / 6M / Todo) y su media de 7 dias.
//  - Fuerza estimada (1RM) de un ejercicio a elegir y los records.
//  - Series por semana (ultimas 12), cardio si hay y un calendario del
//    año (meses en filas, dias en columnas) con lo que se hizo cada dia.

const chartsState = { range: 90, exercise: null };

const CHART_H = 170;
const CHART_PAD = { top: 12, right: 12, bottom: 24, left: 36 };

function fmtNum1(x) {
  return (Math.round(x * 10) / 10).toLocaleString("es-ES");
}

const SHORT_DATE = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short" });
function shortDate(iso) {
  return SHORT_DATE.format(new Date(`${iso}T00:00:00Z`)).replace(".", "");
}

/** Escala "bonita" para el eje Y: 3-4 marcas redondas. */
function niceTicks(min, max, count = 4) {
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const span = max - min;
  const step0 = span / count;
  const mag = 10 ** Math.floor(Math.log10(step0));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= step0) || step0;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Math.round(v * 100) / 100);
  return ticks;
}

/** Grafica de linea. points = [{ x: fechaISO, y, tip }]. Con avg (mismas
 * fechas), la linea fuerte es la media y los puntos sueltos van en gris. */
function lineChartHtml(id, points, unit, avg = null) {
  if (points.length < 2) return `<p class="hint chart-empty">Hacen falta al menos 2 registros para dibujar la gráfica.</p>`;
  const W = 340;
  const xs = points.map((p) => Date.parse(p.x));
  const ys = points.map((p) => p.y).concat(avg ? avg.map((p) => p.y) : []);
  const ticks = niceTicks(Math.min(...ys), Math.max(...ys));
  const yMin = ticks[0];
  const yMax = ticks[ticks.length - 1];
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const px = (t) => CHART_PAD.left + ((t - x0) / (x1 - x0 || 1)) * (W - CHART_PAD.left - CHART_PAD.right);
  const py = (v) => CHART_PAD.top + (1 - (v - yMin) / (yMax - yMin || 1)) * (CHART_H - CHART_PAD.top - CHART_PAD.bottom);
  const path = points.map((p, i) => `${i ? "L" : "M"}${px(xs[i]).toFixed(1)},${py(p.y).toFixed(1)}`).join(" ");
  const last = points[points.length - 1];
  return `
    <div class="chart" data-chart="${id}">
      <svg viewBox="0 0 ${W} ${CHART_H}" role="img" aria-label="Gráfica de ${unit}">
        ${ticks
          .map(
            (t) => `<line class="grid" x1="${CHART_PAD.left}" x2="${W - CHART_PAD.right}" y1="${py(t)}" y2="${py(t)}" />
            <text class="axis" x="${CHART_PAD.left - 6}" y="${py(t) + 3}" text-anchor="end">${fmtNum1(t)}</text>`
          )
          .join("")}
        <text class="axis" x="${CHART_PAD.left}" y="${CHART_H - 6}">${shortDate(points[0].x)}</text>
        <text class="axis" x="${W - CHART_PAD.right}" y="${CHART_H - 6}" text-anchor="end">${shortDate(last.x)}</text>
        <path class="line ${avg ? "raw" : ""}" d="${path}" />
        ${
          avg
            ? `<path class="line" d="${avg.map((p, i) => `${i ? "L" : "M"}${px(xs[i]).toFixed(1)},${py(p.y).toFixed(1)}`).join(" ")}" />`
            : ""
        }
        ${points.map((p, i) => `<circle class="dot ${avg ? "raw" : ""}" cx="${px(xs[i])}" cy="${py(p.y)}" r="${points.length > 40 || avg ? 2.5 : 3.5}" />`).join("")}
        <line class="crosshair" x1="0" x2="0" y1="${CHART_PAD.top}" y2="${CHART_H - CHART_PAD.bottom}" />
        <circle class="focus" r="5" cx="-10" cy="-10" />
      </svg>
      ${
        avg
          ? `<div class="chart-legend"><span><i class="lg-dot"></i>Cada pesaje</span><span><i class="lg-line"></i>Media de 7 días</span></div>`
          : ""
      }
      <div class="chart-tip" hidden></div>
    </div>
  `;
}

/** Grafica de barras. bars = [{ label, value, tip }]. */
function barChartHtml(id, bars, unit) {
  if (!bars.some((b) => b.value > 0)) return `<p class="hint chart-empty">Aún no hay datos.</p>`;
  const W = 340;
  const ticks = niceTicks(0, Math.max(...bars.map((b) => b.value)), 3);
  const yMax = ticks[ticks.length - 1];
  const innerW = W - CHART_PAD.left - CHART_PAD.right;
  const slot = innerW / bars.length;
  const bw = Math.max(4, slot - 4); // 2px de hueco a cada lado
  const py = (v) => CHART_PAD.top + (1 - v / (yMax || 1)) * (CHART_H - CHART_PAD.top - CHART_PAD.bottom);
  const base = py(0);
  return `
    <div class="chart" data-chart="${id}">
      <svg viewBox="0 0 ${W} ${CHART_H}" role="img" aria-label="Gráfica de ${unit}">
        ${ticks
          .map(
            (t) => `<line class="grid" x1="${CHART_PAD.left}" x2="${W - CHART_PAD.right}" y1="${py(t)}" y2="${py(t)}" />
            <text class="axis" x="${CHART_PAD.left - 6}" y="${py(t) + 3}" text-anchor="end">${fmtNum1(t)}</text>`
          )
          .join("")}
        ${bars
          .map((b, i) => {
            const x = CHART_PAD.left + i * slot + (slot - bw) / 2;
            const h = Math.max(0, base - py(b.value));
            const r = Math.min(4, h, bw / 2);
            // Barra con las esquinas de arriba redondeadas y apoyada en la base.
            const d = h
              ? `M${x},${base} V${base - h + r} Q${x},${base - h} ${x + r},${base - h} H${x + bw - r} Q${x + bw},${base - h} ${x + bw},${base - h + r} V${base} Z`
              : "";
            return `<path class="bar" data-i="${i}" d="${d}" />
              <rect class="bar-hit" data-i="${i}" x="${CHART_PAD.left + i * slot}" y="${CHART_PAD.top}" width="${slot}" height="${base - CHART_PAD.top}" />`;
          })
          .join("")}
        <text class="axis" x="${CHART_PAD.left}" y="${CHART_H - 6}">${bars[0].label}</text>
        <text class="axis" x="${W - CHART_PAD.right}" y="${CHART_H - 6}" text-anchor="end">${bars[bars.length - 1].label}</text>
      </svg>
      <div class="chart-tip" hidden></div>
    </div>
  `;
}

/** Tocar / pasar el dedo por la grafica: el valor del punto o barra mas cercano. */
function bindChart(container, id, items, kind) {
  const box = container.querySelector(`[data-chart="${id}"]`);
  if (!box) return;
  const svg = box.querySelector("svg");
  const tip = box.querySelector(".chart-tip");
  const show = (clientX) => {
    const rect = svg.getBoundingClientRect();
    const vbX = ((clientX - rect.left) / rect.width) * 340;
    let i;
    if (kind === "bar") {
      const slot = (340 - CHART_PAD.left - CHART_PAD.right) / items.length;
      i = Math.min(items.length - 1, Math.max(0, Math.floor((vbX - CHART_PAD.left) / slot)));
      box.querySelectorAll(".bar").forEach((b) => b.classList.toggle("active", Number(b.dataset.i) === i));
    } else {
      const dots = [...box.querySelectorAll(".dot")];
      i = dots.reduce((best, d, k) => (Math.abs(d.cx.baseVal.value - vbX) < Math.abs(dots[best].cx.baseVal.value - vbX) ? k : best), 0);
      const d = dots[i];
      const cross = box.querySelector(".crosshair");
      cross.setAttribute("x1", d.cx.baseVal.value);
      cross.setAttribute("x2", d.cx.baseVal.value);
      cross.style.opacity = 1;
      const focus = box.querySelector(".focus");
      focus.setAttribute("cx", d.cx.baseVal.value);
      focus.setAttribute("cy", d.cy.baseVal.value);
    }
    tip.hidden = false;
    tip.innerHTML = items[i].tip;
    const leftPx = ((kind === "bar" ? CHART_PAD.left + ((i + 0.5) * (340 - CHART_PAD.left - CHART_PAD.right)) / items.length : box.querySelectorAll(".dot")[i].cx.baseVal.value) / 340) * rect.width;
    tip.style.left = `${Math.min(rect.width - tip.offsetWidth, Math.max(0, leftPx - tip.offsetWidth / 2))}px`;
  };
  svg.addEventListener("pointermove", (e) => show(e.clientX));
  svg.addEventListener("pointerdown", (e) => show(e.clientX));
  svg.addEventListener("pointerleave", () => {
    tip.hidden = true;
    box.querySelectorAll(".bar.active").forEach((b) => b.classList.remove("active"));
    const cross = box.querySelector(".crosshair");
    if (cross) cross.style.opacity = 0;
  });
}

function statTileHtml(value, label, sub = "") {
  return `<div class="stat-tile"><div class="stat-value">${value}</div><div class="stat-label">${label}</div>${
    sub ? `<div class="stat-sub">${sub}</div>` : ""
  }</div>`;
}

/** Fechas ISO de los lunes de las ultimas n semanas (la mas antigua primero). */
function lastWeeks(n) {
  const thisWeek = weekStartISO(todayISO());
  const out = [];
  for (let i = n - 1; i >= 0; i--) out.push(new Date(Date.parse(thisWeek) - i * 7 * 86400000).toISOString().slice(0, 10));
  return out;
}

const MONTHS_SHORT = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const LONG_DATE = new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

/** Calendario del año: una fila por mes (enero arriba) y una casilla por
 * dia del 1 al 31, rellena si se entreno (o mas clara si solo cardio). */
function calendarHtml(setsByDate, cardioByDate, today, year) {
  const head = Array.from({ length: 31 }, (_, i) => {
    const d = i + 1;
    return `<span class="cal-num">${d === 1 || d % 5 === 0 ? d : ""}</span>`;
  }).join("");
  const rows = MONTHS_SHORT.map((label, m) => {
    const daysInMonth = new Date(Date.UTC(year, m + 1, 0)).getUTCDate();
    const cells = Array.from({ length: 31 }, (_, i) => {
      if (i >= daysInMonth) return `<span></span>`;
      const date = `${year}-${String(m + 1).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`;
      if (date > today) return `<span class="cal-cell future"></span>`;
      const kind = setsByDate.has(date) ? "train" : cardioByDate.has(date) ? "cardio" : "";
      return `<button class="cal-cell ${kind} ${date === today ? "today" : ""}" data-date="${date}" aria-label="${date}"></button>`;
    }).join("");
    return `<span class="cal-month">${label}</span>${cells}`;
  }).join("");
  return `
    <div class="cal">
      <span></span>${head}
      ${rows}
    </div>
    <div class="chart-legend"><span><i class="lg-sq train"></i>Fuerza</span><span><i class="lg-sq cardio"></i>Solo cardio</span><span><i class="lg-sq"></i>Descanso</span></div>
    <div class="cal-tip hint" id="cal-tip">Toca un día para ver qué hiciste.</div>
  `;
}

/** Al tocar un dia: que dia de la rutina fue, cada ejercicio con sus series
 * y el cardio. */
function bindCalendar(container, setsByDate, cardioByDate, exerciseById, setName, today) {
  const tip = container.querySelector("#cal-tip");
  container.querySelector("#cal-search").addEventListener("click", () =>
    openDatePicker({
      setsByDate,
      cardioByDate,
      today,
      selected: chartsState.calSel,
      onPick: (date) => {
        // La tabla pasa al año de esa fecha y se abre lo que se hizo ese dia.
        chartsState.calYear = Number(date.slice(0, 4));
        chartsState.calSel = date;
        chartsState.calScroll = true;
        renderChartsView(container);
      },
    })
  );
  container.querySelectorAll(".cal-cell[data-date]").forEach((cell) =>
    cell.addEventListener("click", () => {
      container.querySelectorAll(".cal-cell.sel").forEach((c) => c.classList.remove("sel"));
      chartsState.calSel = cell.dataset.date;
      cell.classList.add("sel");
      const date = cell.dataset.date;
      const daySets = (setsByDate.get(date) || []).slice().sort((a, b) => a.timestamp.localeCompare(b.timestamp));
      const dayCount = new Map();
      const byExercise = new Map();
      for (const s of daySets) {
        const dayId = exerciseById.get(s.exerciseId)?.dayId;
        if (dayId) dayCount.set(dayId, (dayCount.get(dayId) || 0) + 1);
        const name = setName(s);
        if (!byExercise.has(name)) byExercise.set(name, []);
        byExercise.get(name).push(s.segments.map((g) => (g.time ? fmtSecs(g.reps) : g.weight ? `${g.reps}×${fmtW(g.weight)}` : `${g.reps} reps`)).join(" + "));
      }
      const dayId = [...dayCount.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
      const lines = [...byExercise.entries()].map(
        ([name, list]) => `<li><strong>${escapeHtml(name)}</strong> · ${list.length} ${list.length === 1 ? "serie" : "series"}<span class="hint"> (${list.join(" · ")})</span></li>`
      );
      (cardioByDate.get(date) || []).forEach((c) => lines.push(`<li>${escapeHtml(cardioSummary(c))}</li>`));
      tip.innerHTML = `
        <div><strong>${LONG_DATE.format(new Date(`${date}T00:00:00Z`))}</strong>${
          daySets.length ? ` · 💪 ${escapeHtml(dayId ? dayLabel(dayId) : "Entreno")} (${daySets.length} series)` : lines.length ? "" : " · Descanso"
        }</div>
        ${lines.length ? `<ul class="cal-detail">${lines.join("")}</ul>` : ""}`;
    })
  );
  const sel = chartsState.calSel && container.querySelector(`.cal-cell[data-date="${chartsState.calSel}"]`);
  if (sel) {
    sel.click();
    if (chartsState.calScroll) tip.scrollIntoView({ block: "center" });
    chartsState.calScroll = false;
  }
}

const MONTHS_LONG = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];

/** Buscar por fecha: calendario de un mes (flechas para moverse). Tocando el
 * titulo se pasa a los 12 meses del año, y otra vez a los años. Los dias
 * entrenados salen en rojo. onPick(fechaISO) al elegir un dia. */
function openDatePicker({ setsByDate, cardioByDate, today, selected, onPick }) {
  const start = selected || today;
  const st = { mode: "days", y: Number(start.slice(0, 4)), m: Number(start.slice(5, 7)) - 1 };
  const pad = (n) => String(n).padStart(2, "0");
  const trainedMonths = new Set([...setsByDate.keys()].map((d) => d.slice(0, 7)));
  const trainedYears = new Set([...setsByDate.keys()].map((d) => d.slice(0, 4)));
  const overlay = openSheetOverlay(`<div class="sheet" id="dp-sheet"></div>`);
  const sheet = overlay.querySelector("#dp-sheet");

  function paint() {
    let title;
    let corner = "";
    let body;
    if (st.mode === "days") {
      title = `${MONTHS_LONG[st.m]} ${st.y}`;
      const offset = (new Date(Date.UTC(st.y, st.m, 1)).getUTCDay() + 6) % 7;
      const inMonth = new Date(Date.UTC(st.y, st.m + 1, 0)).getUTCDate();
      const total = Math.ceil((offset + inMonth) / 7) * 7;
      const cells = [];
      for (let i = 0; i < total; i++) {
        const date = new Date(Date.UTC(st.y, st.m, 1 - offset + i)).toISOString().slice(0, 10);
        const kind = setsByDate.has(date) ? "train" : cardioByDate.has(date) ? "cardio" : "";
        const cls = [kind, i < offset || i >= offset + inMonth ? "out" : "", date === today ? "today" : "", date === selected ? "sel" : ""];
        cells.push(`<button class="dp-day ${cls.join(" ")}" data-date="${date}" ${date > today ? "disabled" : ""}>${Number(date.slice(8))}</button>`);
      }
      body = `<div class="dp-grid dp-days">${["L", "M", "X", "J", "V", "S", "D"].map((d) => `<span class="dp-wd">${d}</span>`).join("")}${cells.join("")}</div>`;
    } else if (st.mode === "months") {
      title = `${st.y}`;
      body = `<div class="dp-grid dp-months">${MONTHS_LONG.map((name, m) => {
        const ym = `${st.y}-${pad(m + 1)}`;
        return `<button class="dp-cell ${trainedMonths.has(ym) ? "has" : ""} ${ym === today.slice(0, 7) ? "today" : ""}" data-month="${m}" ${
          ym > today.slice(0, 7) ? "disabled" : ""
        }>${name.slice(0, 3)}</button>`;
      }).join("")}</div>`;
    } else {
      const from = st.y - (st.y % 12);
      title = `${from} – ${from + 11}`;
      body = `<div class="dp-grid dp-months">${Array.from({ length: 12 }, (_, i) => from + i)
        .map(
          (y) =>
            `<button class="dp-cell ${trainedYears.has(String(y)) ? "has" : ""} ${String(y) === today.slice(0, 4) ? "today" : ""}" data-year="${y}" ${
              y > Number(today.slice(0, 4)) ? "disabled" : ""
            }>${y}</button>`
        )
        .join("")}</div>`;
    }
    if (st.mode !== "years") corner = `<button class="dp-corner" id="dp-corner">${st.mode === "days" ? st.y : "Años ▸"}</button>`;
    sheet.innerHTML = `
      <div class="dp-head">
        <button class="dp-title" id="dp-title">${title} ▾</button>
        ${corner}
        <div class="dp-arrows">
          <button class="dp-arrow" id="dp-prev" aria-label="Anterior">‹</button>
          <button class="dp-arrow" id="dp-next" aria-label="Siguiente">›</button>
        </div>
      </div>
      <p class="hint dp-hint">${
        st.mode === "days" ? "Toca el mes para elegir otro mes o año." : st.mode === "months" ? "Toca el año para ver otros años." : "Elige un año."
      }</p>
      ${body}
      <div class="dp-foot">
        <button class="secondary-btn" id="dp-today">Hoy</button>
        <button class="secondary-btn" id="dp-close">Cerrar</button>
      </div>
    `;
    sheet.querySelector("#dp-title").addEventListener("click", () => {
      st.mode = st.mode === "days" ? "months" : "years";
      paint();
    });
    sheet.querySelector("#dp-corner")?.addEventListener("click", () => {
      st.mode = st.mode === "days" ? "months" : "years";
      paint();
    });
    const step = (dir) => {
      if (st.mode === "days") {
        const d = new Date(Date.UTC(st.y, st.m + dir, 1));
        st.y = d.getUTCFullYear();
        st.m = d.getUTCMonth();
      } else st.y += dir * (st.mode === "months" ? 1 : 12);
      paint();
    };
    sheet.querySelector("#dp-prev").addEventListener("click", () => step(-1));
    sheet.querySelector("#dp-next").addEventListener("click", () => step(1));
    sheet.querySelector("#dp-close").addEventListener("click", () => overlay.remove());
    sheet.querySelector("#dp-today").addEventListener("click", () => {
      overlay.remove();
      onPick(today);
    });
    sheet.querySelectorAll("[data-date]").forEach((b) =>
      b.addEventListener("click", () => {
        overlay.remove();
        onPick(b.dataset.date);
      })
    );
    sheet.querySelectorAll("[data-month]").forEach((b) =>
      b.addEventListener("click", () => {
        st.m = Number(b.dataset.month);
        st.mode = "days";
        paint();
      })
    );
    sheet.querySelectorAll("[data-year]").forEach((b) =>
      b.addEventListener("click", () => {
        st.y = Number(b.dataset.year);
        st.mode = "months";
        paint();
      })
    );
  }
  paint();
}

async function renderChartsView(container) {
  const [sets, exercises, weights, settings, cardio] = await Promise.all([
    DB.getAll("sets"),
    DB.getAll("exercises"),
    DB.getAll("bodyWeights"),
    DB.get("settings", "main"),
    DB.getAll("cardio"),
  ]);
  const today = todayISO();
  const nameById = new Map(exercises.map((e) => [e.id, e.name]));
  const setName = (s) => canonicalExerciseName(s.name || nameById.get(s.exerciseId) || "");

  // --- Numeros destacados ---
  const sortedW = weights.slice().sort((a, b) => a.date.localeCompare(b.date));
  const lastW = sortedW[sortedW.length - 1];
  const monthAgo = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const wMonthAgo = sortedW.filter((w) => w.date <= monthAgo).pop();
  const wDelta = lastW && wMonthAgo ? lastW.weightKg - wMonthAgo.weightKg : null;
  const monthStart = today.slice(0, 8) + "01";
  const trainedDates = new Set(sets.map((s) => s.date));
  const monthDays = [...trainedDates].filter((d) => d >= monthStart).length;
  const weekStart = weekStartISO(today);
  const weekSets = sets.filter((s) => s.date >= weekStart);
  // Racha: semanas seguidas (hasta esta o la anterior) con al menos un entreno.
  const weeksWithTraining = new Set([...trainedDates].map((d) => weekStartISO(d)));
  let streak = 0;
  let w = weeksWithTraining.has(weekStart) ? weekStart : new Date(Date.parse(weekStart) - 7 * 86400000).toISOString().slice(0, 10);
  while (weeksWithTraining.has(w)) {
    streak++;
    w = new Date(Date.parse(w) - 7 * 86400000).toISOString().slice(0, 10);
  }

  // --- Series por musculo esta semana (1 principal, 0,5 si ayuda) ---
  const vol = weeklyVolume([{ exercises: weekSets.map((s) => ({ name: setName(s) })) }], () => 1);
  const muscleRows = VOLUME_GROUPS.map((g) => ({ g, v: vol[g], target: weeklySetTarget(settings.training, g) }));
  const maxMuscle = Math.max(...muscleRows.map((r) => Math.max(r.v, r.target)), 1);

  // --- Peso corporal ---
  const rangeStart = chartsState.range ? new Date(Date.now() - chartsState.range * 86400000).toISOString().slice(0, 10) : "";
  // Media de 7 dias: el peso sube y baja a diario (agua, sal, comida); la
  // media de los pesajes de la ultima semana muestra la tendencia real.
  const avgOf = (x) => {
    const from = new Date(Date.parse(x.date) - 6 * 86400000).toISOString().slice(0, 10);
    const win = sortedW.filter((y) => y.date >= from && y.date <= x.date);
    return win.reduce((acc, y) => acc + y.weightKg, 0) / win.length;
  };
  const inRange = sortedW.filter((x) => x.date >= rangeStart);
  const weightAvg = inRange.map((x) => ({ x: x.date, y: displayW(avgOf(x)) }));
  const weightPoints = inRange.map((x, i) => ({
    x: x.date,
    y: displayW(x.weightKg),
    tip: `<strong>${fmtW(x.weightKg)}</strong> · ${shortDate(x.date)}<br>Media 7 días: ${fmtNum1(weightAvg[i].y)} ${wUnit()}`,
  }));

  // --- Fuerza estimada por ejercicio ---
  const loadByName = new Map();
  const records = new Map();
  // Ejercicios por tiempo (plancha...): el mejor tiempo de cada dia.
  const timeByName = new Map();
  const timeRecords = new Map();
  for (const s of sets) {
    const name = setName(s);
    if (!name) continue;
    if (s.segments.some((g) => g.time)) {
      const secs = Math.max(...s.segments.map((g) => g.reps || 0));
      if (!timeByName.has(name)) timeByName.set(name, new Map());
      const byDate = timeByName.get(name);
      byDate.set(s.date, Math.max(byDate.get(s.date) || 0, secs));
      const rec = timeRecords.get(name);
      if (!rec || secs > rec.value) timeRecords.set(name, { name, value: secs, date: s.date, timed: true, first: rec && rec.first < s.date ? rec.first : s.date });
      else if (s.date < rec.first) rec.first = s.date;
      continue;
    }
    const base = baseWeightFor(name, equipmentBaseFor(settings));
    const sc = setScore(s.segments, base);
    if (sc.kind !== "load") continue;
    if (!loadByName.has(name)) loadByName.set(name, new Map());
    const byDate = loadByName.get(name);
    byDate.set(s.date, Math.max(byDate.get(s.date) || 0, sc.value));
    const rec = records.get(name);
    if (!rec || sc.value > rec.value) records.set(name, { name, value: sc.value, date: s.date, seg: s.segments[0], first: rec && rec.first < s.date ? rec.first : s.date });
    else if (s.date < rec.first) rec.first = s.date;
  }
  // Records: mejor serie (1RM estimado) de cada ejercicio, los mas recientes
  // primero. "Nuevo" si es de las 2 ultimas semanas y supera algo anterior.
  const twoWeeksAgo = new Date(Date.now() - 14 * 86400000).toISOString().slice(0, 10);
  const recordList = [...records.values(), ...timeRecords.values()].sort((a, b) => b.date.localeCompare(a.date) || b.value - a.value);
  const recordRowHtml = (r) => `
    <li class="record-row">
      <div class="record-main">
        <div class="record-name">${escapeHtml(r.name)}${r.date >= twoWeeksAgo && r.first < r.date ? ' <span class="record-new">nuevo</span>' : ""}</div>
        <div class="hint">${r.seg ? `${fmtW(r.seg.weight)} × ${r.seg.reps}` : r.timed ? "Por tiempo" : ""} · ${shortDate(r.date)}</div>
      </div>
      <div class="record-value">${r.timed ? `${fmtSecs(r.value)}<span class="hint">mejor tiempo</span>` : `${fmtW(r.value)}<span class="hint">1RM est.</span>`}</div>
    </li>`;
  const exerciseNames = [...loadByName.keys()].sort((a, b) => loadByName.get(b).size - loadByName.get(a).size || a.localeCompare(b, "es"));
  if (!chartsState.exercise || !loadByName.has(chartsState.exercise)) chartsState.exercise = exerciseNames[0] || null;
  const strengthPoints = chartsState.exercise
    ? [...loadByName.get(chartsState.exercise).entries()]
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([d, v]) => ({ x: d, y: displayW(v), tip: `<strong>${fmtW(v)}</strong> estimados · ${shortDate(d)}` }))
    : [];
  const timedNames = [...timeByName.keys()].sort((a, b) => timeByName.get(b).size - timeByName.get(a).size || a.localeCompare(b, "es"));
  if (!chartsState.timed || !timeByName.has(chartsState.timed)) chartsState.timed = timedNames[0] || null;
  const timedPoints = chartsState.timed
    ? [...timeByName.get(chartsState.timed).entries()]
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([d, v]) => ({ x: d, y: v, tip: `<strong>${fmtSecs(v)}</strong> · ${shortDate(d)}` }))
    : [];
  const bestStrength = strengthPoints.length ? Math.max(...strengthPoints.map((p) => p.y)) : null;

  // --- Por semana ---
  const weeks = lastWeeks(12);
  const weekLabel = (ws) => shortDate(ws);
  const setsPerWeek = weeks.map((ws) => {
    const we = new Date(Date.parse(ws) + 7 * 86400000).toISOString().slice(0, 10);
    const n = sets.filter((s) => s.date >= ws && s.date < we).length;
    return { label: weekLabel(ws), value: n, tip: `<strong>${n} series</strong> · semana del ${weekLabel(ws)}` };
  });
  // Calendario: series y minutos de cardio de cada dia.
  const setsByDate = new Map();
  sets.forEach((s) => setsByDate.set(s.date, [...(setsByDate.get(s.date) || []), s]));
  const cardioByDate = new Map();
  cardio.forEach((c) => cardioByDate.set(c.date, [...(cardioByDate.get(c.date) || []), c]));
  const calYear = chartsState.calYear || Number(today.slice(0, 4));
  const yearStart = `${calYear}-01-01`;
  const yearEnd = `${calYear}-12-31` < today ? `${calYear}-12-31` : today;
  const calDays = [...trainedDates].filter((d) => d >= yearStart && d <= yearEnd).length;
  // Media desde el primer entreno del año (no desde enero si se empezo despues).
  const firstThisYear = [...trainedDates].filter((d) => d >= yearStart && d <= yearEnd).sort()[0] || yearEnd;
  const yearWeeks = Math.max(1, (Date.parse(yearEnd) - Date.parse(firstThisYear)) / (7 * 86400000) + 1 / 7);
  const cardioPerWeek = weeks.map((ws) => {
    const we = new Date(Date.parse(ws) + 7 * 86400000).toISOString().slice(0, 10);
    const n = cardio.filter((c) => c.date >= ws && c.date < we).reduce((acc, c) => acc + (c.minutes || 0), 0);
    return { label: weekLabel(ws), value: n, tip: `<strong>${n} min</strong> de cardio · semana del ${weekLabel(ws)}` };
  });

  const ranges = [
    [30, "1M"],
    [90, "3M"],
    [180, "6M"],
    [0, "Todo"],
  ];

  container.innerHTML = `
    <div class="stat-grid">
      ${statTileHtml(
        lastW ? fmtW(lastW.weightKg) : "—",
        "Peso",
        wDelta === null ? "" : `${wDelta > 0 ? "+" : ""}${fmtW(wDelta)} en 30 días`
      )}
      ${statTileHtml(monthDays, "Entrenos este mes")}
      ${statTileHtml(weekSets.length, "Series esta semana")}
      ${statTileHtml(streak, streak === 1 ? "Semana seguida" : "Semanas seguidas", "con algún entreno")}
    </div>

    <section class="chart-card">
      <h3 class="chart-title">📊 Series por músculo esta semana</h3>
      <p class="hint">La raya marca lo recomendado para tu programa.</p>
      ${muscleRows
        .map(
          (r) => `
        <div class="hbar-row">
          <span class="hbar-label">${r.g}</span>
          <div class="hbar-track">
            <div class="hbar-fill ${r.v >= r.target ? "ok" : ""}" style="width:${(r.v / maxMuscle) * 100}%"></div>
            <div class="hbar-target" style="left:${(r.target / maxMuscle) * 100}%"></div>
          </div>
          <span class="hbar-value">${fmtNum1(r.v)}/${r.target}</span>
        </div>`
        )
        .join("")}
    </section>

    <section class="chart-card">
      <h3 class="chart-title">⚖️ Peso corporal</h3>
      <div class="choice-row chart-filters">
        ${ranges.map(([d, l]) => `<button class="choice-chip ${chartsState.range === d ? "active" : ""}" data-range="${d}">${l}</button>`).join("")}
      </div>
      ${weightPoints.length ? lineChartHtml("weight", weightPoints, "peso", weightPoints.length > 2 ? weightAvg : null) : `<p class="hint chart-empty">Registra tu peso en Progreso → Peso.</p>`}
    </section>

    <section class="chart-card">
      <h3 class="chart-title">💪 Fuerza estimada</h3>
      <details class="fold-mini"><summary>¿Qué es?</summary><p class="hint">Es el peso máximo que podrías levantar <strong>una sola vez</strong> (1RM), calculado a partir de tus series: p. ej. ${fmtW(100)} × 8 reps ≈ ${fmtW(127)}. Así se pueden comparar series con distinto peso y reps.</p></details>
      ${
        exerciseNames.length
          ? `<select id="chart-exercise" class="note-input">${exerciseNames
              .map((n) => `<option value="${escapeHtml(n)}" ${n === chartsState.exercise ? "selected" : ""}>${escapeHtml(n)}</option>`)
              .join("")}</select>
             ${bestStrength ? `<p class="hint">Mejor marca: <strong>${fmtNum1(bestStrength)} ${wUnit()}</strong> estimados (1RM, con la barra o máquina incluida).</p>` : ""}
             ${lineChartHtml("strength", strengthPoints, "fuerza estimada")}`
          : `<p class="hint chart-empty">Cuando apuntes series con peso aparecerá aquí cómo progresa cada ejercicio.</p>`
      }
    </section>

    ${
      timedNames.length
        ? `<section class="chart-card">
             <h3 class="chart-title">⏱️ Ejercicios por tiempo</h3>
             <select id="chart-timed" class="note-input">${timedNames
               .map((n) => `<option value="${escapeHtml(n)}" ${n === chartsState.timed ? "selected" : ""}>${escapeHtml(n)}</option>`)
               .join("")}</select>
             <p class="hint">Mejor marca: <strong>${fmtSecs(Math.max(...timedPoints.map((p) => p.y)))}</strong> (lo que más aguantaste cada día).</p>
             ${lineChartHtml("timed", timedPoints, "segundos")}
           </section>`
        : ""
    }

    ${
      recordList.length
        ? `<section class="chart-card">
             <h3 class="chart-title">🏅 Tus récords</h3>
             <p class="hint">Tu mejor serie de cada ejercicio (por fuerza estimada, o tiempo en los de tiempo), los más recientes primero.</p>
             <ul class="record-list">${recordList.slice(0, 5).map(recordRowHtml).join("")}</ul>
             ${
               recordList.length > 5
                 ? `<details class="record-more"><summary>Ver todos (${recordList.length})</summary><ul class="record-list">${recordList
                     .slice(5)
                     .map(recordRowHtml)
                     .join("")}</ul></details>`
                 : ""
             }
           </section>`
        : ""
    }

    <section class="chart-card">
      <h3 class="chart-title">🗓️ Series por semana</h3>
      ${barChartHtml("sets", setsPerWeek, "series por semana")}
    </section>

    <section class="chart-card">
      <div class="chart-title-row">
        <h3 class="chart-title">📅 Tus entrenos · ${calYear}</h3>
        <button class="secondary-btn cal-search" id="cal-search">🔎 Buscar fecha</button>
      </div>
      <p class="hint">${calDays} ${calDays === 1 ? "día" : "días"} en ${calYear} · media de ${fmtNum1(calDays / yearWeeks)} por semana.</p>
      ${calendarHtml(setsByDate, cardioByDate, today, calYear)}
    </section>

    ${
      cardio.length
        ? `<section class="chart-card">
             <h3 class="chart-title">🏃 Cardio por semana (minutos)</h3>
             ${barChartHtml("cardio", cardioPerWeek, "minutos de cardio")}
           </section>`
        : ""
    }
  `;

  container.querySelectorAll("[data-range]").forEach((btn) =>
    btn.addEventListener("click", () => {
      chartsState.range = Number(btn.dataset.range);
      renderChartsView(container);
    })
  );
  const select = container.querySelector("#chart-exercise");
  if (select) {
    select.addEventListener("change", () => {
      chartsState.exercise = select.value;
      renderChartsView(container);
    });
  }
  bindChart(container, "weight", weightPoints, "line");
  bindChart(container, "strength", strengthPoints, "line");
  bindChart(container, "timed", timedPoints, "line");
  const timedSelect = container.querySelector("#chart-timed");
  timedSelect?.addEventListener("change", () => {
    chartsState.timed = timedSelect.value;
    renderChartsView(container);
  });
  bindChart(container, "sets", setsPerWeek, "bar");
  bindCalendar(container, setsByDate, cardioByDate, new Map(exercises.map((e) => [e.id, e])), setName, today);
  bindChart(container, "cardio", cardioPerWeek, "bar");
}

window.renderChartsView = renderChartsView;
