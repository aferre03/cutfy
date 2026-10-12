// Programas de entreno. Se eligen cuatro cosas que se combinan:
//   - Objetivo: atletico, hipertrofia, fuerza, powerbuilding, tonificacion,
//     acondicionamiento (fuerza + HIIT).
//   - Enfoque (opcional): gluteo y pierna, brazos, hombros y pecho, espalda.
//   - Nivel: principiante, intermedio, avanzado (+ "vuelvo tras un paron",
//     que baja las series unas semanas; ver comebackActive).
//   - Donde: gimnasio o casa (mancuernas, banco y barra de dominadas).
// Y cada semana, cuantos dias se entrena; los entrenos se reparten asi:
//   1 dia  -> Full Body
//   2 dias -> Full Body A / Full Body B
//   3 dias -> Upper / Lower / Full Body
//   4 dias -> Upper / Lower / Upper / Lower
//   5 dias -> Push / Pull / Leg / Upper / Lower
//   6 dias -> Push / Pull / Leg x2
// La idea de fondo: cada musculo ~2 veces por semana siempre que se pueda.
//
// Cada dia se monta con "patrones" de movimiento (press de pecho, remo,
// sentadilla...) y para cada patron se elige el ejercicio segun donde se
// entrena, el nivel y el objetivo (en fuerza, los basicos con barra). Las
// series y reps salen del objetivo y el nivel; el enfoque anade ejercicios
// y series de su zona.
//
// Cada combinacion tiene sus propios dias (store `days`, con `program` =
// clave de la combinacion y `slot`), que se crean la primera vez que se
// elige y luego son editables. El PPL de siempre (push/pull/leg) es el de
// "Atletico, sin enfoque, intermedio, gimnasio". El progreso de cada
// ejercicio va por nombre, asi que se mantiene al cambiar de programa.

const SLOT_ORDER = ["push", "pull", "leg", "upper", "lower", "full_a", "full_b"];

const SPLITS = {
  1: ["full_a"],
  2: ["full_a", "full_b"],
  3: ["upper", "lower", "full_a"],
  4: ["upper", "lower", "upper", "lower"],
  5: ["push", "pull", "leg", "upper", "lower"],
  6: ["push", "pull", "leg", "push", "pull", "leg"],
};

/** Repartos que mejoran el general segun el programa (el nivel manda sobre
 * el enfoque, y el enfoque sobre el objetivo). Lo que no aparece aqui usa
 * SPLITS. */
const BEGINNER_SPLITS = { 3: ["full_a", "full_b", "full_a"] };
const FOCUS_SPLITS = {
  // Gluteo: 3-4 dias de pierna/gluteo y el tren superior 2.
  glutes: {
    3: ["lower", "upper", "leg"],
    4: ["lower", "upper", "leg", "upper"],
    5: ["lower", "upper", "leg", "upper", "full_b"],
    6: ["lower", "upper", "leg", "upper", "lower", "full_b"],
  },
  arms: { 3: ["upper", "lower", "upper"], 5: ["push", "pull", "leg", "upper", "full_a"] },
  shoulders_chest: { 3: ["upper", "lower", "upper"] },
  back: { 3: ["upper", "lower", "upper"] },
};
const GOAL_SPLITS = {
  strength: { 3: ["full_a", "full_b", "full_a"], 5: ["upper", "lower", "push", "pull", "leg"] },
  conditioning: { 3: ["full_a", "full_b", "full_a"], 4: ["upper", "lower", "full_a", "full_b"] },
};

/** Reparto de la semana para un programa y unos dias. */
function splitFor(t, n) {
  return (
    (t.level === "beginner" && BEGINNER_SPLITS[n]) ||
    FOCUS_SPLITS[t.focus]?.[n] ||
    GOAL_SPLITS[t.goal]?.[n] ||
    SPLITS[n] ||
    SPLITS[3]
  );
}

/** Por que ese reparto (o null si es el general). */
function splitReason(t, n) {
  if (t.level === "beginner" && BEGINNER_SPLITS[n]) {
    return "Para empezar, cuerpo completo 3 días: repites cada ejercicio más a menudo y aprendes antes la técnica.";
  }
  if (FOCUS_SPLITS[t.focus]?.[n]) {
    return t.focus === "glutes"
      ? "Con enfoque glúteo hay más días de pierna y glúteo que de tren superior."
      : "Con tu enfoque hay más días de tren superior.";
  }
  if (GOAL_SPLITS[t.goal]?.[n]) {
    return t.goal === "strength"
      ? "Para fuerza, los básicos (sentadilla, banca, peso muerto) se practican más veces por semana."
      : "Más días de cuerpo completo: cada sesión mueve más músculo y gasta más.";
  }
  return null;
}

/** Dias por semana recomendados segun el nivel. */
const RECOMMENDED_DAYS = {
  beginner: [2, 4],
  intermediate: [3, 5],
  advanced: [4, 6],
};

function isRecommendedDays(t, n) {
  const [min, max] = RECOMMENDED_DAYS[t.level] || [3, 5];
  return n >= min && n <= max;
}

const SLOT_LABELS = {
  push: "Push",
  pull: "Pull",
  leg: "Leg",
  upper: "Upper",
  lower: "Lower",
  full_a: "Full Body A",
  full_b: "Full Body B",
};

/** Nombres de los dias de pierna cuando el enfoque es gluteo. */
const GLUTE_SLOT_LABELS = { leg: "Pierna y glúteo", lower: "Glúteo" };

function slotLabelFor(t, slot) {
  return (t.focus === "glutes" && GLUTE_SLOT_LABELS[slot]) || SLOT_LABELS[slot];
}

const TRAINING_GOALS = {
  athletic: {
    label: "Atlético",
    emoji: "🏃",
    desc: "Cuerpo equilibrado: músculo en todo el cuerpo y algo de fuerza.",
    main: { sets: 3, lo: 6, hi: 10, rest: 150 },
    acc: { sets: 3, lo: 10, hi: 15, rest: 90 },
    maxExercises: 8,
  },
  hypertrophy: {
    label: "Hipertrofia",
    emoji: "🦍",
    desc: "Ganar el máximo músculo: más volumen y más ejercicios de aislamiento.",
    main: { sets: 3, lo: 8, hi: 12, rest: 120 },
    acc: { sets: 3, lo: 12, hi: 15, rest: 75 },
    maxExercises: 8,
  },
  strength: {
    label: "Fuerza",
    emoji: "🏋️",
    desc: "Levantar lo máximo posible: básicos con barra, pocas reps (3-5) y descansos largos.",
    main: { sets: 5, lo: 3, hi: 5, rest: 240 },
    acc: { sets: 3, lo: 6, hi: 10, rest: 120 },
    maxExercises: 6,
    barbellMains: true,
  },
  powerbuilding: {
    label: "Powerbuilding",
    emoji: "⚡",
    desc: "Fuerza y estética a la vez: básicos pesados con barra y después trabajo de músculo.",
    main: { sets: 4, lo: 4, hi: 6, rest: 210 },
    acc: { sets: 3, lo: 8, hi: 12, rest: 90 },
    maxExercises: 8,
    barbellMains: true,
  },
  toning: {
    label: "Tonificación",
    emoji: "✨",
    desc: "Definir sin ganar mucho volumen: reps altas (12-20), poco descanso y algo de abdomen.",
    main: { sets: 3, lo: 12, hi: 15, rest: 75 },
    acc: { sets: 3, lo: 15, hi: 20, rest: 45 },
    maxExercises: 8,
    extraCore: true,
  },
  conditioning: {
    label: "Acondicionamiento",
    emoji: "🔥",
    desc: "Fuerza con descansos cortos y un HIIT al final de cada día. Ojo: la grasa se pierde sobre todo con la dieta; esto ayuda a gastar más y a la resistencia.",
    main: { sets: 3, lo: 10, hi: 12, rest: 60 },
    acc: { sets: 2, lo: 12, hi: 15, rest: 45 },
    maxExercises: 6,
    finisher: true,
  },
};

const TRAINING_FOCUSES = {
  none: { label: "Sin enfoque", emoji: "⚖️", desc: "Todo el cuerpo por igual." },
  glutes: { label: "Glúteo y pierna", emoji: "🍑", desc: "Más volumen y frecuencia para glúteo y pierna." },
  arms: { label: "Brazos", emoji: "💪", desc: "Más series de bíceps y tríceps." },
  shoulders_chest: { label: "Hombros y pecho", emoji: "🛡️", desc: "Hombros anchos y pecho: la forma de V por delante." },
  back: { label: "Espalda", emoji: "🦅", desc: "Espalda ancha y gruesa: más jalones y remos." },
};

const TRAINING_LEVELS = {
  beginner: { label: "Principiante", desc: "Menos de 1 año: pocos ejercicios, más máquinas, técnica primero." },
  intermediate: { label: "Intermedio", desc: "1-3 años entrenando con constancia." },
  advanced: { label: "Avanzado", desc: "Más de 3 años: más volumen y series al fallo." },
};

const TRAINING_PLACES = {
  gym: { label: "Gimnasio", emoji: "🏢", desc: "Con máquinas, poleas y barras." },
  home: { label: "Casa", emoji: "🏠", desc: "Con mancuernas, un banco y una barra de dominadas." },
};

const COMEBACK_DAYS = 21;

/** Dias seguidos entrenando tras los que se sugiere descansar (por semanas). */
const STREAK_REST_DAYS = 3;

/** Series maximas que genera un dia (sin contar el HIIT ni el ajuste semanal). */
const SESSION_SETS_CAP = 26;

const LAT = "Elevaciones laterales";
const TRI_OH = "Extensión de tríceps sobre la cabeza en polea";
const TRI_ONE = "Extensión de tríceps a una mano en polea";

/** Para cada patron de movimiento, que ejercicio usar: en gimnasio, en
 * gimnasio con barra (objetivos de fuerza, solo en los principales), en
 * gimnasio para principiantes, y en casa (null = no se hace en casa). */
const PATTERNS = {
  squat: { gym: "Sentadilla hack", barbell: "Sentadilla con barra", beginner: "Prensa de piernas", home: "Sentadilla goblet" },
  hinge: { gym: "Peso muerto rumano", barbell: "Peso muerto", beginner: "Peso muerto rumano con mancuernas", home: "Peso muerto rumano con mancuernas" },
  hip_thrust: { gym: "Hip thrust con barra", beginner: "Hip thrust en máquina", home: "Puente de glúteo con mancuerna" },
  lunge: { gym: "Sentadilla búlgara", beginner: "Zancadas", home: "Sentadilla búlgara" },
  knee_ext: { gym: "Extensión de cuádriceps", home: null },
  knee_flex: { gym: "Curl femoral sentado", home: "Peso muerto rumano a una pierna" },
  calves: { gym: "Elevación de talones en máquina", home: "Gemelo a una pierna con mancuerna" },
  abductor: { gym: "Abductores en máquina", home: "Puente de glúteo con banda" },
  glute_iso: { gym: "Patada de glúteo en polea", home: "Puente de glúteo con banda" },
  chest_press: { gym: "Press de pecho en máquina", barbell: "Press banca con barra", home: "Press banca con mancuernas" },
  chest_upper: { gym: "Press inclinado con mancuernas", barbell: "Press inclinado con barra", home: "Flexiones" },
  chest_fly: { gym: "Aperturas en máquina (pec deck)", home: "Aperturas con mancuernas" },
  shoulder_press: { gym: "Press de hombro en máquina", barbell: "Press militar con barra", home: "Press militar con mancuernas" },
  lateral_raise: { gym: LAT, home: "Elevación lateral con mancuernas" },
  rear_delt: { gym: "Face pull", home: "Pájaros con mancuernas" },
  vertical_pull: { gym: "Jalón al pecho con triángulo", barbell: "Dominadas", home: "Dominadas" },
  vertical_pull_wide: { gym: "Jalón agarre ancho", home: "Dominadas asistidas" },
  horizontal_pull: { gym: "Remo pecho apoyado", barbell: "Remo con barra", home: "Remo con mancuerna a una mano" },
  horizontal_pull_cable: { gym: "Remo sentado en polea con triángulo", home: "Remo con mancuerna a una mano" },
  biceps: { gym: "Curl de bíceps en polea con cuerda", home: "Curl con mancuernas" },
  biceps_hammer: { gym: "Curl martillo", home: "Curl martillo" },
  triceps: { gym: TRI_OH, home: "Extensión tríceps con mancuerna" },
  triceps_2: { gym: TRI_ONE, home: "Fondos en banco" },
  core: { gym: "Rueda abdominal", home: "Plancha" },
};

/** Patrones de cada dia; con "*" los principales (multiarticulares). */
const SLOT_PATTERNS = {
  push: ["chest_press*", "shoulder_press*", "chest_fly", "lateral_raise", "triceps", "triceps_2"],
  pull: ["horizontal_pull*", "vertical_pull*", "horizontal_pull_cable", "rear_delt", "biceps", "biceps_hammer"],
  leg: ["squat*", "hinge*", "hip_thrust", "knee_ext", "knee_flex", "lunge", "calves", "abductor"],
  upper: ["chest_press*", "horizontal_pull*", "vertical_pull", "chest_upper", "shoulder_press", "lateral_raise", "triceps", "biceps"],
  lower: ["squat*", "hinge*", "hip_thrust", "knee_ext", "knee_flex", "lunge", "calves"],
  full_a: ["squat*", "chest_press*", "horizontal_pull*", "knee_flex", "lateral_raise", "biceps"],
  full_b: ["hinge*", "chest_upper*", "vertical_pull*", "hip_thrust", "shoulder_press", "triceps"],
};

const LOWER_SLOTS = ["leg", "lower"];
const UPPER_SLOTS = ["push", "pull", "upper"];

/** Lo que anade cada enfoque a cada dia: `front` = principales que van
 * delante, `add` = accesorios que entran antes que los normales (para que
 * no se queden fuera por el limite de ejercicios), `boost` = patrones con
 * una serie mas. */
function focusRules(focus, slot) {
  const isLower = LOWER_SLOTS.includes(slot);
  const isFull = slot.startsWith("full");
  switch (focus) {
    case "glutes":
      if (isLower || isFull) return { front: ["hip_thrust"], add: ["lunge", "abductor", "glute_iso"], boost: ["hip_thrust", "hinge"] };
      return { add: [slot === "pull" ? "abductor" : "glute_iso"] };
    case "arms":
      if (isLower) return { add: ["biceps", "triceps"] };
      return { add: ["biceps", "triceps", "biceps_hammer", "triceps_2"], boost: ["biceps", "triceps"] };
    case "shoulders_chest":
      if (isLower) return { add: ["lateral_raise"] };
      if (slot === "pull") return { add: ["rear_delt"], boost: ["rear_delt"] };
      return { add: ["lateral_raise", "chest_upper", "rear_delt"], boost: ["lateral_raise", "chest_press"] };
    case "back":
      if (isLower) return { add: ["rear_delt"] };
      if (slot === "push") return { add: ["horizontal_pull_cable"] };
      return { add: ["vertical_pull_wide", "horizontal_pull_cable", "rear_delt"], boost: ["horizontal_pull", "vertical_pull"] };
    default:
      return {};
  }
}

function pickExercise(pattern, { place, level, main, barbellMains }) {
  const p = PATTERNS[pattern];
  if (!p) return null;
  if (place === "home") return p.home;
  if (main && barbellMains && p.barbell && level !== "beginner") return p.barbell;
  if (level === "beginner" && p.beginner) return p.beginner;
  return p.gym;
}

/** Ejercicios de un dia para una combinacion de objetivo/enfoque/nivel/lugar. */
function buildDayTemplate(slot, t) {
  const goal = TRAINING_GOALS[t.goal];
  const rules = focusRules(t.focus, slot);
  const base = SLOT_PATTERNS[slot].map((p) => ({ pattern: p.replace("*", ""), main: p.endsWith("*") }));
  const mains = base.filter((e) => e.main);
  const accs = base.filter((e) => !e.main);
  const front = (rules.front || []).map((pattern) => ({ pattern, main: true }));
  const added = (rules.add || []).map((pattern) => ({ pattern, main: false }));
  if (goal.extraCore) added.push({ pattern: "core", main: false });

  let maxExercises = goal.maxExercises;
  if (t.level === "beginner") maxExercises = Math.min(maxExercises, 5);
  if (goal.finisher) maxExercises -= 1; // deja hueco al HIIT

  const out = [];
  const seen = new Set();
  for (const entry of [...front, ...mains, ...added, ...accs]) {
    if (out.length >= maxExercises) break;
    const name = pickExercise(entry.pattern, { place: t.place, level: t.level, main: entry.main, barbellMains: goal.barbellMains });
    if (!name || seen.has(name)) continue;
    seen.add(name);

    const scheme = entry.main ? goal.main : goal.acc;
    let sets = scheme.sets;
    let { lo, hi } = scheme;
    let note = "";
    if (t.level === "beginner") {
      sets = Math.min(sets, 3);
      if (lo < 6) {
        lo = 6;
        hi = 8;
      }
      if (entry.main) note = "Técnica primero: deja 2-3 reps en recámara";
    } else if (t.level === "advanced") {
      if (entry.main) sets += 1;
      else note = "Última serie al fallo";
    }
    if ((rules.boost || []).includes(entry.pattern)) sets += 1;
    // Prioridad al recortar (ver mas abajo): 0 accesorio, 1 del enfoque, 2 principal.
    const priority = entry.main ? 2 : (rules.add || []).includes(entry.pattern) || (rules.boost || []).includes(entry.pattern) ? 1 : 0;
    out.push({ name, plannedSets: sets, repsLow: lo, repsHigh: hi, defaultRestSeconds: scheme.rest, note, priority });
  }

  // Tope de series por sesion: si se pasa (avanzado + enfoque), se quitan
  // series de atras hacia delante: primero a los accesorios normales (min. 2),
  // luego a los del enfoque (min. 2) y por ultimo a los principales (min. 4).
  let total = out.reduce((acc, e) => acc + e.plannedSets, 0);
  for (const priority of [0, 1, 2]) {
    const min = priority === 2 ? 4 : 2;
    let changed = true;
    while (total > SESSION_SETS_CAP && changed) {
      changed = false;
      for (let i = out.length - 1; i >= 0 && total > SESSION_SETS_CAP; i--) {
        if (out[i].priority !== priority || out[i].plannedSets <= min) continue;
        out[i].plannedSets--;
        total--;
        changed = true;
      }
    }
  }
  out.forEach((e) => delete e.priority);

  if (goal.finisher) {
    const hiit =
      t.place === "home"
        ? "HIIT: burpees"
        : { push: "HIIT: burpees", pull: "HIIT: kettlebell swing", full_a: "HIIT: kettlebell swing" }[slot] || "HIIT: bici sprints";
    out.push({
      name: hiit,
      plannedSets: t.level === "beginner" ? 5 : 8,
      repsLow: 15,
      repsHigh: 20,
      defaultRestSeconds: 40,
      note: "Rondas de 20 s a tope / 40 s suave. Reps = repeticiones o segundos, peso 0",
    });
  }
  return out;
}

/** Plantilla de un dia del PPL de fabrica, sacada de SEED_EXERCISES. */
function seedDayTemplate(dayId) {
  return SEED_EXERCISES.filter((e) => e.dayId === dayId)
    .sort((a, b) => a.order - b.order)
    .map((e) => ({
      name: e.name,
      plannedSets: e.plannedSets,
      repsLow: e.repsLow,
      repsHigh: e.repsHigh,
      defaultRestSeconds: e.defaultRestSeconds,
      note: e.note || "",
    }));
}

const DEFAULT_TRAINING = { goal: "athletic", focus: "none", level: "intermediate", place: "gym" };

/** Clave del programa (combinacion elegida): es el `program` de sus dias. */
function programKey(t) {
  return [t.goal, t.focus, t.level, t.place].join("|");
}

const DEFAULT_PROGRAM = programKey(DEFAULT_TRAINING);

/** "🏃 Atlético · 🍑 Glúteo y pierna · Intermedio · 🏠 Casa" (sin lo que es por defecto). */
function programLabel(t) {
  const parts = [`${TRAINING_GOALS[t.goal].emoji} ${TRAINING_GOALS[t.goal].label}`];
  if (t.focus !== "none") parts.push(`${TRAINING_FOCUSES[t.focus].emoji} ${TRAINING_FOCUSES[t.focus].label}`);
  parts.push(TRAINING_LEVELS[t.level].label);
  if (t.place !== "gym") parts.push(`${TRAINING_PLACES[t.place].emoji} ${TRAINING_PLACES[t.place].label}`);
  return parts.join(" · ");
}

/** Crea (una sola vez por combinacion) los dias que le falten, con sus
 * ejercicios. Lo que ya existe no se toca nunca. */
async function ensureProgramDays(t) {
  const key = programKey(t);
  const settings = await DB.get("settings", "main");
  if (settings.training.generated?.[key]) return;

  const days = await DB.getAll("days");
  for (const slot of SLOT_ORDER) {
    if (days.some((d) => d.program === key && d.slot === slot)) continue;
    const dayId = key === DEFAULT_PROGRAM && ["push", "pull", "leg"].includes(slot) ? slot : `${key}|${slot}`;
    await DB.put("days", { id: dayId, name: slotLabelFor(t, slot), order: SLOT_ORDER.indexOf(slot), program: key, slot });
    const exercises =
      key === DEFAULT_PROGRAM && ["push", "pull", "leg"].includes(slot) ? seedDayTemplate(slot) : buildDayTemplate(slot, t);
    for (let i = 0; i < exercises.length; i++) {
      await DB.add("exercises", {
        ...exercises[i],
        dayId,
        order: i,
        machineFields: [],
        machineValues: {},
        swapToday: null,
        alternatives: [],
      });
    }
  }

  const fresh = await DB.get("settings", "main");
  fresh.training.generated = { ...(fresh.training.generated || {}), [key]: true };
  await DB.put("settings", fresh);
}

// --- Volumen semanal --------------------------------------------------------
// Cada dia tiene sus ejercicios, pero segun cuantos dias se entrene esa
// semana cada musculo se repite mas o menos veces. Para que todos lleguen a
// las series recomendadas por semana (aprox. 6 principiante, 10 intermedio,
// 12 avanzado; +4 para el musculo del enfoque), se suben series a los
// ejercicios que trabajan los musculos que se quedan cortos, repartidas y
// con topes (5 por ejercicio, 26 por sesion). Cuenta 1 serie para el
// musculo principal del ejercicio y 0,5 para los que ayudan.

const VOLUME_GROUP_OF = {
  chest: "pecho", chest_upper: "pecho",
  lats: "espalda", upper_back: "espalda",
  front_delt: "hombro", side_delt: "hombro", rear_delt: "hombro",
  biceps: "bíceps", brachialis: "bíceps",
  triceps: "tríceps", triceps_long: "tríceps",
  quads: "cuádriceps", hamstrings: "femoral",
  glutes: "glúteo", glute_med: "glúteo",
};
const VOLUME_GROUPS = ["pecho", "espalda", "hombro", "bíceps", "tríceps", "cuádriceps", "femoral", "glúteo"];
const FOCUS_VOLUME_GROUPS = {
  glutes: ["glúteo"],
  arms: ["bíceps", "tríceps"],
  shoulders_chest: ["hombro", "pecho"],
  back: ["espalda"],
};
const BASE_WEEKLY_SETS = { beginner: 6, intermediate: 10, advanced: 12 };
const MAX_SETS_PER_EXERCISE = 5;
const MAX_SETS_PER_SESSION = SESSION_SETS_CAP;

/** Series por semana que deberia sumar un grupo muscular en este programa. */
function weeklySetTarget(t, group) {
  let target = BASE_WEEKLY_SETS[t.level] || 10;
  const focusGroups = FOCUS_VOLUME_GROUPS[t.focus] || [];
  const isArm = group === "bíceps" || group === "tríceps";
  if (focusGroups.includes(group)) target += 4;
  else {
    // Los brazos ya trabajan de forma indirecta en todos los press y remos.
    if (isArm) target -= 2;
    // Con un enfoque, el resto se mantiene con algo menos (no se puede
    // priorizar todo a la vez); con gluteo, el tren superior aun menos.
    if (t.focus !== "none") target -= t.focus === "glutes" && !["cuádriceps", "femoral"].includes(group) ? 4 : 2;
  }
  if (t.goal === "conditioning" || t.goal === "toning") target -= 2;
  // En fuerza, los brazos ya trabajan mucho en press y remos pesados.
  if (t.goal === "strength" && (group === "bíceps" || group === "tríceps")) target = Math.min(target, 4);
  return target;
}

/** Series que suma cada grupo con una lista de dias (con repeticiones) y
 * las series de cada ejercicio (setsOf). */
function weeklyVolume(days, setsOf) {
  const vol = Object.fromEntries(VOLUME_GROUPS.map((g) => [g, 0]));
  for (const day of days) {
    for (const ex of day.exercises) {
      const info = getExerciseInfo(ex.name);
      if (!info) continue;
      const primary = new Set(info.primary.map((m) => VOLUME_GROUP_OF[m]).filter(Boolean));
      const secondary = new Set(info.secondary.map((m) => VOLUME_GROUP_OF[m]).filter((g) => g && !primary.has(g)));
      primary.forEach((g) => (vol[g] += setsOf(ex)));
      secondary.forEach((g) => (vol[g] += setsOf(ex) * 0.5));
    }
  }
  return vol;
}

/** Series extra por ejercicio (Map id -> extra) para que la semana llegue al
 * volumen recomendado. days = dias del reparto EN ORDEN y con repeticiones
 * (un dia que sale dos veces cuenta dos), cada uno con sus ejercicios. */
function balanceWeeklySets(days, t) {
  const extra = new Map();
  const setsOf = (ex) => ex.plannedSets + (extra.get(ex.id) || 0);
  const sessionSets = (day) => day.exercises.reduce((acc, ex) => acc + setsOf(ex), 0);
  const exhausted = new Set();

  for (let guard = 0; guard < 300; guard++) {
    const vol = weeklyVolume(days, setsOf);
    let worst = null;
    let worstRatio = 1;
    for (const g of VOLUME_GROUPS) {
      if (exhausted.has(g)) continue;
      const ratio = vol[g] / weeklySetTarget(t, g);
      if (ratio < worstRatio) {
        worst = g;
        worstRatio = ratio;
      }
    }
    if (!worst) break;

    // Ejercicio que trabaja ese grupo como principal, con margen, en un dia
    // que no este ya muy cargado; el que menos series tenga (para repartir).
    let best = null;
    for (const day of days) {
      if (sessionSets(day) >= MAX_SETS_PER_SESSION) continue;
      for (const ex of day.exercises) {
        const info = getExerciseInfo(ex.name);
        if (!info || !info.primary.some((m) => VOLUME_GROUP_OF[m] === worst)) continue;
        if (setsOf(ex) >= MAX_SETS_PER_EXERCISE) continue;
        const sameEverywhere = days.every((d) => !d.exercises.includes(ex) || sessionSets(d) < MAX_SETS_PER_SESSION);
        if (!sameEverywhere) continue;
        if (!best || setsOf(ex) < setsOf(best)) best = ex;
      }
    }
    if (!best) {
      exhausted.add(worst);
      continue;
    }
    extra.set(best.id, (extra.get(best.id) || 0) + 1);
  }
  return extra;
}

/** Series extra de esta semana para el programa guardado (Map exerciseId ->
 * extra), o vacio si el ajuste esta desactivado. */
async function weeklySetBoosts(training) {
  if (training.autoVolume === false) return new Map();
  const key = programKey(training);
  const days = [];
  for (const slot of splitFor(training, training.daysPerWeek)) {
    const dayId = dayIdForSlot(key, slot);
    if (dayId) days.push({ dayId, exercises: await getDayExercises(dayId) });
  }
  // El mismo dia repetido comparte objetos de ejercicio, para que una serie
  // extra cuente en todas sus apariciones.
  const byId = new Map();
  for (const d of days) d.exercises = d.exercises.map((ex) => byId.get(ex.id) || (byId.set(ex.id, ex), ex));
  return balanceWeeklySets(days, training);
}

/** Series que tocan hoy para un ejercicio: las suyas + el ajuste semanal,
 * y una menos en modo vuelta. */
function effectivePlannedSets(base, exerciseId, boosts, comeback) {
  let sets = base + (boosts?.get(exerciseId) || 0);
  if (comeback) sets = Math.max(2, sets - 1);
  return sets;
}

/** "Vuelvo tras un paron" sigue activo (baja una serie por ejercicio). */
function comebackActive(training) {
  return Boolean(training?.comebackUntil && training.comebackUntil >= todayISO());
}

/** Lunes (fecha ISO) de la semana de una fecha ISO. Mismo formato UTC que
 * usan las series guardadas. */
function weekStartISO(dateISO) {
  const d = new Date(`${dateISO}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

function dayIdForSlot(program, slot) {
  return getDays().find((d) => d.program === program && d.slot === slot)?.id || null;
}

/** Que dia se entreno en una fecha: el de la sesion cerrada si la hay; si
 * no, el dia al que pertenecen la mayoria de sus series (o, para hoy, el de
 * la ultima serie apuntada). */
function trainedDayIdForDate(date, dateSets, exerciseDay, sessions, latestWins) {
  const session = sessions.find((s) => s.date === date);
  if (session && !latestWins) return session.dayId;
  if (latestWins) {
    const latest = dateSets.slice().sort((a, b) => b.timestamp.localeCompare(a.timestamp))[0];
    return exerciseDay.get(latest.exerciseId) || session?.dayId || null;
  }
  const counts = new Map();
  for (const s of dateSets) {
    const dayId = exerciseDay.get(s.exerciseId);
    if (dayId) counts.set(dayId, (counts.get(dayId) || 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || null;
}

/** Plan de hoy dentro de la semana: que dia toca, cuantos van, si la semana
 * ya esta completa y cual seria el siguiente. */
async function computeTodayPlan() {
  const [settings, sets, exercises, sessions] = await Promise.all([
    DB.get("settings", "main"),
    DB.getAll("sets"),
    DB.getAll("exercises"),
    DB.getAll("sessions"),
  ]);
  const training = settings.training;
  const program = programKey(training);
  const { daysPerWeek } = training;
  const split = splitFor(training, daysPerWeek);
  const today = todayISO();
  const weekStart = weekStartISO(today);
  const exerciseDay = new Map(exercises.map((e) => [e.id, e.dayId]));

  const byDate = new Map();
  for (const s of sets) {
    if (s.date < weekStart || s.date > today) continue;
    if (!byDate.has(s.date)) byDate.set(s.date, []);
    byDate.get(s.date).push(s);
  }
  const trainedDates = [...byDate.keys()].sort();
  const trainedToday = byDate.has(today);
  const todayDayId = trainedToday ? trainedDayIdForDate(today, byDate.get(today), exerciseDay, sessions, true) : null;

  // Huecos del reparto que quedan esta semana, quitando los ya hechos.
  const remaining = split.slice();
  for (const date of trainedDates) {
    const dayId = date === today ? todayDayId : trainedDayIdForDate(date, byDate.get(date), exerciseDay, sessions, false);
    const slot = getDays().find((d) => d.id === dayId)?.slot;
    const idx = remaining.indexOf(slot);
    if (idx !== -1) remaining.splice(idx, 1);
    else remaining.pop(); // otro dia cualquiera tambien cuenta como un dia de la semana
  }
  const nextAvailable = (slots) => slots.map((s) => dayIdForSlot(program, s)).find(Boolean) || null;
  const override =
    settings.suggestedDayOverride && getDays().some((d) => d.id === settings.suggestedDayOverride)
      ? settings.suggestedDayOverride
      : null;

  if (training.schedule === "cycle") {
    // Ciclo seguido (p.ej. 3 dias de entreno y 1 de descanso): no hay
    // semanas; se sigue la rotacion por donde se quedo, descanse cuando
    // descanse. Para saber en que punto va, se buscan los ultimos dias
    // entrenados dentro de la rotacion.
    const allByDate = new Map();
    for (const s of sets) {
      if (s.date >= today) continue;
      if (!allByDate.has(s.date)) allByDate.set(s.date, []);
      allByDate.get(s.date).push(s);
    }
    const lastSlots = [...allByDate.keys()]
      .sort()
      .reverse()
      .slice(0, 4)
      .map((d) => getDays().find((x) => x.id === trainedDayIdForDate(d, allByDate.get(d), exerciseDay, sessions, false))?.slot)
      .filter(Boolean);
    const len = split.length;
    let lastPos = -1;
    let bestScore = 0;
    for (let i = 0; i < len; i++) {
      let score = 0;
      for (let j = 0; j < lastSlots.length && split[(i - j + len * 4) % len] === lastSlots[j]; j++) score++;
      if (score > bestScore) {
        bestScore = score;
        lastPos = i;
      }
    }
    const pos = (lastPos + 1) % len; // posicion de hoy en la rotacion

    // Ritmo "entreno X dias, descanso Y": si los ultimos X dias (o mas) se
    // entreno seguido y aun no se han descansado Y, hoy toca descanso.
    const trainedSet = new Set(allByDate.keys());
    const dayISO = (daysAgo) => new Date(Date.now() - daysAgo * 86400000).toISOString().slice(0, 10);
    let restSoFar = 0;
    while (restSoFar < 30 && !trainedSet.has(dayISO(restSoFar + 1))) restSoFar++;
    let streakBefore = 0;
    // Si un dia que tocaba descanso se entreno igualmente, la cuenta de dias
    // seguidos empieza ese dia (no se insiste justo despues).
    const ignoredFrom = settings.restIgnoredDate || "";
    while (streakBefore < 30) {
      const d = dayISO(restSoFar + 1 + streakBefore);
      if (!trainedSet.has(d) || d < ignoredFrom) break;
      streakBefore++;
    }
    const cycleTrain = training.cycleTrain || 3;
    const cycleRest = training.cycleRest || 1;
    const restDay = streakBefore >= cycleTrain && restSoFar < cycleRest;

    let cycleDayId;
    let cycleStatus;
    if (override) {
      cycleDayId = override;
      cycleStatus = "override";
    } else if (trainedToday) {
      cycleDayId = todayDayId;
      cycleStatus = sessions.some((s) => s.date === today) ? "finished" : "inProgress";
    } else if (restDay) {
      cycleDayId = null;
      cycleStatus = "restDay";
    } else {
      cycleDayId = dayIdForSlot(program, split[pos]);
      cycleStatus = "planned";
    }
    return {
      settings,
      training,
      program,
      daysPerWeek,
      split,
      weekStart,
      dayId: cycleDayId,
      scheduledDayId: trainedToday ? todayDayId : dayIdForSlot(program, split[pos]),
      cycleTrain,
      cycleRest,
      streakBefore,
      status: cycleStatus,
      trainedToday,
      cycle: true,
      comeback: comebackActive(training),
      boosts: await weeklySetBoosts(training),
      dayNumber: pos + 1,
      nextDayId: dayIdForSlot(program, split[(pos + 1) % len]),
      weekQuestionPending: false,
      routineDayIds: routineDayIds(training, daysPerWeek),
    };
  }

  // Por semanas: tras 3 dias seguidos entrenando se sugiere descanso (sin
  // bloquear). Si ese dia se entrena igualmente, la cuenta empieza ahi.
  const pastTrained = new Set(sets.filter((s) => s.date < today).map((s) => s.date));
  const ignoredFrom = settings.restIgnoredDate || "";
  let streak = 0;
  while (streak < 30) {
    const d = new Date(Date.now() - (streak + 1) * 86400000).toISOString().slice(0, 10);
    if (!pastTrained.has(d) || d < ignoredFrom) break;
    streak++;
  }
  const restSuggested = !trainedToday && !override && streak >= STREAK_REST_DAYS;

  let dayId = null;
  let status;
  if (override) {
    dayId = override;
    status = "override";
  } else if (trainedToday) {
    dayId = todayDayId;
    status = sessions.some((s) => s.date === today) ? "finished" : "inProgress";
  } else if (remaining.length) {
    dayId = nextAvailable(remaining);
    status = "planned";
  } else {
    status = "weekDone";
  }

  const doneCount = trainedDates.length;
  return {
    settings,
    training,
    program,
    daysPerWeek,
    split,
    weekStart,
    dayId,
    // El dia que tocaria sin el cambio manual (para "lo que toca hoy").
    scheduledDayId: trainedToday ? todayDayId : nextAvailable(remaining),
    restSuggested,
    streak,
    status,
    trainedToday,
    comeback: comebackActive(training),
    boosts: await weeklySetBoosts(training),
    dayNumber: trainedToday ? doneCount : doneCount + 1,
    nextDayId: nextAvailable(trainedToday || status === "override" ? remaining : remaining.slice(1)),
    weekQuestionPending: training.weekAsked !== weekStart,
    routineDayIds: routineDayIds(training, daysPerWeek),
  };
}

/** Dias que forman la rutina de esta semana (los del reparto, sin repetir)
 * mas los que haya creado cada uno a mano (sin hueco en el reparto). */
function routineDayIds(t, n) {
  const key = programKey(t);
  const ids = [...new Set(splitFor(t, n).map((slot) => dayIdForSlot(key, slot)).filter(Boolean))];
  const custom = getDays().filter((d) => d.program === key && !d.slot).map((d) => d.id);
  return [...ids, ...custom];
}

/** "Upper · Lower · Full Body A" para un programa y unos dias (con los
 * nombres reales de sus dias si ya existen). */
function splitDescription(t, n) {
  const key = programKey(t);
  return splitFor(t, n)
    .map((slot) => getDays().find((d) => d.program === key && d.slot === slot)?.name || slotLabelFor(t, slot))
    .join(" · ");
}

window.TRAINING_GOALS = TRAINING_GOALS;
window.TRAINING_FOCUSES = TRAINING_FOCUSES;
window.TRAINING_LEVELS = TRAINING_LEVELS;
window.TRAINING_PLACES = TRAINING_PLACES;
window.SPLITS = SPLITS;
window.ensureProgramDays = ensureProgramDays;
window.computeTodayPlan = computeTodayPlan;
window.splitDescription = splitDescription;
window.splitFor = splitFor;
window.routineDayIds = routineDayIds;
window.splitReason = splitReason;
window.isRecommendedDays = isRecommendedDays;
window.RECOMMENDED_DAYS = RECOMMENDED_DAYS;
window.weekStartISO = weekStartISO;
window.programKey = programKey;
window.programLabel = programLabel;
window.comebackActive = comebackActive;
window.weeklySetBoosts = weeklySetBoosts;
window.effectivePlannedSets = effectivePlannedSets;
window.balanceWeeklySets = balanceWeeklySets;
window.weeklyVolume = weeklyVolume;
window.weeklySetTarget = weeklySetTarget;
