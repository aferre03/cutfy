// Gestion de los dias de la rutina (antes fijos: Push/Pull/Leg, ahora datos
// editables por cada persona). El resto de la app lee siempre de este cache
// en memoria (cargado una vez al arrancar) en vez de tener el ciclo escrito
// a mano; se recarga cada vez que algo cambia desde la hoja de gestion.

// La store guarda los dias de TODOS los objetivos (ver js/programs.js);
// getDayIds() devuelve solo los del objetivo activo, que es lo que ve el
// resto de la app. getDays() devuelve todos (p.ej. para poner nombre a un
// dia del historial de un objetivo anterior).

let daysCache = [];
let activeProgram = null;

async function loadDays() {
  const settings = await DB.get("settings", "main");
  activeProgram = settings?.training?.focus ? programKey(settings.training) : DEFAULT_PROGRAM;
  daysCache = (await DB.getAll("days")).sort((a, b) => a.order - b.order);
  return daysCache;
}

function getDays() {
  return daysCache;
}

function getActiveDays() {
  return daysCache.filter((d) => d.program === activeProgram);
}

function getDayIds() {
  return getActiveDays().map((d) => d.id);
}

function dayLabel(dayId) {
  const day = daysCache.find((d) => d.id === dayId);
  return day ? day.name : "Entreno";
}

/** En la rutina propia, la semana tiene tantos dias como la rutina. */
async function syncCustomDaysPerWeek() {
  if (activeProgram !== "custom") return;
  const settings = await DB.get("settings", "main");
  const n = Math.max(1, getActiveDays().length);
  if (settings.training.daysPerWeek === n) return;
  settings.training.daysPerWeek = n;
  await DB.put("settings", settings);
}

async function addDay(name) {
  const order = daysCache.length ? Math.max(...daysCache.map((d) => d.order)) + 1 : 0;
  const uid = `${Date.now()}${Math.random().toString(36).slice(2, 6)}`;
  const id = `day_${uid}`;
  // slot null: dia extra que no entra en el reparto automatico de la
  // semana, pero se puede elegir a mano en "Cambiar día". En una rutina
  // propia, todos sus dias forman la semana (slot propio).
  const slot = activeProgram === "custom" ? `c${uid}` : null;
  await DB.put("days", { id, name, order, program: activeProgram, slot });
  await loadDays();
  await syncCustomDaysPerWeek();
  return id;
}

async function renameDay(dayId, name) {
  const day = daysCache.find((d) => d.id === dayId);
  if (!day) return;
  day.name = name;
  await DB.put("days", day);
  await loadDays();
}

async function deleteDay(dayId) {
  const exercises = await DB.getByIndex("exercises", "byDay", dayId);
  for (const ex of exercises) await DB.delete("exercises", ex.id);
  await DB.delete("days", dayId);
  await loadDays();
  await syncCustomDaysPerWeek();
}

async function moveDay(dayId, direction) {
  const list = getActiveDays();
  const idx = list.findIndex((d) => d.id === dayId);
  const swapWith = idx + direction;
  if (idx === -1 || swapWith < 0 || swapWith >= list.length) return;
  const a = list[idx];
  const b = list[swapWith];
  const tmpOrder = a.order;
  a.order = b.order;
  b.order = tmpOrder;
  await DB.put("days", a);
  await DB.put("days", b);
  await loadDays();
  // El orden de los dias del programa decide el de la semana (ver applySlotOrder).
  const settings = await DB.get("settings", "main");
  settings.training.slotOrder = {
    ...(settings.training.slotOrder || {}),
    [activeProgram]: getActiveDays().filter((d) => d.slot).map((d) => d.slot),
  };
  await DB.put("settings", settings);
}

/** Hoja para crear, borrar, renombrar y reordenar los dias de la rutina.
 * onChanged se llama una vez al cerrar, para que quien la abrio refresque
 * su vista con los dias ya actualizados. */
/** Pone los dias del programa en el orden en que salen en tu semana (para que
 * la lista de esta hoja y las flechas coincidan con lo que ves). */
async function syncDayOrderWithWeek() {
  const settings = await DB.get("settings", "main");
  const week = [...new Set(splitFor(settings.training, settings.training.daysPerWeek))];
  const days = getActiveDays();
  if (!days.length) return;
  const pos = (d) => (d.slot && week.includes(d.slot) ? week.indexOf(d.slot) : week.length + days.indexOf(d));
  const sorted = days.slice().sort((a, b) => pos(a) - pos(b));
  const base = Math.min(...days.map((d) => d.order));
  for (let i = 0; i < sorted.length; i++) {
    if (sorted[i].order !== base + i) {
      sorted[i].order = base + i;
      await DB.put("days", sorted[i]);
    }
  }
  await loadDays();
}

function openManageDaysSheet(onChanged) {
  const overlay = openSheetOverlay(`<div class="sheet" id="manage-days-sheet"></div>`);
  const sheetEl = overlay.querySelector("#manage-days-sheet");
  syncDayOrderWithWeek().then(() => paint());

  function paint() {
    sheetEl.innerHTML = `
      <div class="sheet-title">Días de la rutina</div>
      <p class="hint">Crea, borra, renombra o reordena tus días. Al borrar uno se borran también sus ejercicios (el historial ya registrado se conserva).</p>
      <div class="sheet-options">
        ${getActiveDays()
          .map(
            (day, i) => `
          <div class="day-manage-row">
            <div class="day-manage-arrows">
              <button class="row-icon-btn" data-move="-1" data-day-id="${day.id}" ${
              i === 0 ? "disabled" : ""
            }>↑</button>
              <button class="row-icon-btn" data-move="1" data-day-id="${day.id}" ${
              i === getActiveDays().length - 1 ? "disabled" : ""
            }>↓</button>
            </div>
            <div class="day-manage-name">${escapeHtml(day.name)}</div>
            <div class="day-manage-actions">
              <button class="row-icon-btn" data-rename="${day.id}" title="Renombrar">✏️</button>
              <button class="row-icon-btn" data-delete-day="${day.id}" title="Borrar">🗑️</button>
            </div>
          </div>
        `
          )
          .join("")}
      </div>
      <button class="secondary-btn" id="add-day-name-btn">+ Añadir día</button>
      <button class="secondary-btn" id="manage-days-close">Cerrar</button>
    `;

    sheetEl.querySelectorAll("[data-move]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await moveDay(btn.dataset.dayId, Number(btn.dataset.move));
        paint();
      });
    });

    sheetEl.querySelectorAll("[data-rename]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const day = daysCache.find((d) => d.id === btn.dataset.rename);
        const name = prompt("Nombre del día:", day.name);
        if (!name || !name.trim()) return;
        await renameDay(day.id, name.trim());
        paint();
      });
    });

    sheetEl.querySelectorAll("[data-delete-day]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (getActiveDays().length <= 1) {
          alert("Tiene que quedar al menos un día.");
          return;
        }
        const day = daysCache.find((d) => d.id === btn.dataset.deleteDay);
        const exerciseCount = (await DB.getByIndex("exercises", "byDay", day.id)).length;
        if (
          !confirm(
            `¿Borrar "${day.name}"? Se borrarán también sus ${exerciseCount} ejercicios (el historial ya registrado se conserva).`
          )
        )
          return;
        await deleteDay(day.id);
        paint();
      });
    });

    sheetEl.querySelector("#add-day-name-btn").addEventListener("click", async () => {
      const name = prompt("Nombre del nuevo día (ej. 'Upper', 'Full Body'):");
      if (!name || !name.trim()) return;
      await addDay(name.trim());
      paint();
    });

    sheetEl.querySelector("#manage-days-close").addEventListener("click", () => {
      overlay.remove();
      onChanged();
    });
  }

  paint();
}

window.loadDays = loadDays;
window.getDays = getDays;
window.getDayIds = getDayIds;
window.dayLabel = dayLabel;
window.openManageDaysSheet = openManageDaysSheet;
