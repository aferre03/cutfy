// Pantalla de ajustes: perfil, color de la app y copia de seguridad. La
// rutina (objetivo, dias y ejercicios) esta en js/routine.js.

function formatRest(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

/** Fila para elegir el color de "en curso" o "terminado". */
function statusColorPickerHtml(kind, label, settings) {
  const current = settings[`${kind}Color`] || STATUS_COLOR_DEFAULTS[kind];
  return `
    <div class="status-color-row">
      <div class="field-label">${label}</div>
      <div class="theme-swatches">
        ${STATUS_COLOR_PRESETS.map(
          (color) =>
            `<button class="theme-swatch ${current === color ? "active" : ""}" data-kind="${kind}" data-status-color="${color}" style="background:${color}" title="${color}"></button>`
        ).join("")}
      </div>
      <div class="theme-custom-row">
        <input type="color" data-status-picker="${kind}" value="${current}" title="Color personalizado" />
        <button class="secondary-btn" data-status-reset="${kind}">Restablecer</button>
      </div>
    </div>
  `;
}

/** Barras y maquinas de tus rutinas (las que tienen un peso que se suma a
 * los discos) con lo que pesan ahora: estandar, el tuyo o solo para hoy. */
async function equipmentSettingsRows(settings) {
  const exercises = await DB.getAll("exercises");
  const names = [...new Set(exercises.map((e) => canonicalExerciseName(e.name)))].filter((n) => baseInfo(n));
  const today = todayISO();
  const fmt = (kg) => fmtW(kg, false);
  return names.sort((a, b) => a.localeCompare(b, "es")).map((name) => {
    const key = name.toLowerCase();
    const info = baseInfo(name);
    const todayKg = settings.equipmentBaseToday?.date === today ? settings.equipmentBaseToday.values?.[key] : undefined;
    const mine = settings.equipmentBase?.[key];
    let value;
    if (typeof todayKg === "number") value = `Hoy: ${fmt(todayKg)} ${wUnit()} (solo esta sesión)`;
    else if (typeof mine === "number") value = `${fmt(mine)} ${wUnit()} (el tuyo)`;
    else if (info.kind === "standard") value = `${fmt(info.kg)} ${wUnit()} (estándar)`;
    else value = `${fmt(info.kg)} ${wUnit()} (se asume)`;
    return { name, value };
  });
}

// Ajustes plegados por secciones (para que no sea una lista eterna). Se
// recuerda cuales has abierto mientras usas la app.
const openSettingsSections = new Set(["👤 Tu perfil"]);
const FOLD_TITLES = { "push-settings": "🔔 Avisos", "cloud-backup-settings": "☁️ Copia en la nube", "plates-settings": "🏋️ Discos de tu gym" };

function foldSettingsSections(container) {
  for (const section of [...container.querySelectorAll(":scope > .theme-section")]) {
    const title = FOLD_TITLES[section.id] || section.querySelector(".section-title")?.textContent.trim();
    if (!title) continue;
    const details = document.createElement("details");
    details.className = "fold settings-fold";
    details.open = openSettingsSections.has(title);
    const summary = document.createElement("summary");
    summary.textContent = title;
    details.appendChild(summary);
    section.before(details);
    details.appendChild(section);
    details.addEventListener("toggle", () => (details.open ? openSettingsSections.add(title) : openSettingsSections.delete(title)));
  }
}

/** Discos que hay en tu gym (para "por lado") y como verlos. */
async function renderPlatesSettings(el) {
  const settings = await DB.get("settings", "main");
  const unit = wUnit();
  const mine = settings.gymPlates?.[unit] || PLATES[unit];
  const all = [...new Set([...PLATES[unit], ...mine])].sort((a, b) => b - a);
  el.innerHTML = `
    <h2 class="section-title">🏋️ Discos de tu gym</h2>
    <p class="hint">Marca los que hay (en ${unit}). Al poner el peso te dice qué discos van en cada lado con estos.</p>
    <div class="choice-row plate-chips">
      ${all.map((p) => `<button class="choice-chip ${mine.includes(p) ? "active" : ""}" data-plate="${p}" aria-pressed="${mine.includes(p)}">${fmtPlateNum(p)}</button>`).join("")}
    </div>
    <div class="plate-add">
      <input type="text" inputmode="decimal" id="plate-new" class="note-input" placeholder="Otro (p. ej. 7,5)" aria-label="Añadir otro disco (${unit})" />
      <button class="secondary-btn" id="plate-add-btn">Añadir</button>
    </div>
    <div class="field-label">Cómo verlo</div>
    <div class="choice-row">
      <button class="choice-chip ${settings.plateDisplay === "total" ? "" : "active"}" data-plate-display="plates">Los discos (20 + 5)</button>
      <button class="choice-chip ${settings.plateDisplay === "total" ? "active" : ""}" data-plate-display="total">El total por lado (25 ${unit})</button>
    </div>`;
  const save = async (change) => {
    const s = await DB.get("settings", "main");
    change(s);
    await DB.put("settings", s);
    setPlateSettings(s);
    renderPlatesSettings(el);
  };
  el.querySelectorAll("[data-plate]").forEach((b) =>
    b.addEventListener("click", () =>
      save((s) => {
        const v = Number(b.dataset.plate);
        const list = new Set(s.gymPlates?.[unit] || PLATES[unit]);
        if (list.has(v)) list.delete(v);
        else list.add(v);
        s.gymPlates = { ...(s.gymPlates || {}), [unit]: [...list].sort((a, b2) => b2 - a) };
      })
    )
  );
  el.querySelector("#plate-add-btn").addEventListener("click", () => {
    const v = Math.round(Number(el.querySelector("#plate-new").value.replace(",", ".")) * 100) / 100;
    if (!(v > 0 && v <= 100)) return;
    save((s) => {
      const list = new Set(s.gymPlates?.[unit] || PLATES[unit]);
      list.add(v);
      s.gymPlates = { ...(s.gymPlates || {}), [unit]: [...list].sort((a, b2) => b2 - a) };
    });
  });
  el.querySelectorAll("[data-plate-display]").forEach((b) =>
    b.addEventListener("click", () => save((s) => (s.plateDisplay = b.dataset.plateDisplay)))
  );
}

async function renderSettingsView(container) {
  const settings = await DB.get("settings", "main");
  const equipmentRows = await equipmentSettingsRows(settings);

  container.innerHTML = `
    <div class="theme-section">
      <h2 class="section-title">👤 Tu perfil</h2>
      <label class="field-label">Unidad de peso</label>
      <div class="choice-row">
        <button class="choice-chip ${wUnit() === "kg" ? "active" : ""}" data-unit="kg">Kilos (kg)</button>
        <button class="choice-chip ${wUnit() === "lb" ? "active" : ""}" data-unit="lb">Libras (lb)</button>
      </div>
      <p class="hint">Cambia cómo se ven y se apuntan todos los pesos. Tus datos no cambian: se convierten solos.</p>
      <label class="field-label" for="profile-height-input">Altura (cm)</label>
      <input type="number" inputmode="numeric" pattern="[0-9]*" id="profile-height-input" class="note-input" min="100" max="250" placeholder="ej. 178" value="${
        settings.heightCm ?? ""
      }" />
    </div>

    <div class="theme-section">
      <h2 class="section-title">🎨 Color de la app</h2>
      <div class="theme-swatches">
        ${ACCENT_PRESETS.map(
          (color) => `
          <button class="theme-swatch ${settings.accentColor === color ? "active" : ""}" data-color="${color}" style="background:${color}" title="${color}"></button>
        `
        ).join("")}
      </div>
      <div class="theme-custom-row">
        <input type="color" id="theme-custom-picker" value="${settings.accentColor || "#d11507"}" title="Color personalizado" />
        <button class="secondary-btn" id="theme-reset-btn">Restablecer</button>
      </div>
    </div>

    <div class="theme-section">
      <h2 class="section-title">🚦 Colores del entreno</h2>
      <p class="hint">Para ver de un vistazo cómo vas: el color de lo que está <strong>en curso</strong> (ya has empezado) y de lo que está <strong>terminado</strong>.</p>
      ${statusColorPickerHtml("live", "🟠 En curso", settings)}
      ${statusColorPickerHtml("done", "🟢 Terminado", settings)}
    </div>

    <div class="theme-section">
      <h2 class="section-title">⚖️ Barras y máquinas</h2>
      <p class="hint">Lo que pesa la barra o el carro de la máquina se suma a los discos que apuntas. Cámbialo si tu gimnasio es distinto, para siempre o solo para hoy.</p>
      ${equipmentRows.length ? equipmentRows.map((r) => `<div class="equip-row"><div><div class="alt-name">${escapeHtml(r.name)}</div><div class="hint">${r.value}</div></div><button class="secondary-btn" data-equip="${escapeHtml(r.name)}">Cambiar</button></div>`).join("") : `<p class="hint">Tu rutina no tiene ejercicios con barra o máquina de cargar discos.</p>`}
    </div>

    <div class="theme-section" id="plates-settings"></div>
    <div class="theme-section" id="cloud-backup-settings"></div>
    <div class="theme-section">
      <h2 class="section-title">💾 Copia en un archivo</h2>
      <p class="hint">Guarda todos tus datos (entrenos, historial, pesos, plan de dieta y ajustes) en un archivo, para tener una copia o pasarlos a otro móvil. Contiene datos de salud y la clave de tus ligas: guárdala en un sitio seguro y no la compartas.</p>
      <button class="secondary-btn" id="backup-export-btn">📤 Exportar copia</button>
      <button class="secondary-btn" id="backup-import-btn">📥 Importar copia</button>
      <input type="file" id="backup-file-input" accept=".json,application/json" hidden />
    </div>
    <div class="theme-section" id="push-settings"></div>
    <div class="theme-section" id="rescue-settings">
      <h2 class="section-title">🛟 Si algo falla</h2>
      <p class="hint">Si la app se queda en blanco, no responde o algo no carga: repárala. Borra la copia de la app guardada en el móvil y la descarga otra vez. Tus datos no se tocan.</p>
      <button class="secondary-btn" id="repair-app-btn">🔧 Reparar la app</button>
      <a class="secondary-btn rescue-link" href="rescate.html">🛟 Página de rescate (errores y copia)</a>
      <p class="hint">Si la app ni abre, entra en <strong>cutfy.aferre2003.workers.dev/rescate.html</strong> desde el navegador.</p>
    </div>
    ${privacySettingsHtml(settings)}
    <button class="secondary-btn" id="tutorial-again-btn">🎓 Ver el tutorial otra vez</button>
    <p class="hint app-version">Cutfy ${APP_VERSION}</p>
  `;

  document.getElementById("profile-height-input").addEventListener("change", async (e) => {
    const val = Number(e.target.value);
    settings.heightCm = val > 0 ? val : null;
    await DB.put("settings", settings);
  });

  async function setAccentColor(color) {
    applyAccentColor(color);
    settings.accentColor = color;
    await DB.put("settings", settings);
    renderSettingsView(container);
  }

  container.querySelectorAll(".theme-swatch[data-color]").forEach((btn) => {
    btn.addEventListener("click", () => setAccentColor(btn.dataset.color));
  });
  document.getElementById("theme-custom-picker").addEventListener("change", (e) => setAccentColor(e.target.value));
  document.getElementById("theme-reset-btn").addEventListener("click", () => setAccentColor(null));

  async function setStatusColor(kind, color) {
    settings[`${kind}Color`] = color;
    applyStatusColors(settings);
    await DB.put("settings", settings);
    renderSettingsView(container);
  }
  container.querySelectorAll("[data-status-color]").forEach((btn) => {
    btn.addEventListener("click", () => setStatusColor(btn.dataset.kind, btn.dataset.statusColor));
  });
  container.querySelectorAll("[data-status-picker]").forEach((input) => {
    input.addEventListener("change", (e) => setStatusColor(input.dataset.statusPicker, e.target.value));
  });
  container.querySelectorAll("[data-status-reset]").forEach((btn) => {
    btn.addEventListener("click", () => setStatusColor(btn.dataset.statusReset, null));
  });

  document.getElementById("tutorial-again-btn").addEventListener("click", () => startTutorial());
  container.querySelectorAll("[data-equip]").forEach((btn) =>
    btn.addEventListener("click", () =>
      openBaseWeightSheet(btn.dataset.equip, () => renderSettingsView(container), { allowToday: true })
    )
  );
  document.getElementById("backup-export-btn").addEventListener("click", exportBackup);
  bindPrivacySettings(container, () => renderSettingsView(container));
  renderPushSettings(container.querySelector("#push-settings"));
  renderCloudBackupSettings(container.querySelector("#cloud-backup-settings"));
  renderPlatesSettings(container.querySelector("#plates-settings"));
  container.querySelector("#repair-app-btn").addEventListener("click", async (e) => {
    if (!confirm("¿Reparar la app? Se vuelve a descargar entera. Tus datos no se tocan.")) return;
    e.currentTarget.disabled = true;
    await repairAppCache();
    location.reload();
  });
  foldSettingsSections(container);
  container.querySelectorAll("[data-unit]").forEach((btn) =>
    btn.addEventListener("click", async () => {
      const fresh = await DB.get("settings", "main");
      fresh.weightUnit = btn.dataset.unit;
      await DB.put("settings", fresh);
      setWeightUnit(fresh.weightUnit);
      renderSettingsView(container);
    })
  );
  const fileInput = document.getElementById("backup-file-input");
  document.getElementById("backup-import-btn").addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", () => {
    if (fileInput.files[0]) importBackup(fileInput.files[0]);
    fileInput.value = "";
  });
}

const BACKUP_APP_ID = "cutfy-backup";

/** Descarga (o en movil, abre el menu Compartir para guardarlo en Archivos,
 * mandarlo por WhatsApp...) un JSON con todos los datos. */
async function exportBackup() {
  const backup = {
    app: BACKUP_APP_ID,
    version: 1,
    dbVersion: DB_VERSION,
    exportedAt: new Date().toISOString(),
    data: await DB.exportAll(),
  };
  const fileName = `cutfy-copia-${todayISO()}.json`;
  const blob = new Blob([JSON.stringify(backup)], { type: "application/json" });
  const file = new File([blob], fileName, { type: "application/json" });

  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: "Copia de Cutfy" });
      return;
    } catch (e) {
      if (e.name === "AbortError") return; // el usuario cerro el menu
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

async function importBackup(file) {
  let backup;
  try {
    backup = JSON.parse(await file.text());
  } catch (e) {
    alert("Ese archivo no es una copia de Cutfy válida.");
    return;
  }
  if (!backup || backup.app !== BACKUP_APP_ID || !backup.data || !backup.data.settings) {
    alert("Ese archivo no es una copia de Cutfy válida.");
    return;
  }
  const sets = (backup.data.sets || []).length;
  const weights = (backup.data.bodyWeights || []).length;
  const when = backup.exportedAt ? new Date(backup.exportedAt).toLocaleString("es-ES") : "fecha desconocida";
  if (
    !confirm(
      `Copia del ${when} (${sets} series, ${weights} pesos).\n\nEsto SUSTITUYE todo lo que hay ahora en esta app por lo de la copia. ¿Seguir?`
    )
  ) {
    return;
  }
  try {
    await DB.replaceAll(backup.data);
  } catch (e) {
    alert("No se pudo importar la copia. No se ha cambiado nada.");
    return;
  }
  alert("¡Copia importada!");
  location.reload();
}

/** Aviso al renombrar un ejercicio: el progreso y las ligas van por nombre. */
async function renameWarning(oldName, newName) {
  const settings = await DB.get("settings", "main");
  let msg = `¿Cambiar "${oldName}" por "${newName}"?\n\nEs el mismo ejercicio con otro nombre: su historial y su progreso pasan al nombre nuevo.`;
  if (settings.league) {
    msg += `\n\n⚠️ Ligas: los ejercicios se comparan por nombre exacto. Si una liga usa "${oldName}", este ejercicio dejará de contar ahí, y solo te comparará con quien use "${newName}".`;
  }
  if (getExerciseInfo(oldName) && !getExerciseInfo(newName)) {
    msg += `\n\n"${newName}" no está en el catálogo: no se mostrarán sus músculos ni alternativas parecidas.`;
  }
  return msg;
}

/** Al renombrar (mismo ejercicio), sus series pasan al nombre nuevo para
 * no perder el progreso. Las que se hicieron con un sustituto "solo hoy"
 * conservan el nombre del sustituto. */
async function renameExerciseHistory(exerciseId, oldName, newName) {
  const sets = await DB.getByIndex("sets", "byExercise", exerciseId);
  for (const s of sets) {
    if (!s.name || s.name === oldName) {
      s.name = newName;
      await DB.put("sets", s);
    }
  }
}

/** Crear o editar un ejercicio. Con `onlyToday` (al anadir desde Entrenar)
 * el nuevo solo sale hoy y no cambia la rutina. */
function openExerciseEditSheet(exercise, dayId, onSaved, { onlyToday = false } = {}) {
  const isNew = !exercise;
  const measureNow = exercise ? measureOf(exercise) : "weight";
  const isTimed = measureNow === "time";
  const overlay = openSheetOverlay(`
    <div class="sheet">
      <div class="sheet-title">${isNew ? (onlyToday ? "Ejercicio solo para hoy" : "Nuevo ejercicio") : "Editar ejercicio"}</div>

      <label class="field-label" for="f-name">Nombre</label>
      <input type="text" id="f-name" class="note-input" maxlength="60" value="${
        exercise ? escapeHtml(exercise.name) : ""
      }" />
      <div id="f-type-box"></div>

      <label class="field-label" for="f-measure">Cómo se mide</label>
      <select id="f-measure" class="note-input">
        ${MEASURES.map(([id, label]) => `<option value="${id}" ${measureNow === id ? "selected" : ""}>${label}</option>`).join("")}
      </select>

      <div class="field-row">
        <div>
          <label class="field-label" for="f-sets">Series</label>
          <input type="number" inputmode="numeric" pattern="[0-9]*" id="f-sets" class="note-input" min="1" max="10" value="${exercise?.plannedSets ?? 3}" />
        </div>
        <div>
          <label class="field-label" for="f-reps-low" id="f-reps-low-label">${isTimed ? "Seg. min" : "Reps min"}</label>
          <input type="number" inputmode="numeric" pattern="[0-9]*" id="f-reps-low" class="note-input" min="1" max="600" value="${
            exercise?.repsLow ?? 8
          }" />
        </div>
        <div>
          <label class="field-label" for="f-reps-high" id="f-reps-high-label">${isTimed ? "Seg. max" : "Reps max"}</label>
          <input type="number" inputmode="numeric" pattern="[0-9]*" id="f-reps-high" class="note-input" min="1" max="600" value="${
            exercise?.repsHigh ?? 12
          }" />
        </div>
      </div>

      <label class="field-label" for="f-rest">Descanso (segundos)</label>
      <input type="number" inputmode="numeric" pattern="[0-9]*" id="f-rest" class="note-input" min="15" max="600" step="15" value="${
        exercise?.defaultRestSeconds ?? 90
      }" />

      <label class="field-label" for="f-note">Nota (opcional)</label>
      <input type="text" id="f-note" class="note-input" maxlength="60" value="${
        exercise?.note ? escapeHtml(exercise.note) : ""
      }" />

      <button class="primary-btn" id="edit-save">Guardar</button>
      ${!isNew ? `<button class="secondary-btn" id="edit-delete">Borrar ejercicio</button>` : ""}
      <button class="secondary-btn" id="edit-cancel">Cancelar</button>
    </div>
  `);

  overlay.querySelector("#edit-cancel").addEventListener("click", () => overlay.remove());
  const measureSel = overlay.querySelector("#f-measure");
  measureSel.addEventListener("change", () => {
    const t = measureSel.value === "time";
    overlay.querySelector("#f-reps-low-label").textContent = t ? "Seg. min" : "Reps min";
    overlay.querySelector("#f-reps-high-label").textContent = t ? "Seg. max" : "Reps max";
  });

  // Si el nombre no esta en el catalogo, se pregunta que tipo de ejercicio
  // es y con que material, para que la app sepa que trabaja (musculos,
  // "¿por que?", ajuste de series, alternativas...).
  const typeBox = overlay.querySelector("#f-type-box");
  const nameInput = overlay.querySelector("#f-name");
  async function paintTypeBox() {
    const name = nameInput.value.trim();
    if (!name || isCatalogExercise(name)) {
      typeBox.innerHTML = name ? `<p class="hint">✅ La app ya conoce este ejercicio.</p>` : "";
      return;
    }
    const settings = await DB.get("settings", "main");
    const current = settings.customExercises?.[canonicalExerciseName(name).toLowerCase()] || {};
    typeBox.innerHTML = `
      <p class="hint">Este ejercicio no está en el catálogo. Dime qué tipo es para que la app sepa qué trabaja:</p>
      <label class="field-label" for="f-group">Tipo de ejercicio</label>
      <select id="f-group" class="note-input">
        <option value="">No lo sé</option>
        ${Object.entries(GROUP_LABELS)
          .map(([id, label]) => `<option value="${id}" ${current.group === id ? "selected" : ""}>${label}</option>`)
          .join("")}
      </select>
      <label class="field-label" for="f-equipment">Material</label>
      <select id="f-equipment" class="note-input">
        ${Object.entries(EQUIPMENT)
          .map(([id, eq]) => `<option value="${id}" ${(current.equipment || "machine") === id ? "selected" : ""}>${eq.label}</option>`)
          .join("")}
      </select>
    `;
  }
  nameInput.addEventListener("change", paintTypeBox);
  paintTypeBox();

  if (!isNew) {
    overlay.querySelector("#edit-delete").addEventListener("click", async () => {
      if (!confirm(`¿Borrar "${exercise.name}"? Las series ya registradas se quedan en el historial.`)) return;
      await DB.delete("exercises", exercise.id);
      await markRoutineCustomized();
      overlay.remove();
      onSaved();
    });
  }

  overlay.querySelector("#edit-save").addEventListener("click", async () => {
    const name = overlay.querySelector("#f-name").value.trim();
    if (!name) return;
    const plannedSets = Math.max(1, Number(overlay.querySelector("#f-sets").value) || 1);
    const repsLow = Math.max(1, Number(overlay.querySelector("#f-reps-low").value) || 1);
    const repsHigh = Math.max(repsLow, Number(overlay.querySelector("#f-reps-high").value) || repsLow);
    const defaultRestSeconds = Math.max(0, Number(overlay.querySelector("#f-rest").value) || 90);
    const note = overlay.querySelector("#f-note").value.trim();
    // Solo se guarda si cambia lo que asume la app para ese nombre.
    const measure = measureSel.value === defaultMeasureFor(name) ? undefined : measureSel.value;
    const groupSel = overlay.querySelector("#f-group");
    if (groupSel) {
      const settings = await DB.get("settings", "main");
      const key = canonicalExerciseName(name).toLowerCase();
      settings.customExercises = { ...(settings.customExercises || {}) };
      if (groupSel.value) settings.customExercises[key] = { group: groupSel.value, equipment: overlay.querySelector("#f-equipment").value };
      else delete settings.customExercises[key];
      await DB.put("settings", settings);
      setCustomExerciseTypes(settings.customExercises);
    }

    if (isNew) {
      const siblings = await getDayExercises(dayId);
      const order = siblings.length ? Math.max(...siblings.map((e) => e.order)) + 1 : 0;
      await DB.add("exercises", {
        dayId,
        order,
        name,
        repsLow,
        repsHigh,
        plannedSets,
        defaultRestSeconds,
        note,
        machineFields: [],
        machineValues: {},
        swapToday: null,
        alternatives: [],
        ...(measure ? { measure } : {}),
        ...(onlyToday ? { onlyDate: todayISO() } : {}),
      });
    } else {
      const oldName = exercise.name;
      if (name !== oldName) {
        if (!confirm(await renameWarning(oldName, name))) return;
        await renameExerciseHistory(exercise.id, oldName, name);
      }
      exercise.name = name;
      exercise.repsLow = repsLow;
      exercise.repsHigh = repsHigh;
      exercise.plannedSets = plannedSets;
      exercise.defaultRestSeconds = defaultRestSeconds;
      exercise.note = note;
      if (measure) exercise.measure = measure;
      else delete exercise.measure;
      await DB.put("exercises", exercise);
    }
    if (!onlyToday) await markRoutineCustomized();
    overlay.remove();
    onSaved();
  });
}

window.renderSettingsView = renderSettingsView;
