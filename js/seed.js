// Datos iniciales: se insertan una unica vez, la primera vez que se abre la
// app (se detecta comprobando si ya existe el registro de settings).
// Ademas, en cada arranque se ejecutan dos pasadas de migracion:
//  - migrateExercises: anade campos nuevos (alternativas, ajustes de
//    maquina, swap del dia) a ejercicios ya guardados, sin tocar el resto.
//  - syncRoutine: cuando cambia la rutina en si (nombres, series, reps,
//    descansos), actualiza en sitio los ejercicios ya guardados para que
//    coincidan, comparando por (dia, orden) y conservando el historial de
//    series y los ajustes de maquina ya configurados.

const ROUTINE_VERSION = 2;

const SEED_DAYS = [
  { id: "push", name: "Push", order: 0, program: "athletic|none|intermediate|gym", slot: "push" },
  { id: "pull", name: "Pull", order: 1, program: "athletic|none|intermediate|gym", slot: "pull" },
  { id: "leg", name: "Leg", order: 2, program: "athletic|none|intermediate|gym", slot: "leg" },
];

function alt(name, overrides = {}) {
  return { name, ...overrides };
}

const SEED_EXERCISES = [
  // Push
  { dayId: "push", order: 0, name: "Press de pecho en máquina", repsLow: 8, repsHigh: 10, plannedSets: 3, defaultRestSeconds: 150,
    alternatives: [alt("Press banca con mancuernas"), alt("Press inclinado con mancuernas")] },
  { dayId: "push", order: 1, name: "Press de hombro en máquina", repsLow: 10, repsHigh: 12, plannedSets: 3, defaultRestSeconds: 120,
    alternatives: [alt("Press militar con mancuernas"), alt("Press mancuernas sentado")] },
  { dayId: "push", order: 2, name: "Aperturas en máquina (pec deck)", repsLow: 15, repsHigh: 20, plannedSets: 3, defaultRestSeconds: 90, note: "Última serie al fallo",
    alternatives: [alt("Press converge máquina"), alt("Cruce de poleas")] },
  { dayId: "push", order: 3, name: "Elevaciones laterales", repsLow: 10, repsHigh: 15, plannedSets: 3, defaultRestSeconds: 90,
    alternatives: [alt("Elevación lateral en polea"), alt("Elevación lateral en máquina")] },
  { dayId: "push", order: 4, name: "Extensión de tríceps sobre la cabeza en polea", repsLow: 5, repsHigh: 10, plannedSets: 3, defaultRestSeconds: 90,
    alternatives: [alt("Press francés"), alt("Extensión tríceps en máquina")] },
  { dayId: "push", order: 5, name: "Extensión de tríceps a una mano en polea", repsLow: 10, repsHigh: 15, plannedSets: 3, defaultRestSeconds: 90,
    alternatives: [alt("Extensión tríceps polea agarre normal"), alt("Fondos en máquina")] },

  // Pull
  { dayId: "pull", order: 0, name: "Remo pecho apoyado", repsLow: 8, repsHigh: 10, plannedSets: 3, defaultRestSeconds: 120,
    alternatives: [alt("Remo en máquina agarre neutro"), alt("Remo con mancuerna a una mano")] },
  { dayId: "pull", order: 1, name: "Jalón al pecho con triángulo", repsLow: 10, repsHigh: 15, plannedSets: 3, defaultRestSeconds: 90,
    alternatives: [alt("Jalón agarre supino"), alt("Jalón agarre ancho")] },
  { dayId: "pull", order: 2, name: "Remo sentado en polea con triángulo", repsLow: 15, repsHigh: 20, plannedSets: 2, defaultRestSeconds: 90, note: "Al fallo",
    alternatives: [alt("Remo en polea baja agarre ancho"), alt("Pull-over en polea")] },
  { dayId: "pull", order: 3, name: "Aperturas invertidas en polea", repsLow: 15, repsHigh: 20, plannedSets: 3, defaultRestSeconds: 90,
    alternatives: [alt("Pájaros con mancuernas"), alt("Aperturas invertidas en máquina")] },
  { dayId: "pull", order: 4, name: "Face pull", repsLow: 15, repsHigh: 20, plannedSets: 3, defaultRestSeconds: 90,
    alternatives: [alt("Remo alto en polea"), alt("Aperturas invertidas en máquina")] },
  { dayId: "pull", order: 5, name: "Curl de bíceps en polea con cuerda", repsLow: 10, repsHigh: 15, plannedSets: 3, defaultRestSeconds: 90,
    alternatives: [alt("Curl con mancuernas alterno"), alt("Curl en banco Scott")] },
  { dayId: "pull", order: 6, name: "Curl de bíceps en máquina", repsLow: 15, repsHigh: 20, plannedSets: 3, defaultRestSeconds: 90,
    alternatives: [alt("Curl en polea baja"), alt("Curl concentrado")] },

  // Leg
  { dayId: "leg", order: 0, name: "Curl femoral sentado", repsLow: 10, repsHigh: 15, plannedSets: 3, defaultRestSeconds: 120,
    alternatives: [alt("Curl femoral tumbado"), alt("Peso muerto rumano a una pierna")] },
  { dayId: "leg", order: 1, name: "Sentadilla hack", repsLow: 5, repsHigh: 10, plannedSets: 3, defaultRestSeconds: 180,
    alternatives: [alt("Sentadilla goblet"), alt("Prensa de piernas")] },
  { dayId: "leg", order: 2, name: "Hip thrust en máquina", repsLow: 8, repsHigh: 12, plannedSets: 3, defaultRestSeconds: 150,
    alternatives: [alt("Hip thrust con barra"), alt("Buenos días")] },
  { dayId: "leg", order: 3, name: "Extensión de cuádriceps", repsLow: 10, repsHigh: 15, plannedSets: 3, defaultRestSeconds: 90,
    alternatives: [alt("Sentadilla búlgara"), alt("Zancadas")] },
  { dayId: "leg", order: 4, name: "Aductores en máquina", repsLow: 15, repsHigh: 20, plannedSets: 2, defaultRestSeconds: 90,
    alternatives: [alt("Aductor en polea"), alt("Sentadilla sumo")] },
  { dayId: "leg", order: 5, name: "Abductores en máquina", repsLow: 15, repsHigh: 20, plannedSets: 2, defaultRestSeconds: 90,
    alternatives: [alt("Abductor en polea"), alt("Puente de glúteo con banda")] },
  { dayId: "leg", order: 6, name: "Elevación de talones en máquina", repsLow: 10, repsHigh: 15, plannedSets: 4, defaultRestSeconds: 90,
    alternatives: [alt("Gemelo de pie en máquina"), alt("Gemelo a una pierna con mancuerna")] },
];

const SEED_MEAL_TEMPLATES = [
  { name: "Desayuno", kcal: 350, protein: 20, carbs: 5, fat: 28 },
  { name: "Comida", kcal: 700, protein: 65, carbs: 90, fat: 15 },
  { name: "Cena", kcal: 580, protein: 50, carbs: 75, fat: 12 },
  { name: "Batido post-entreno", kcal: 150, protein: 30, carbs: 3, fat: 2 },
];

const SEED_SETTINGS = {
  id: "main",
  kcalGoal: 2200,
  proteinGoal: 170,
  currentWeightKg: 83,
  heightCm: null,
  lastDayId: null,
  lastDayDate: null,
  dayFinished: false,
  suggestedDayOverride: null,
  routineVersion: ROUTINE_VERSION,
  routineCustomized: false,
  accentColor: null,
  dietStartWeightKg: null,
  proteinTargetG: null,
  restNoticeDate: null, // ultimo dia que salio el aviso de "toca descanso"
  tutorialSeen: false, // ya se ofrecio el tutorial de bienvenida
  namesVersion: 1, // nombres de ejercicio ya unificados (ver migrateExerciseNames)
  equipmentBase: {}, // kg de la barra/maquina propia por ejercicio (ver baseWeightFor)
  customExercises: {}, // tipo y material de los ejercicios propios que no estan en el catalogo
  sex: null,
  age: null,
  dietPlan: null, // { goal, sex, age, heightCm, startWeightKg, activity, targetWeightKg, weeklyRateKg, proteinFactor, fatFactor, startDate, acknowledgedRisks }
  // Programa de entreno (ver programs.js): goal/focus/level/place eligen la
  // combinacion; comebackUntil: fecha hasta la que dura "vuelvo tras un
  // paron"; daysPerWeek: dias que se entrenan esta semana; weekAsked: lunes
  // de la ultima semana en que se respondio; generated: combinaciones cuyos
  // dias ya se han creado.
  training: {
    goal: "athletic",
    focus: "none",
    level: "intermediate",
    place: "gym",
    comebackUntil: null,
    autoVolume: true,
    schedule: "week", // "week" (por semanas) o "cycle" (ciclo seguido)
    cycleTrain: 3, // ciclo: dias de entreno seguidos
    cycleRest: 1, // ciclo: dias de descanso
    daysPerWeek: 6,
    weekAsked: null,
    generated: {},
  },
};

async function ensureSeeded() {
  const existing = await DB.get("settings", "main");
  if (!existing) {
    for (const day of SEED_DAYS) await DB.put("days", day);
    for (const exercise of SEED_EXERCISES) await DB.add("exercises", exercise);
    for (const meal of SEED_MEAL_TEMPLATES) await DB.add("mealTemplates", meal);
    await DB.put("settings", SEED_SETTINGS);
  }
  await migrateExercises();
  await syncRoutine();
  await migrateTraining();
  await repairCustomDays();
  await migrateSetNames();
  await migrateExerciseNames();
}

/** Nombres de ejercicio unificados (ver EXERCISE_RENAMES): renombra una
 * vez los ejercicios, sus alternativas, las series guardadas y los pesos
 * de barra/maquina marcados, para no perder historial ni progreso. */
async function migrateExerciseNames() {
  const settings = await DB.get("settings", "main");
  if ((settings.namesVersion || 0) >= 1) return;
  const rename = (n) => canonicalExerciseName(n);

  for (const ex of await DB.getAll("exercises")) {
    const before = JSON.stringify([ex.name, ex.alternatives, ex.swapToday]);
    ex.name = rename(ex.name);
    ex.alternatives = (ex.alternatives || []).map((a) => ({ ...a, name: rename(a.name) }));
    if (ex.swapToday?.alt) ex.swapToday.alt.name = rename(ex.swapToday.alt.name);
    if (JSON.stringify([ex.name, ex.alternatives, ex.swapToday]) !== before) await DB.put("exercises", ex);
  }
  for (const s of await DB.getAll("sets")) {
    if (s.name && rename(s.name) !== s.name) {
      s.name = rename(s.name);
      await DB.put("sets", s);
    }
  }

  const fresh = await DB.get("settings", "main");
  const base = {};
  for (const [key, kg] of Object.entries(fresh.equipmentBase || {})) {
    const old = Object.keys(EXERCISE_RENAMES).find((n) => n.toLowerCase() === key);
    base[old ? EXERCISE_RENAMES[old].toLowerCase() : key] = kg;
  }
  fresh.equipmentBase = base;
  fresh.namesVersion = 1;
  await DB.put("settings", fresh);
}

/** Las series antiguas no guardaban el nombre del ejercicio (se sacaba de
 * su exerciseId). Como el progreso va por nombre, se lo graba a cada una con
 * el nombre actual de su ejercicio, para que un cambio o borrado posterior
 * del ejercicio no les cambie de historial. */
async function migrateSetNames() {
  const sets = await DB.getAll("sets");
  if (sets.every((s) => s.name)) return;
  const nameById = new Map((await DB.getAll("exercises")).map((e) => [e.id, e.name]));
  for (const s of sets) {
    if (s.name || !nameById.has(s.exerciseId)) continue;
    s.name = nameById.get(s.exerciseId);
    await DB.put("sets", s);
  }
}

/** Objetivos antiguos (antes de separar objetivo/enfoque/nivel/lugar) y
 * la combinacion a la que equivalen. */
const OLD_TRAINING_GOALS = {
  athletic: {},
  glutes: { focus: "glutes" },
  arms: { focus: "arms" },
  powerlifting: { goal: "strength" },
  hiit: { goal: "conditioning" },
};

function migratedTraining(oldGoal) {
  return { ...DEFAULT_TRAINING, ...(OLD_TRAINING_GOALS[oldGoal] || {}) };
}

/** Paso a programas: los dias que ya existian conservan todo, solo se les
 * pone el programa (combinacion) al que pertenecen; y se crean los dias
 * que le falten al programa elegido. */
async function migrateTraining() {
  const settings = await DB.get("settings", "main");
  if (!settings.training) {
    settings.training = { ...SEED_SETTINGS.training, generated: {} };
  } else if (!settings.training.focus) {
    // Formato antiguo: un solo "goal" con todo mezclado.
    const old = settings.training;
    const generated = {};
    for (const k of Object.keys(old.generated || {})) generated[programKey(migratedTraining(k))] = true;
    settings.training = { ...old, ...migratedTraining(old.goal), comebackUntil: null, generated };
  }
  await DB.put("settings", settings);

  for (const day of await DB.getAll("days")) {
    if (day.program && day.program.includes("|")) continue;
    // La rutina propia no es un programa antiguo: no se toca (antes se movia
    // a otro programa en cada arranque y la rutina "desaparecia").
    if (day.program === "custom") continue;
    // Sin programa = PPL de siempre (o dias propios); con uno antiguo, su equivalente.
    day.program = programKey(migratedTraining(day.program || "athletic"));
    if (day.slot === undefined) day.slot = ["push", "pull", "leg"].includes(day.id) ? day.id : null;
    await DB.put("days", day);
  }
  await ensureProgramDays(settings.training);
}

const CUSTOM_SLOT_RE = /^c[0-9a-z]{6,}(?:_\d+)?$/;

/** Arreglo v5.5.1: hasta ahora, al arrancar la app en frio, los dias de la
 * rutina propia se movian a otro programa (seguian guardados, con sus
 * ejercicios, pero no se veian). Se devuelven a la rutina propia: los de la
 * ultima rutina importada (o los que usa "Con N dias") y los creados a mano
 * despues. Si ya hay una rutina propia visible, no se mezcla nada. */
async function repairCustomDays() {
  const settings = await DB.get("settings", "main");
  const days = await DB.getAll("days");
  if (days.some((d) => d.program === "custom" && d.slot)) return;
  const lost = days.filter((d) => d.program !== "custom" && typeof d.slot === "string" && CUSTOM_SLOT_RE.test(d.slot));
  if (!lost.length) return;
  const stampOf = (slot) => slot.match(/^c([0-9a-z]+)_\d+$/)?.[1] || null;
  const timeOf = (slot) => (stampOf(slot) ? parseInt(stampOf(slot), 36) : Number(slot.slice(1, 14)) || 0);
  const used = new Set(Object.values(settings?.training?.customSplits || {}).flat());
  const imported = lost.filter((d) => stampOf(d.slot));
  const anchorPool = imported.filter((d) => used.has(d.slot)).length ? imported.filter((d) => used.has(d.slot)) : imported;
  const anchor = anchorPool.sort((a, b) => timeOf(b.slot) - timeOf(a.slot))[0] || null;
  const anchorStamp = anchor ? stampOf(anchor.slot) : null;
  const anchorTime = anchor ? timeOf(anchor.slot) : 0;
  const back = lost.filter((d) =>
    used.has(d.slot) || (anchorStamp ? stampOf(d.slot) === anchorStamp : false) || (!stampOf(d.slot) && timeOf(d.slot) >= anchorTime)
  );
  for (const day of back) await DB.put("days", { ...day, program: "custom" });
}

/** Anade a ejercicios ya guardados los campos incorporados despues del
 * lanzamiento inicial (alternativas, ajustes de maquina, swap del dia),
 * sin tocar nada de lo que el usuario ya haya registrado. */
async function migrateExercises() {
  const exercises = await DB.getAll("exercises");
  for (const ex of exercises) {
    let changed = false;
    if (!ex.machineFields) {
      ex.machineFields = [];
      changed = true;
    }
    if (!ex.machineValues) {
      ex.machineValues = {};
      changed = true;
    }
    if (ex.swapToday === undefined) {
      ex.swapToday = null;
      changed = true;
    }
    if (!ex.alternatives) {
      const seedMatch = SEED_EXERCISES.find((s) => s.name === ex.name);
      ex.alternatives = seedMatch?.alternatives || [];
      changed = true;
    }
    if (changed) await DB.put("exercises", ex);
  }
}

/** Cuando la rutina en si cambia (nombres, series, reps, descansos), sincroniza
 * los ejercicios guardados con el nuevo SEED_EXERCISES emparejando por
 * (dia, orden). Conserva el id (y por tanto el historial de series), los
 * ajustes de maquina ya configurados y cualquier swap activo; solo pisa los
 * datos que definen el ejercicio en si. Se ejecuta una unica vez por bump
 * de ROUTINE_VERSION, y nunca si la persona ya ha editado su rutina a mano
 * desde Ajustes (routineCustomized) — eso es solo para la rutina de fabrica. */
async function syncRoutine() {
  const settings = await DB.get("settings", "main");
  if (settings.routineVersion === ROUTINE_VERSION) return;
  if (settings.routineCustomized) {
    settings.routineVersion = ROUTINE_VERSION;
    await DB.put("settings", settings);
    return;
  }

  const exercises = await DB.getAll("exercises");
  for (const seedEx of SEED_EXERCISES) {
    const match = exercises.find((e) => e.dayId === seedEx.dayId && e.order === seedEx.order);
    if (!match) continue;
    match.name = seedEx.name;
    match.repsLow = seedEx.repsLow;
    match.repsHigh = seedEx.repsHigh;
    match.plannedSets = seedEx.plannedSets;
    match.defaultRestSeconds = seedEx.defaultRestSeconds;
    match.note = seedEx.note || "";
    match.alternatives = seedEx.alternatives;
    await DB.put("exercises", match);
  }

  settings.routineVersion = ROUTINE_VERSION;
  await DB.put("settings", settings);
}

/** Marca la rutina como personalizada para que syncRoutine no la vuelva a
 * pisar con la rutina de fabrica en el futuro. Llamar tras cualquier
 * edicion manual de un ejercicio (crear, editar, borrar, cambio definitivo). */
async function markRoutineCustomized() {
  const settings = await DB.get("settings", "main");
  if (settings.routineCustomized) return;
  settings.routineCustomized = true;
  await DB.put("settings", settings);
}

window.ensureSeeded = ensureSeeded;
window.markRoutineCustomized = markRoutineCustomized;
