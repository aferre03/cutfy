// Registro de cardio ("He hecho cardio"): tipo, duracion e intensidad, y los
// datos que tenga cada maquina o actividad (velocidad, inclinacion, nivel,
// distancia, pasos...). Las kcal se pueden poner de la maquina o el reloj;
// si no, se estiman con METs x peso corporal x horas.
// El cardio NO cuenta como dia de entreno de fuerza: un dia de descanso con
// cardio sigue siendo descanso (no rompe la cuenta de dias seguidos).

const CARDIO_FIELDS = {
  speed: { label: "Velocidad (km/h)", decimal: true },
  incline: { label: "Inclinación (%)", decimal: true },
  level: { label: "Nivel / resistencia", decimal: false },
  distance: { label: "Distancia (km)", decimal: true },
  meters: { label: "Metros", decimal: false },
  floors: { label: "Pisos / escalones", decimal: false },
  steps: { label: "Pasos", decimal: false },
  rpm: { label: "Cadencia (rpm)", decimal: false },
  rounds: { label: "Rondas", decimal: false },
};

/** Tipos de cardio: campos propios y METs (suave / moderado / intenso). */
const CARDIO_TYPES = {
  treadmill_walk: { label: "Cinta (andar)", emoji: "🚶", fields: ["speed", "incline", "distance"], met: [3, 4.5, 6.5] },
  treadmill_run: { label: "Cinta (correr)", emoji: "🏃", fields: ["speed", "incline", "distance"], met: [7, 9.5, 12] },
  bike: { label: "Bici estática", emoji: "🚴", fields: ["level", "rpm", "distance"], met: [4, 6.5, 9] },
  elliptical: { label: "Elíptica", emoji: "⛷️", fields: ["level", "rpm", "distance"], met: [4.5, 5.5, 7.5] },
  rower: { label: "Remo (ergómetro)", emoji: "🚣", fields: ["level", "meters"], met: [4.5, 7, 9.5] },
  stairs: { label: "Escaladora", emoji: "🪜", fields: ["level", "floors"], met: [5, 8, 10] },
  walk: { label: "Caminar (fuera)", emoji: "🚶", fields: ["distance", "steps"], met: [3, 3.8, 5] },
  run: { label: "Correr (fuera)", emoji: "🏃", fields: ["distance"], met: [7, 9.8, 12.5] },
  cycling: { label: "Bici (fuera)", emoji: "🚲", fields: ["distance"], met: [4, 7.5, 10] },
  swim: { label: "Natación", emoji: "🏊", fields: ["meters"], met: [5, 7, 9.8] },
  rope: { label: "Comba", emoji: "🪢", fields: ["rounds"], met: [8.8, 11, 12.3] },
  hiit: { label: "HIIT / circuito", emoji: "🔥", fields: ["rounds"], met: [6, 8, 10] },
  class: { label: "Clase (spinning, zumba...)", emoji: "💃", fields: [], met: [5, 7, 8.5] },
  sport: { label: "Deporte (fútbol, pádel...)", emoji: "⚽", fields: [], met: [5, 7, 9] },
  other: { label: "Otro", emoji: "❤️", fields: ["distance"], met: [3.5, 5.5, 8] },
};

const CARDIO_INTENSITY = [
  { id: 0, label: "Suave", hint: "Puedes hablar sin problema" },
  { id: 1, label: "Moderado", hint: "Hablas con frases cortas" },
  { id: 2, label: "Intenso", hint: "Casi no puedes hablar" },
];

/** kcal estimadas: MET x peso (kg) x horas. */
function estimateCardioKcal(typeId, intensity, minutes, weightKg) {
  const t = CARDIO_TYPES[typeId];
  if (!t || !weightKg || !minutes) return null;
  return Math.round(t.met[intensity] * weightKg * (minutes / 60));
}

/** Consejo de cardio segun el objetivo de la dieta. */
function cardioTip(dietGoal) {
  if (dietGoal === "bulk") {
    return "En volumen, el cardio suave o moderado (2-3 veces por semana) es sano y no frena el músculo. Evita mucho HIIT, que cansa las piernas, y come un poco más para compensar lo que gastas.";
  }
  if (dietGoal === "cut") {
    return "En definición el cardio ayuda a gastar más. Lo que mejor conserva la fuerza es lo suave (caminar, bici, elíptica); el HIIT, con moderación y lejos del día de pierna.";
  }
  return "Para la salud, unos 150 minutos a la semana de cardio moderado (o caminar a diario) es una gran base. Mejor después de las pesas o en los días de descanso.";
}

function cardioSummary(c) {
  const t = CARDIO_TYPES[c.type] || CARDIO_TYPES.other;
  const parts = [`${c.minutes} min`];
  if (c.distance) parts.push(`${String(c.distance).replace(".", ",")} km`);
  if (c.speed) parts.push(`${String(c.speed).replace(".", ",")} km/h`);
  if (c.incline) parts.push(`${String(c.incline).replace(".", ",")}% inclinación`);
  if (c.level) parts.push(`nivel ${c.level}`);
  if (c.meters) parts.push(`${c.meters} m`);
  if (c.kcal) parts.push(`${c.kcal} kcal${c.kcalEstimated ? " (estimadas)" : ""}`);
  return `${t.emoji} ${t.label} · ${parts.join(" · ")}`;
}

/** Hoja "He hecho cardio". onSaved se llama al guardar. */
async function openCardioSheet(onSaved, date = todayISO()) {
  const [settings, weights] = await Promise.all([DB.get("settings", "main"), DB.getAll("bodyWeights")]);
  const latest = weights.slice().sort((a, b) => b.date.localeCompare(a.date))[0];
  const weightKg = latest?.weightKg || settings.dietPlan?.startWeightKg || null;
  const state = { type: null, intensity: 1 };

  const overlay = openSheetOverlay(`<div class="sheet" id="cardio-sheet"></div>`);
  const sheetEl = overlay.querySelector("#cardio-sheet");
  const num = (id) => {
    const el = sheetEl.querySelector(`#${id}`);
    if (!el || !el.value.trim()) return null;
    const v = Number(el.value.replace(",", "."));
    return Number.isFinite(v) && v >= 0 ? v : null;
  };

  function paintTypes() {
    sheetEl.innerHTML = `
      <div class="sheet-title">🏃 ¿Qué cardio has hecho?</div>
      <p class="hint">${cardioTip(settings.dietPlan?.goal)}</p>
      <div class="cardio-grid">
        ${Object.entries(CARDIO_TYPES)
          .map(([id, t]) => `<button class="secondary-btn cardio-type" data-type="${id}">${t.emoji}<span>${t.label}</span></button>`)
          .join("")}
      </div>
      <button class="secondary-btn" id="cardio-cancel">Cancelar</button>
    `;
    sheetEl.querySelector("#cardio-cancel").addEventListener("click", () => overlay.remove());
    sheetEl.querySelectorAll("[data-type]").forEach((btn) =>
      btn.addEventListener("click", () => {
        state.type = btn.dataset.type;
        paintForm();
      })
    );
  }

  function paintForm() {
    const t = CARDIO_TYPES[state.type];
    sheetEl.innerHTML = `
      <button class="back-btn" id="cardio-back">← Otro tipo</button>
      <div class="sheet-title">${t.emoji} ${t.label}</div>
      <label class="field-label" for="c-min">Duración (minutos)</label>
      <input type="number" inputmode="numeric" id="c-min" class="note-input" min="1" max="600" placeholder="ej. 30" />
      <label class="field-label">Intensidad</label>
      <div class="choice-row">
        ${CARDIO_INTENSITY.map(
          (i) => `<button class="choice-chip ${i.id === state.intensity ? "active" : ""}" data-intensity="${i.id}">${i.label}</button>`
        ).join("")}
      </div>
      <p class="hint">${CARDIO_INTENSITY[state.intensity].hint}.</p>
      ${t.fields
        .map(
          (f) => `
        <label class="field-label" for="c-${f}">${CARDIO_FIELDS[f].label} <span class="hint">(opcional)</span></label>
        <input type="text" inputmode="${CARDIO_FIELDS[f].decimal ? "decimal" : "numeric"}" id="c-${f}" class="note-input" />`
        )
        .join("")}
      <div class="form-row-2">
        <div>
          <label class="field-label" for="c-kcal">Kcal (máquina/reloj)</label>
          <input type="number" inputmode="numeric" id="c-kcal" class="note-input" placeholder="opcional" />
        </div>
        <div>
          <label class="field-label" for="c-hr">Pulsaciones medias</label>
          <input type="number" inputmode="numeric" id="c-hr" class="note-input" placeholder="opcional" />
        </div>
      </div>
      <p class="hint" id="c-estimate"></p>
      <input type="text" id="c-note" class="note-input" maxlength="80" placeholder="Nota (opcional)" />
      <button class="primary-btn" id="cardio-save">Guardar cardio</button>
    `;

    const updateEstimate = () => {
      const est = estimateCardioKcal(state.type, state.intensity, num("c-min"), weightKg);
      sheetEl.querySelector("#c-estimate").textContent = est
        ? `Si no pones las kcal, se estiman unas ${est} kcal (con tu peso de ${String(weightKg).replace(".", ",")} kg).`
        : weightKg
        ? ""
        : "Registra tu peso en Progreso → Peso para poder estimar las kcal.";
    };
    sheetEl.querySelector("#c-min").addEventListener("input", updateEstimate);
    sheetEl.querySelector("#cardio-back").addEventListener("click", paintTypes);
    sheetEl.querySelectorAll("[data-intensity]").forEach((btn) =>
      btn.addEventListener("click", () => {
        state.intensity = Number(btn.dataset.intensity);
        const min = sheetEl.querySelector("#c-min").value;
        paintForm();
        sheetEl.querySelector("#c-min").value = min;
        updateEstimate();
      })
    );
    sheetEl.querySelector("#cardio-save").addEventListener("click", async () => {
      const minutes = num("c-min");
      if (!minutes) {
        alert("Pon cuántos minutos has hecho.");
        return;
      }
      const entry = { date, type: state.type, intensity: state.intensity, minutes, createdAt: new Date().toISOString() };
      for (const f of t.fields) {
        const v = num(`c-${f}`);
        if (v !== null) entry[f] = v;
      }
      const kcal = num("c-kcal");
      const hr = num("c-hr");
      if (hr) entry.avgHr = hr;
      if (kcal) entry.kcal = kcal;
      else {
        const est = estimateCardioKcal(state.type, state.intensity, minutes, weightKg);
        if (est) {
          entry.kcal = est;
          entry.kcalEstimated = true;
        }
      }
      const note = sheetEl.querySelector("#c-note").value.trim();
      if (note) entry.note = note;
      await DB.add("cardio", entry);
      overlay.remove();
      if (onSaved) onSaved();
    });
    updateEstimate();
  }

  paintTypes();
}

window.openCardioSheet = openCardioSheet;
window.cardioSummary = cardioSummary;
window.CARDIO_TYPES = CARDIO_TYPES;
