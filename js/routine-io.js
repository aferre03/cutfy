// Importar y exportar rutinas en texto sencillo (lo puede escribir cualquiera
// en las notas del movil, en el ordenador o copiarlo de un Excel):
//
//   Push
//   Press banca 4x6-8 3:00
//   Press inclinado con mancuernas 3x8-12 2:00
//
//   Pull
//   Dominadas 4x6-10
//
// Una linea sin "series x reps" es el nombre de un dia; las demas son
// ejercicios (el descanso es opcional: 3:00, 90s, 2 min). Tambien vale una
// tabla con columnas "Dia; Ejercicio; Series; Reps; Descanso" (separadas por
// punto y coma o tabulador, como al copiar de Excel). Los nombres se buscan
// en el catalogo (aunque esten escritos distinto o en ingles); si no, se
// guardan tal cual. Al importar, la rutina pasa a ser tu "rutina propia".
//
// Para pasarla de un dispositivo a otro (p.ej. escribirla en el ordenador)
// sin cuentas ni email: se sube el texto y se recibe un codigo que vale 24 h.

const ROUTINE_EXAMPLE = `Push
Press banca con barra 4x6-8 3:00
Press inclinado con mancuernas 3x8-12 2:00
Elevaciones laterales 3x12-15 1:30

Pull
Dominadas 4x6-10 2:30
Remo con barra 3x8-10 2:00
Curl con barra 3x10-12

Pierna
Sentadilla con barra 4x5-8 3:00
Peso muerto rumano 3x8-10 2:30
Prensa de piernas 3x10-15`;

// Palabras que el catalogo puede anadir sin cambiar el ejercicio.
const GENERIC_EXTRA_WORDS = new Set(["barra", "maquina", "mancuerna", "polea", "peso", "corporal", "libre", "sentado", "pie"]);
const NAME_STOPWORDS = new Set(["de", "del", "con", "la", "el", "los", "las", "en", "a", "al", "y", "the", "with"]);
// Palabras en ingles o de gimnasio -> como estan en el catalogo.
const NAME_SYNONYMS = {
  bench: "banca", press: "press", squat: "sentadilla", squats: "sentadilla", deadlift: "peso muerto", pullup: "dominadas", "pull-up": "dominadas",
  pullups: "dominadas", chinup: "dominadas", row: "remo", rows: "remo", lunge: "zancada", lunges: "zancadas", legpress: "prensa", leg: "pierna",
  curl: "curl", lateral: "laterales", raises: "elevaciones", raise: "elevacion", dips: "fondos", pushup: "flexiones", pushups: "flexiones",
  militar: "militar", ohp: "militar", rdl: "rumano", barbell: "barra", dumbbell: "mancuerna", dumbbells: "mancuernas", cable: "polea",
  machine: "maquina", incline: "inclinado", calf: "talones", thrust: "thrust", hip: "hip", pulldown: "jalon", lat: "jalon",
};

function normWords(s) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9 ]+/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .flatMap((w) => (NAME_SYNONYMS[w] || w).split(" "))
    .map((w) => (w.length > 4 && w.endsWith("s") ? w.slice(0, -1) : w)) // plural -> singular
    .filter((w) => !NAME_STOPWORDS.has(w));
}

/** Nombre del catalogo que mejor encaja (o el escrito, si ninguno). */
function matchExerciseName(raw) {
  const clean = raw.trim().replace(/\s+/g, " ");
  if (!clean) return { name: "", known: false };
  if (isCatalogExercise(clean)) return { name: canonicalExerciseName(clean), known: true };
  const words = normWords(clean);
  if (!words.length) return { name: clean, known: false };
  let best = null;
  for (const name of Object.keys(EXERCISE_LIBRARY)) {
    const cand = normWords(name);
    // Tienen que estar todas las palabras escritas, y lo que el catalogo
    // anada solo puede ser el material (no otra variante: "barra Z",
    // "inclinado"...). Gana el que menos anade.
    if (!words.every((w) => cand.includes(w))) continue;
    const extra = cand.filter((w) => !words.includes(w));
    if (extra.some((w) => !GENERIC_EXTRA_WORDS.has(w))) continue;
    if (!best || extra.length < best.extra) best = { name, extra: extra.length };
  }
  if (best) return { name: best.name, known: true };
  const pretty = clean.charAt(0).toUpperCase() + clean.slice(1);
  return { name: pretty, known: false };
}

function parseRest(text) {
  let m = text.match(/(\d{1,2}):(\d{2})/);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  m = text.match(/(\d+(?:[.,]\d+)?)\s*(?:min|m\b|')/i);
  if (m) return Math.round(Number(m[1].replace(",", ".")) * 60);
  m = text.match(/(\d+)\s*(?:s\b|seg|sec|")/i);
  if (m) return Number(m[1]);
  return null;
}

// "2x30-40 s", "3x45seg", "3x30 segundos": el ejercicio va por tiempo.
const TIME_UNIT_RE = /^\s*(?:s|seg(?:undos?)?|sec|")(?![a-zñ])/i;

function exerciseFrom(name, sets, lo, hi, rest, timed = false) {
  const match = matchExerciseName(name);
  const compound = COMPOUND_GROUPS.includes(getExerciseInfo(match.name)?.group);
  timed = timed || (Boolean(lo) && defaultMeasureFor(match.name) === "time");
  if (timed) {
    return {
      name: match.name,
      known: match.known,
      sets: Math.min(10, Math.max(1, sets || 3)),
      repsLow: lo || 30,
      repsHigh: Math.max(hi || lo || 45, lo || 0),
      rest: rest || 60,
      measure: "time",
    };
  }
  return {
    name: match.name,
    known: match.known,
    sets: Math.min(10, Math.max(1, sets || 3)),
    repsLow: lo || (compound ? 6 : 10),
    repsHigh: Math.max(hi || lo || (compound ? 10 : 15), lo || 0),
    rest: rest || (compound ? 150 : 90),
  };
}

/** Texto -> { days: [{ name, exercises: [...] }] }. */
function parseRoutineText(text) {
  const lines = String(text || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("//"));
  const days = [];
  const dayNamed = (name) => {
    let day = days.find((d) => d.name.toLowerCase() === name.toLowerCase());
    if (!day) days.push((day = { name, exercises: [] }));
    return day;
  };

  // Tabla (Excel): Dia ; Ejercicio ; Series ; Reps ; Descanso
  const isTable = lines.filter((l) => l.split(/[;\t]/).length >= 3).length >= Math.max(1, lines.length * 0.6);
  if (isTable) {
    for (const line of lines) {
      const [day, name, sets, reps, rest] = line.split(/[;\t]/).map((c) => c.trim());
      if (!name || !/\d/.test(sets || "")) continue; // cabecera u otra cosa
      const [lo, hi] = String(reps || "").split(/[-–a]/).map((n) => parseInt(n, 10));
      const timed = /\d\s*(?:s|seg(?:undos?)?|sec|")\s*$/i.test(String(reps || ""));
      dayNamed(day || `Día ${days.length + 1}`).exercises.push(exerciseFrom(name, parseInt(sets, 10), lo, hi, parseRest(rest || ""), timed));
    }
    return { days: days.filter((d) => d.exercises.length) };
  }

  // "Con 5 días: Push, Pull, Pierna A, Torso, Pierna B" = que hacer segun
  // los dias que vayas esa semana (ver customSplits en programs.js).
  const splits = {};
  const variant = /^con\s+(\d)\s*d[ií]as?\s*[:\-–]\s*(.+)$/i;
  let current = null;
  const setsReps = /(\d+)\s*(?:[x×*]|series?\s*(?:de)?)\s*(\d+)(?:\s*(?:-|–|a)\s*(\d+))?/i;
  for (const raw of lines) {
    const v = raw.replace(/^[-•*·]\s*/, "").match(variant);
    if (v) {
      const names = v[2].split(/\s*[,·/|]\s*|\s+-\s+/).map((x) => x.trim()).filter(Boolean);
      if (names.length) splits[Number(v[1])] = names;
      continue;
    }
    const bullet = /^[-•*·]\s*/.test(raw);
    const line = raw.replace(/^[-•*·]\s*/, "").replace(/^\d+[.)]\s+/, "");
    const m = line.match(setsReps);
    if (m || bullet) {
      if (!current) current = dayNamed("Día 1");
      const name = (m ? line.slice(0, m.index) : line).replace(/[\s:–—|,(-]+$/, "");
      let after = m ? line.slice(m.index + m[0].length) : "";
      const timed = TIME_UNIT_RE.test(after);
      if (timed) after = after.replace(TIME_UNIT_RE, "");
      if (!name) continue;
      current.exercises.push(exerciseFrom(name, m && Number(m[1]), m && Number(m[2]), m && Number(m[3] || m[2]), parseRest(after), timed));
    } else {
      const name = line.replace(/^#+\s*/, "").replace(/^d[ií]a\s*\d+\s*[:\-–]\s*(?=\S)/i, "").replace(/:$/, "").trim();
      current = dayNamed(name || `Día ${days.length + 1}`);
    }
  }
  const kept = days.filter((d) => d.exercises.length);
  const out = { days: kept };
  const resolved = resolveSplits(kept, splits);
  if (Object.keys(resolved.splits).length) out.splits = resolved.splits;
  if (resolved.bad.length) out.badSplits = resolved.bad;
  return out;
}

/** Nombres de "Con N días: ..." -> posiciones de los dias importados. Vale
 * el nombre entero ("Lunes: Push") o lo de despues de los dos puntos. */
function resolveSplits(days, splits) {
  const norm = (x) => x.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();
  const keys = days.map((d) => [norm(d.name), norm(d.name.replace(/^[^:]*:\s*/, ""))]);
  const out = {};
  const bad = [];
  for (const [n, names] of Object.entries(splits)) {
    const idx = names.map((name) => keys.findIndex((k) => k.includes(norm(name))));
    if (idx.some((i) => i === -1)) bad.push(Number(n));
    else out[n] = idx;
  }
  return { splits: out, bad };
}

function restText(sec) {
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

/** Tu rutina actual (los dias de tu semana) en el formato de texto. */
async function routineToText() {
  const settings = await DB.get("settings", "main");
  const t = settings.training;
  const blocks = [];
  // Rutina propia: todos sus dias (aunque esta semana no toquen) y que hacer
  // segun los dias. Las de la app: los dias de tu semana.
  const ownDays = t.mode === "custom" ? getDays().filter((d) => d.program === CUSTOM_PROGRAM && d.slot) : null;
  const ids = ownDays ? ownDays.map((d) => d.id) : routineDayIds(t, t.daysPerWeek);
  for (const dayId of ids) {
    const exercises = await getDayExercises(dayId);
    if (!exercises.length) continue;
    blocks.push(
      [dayLabel(dayId), ...exercises.map((e) => `${e.name} ${e.plannedSets}x${e.repsLow}-${e.repsHigh}${measureOf(e) === "time" ? " s" : ""} ${restText(e.defaultRestSeconds)}`)].join("\n")
    );
  }
  const variants = ownDays
    ? Object.entries(t.customSplits || {})
        .filter(([, slots]) => slots.every((sl) => ownDays.some((d) => d.slot === sl)))
        .map(([n, slots]) => `Con ${n} días: ${slots.map((sl) => ownDays.find((d) => d.slot === sl).name).join(", ")}`)
    : [];
  const head = variants.length ? `${variants.join("\n")}\n\n` : "";
  return `// Rutina de Cutfy (${programLabel(t)}). Para usarla: Rutina → Importar.\n\n${head}${blocks.join("\n\n")}\n`;
}

// ---- Rutinas guardadas (⭐): textos con nombre en settings.savedRoutines ----
const SAVED_ROUTINES_MAX = 30;

async function getSavedRoutines() {
  const s = await DB.get("settings", "main");
  return Array.isArray(s.savedRoutines) ? s.savedRoutines : [];
}

/** Nombre por defecto: los nombres de sus dias ("Upper · Lower · ..."). */
function defaultRoutineName(text) {
  const days = parseRoutineText(text).days.map((d) => d.name.replace(/^[^:]*:\s*/, "") || d.name);
  const name = days.join(" · ");
  return (name.length > 40 ? `${name.slice(0, 39)}…` : name) || "Mi rutina";
}

/** Guarda una rutina (texto). Si ya hay una igual, solo le cambia el nombre. */
async function saveRoutine(name, text) {
  const s = await DB.get("settings", "main");
  const list = Array.isArray(s.savedRoutines) ? s.savedRoutines : [];
  const clean = String(text || "").trim();
  if (!parseRoutineText(clean).days.length) return null;
  const finalName = String(name || "").trim().slice(0, 40) || defaultRoutineName(clean);
  const same = list.find((r) => r.text.trim() === clean);
  if (same) same.name = finalName;
  else list.unshift({ id: `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, name: finalName, text: clean, at: todayISO() });
  s.savedRoutines = list.slice(0, SAVED_ROUTINES_MAX);
  await DB.put("settings", s);
  return same || s.savedRoutines[0];
}

async function deleteSavedRoutine(id) {
  const s = await DB.get("settings", "main");
  s.savedRoutines = (s.savedRoutines || []).filter((r) => r.id !== id);
  await DB.put("settings", s);
}

async function renameSavedRoutine(id, name) {
  const s = await DB.get("settings", "main");
  const r = (s.savedRoutines || []).find((x) => x.id === id);
  if (r && String(name || "").trim()) r.name = String(name).trim().slice(0, 40);
  await DB.put("settings", s);
}

/** Sustituye la rutina propia por la importada y la pone como tu rutina. */
async function applyImportedRoutine(parsed) {
  // La rutina propia que se va a sustituir se guarda en ⭐ Guardadas (por si
  // te arrepientes). Las de la app no hace falta: se recuperan en Programa.
  const before = await DB.get("settings", "main");
  if (before.training.mode === "custom" && getDays().some((d) => d.program === CUSTOM_PROGRAM)) {
    const prevText = await routineToText();
    if (parseRoutineText(prevText).days.length) {
      const exists = (before.savedRoutines || []).some((r) => r.text.trim() === prevText.trim());
      if (!exists) await saveRoutine(`Rutina anterior (${formatDateLabel(todayISO())})`, prevText);
    }
  }
  for (const old of getDays().filter((d) => d.program === CUSTOM_PROGRAM)) {
    for (const ex of await getDayExercises(old.id)) await DB.delete("exercises", ex.id);
    await DB.delete("days", old.id);
  }
  const stamp = Date.now().toString(36);
  for (let i = 0; i < parsed.days.length; i++) {
    const day = parsed.days[i];
    const id = `day_${stamp}_${i}`;
    await DB.put("days", { id, name: day.name.slice(0, 40), order: 1000 + i, program: CUSTOM_PROGRAM, slot: `c${stamp}_${i}` });
    for (let j = 0; j < day.exercises.length; j++) {
      const e = day.exercises[j];
      await DB.add("exercises", {
        dayId: id,
        order: j,
        name: e.name,
        repsLow: e.repsLow,
        repsHigh: e.repsHigh,
        plannedSets: e.sets,
        defaultRestSeconds: e.rest,
        ...(e.measure && e.measure !== defaultMeasureFor(e.name) ? { measure: e.measure } : {}),
        note: "",
        machineFields: [],
        machineValues: {},
        swapToday: null,
        alternatives: [],
      });
    }
  }
  // Que hacer segun los dias: posiciones -> los dias recien creados.
  const splits = {};
  for (const [n, idx] of Object.entries(parsed.splits || {})) splits[n] = idx.map((i) => `c${stamp}_${i}`);
  // Empieza con la de mas dias (luego cada semana eliges cuantos vas).
  const maxN = Math.max(0, ...Object.keys(parsed.splits || {}).map(Number));
  await useCustomRoutine(maxN || parsed.days.length);
  const fresh = await DB.get("settings", "main");
  fresh.training.customSplits = splits;
  await DB.put("settings", fresh);
  await loadDays();
}

/** Pasa a la rutina propia (y crea un dia vacio si no tiene ninguno). */
async function useCustomRoutine(daysPerWeek) {
  const settings = await DB.get("settings", "main");
  settings.training.mode = "custom";
  settings.suggestedDayOverride = null;
  settings.weekOverride = null;
  await DB.put("settings", settings);
  await loadDays();
  if (!getActiveDays().length) await addDay("Día 1");
  const fresh = await DB.get("settings", "main");
  fresh.training.daysPerWeek = daysPerWeek || getActiveDays().length;
  fresh.training.weekAsked = weekStartISO(todayISO()); // no preguntar los dias justo al crearla
  await DB.put("settings", fresh);
  await loadDays();
  await markRoutineCustomized();
}

/** Vista previa de lo importado: usarla aqui o pasarla a otro dispositivo. */
function openImportPreview(parsed, sourceText, onDone) {
  const unknown = parsed.days.flatMap((d) => d.exercises).filter((e) => !e.known).length;
  const overlay = openSheetOverlay(`
    <div class="sheet">
      <div class="sheet-title">📋 Así queda tu rutina</div>
      <p class="hint">${parsed.days.length} ${parsed.days.length === 1 ? "día" : "días"}${
        unknown ? ` · ❔ ${unknown} ejercicio(s) no están en el catálogo: se guardan igual, pero sin músculos ni alternativas (puedes cambiarlos luego).` : "."
      }</p>
      ${Object.entries(parsed.splits || {})
        .map(([n, idx]) => `<p class="hint">📅 <strong>Con ${n} días:</strong> ${idx.map((i) => escapeHtml(parsed.days[i].name)).join(" · ")}</p>`)
        .join("")}
      ${(parsed.badSplits || []).map((n) => `<p class="hint">⚠️ En «Con ${n} días» hay un día que no está en la rutina: se ignora.</p>`).join("")}
      ${parsed.days
        .map(
          (d) => `
        <div class="import-day">
          <div class="field-label">${escapeHtml(d.name)}</div>
          <ul class="tips-list">${d.exercises
            .map(
              (e) =>
                `<li>${e.known ? "" : "❔ "}<strong>${escapeHtml(e.name)}</strong> <span class="hint">${e.sets}×${e.repsLow === e.repsHigh ? e.repsLow : `${e.repsLow}-${e.repsHigh}`}${e.measure === "time" ? " s" : ""} · ${restText(e.rest)}</span></li>`
            )
            .join("")}</ul>
        </div>`
        )
        .join("")}
      <button class="primary-btn" id="imp-use">Usar esta rutina en este móvil</button>
      <button class="secondary-btn" id="imp-save">⭐ Guardarla para luego</button>
      <button class="secondary-btn" id="imp-code">📲 Pasarla a otro móvil (código)</button>
      <button class="secondary-btn" id="imp-back">Volver</button>
      <p class="hint">Al usarla pasa a ser tu <strong>rutina propia</strong>. Tu historial no se toca, la que tenías se guarda en ⭐ Guardadas y puedes volver a una rutina de la app en Editar rutina → Programa.</p>
    </div>
  `);
  overlay.querySelector("#imp-back").addEventListener("click", () => overlay.remove());
  overlay.querySelector("#imp-save").addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    await saveRoutine("", sourceText);
    btn.textContent = "⭐ Guardada en Guardadas";
  });
  overlay.querySelector("#imp-use").addEventListener("click", async (e) => {
    e.currentTarget.disabled = true;
    await applyImportedRoutine(parsed);
    overlay.remove();
    onDone();
  });
  overlay.querySelector("#imp-code").addEventListener("click", () => {
    overlay.remove();
    shareRoutineCode(sourceText);
  });
}

/** Sube el texto y ensena un codigo de 24 h para abrirlo en otro movil. */
async function shareRoutineCode(text) {
  let res;
  try {
    res = await api("routines", { method: "POST", body: { text } });
  } catch (e) {
    return alert(e.message);
  }
  const overlay = openSheetOverlay(`
    <div class="sheet">
      <div class="sheet-title">📲 Código de tu rutina</div>
      <div class="routine-code">${escapeHtml(res.code)}</div>
      <p class="hint">En el otro móvil: Rutina → 📥 Importar → «Tengo un código». Vale 24 horas; después se borra.</p>
      <button class="primary-btn" id="code-ok">Hecho</button>
    </div>
  `);
  overlay.querySelector("#code-ok").addEventListener("click", () => overlay.remove());
}

/** Hoja Importar / Exportar rutina. onDone tras importar una. */
async function openRoutineIOSheet(onDone, { tab = "import" } = {}) {
  const overlay = openSheetOverlay(`<div class="sheet" id="rio-sheet"></div>`);
  const sheet = overlay.querySelector("#rio-sheet");
  let current = tab;
  const exportText = await routineToText();
  let saved = await getSavedRoutines();
  const repaint = async () => {
    saved = await getSavedRoutines();
    paint();
  };

  function savedHtml() {
    return `<p class="hint">Rutinas que te gustan, para cambiar de una a otra cuando quieras. Al usar una, la que tienes se guarda aquí también.</p>
      <div class="field-row-inline">
        <input type="text" id="rio-save-name" class="note-input" maxlength="40" placeholder="Nombre (opcional)" />
        <button class="secondary-btn" id="rio-save-current">⭐ Guardar la mía</button>
      </div>
      ${
        saved.length
          ? `<ul class="saved-routines">${saved
              .map((r) => {
                const days = parseRoutineText(r.text).days.length;
                return `<li class="saved-routine" data-saved="${r.id}">
                  <div><strong>${escapeHtml(r.name)}</strong> <span class="hint">${days} ${days === 1 ? "día" : "días"} · ${formatDateLabel(r.at)}</span></div>
                  <div class="field-row-inline">
                    <button class="secondary-btn" data-saved-use="${r.id}">Usar</button>
                    <button class="secondary-btn" data-saved-share="${r.id}" aria-label="Compartir ${escapeHtml(r.name)}">📤</button>
                    <button class="secondary-btn" data-saved-rename="${r.id}" aria-label="Renombrar ${escapeHtml(r.name)}">✏️</button>
                    <button class="secondary-btn" data-saved-del="${r.id}" aria-label="Borrar ${escapeHtml(r.name)}">🗑️</button>
                  </div>
                </li>`;
              })
              .join("")}</ul>`
          : `<p class="hint">Aún no tienes ninguna guardada.</p>`
      }`;
  }

  function paint() {
    sheet.innerHTML = `
      <div class="sheet-title">📋 Tus rutinas</div>
      <div class="choice-row">
        <button class="choice-chip ${current === "import" ? "active" : ""}" data-rio="import">📥 Importar</button>
        <button class="choice-chip ${current === "saved" ? "active" : ""}" data-rio="saved">⭐ Guardadas${saved.length ? ` (${saved.length})` : ""}</button>
        <button class="choice-chip ${current === "export" ? "active" : ""}" data-rio="export">📤 Compartir</button>
      </div>
      ${
        current === "saved"
          ? savedHtml()
          : current === "import"
          ? `<p class="hint">Pega o escribe la rutina: el nombre de cada día en una línea y debajo sus ejercicios con <strong>series x reps</strong> (y el descanso si quieres). También vale copiar una tabla de Excel.</p>
             <textarea id="rio-text" class="note-input rio-text" rows="10" placeholder="${escapeHtml(ROUTINE_EXAMPLE)}"></textarea>
             <button class="primary-btn" id="rio-preview">Ver cómo queda</button>
             <div class="field-row-inline">
               <button class="secondary-btn" id="rio-file">📄 Abrir archivo</button>
               <button class="secondary-btn" id="rio-example">Ver ejemplo</button>
             </div>
             <input type="file" id="rio-file-input" accept=".txt,.csv,.tsv,text/plain" hidden />
             <label class="field-label" for="rio-code">¿Tienes un código?</label>
             <div class="field-row-inline">
               <input type="text" id="rio-code" class="note-input" maxlength="8" placeholder="Código" autocapitalize="characters" />
               <button class="secondary-btn" id="rio-code-go">Abrir</button>
             </div>`
          : `<p class="hint">Tu rutina en texto: pásasela a quien quieras (o guárdala) y se importa en Rutina → Importar.</p>
             <textarea id="rio-out" class="note-input rio-text" rows="10" readonly>${escapeHtml(exportText)}</textarea>
             <button class="primary-btn" id="rio-share">Compartir</button>
             <div class="field-row-inline">
               <button class="secondary-btn" id="rio-copy">Copiar</button>
               <button class="secondary-btn" id="rio-code-make">📲 Código</button>
             </div>`
      }
      <button class="secondary-btn" id="rio-close">Cerrar</button>
    `;
    sheet.querySelectorAll("[data-rio]").forEach((b) =>
      b.addEventListener("click", () => {
        current = b.dataset.rio;
        paint();
      })
    );
    sheet.querySelector("#rio-close").addEventListener("click", () => overlay.remove());
    const preview = (text) => {
      const parsed = parseRoutineText(text);
      if (!parsed.days.length) return alert("No he encontrado ejercicios. Pon cada uno con sus series x reps, p. ej. «Sentadilla 4x6-8».");
      openImportPreview(parsed, text, () => {
        overlay.remove();
        onDone();
      });
    };
    if (current === "saved") {
      const byId = (id) => saved.find((r) => r.id === id);
      sheet.querySelector("#rio-save-current").addEventListener("click", async () => {
        if (!(await saveRoutine(sheet.querySelector("#rio-save-name").value, exportText))) return alert("Tu rutina está vacía.");
        repaint();
      });
      sheet.querySelectorAll("[data-saved-use]").forEach((b) =>
        b.addEventListener("click", () => preview(byId(b.dataset.savedUse).text))
      );
      sheet.querySelectorAll("[data-saved-share]").forEach((b) =>
        b.addEventListener("click", async () => {
          const r = byId(b.dataset.savedShare);
          if (navigator.share) {
            try {
              return await navigator.share({ title: r.name, text: r.text });
            } catch (e) {
              if (e.name === "AbortError") return;
            }
          }
          try {
            await navigator.clipboard.writeText(r.text);
            alert("Copiada ✅");
          } catch (e) {
            prompt("Copia la rutina:", r.text);
          }
        })
      );
      sheet.querySelectorAll("[data-saved-rename]").forEach((b) =>
        b.addEventListener("click", async () => {
          const name = prompt("Nombre de la rutina:", byId(b.dataset.savedRename).name);
          if (name === null) return;
          await renameSavedRoutine(b.dataset.savedRename, name);
          repaint();
        })
      );
      sheet.querySelectorAll("[data-saved-del]").forEach((b) =>
        b.addEventListener("click", async () => {
          if (!confirm(`¿Borrar «${byId(b.dataset.savedDel).name}» de Guardadas? Tu rutina actual no cambia.`)) return;
          await deleteSavedRoutine(b.dataset.savedDel);
          repaint();
        })
      );
    } else if (current === "import") {
      sheet.querySelector("#rio-preview").addEventListener("click", () => preview(sheet.querySelector("#rio-text").value));
      sheet.querySelector("#rio-example").addEventListener("click", () => (sheet.querySelector("#rio-text").value = ROUTINE_EXAMPLE));
      const fileInput = sheet.querySelector("#rio-file-input");
      sheet.querySelector("#rio-file").addEventListener("click", () => fileInput.click());
      fileInput.addEventListener("change", async () => {
        const file = fileInput.files[0];
        if (file) sheet.querySelector("#rio-text").value = await file.text();
      });
      sheet.querySelector("#rio-code-go").addEventListener("click", async () => {
        const code = sheet.querySelector("#rio-code").value.trim().toUpperCase();
        if (!code) return;
        try {
          const { text } = await api(`routines/${encodeURIComponent(code)}`);
          sheet.querySelector("#rio-text").value = text;
          preview(text);
        } catch (e) {
          alert(e.message);
        }
      });
    } else {
      sheet.querySelector("#rio-copy").addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(exportText);
          alert("Copiada ✅");
        } catch (e) {
          sheet.querySelector("#rio-out").select();
        }
      });
      sheet.querySelector("#rio-share").addEventListener("click", async () => {
        if (navigator.share) {
          try {
            await navigator.share({ title: "Mi rutina de Cutfy", text: exportText });
            return;
          } catch (e) {
            if (e.name === "AbortError") return;
          }
        }
        // Sin compartir nativo (p.ej. en el ordenador): se descarga como .txt.
        const blob = new Blob([exportText], { type: "text/plain" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = `rutina-cutfy-${todayISO()}.txt`;
        a.click();
      });
      sheet.querySelector("#rio-code-make").addEventListener("click", () => shareRoutineCode(exportText));
    }
  }
  paint();
}

window.parseRoutineText = parseRoutineText;
window.routineToText = routineToText;
window.applyImportedRoutine = applyImportedRoutine;
window.useCustomRoutine = useCustomRoutine;
window.openRoutineIOSheet = openRoutineIOSheet;
window.matchExerciseName = matchExerciseName;
window.saveRoutine = saveRoutine;
window.getSavedRoutines = getSavedRoutines;
window.deleteSavedRoutine = deleteSavedRoutine;
window.renameSavedRoutine = renameSavedRoutine;
