// Ajustes de maquina (asiento, respaldo, altura de brazos/pin, pies, marco)
// y alternativas de ejercicio (sustituto solo para hoy o cambio definitivo
// del ejercicio de ese hueco en la rutina).

const MACHINE_FIELDS = [
  { key: "seat", label: "Asiento" },
  { key: "backrest", label: "Respaldo" },
  { key: "armHeight", label: "Altura brazos/pin" },
  { key: "feet", label: "Pies" },
  { key: "frame", label: "Marco" },
];
const MACHINE_VALUE_MAX = 20;

/** Vista del ejercicio a mostrar hoy: si tiene un sustituto marcado para
 * la fecha de hoy, se fusionan sus campos por encima de los originales. */
function effectiveExercise(ex) {
  if (ex.swapToday && ex.swapToday.date === todayISO()) {
    return { ...ex, ...ex.swapToday.alt, isSwapped: true, originalName: ex.name };
  }
  return { ...ex, isSwapped: false };
}

function renderMachineSettingsBox(exercise) {
  const fields = exercise.machineFields || [];
  if (fields.length === 0) return "";
  const values = exercise.machineValues || {};
  return `
    <div class="machine-box">
      <div class="machine-box-label">Ajustes de máquina</div>
      ${fields
        .map((key) => {
          const def = MACHINE_FIELDS.find((f) => f.key === key);
          const val = values[key] || 5;
          return `
            <div class="stepper-row">
              <span class="stepper-title">${def.label}</span>
              <div class="stepper">
                <button class="stepper-btn" data-machine-action="dec" data-field="${key}">−</button>
                <span class="stepper-value" data-machine-value="${key}">${val}</span>
                <button class="stepper-btn" data-machine-action="inc" data-field="${key}">+</button>
              </div>
            </div>
          `;
        })
        .join("")}
    </div>
  `;
}

function bindMachineSettingsBox(container, exercise) {
  container.querySelectorAll("[data-machine-action]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const field = btn.dataset.field;
      const values = exercise.machineValues || (exercise.machineValues = {});
      let val = values[field] || 5;
      val =
        btn.dataset.machineAction === "inc"
          ? Math.min(MACHINE_VALUE_MAX, val + 1)
          : Math.max(1, val - 1);
      values[field] = val;
      container.querySelector(`[data-machine-value="${field}"]`).textContent = val;
      await DB.put("exercises", exercise);
    });
  });
}

async function openMachineConfigSheet(exercise, onSaved) {
  const active = new Set(exercise.machineFields || []);
  const assumed = Boolean(baseInfo(exercise.name));
  const plateLoaded = typeof exercise.plateLoaded === "boolean" ? exercise.plateLoaded : assumed;
  const settingsNow = await DB.get("settings", "main");
  const allowBoost = !(settingsNow.training.noBoost || []).includes(exercise.id);
  let measure = measureOf(exercise);

  const overlay = openSheetOverlay(`
    <div class="sheet">
      <div class="sheet-title">⚙️ ${escapeHtml(exercise.name)}</div>
      <div class="field-label">Cómo se mide</div>
      <div class="choice-row" id="measure-row">
        ${MEASURES.map(([id, label]) => `<button class="choice-chip ${measure === id ? "active" : ""}" data-measure="${id}">${label}</button>`).join("")}
      </div>
      <p class="hint">«Tiempo» es para planchas y similares: apuntas segundos y tienes un ▶️ que los cuenta.</p>
      <div class="field-label">Ajustes de la máquina</div>
      <p class="hint">Marca los que apliquen. Se recordará el valor (1-${MACHINE_VALUE_MAX}) que pongas cada vez que entrenes este ejercicio.</p>
      <div class="sheet-options">
        ${MACHINE_FIELDS.map(
          (f) => `
          <label class="check-row">
            <input type="checkbox" data-field="${f.key}" ${active.has(f.key) ? "checked" : ""} />
            ${f.label}
          </label>
        `
        ).join("")}
      </div>
      <div class="field-label">Discos</div>
      <label class="check-row">
        <input type="checkbox" id="plate-loaded" ${plateLoaded ? "checked" : ""} />
        Se carga con discos a los dos lados
      </label>
      <p class="hint">Si está marcado, al poner el peso te dice qué discos van en cada lado.</p>
      <div class="field-label">Series</div>
      <label class="check-row">
        <input type="checkbox" id="allow-boost" ${allowBoost ? "checked" : ""} />
        Sumar series extra si con tus días te falta volumen («+1 por tus días»)
      </label>
      <button class="primary-btn" id="machine-save">Guardar</button>
      <button class="secondary-btn" id="machine-cancel">Cancelar</button>
    </div>
  `);

  overlay.querySelectorAll("[data-measure]").forEach((chip) =>
    chip.addEventListener("click", () => {
      measure = chip.dataset.measure;
      overlay.querySelectorAll("[data-measure]").forEach((c) => c.classList.toggle("active", c === chip));
    })
  );
  overlay.querySelectorAll("input[data-field]").forEach((cb) => {
    cb.addEventListener("change", () => {
      if (cb.checked) active.add(cb.dataset.field);
      else active.delete(cb.dataset.field);
    });
  });
  overlay.querySelector("#machine-cancel").addEventListener("click", () => overlay.remove());
  overlay.querySelector("#machine-save").addEventListener("click", async () => {
    exercise.machineFields = Array.from(active);
    // Solo se guarda si cambia lo que asume la app.
    if (measure === defaultMeasureFor(exercise.name)) delete exercise.measure;
    else exercise.measure = measure;
    exercise.machineValues = exercise.machineValues || {};
    const checked = overlay.querySelector("#plate-loaded").checked;
    // Solo se guarda si cambia lo que asume la app.
    if (checked === assumed) delete exercise.plateLoaded;
    else exercise.plateLoaded = checked;
    const s = await DB.get("settings", "main");
    const off = new Set(s.training.noBoost || []);
    if (overlay.querySelector("#allow-boost").checked) off.delete(exercise.id);
    else off.add(exercise.id);
    s.training.noBoost = [...off];
    await DB.put("settings", s);
    await DB.put("exercises", exercise);
    overlay.remove();
    onSaved();
  });
}

/** Hoja para cambiar un ejercicio, solo hoy o de forma definitiva. Lista
 * TODAS las alternativas posibles ordenadas de la que mas se parece / mejor
 * encaja con la rutina a la que menos, cada una con lo que trabaja y en que
 * se diferencia del ejercicio actual (ver js/exercise-library.js). */
async function openAlternativesSheet(exercise, onChanged) {
  const today = todayISO();
  const swappedNow = exercise.swapToday && exercise.swapToday.date === today;
  const [settings, dayExercises] = await Promise.all([DB.get("settings", "main"), getDayExercises(exercise.dayId)]);
  const { current, ranked, custom } = alternativesForExercise(exercise, {
    goal: settings.training?.goal,
    focus: settings.training?.focus,
    place: settings.training?.place,
    dayNames: dayExercises.filter((e) => e.id !== exercise.id).map((e) => e.name),
  });
  const suggested = [...ranked, ...custom];
  // Lo que se ve: las recomendadas o, si se busca, cualquier ejercicio.
  let options = suggested;

  function cardHtml(alt, i) {
    const tags = [];
    if (i === 0 && alt.sameGroup) tags.push(`<span class="alt-tag best">★ La más parecida</span>`);
    else if (alt.sameGroup) tags.push(`<span class="alt-tag">Mismo movimiento</span>`);
    if (alt.alreadyInDay) tags.push(`<span class="alt-tag warn">Ya está en este día</span>`);
    return `
      <div class="alt-card">
        <div class="alt-name">${escapeHtml(alt.name)} ${tags.join("")}</div>
        ${alt.desc ? `<div class="alt-desc">${alt.desc}</div>` : ""}
        ${current && !alt.custom ? `<div class="alt-diff">↔️ ${alternativeDiff(current, alt)}</div>` : ""}
        <div class="alt-actions">
          <button class="secondary-btn alt-btn" data-i="${i}" data-mode="today">Solo hoy</button>
          <button class="secondary-btn alt-btn" data-i="${i}" data-mode="permanent">Definitivo</button>
        </div>
      </div>
    `;
  }

  const overlay = openSheetOverlay(`
    <div class="sheet">
      <div class="sheet-title">Cambiar ${escapeHtml(exercise.name)}</div>
      ${
        current
          ? `<p class="hint">${current.desc}</p>`
          : `<p class="hint">Este ejercicio no está en el catálogo, así que no puedo buscarle parecidos; abajo tienes las alternativas que tenga guardadas.</p>`
      }
      ${
        swappedNow
          ? `<div class="swap-banner">Hoy haces: <strong>${escapeHtml(exercise.swapToday.alt.name)}</strong></div>
             <button class="secondary-btn" id="revert-swap">Volver a ${escapeHtml(exercise.name)} hoy</button>`
          : ""
      }
      <input type="search" id="alt-search" class="note-input alt-search" placeholder="🔎 Buscar cualquier ejercicio..." maxlength="60" autocomplete="off" />
      <div id="alt-list"></div>
      <button class="secondary-btn" id="alt-cancel">Cerrar</button>
    </div>
  `);

  overlay.querySelector("#alt-cancel").addEventListener("click", () => overlay.remove());

  const listEl = overlay.querySelector("#alt-list");
  const norm = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  function paintList(query) {
    const q = norm(query.trim());
    if (!q) {
      options = suggested;
      listEl.innerHTML = options.length
        ? `<p class="hint">${options.length} alternativas recomendadas, de la que más se parece a la que menos. ¿Quieres otra? Búscala arriba.</p>
           <div class="sheet-options">${options.map(cardHtml).join("")}</div>`
        : `<p class="hint">No hay alternativas recomendadas: busca arriba el que quieras.</p>`;
    } else {
      const words = q.split(/\s+/);
      const names = Object.keys(EXERCISE_LIBRARY).filter((n) => n !== exercise.name && words.every((w) => norm(n).includes(w)));
      // Tambien en ingles o como se diga en el gym ("bench press", "jalon"...).
      const guess = matchExerciseName(query.trim());
      const matched = guess.known ? guess.name : null;
      if (matched && matched !== exercise.name && !names.includes(matched)) names.unshift(matched);
      const typed = query.trim();
      options = names.slice(0, 25).map((name) => {
        const info = getExerciseInfo(name);
        return { name, desc: info?.desc || "", custom: true };
      });
      if (!names.some((n) => norm(n) === q)) options.push({ name: typed, desc: "Nombre propio (no está en el catálogo).", custom: true });
      listEl.innerHTML = `<div class="sheet-options">${options.map(cardHtml).join("")}</div>`;
    }
    bindAltButtons();
  }
  overlay.querySelector("#alt-search").addEventListener("input", (e) => paintList(e.target.value));

  const revertBtn = overlay.querySelector("#revert-swap");
  if (revertBtn) {
    revertBtn.addEventListener("click", async () => {
      exercise.swapToday = null;
      await DB.put("exercises", exercise);
      overlay.remove();
      onChanged();
    });
  }

  function bindAltButtons() {
  listEl.querySelectorAll(".alt-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const chosen = { name: options[Number(btn.dataset.i)].name };
      if (btn.dataset.mode === "today") {
        exercise.swapToday = { date: today, alt: chosen };
      } else {
        let msg = `¿Cambiar definitivamente este hueco de la rutina a "${chosen.name}"?\n\nEs otro ejercicio: empieza su propio historial (el de "${exercise.name}" se conserva).`;
        if (settings.league) {
          msg += `\n\n⚠️ Ligas: se compara por nombre exacto. Si una liga usa "${exercise.name}", dejarás de sumar ahí con este hueco.`;
        }
        if (!confirm(msg)) return;
        await swapExercisePermanently(exercise, chosen.name);
        overlay.remove();
        onChanged();
        return;
      }
      await DB.put("exercises", exercise);
      overlay.remove();
      onChanged();
    });
  });
  }
  paintList("");
}

/** Hoja para marcar cuanto pesa la barra o el carro de la maquina propia
 * (se guarda por nombre de ejercicio en settings.equipmentBase y se suma a
 * lo apuntado en la fuerza estimada y en las ligas). */
async function openBaseWeightSheet(name, onSaved, { allowToday = false } = {}) {
  const info = baseInfo(name);
  if (!info) return;
  const settings = await DB.get("settings", "main");
  const key = canonicalExerciseName(name).toLowerCase();
  const today = todayISO();
  const todayValue =
    settings.equipmentBaseToday?.date === today ? settings.equipmentBaseToday.values?.[key] : undefined;
  const current = typeof todayValue === "number" ? todayValue : settings.equipmentBase?.[key];
  const isStandard = info.kind === "standard";
  let scope = typeof todayValue === "number" ? "today" : "always";

  const overlay = openSheetOverlay(`<div class="sheet" id="base-sheet"></div>`);
  const sheetEl = overlay.querySelector("#base-sheet");

  function paint() {
    const kg = sheetEl.querySelector("#base-kg")?.value ?? (typeof current === "number" ? displayW(current) : "");
    sheetEl.innerHTML = `
      <div class="sheet-title">¿Cuánto pesa ${info.label}?</div>
      <p class="hint">${
        isStandard
          ? `Lo estándar son ${fmtW(info.kg)} y ya se suma solo. Cámbialo solo si en tu gimnasio pesa otra cosa (p.ej. una barra de ${fmtW(15)}).`
          : `Se asume que pesa ${fmtW(info.kg)}, pero cambia según el gimnasio (${info.typical}). A veces viene escrito en la propia máquina; si no, pregunta en tu gym.`
      } Tú sigue apuntando solo los discos: este peso se suma solo.</p>
      <label class="field-label" for="base-kg">Peso (${wUnit()})</label>
      <input type="text" inputmode="decimal" id="base-kg" class="note-input" value="${kg}" placeholder="${isStandard ? displayW(info.kg) : `ej. ${displayW(30)}`}" />
      ${
        allowToday
          ? `<div class="choice-row">
               <button class="choice-chip ${scope === "always" ? "active" : ""}" data-scope="always">Para siempre</button>
               <button class="choice-chip ${scope === "today" ? "active" : ""}" data-scope="today">Solo hoy</button>
             </div>
             <p class="hint">${
               scope === "today"
                 ? "Solo para la sesión de hoy (p.ej. entrenas en otro gimnasio). Mañana vuelve a tu peso de siempre."
                 : "Se guarda para siempre (p.ej. has cambiado de gimnasio)."
             }</p>`
          : `<p class="hint">Si algún día vas a otro gimnasio, puedes reajustar el peso de la máquina en ⚙️ Ajustes.</p>`
      }
      <button class="primary-btn" id="base-save">Guardar</button>
      <button class="secondary-btn" id="base-reset">${isStandard ? `Usar el estándar (${fmtW(info.kg)})` : `Usar el asumido (${fmtW(info.kg)})`}</button>
      <button class="secondary-btn" id="base-cancel">Cancelar</button>
    `;
    sheetEl.querySelectorAll("[data-scope]").forEach((btn) =>
      btn.addEventListener("click", () => {
        scope = btn.dataset.scope;
        paint();
      })
    );
    sheetEl.querySelector("#base-cancel").addEventListener("click", () => overlay.remove());
    sheetEl.querySelector("#base-reset").addEventListener("click", () => save(null));
    sheetEl.querySelector("#base-save").addEventListener("click", () => {
      const value = storeW(Number(sheetEl.querySelector("#base-kg").value.replace(",", ".")));
      if (!(value >= 0 && value <= 200)) return alert(`Pon un peso entre 0 y ${fmtW(200)}.`);
      save(value);
    });
  }

  async function save(value) {
    const fresh = await DB.get("settings", "main");
    // Cambiarlo (o volver al asumido) cuenta como revisado: no se vuelve a avisar.
    fresh.equipmentConfirmed = { ...(fresh.equipmentConfirmed || {}), [key]: true };
    if (scope === "today") {
      const t = fresh.equipmentBaseToday?.date === today ? fresh.equipmentBaseToday : { date: today, values: {} };
      if (value === null) delete t.values[key];
      else t.values[key] = value;
      fresh.equipmentBaseToday = t;
    } else {
      fresh.equipmentBase = { ...(fresh.equipmentBase || {}) };
      if (value === null) delete fresh.equipmentBase[key];
      else fresh.equipmentBase[key] = value;
      // "Para siempre" quita lo que hubiera solo para hoy.
      if (fresh.equipmentBaseToday?.values) delete fresh.equipmentBaseToday.values[key];
    }
    await DB.put("settings", fresh);
    overlay.remove();
    onSaved();
  }

  paint();
}

window.effectiveExercise = effectiveExercise;
window.openBaseWeightSheet = openBaseWeightSheet;
window.renderMachineSettingsBox = renderMachineSettingsBox;
window.bindMachineSettingsBox = bindMachineSettingsBox;
window.openMachineConfigSheet = openMachineConfigSheet;
window.openAlternativesSheet = openAlternativesSheet;

/** Cambia para siempre un hueco de la rutina a otro ejercicio. Es otro
 * ejercicio: empieza su propio historial y el antiguo se queda como
 * alternativa (por si se quiere volver). */
async function swapExercisePermanently(exercise, newName) {
  const previous = exercise.name;
  // Las series viejas sin nombre guardado se quedan con el del ejercicio
  // antiguo (si no, pasarian a contar como el nuevo).
  for (const s of await DB.getByIndex("sets", "byExercise", exercise.id)) {
    if (!s.name) {
      s.name = previous;
      await DB.put("sets", s);
    }
  }
  exercise.alternatives = [{ name: previous }, ...(exercise.alternatives || []).filter((a) => a.name !== newName && a.name !== previous)];
  exercise.name = newName;
  exercise.swapToday = null;
  await DB.put("exercises", exercise);
  await markRoutineCustomized();
}

window.swapExercisePermanently = swapExercisePermanently;
