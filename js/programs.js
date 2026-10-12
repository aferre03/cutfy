// Programas de entreno: cada persona elige un objetivo (atletico, gluteo,
// brazos, fuerza, quemar grasa) y cuantos dias va a entrenar ESA semana, y
// la app reparte los entrenos segun los dias:
//   1 dia  -> Full Body
//   2 dias -> Full Body A / Full Body B
//   3 dias -> Upper / Lower / Full Body
//   4 dias -> Upper / Lower / Upper / Lower
//   5 dias -> Push / Pull / Leg / Upper / Lower
//   6 dias -> Push / Pull / Leg x2
// La idea de fondo: cada musculo ~2 veces por semana siempre que se pueda.
//
// Cada objetivo tiene sus propios dias (en la store `days`, con `program`
// y `slot`) que se crean la primera vez que se elige ese objetivo y luego
// son editables como cualquier otro dia. El PPL de siempre (push/pull/leg)
// es el del objetivo atletico. El progreso de cada ejercicio va por nombre,
// asi que si "Sentadilla en la hack" sale en Leg y en Lower, comparte
// historial.

const SLOT_ORDER = ["push", "pull", "leg", "upper", "lower", "full_a", "full_b"];

const SPLITS = {
  1: ["full_a"],
  2: ["full_a", "full_b"],
  3: ["upper", "lower", "full_a"],
  4: ["upper", "lower", "upper", "lower"],
  5: ["push", "pull", "leg", "upper", "lower"],
  6: ["push", "pull", "leg", "push", "pull", "leg"],
};

const DEFAULT_SLOT_LABELS = {
  push: "Push",
  pull: "Pull",
  leg: "Leg",
  upper: "Upper",
  lower: "Lower",
  full_a: "Full Body A",
  full_b: "Full Body B",
};

const LAT = "Elevación lateral (mancuerna ligera o cable)";
const TRI_OH = "Extensión tríceps encima cabeza (cuerda en polea)";
const TRI_ONE = "Extensión tríceps una mano (cuerda en polea)";

/** Ejercicio de plantilla: nombre, series, reps min-max, descanso (s), nota. */
function tx(name, plannedSets, repsLow, repsHigh, defaultRestSeconds, note = "") {
  return { name, plannedSets, repsLow, repsHigh, defaultRestSeconds, note };
}

/** Plantilla de un dia del PPL de fabrica, sacada de SEED_EXERCISES. */
function seedDayTemplate(dayId) {
  return SEED_EXERCISES.filter((e) => e.dayId === dayId)
    .sort((a, b) => a.order - b.order)
    .map((e) => tx(e.name, e.plannedSets, e.repsLow, e.repsHigh, e.defaultRestSeconds, e.note || ""));
}

const TRAINING_GOALS = {
  athletic: {
    label: "Atlético",
    emoji: "🏃",
    desc: "Cuerpo equilibrado: músculo en todo el cuerpo y algo de fuerza. Hipertrofia de 6 a 15 reps.",
    templates: {
      push: () => seedDayTemplate("push"),
      pull: () => seedDayTemplate("pull"),
      leg: () => seedDayTemplate("leg"),
      upper: () => [
        tx("Press pecho en máquina", 3, 8, 10, 150),
        tx("Remo pecho apoyado", 3, 8, 10, 120),
        tx("Shoulder press en máquina", 3, 10, 12, 120),
        tx("Jalón triángulo", 3, 10, 12, 90),
        tx(LAT, 3, 12, 15, 90),
        tx("Bíceps con cuerda", 2, 10, 15, 60),
        tx(TRI_OH, 2, 10, 15, 60),
      ],
      lower: () => [
        tx("Sentadilla en la hack", 3, 6, 10, 180),
        tx("Seated leg curl", 3, 10, 15, 120),
        tx("Hip thrust en máquina", 3, 8, 12, 150),
        tx("Extensión de pierna", 3, 10, 15, 90),
        tx("Abductor", 2, 15, 20, 60),
        tx("Gemelos", 3, 10, 15, 90),
      ],
      full_a: () => [
        tx("Sentadilla en la hack", 3, 6, 10, 180),
        tx("Press pecho en máquina", 3, 8, 10, 150),
        tx("Remo pecho apoyado", 3, 8, 10, 120),
        tx("Seated leg curl", 2, 10, 15, 90),
        tx(LAT, 2, 12, 15, 60),
        tx("Bíceps con cuerda", 2, 10, 15, 60),
      ],
      full_b: () => [
        tx("Prensa (leg press)", 3, 8, 12, 150),
        tx("Press inclinado mancuernas", 3, 8, 12, 120),
        tx("Jalón triángulo", 3, 10, 12, 90),
        tx("Hip thrust en máquina", 3, 8, 12, 120),
        tx("Shoulder press en máquina", 2, 10, 12, 90),
        tx(TRI_ONE, 2, 10, 15, 60),
      ],
    },
  },

  glutes: {
    label: "Enfoque glúteo",
    emoji: "🍑",
    desc: "Glúteo y pierna como prioridad (más volumen y frecuencia), manteniendo el tren superior.",
    slotLabels: { leg: "Glúteo y pierna", lower: "Glúteo (Lower)" },
    templates: {
      push: () => [
        tx("Press pecho en máquina", 3, 8, 12, 120),
        tx("Shoulder press en máquina", 3, 10, 12, 90),
        tx(LAT, 3, 12, 15, 60),
        tx(TRI_ONE, 2, 10, 15, 60),
        tx("Patada de glúteo en polea", 3, 12, 15, 60),
      ],
      pull: () => [
        tx("Jalón triángulo", 3, 10, 12, 90),
        tx("Remo sentado triángulo", 3, 10, 12, 90),
        tx("Face pull", 2, 15, 20, 60),
        tx("Bíceps con cuerda", 2, 10, 15, 60),
        tx("Abductor", 3, 15, 20, 60),
      ],
      leg: () => [
        tx("Hip thrust con barra", 4, 8, 12, 150),
        tx("Sentadilla búlgara", 3, 8, 12, 120, "Torso un poco inclinado = más glúteo"),
        tx("Peso muerto rumano", 3, 8, 10, 150),
        tx("Abductor", 3, 15, 20, 60),
        tx("Patada de glúteo en polea", 3, 12, 15, 60),
        tx("Seated leg curl", 2, 10, 15, 90),
      ],
      upper: () => [
        tx("Press pecho en máquina", 3, 8, 12, 120),
        tx("Remo pecho apoyado", 3, 8, 12, 120),
        tx("Jalón triángulo", 3, 10, 12, 90),
        tx("Shoulder press en máquina", 2, 10, 12, 90),
        tx(LAT, 2, 12, 15, 60),
      ],
      lower: () => [
        tx("Hip thrust con barra", 4, 8, 12, 150),
        tx("Sentadilla en la hack", 3, 8, 12, 150),
        tx("Peso muerto rumano", 3, 8, 10, 150),
        tx("Abductor", 3, 15, 20, 60),
        tx("Patada de glúteo en polea", 3, 12, 15, 60),
        tx("Gemelos", 2, 10, 15, 60),
      ],
      full_a: () => [
        tx("Hip thrust con barra", 4, 8, 12, 150),
        tx("Sentadilla en la hack", 3, 8, 12, 150),
        tx("Press pecho en máquina", 3, 8, 12, 120),
        tx("Jalón triángulo", 3, 10, 12, 90),
        tx("Abductor", 3, 15, 20, 60),
      ],
      full_b: () => [
        tx("Peso muerto rumano", 3, 8, 10, 150),
        tx("Sentadilla búlgara", 3, 8, 12, 120),
        tx("Remo pecho apoyado", 3, 8, 12, 120),
        tx("Shoulder press en máquina", 2, 10, 12, 90),
        tx("Patada de glúteo en polea", 3, 12, 15, 60),
      ],
    },
  },

  arms: {
    label: "Enfoque brazos",
    emoji: "💪",
    desc: "Brazos, hombros y pecho como prioridad (más series de bíceps y tríceps), sin abandonar la pierna.",
    templates: {
      push: () => [
        tx("Press pecho en máquina", 3, 8, 10, 150),
        tx("Press inclinado mancuernas", 3, 8, 12, 120),
        tx("Shoulder press en máquina", 3, 10, 12, 120),
        tx(LAT, 3, 12, 15, 60),
        tx(TRI_OH, 3, 10, 12, 60),
        tx(TRI_ONE, 3, 10, 15, 60),
      ],
      pull: () => [
        tx("Jalón triángulo", 3, 10, 12, 90),
        tx("Remo pecho apoyado", 3, 8, 10, 120),
        tx("Face pull", 2, 15, 20, 60),
        tx("Curl con barra Z", 3, 8, 12, 90),
        tx("Curl martillo", 3, 10, 12, 60),
        tx("Bíceps máquina", 2, 12, 15, 60),
      ],
      leg: () => [
        tx("Sentadilla en la hack", 3, 6, 10, 180),
        tx("Seated leg curl", 3, 10, 15, 120),
        tx("Extensión de pierna", 3, 10, 15, 90),
        tx("Hip thrust en máquina", 2, 8, 12, 120),
        tx("Gemelos", 3, 10, 15, 60),
      ],
      upper: () => [
        tx("Press pecho en máquina", 3, 8, 10, 150),
        tx("Remo pecho apoyado", 3, 8, 10, 120),
        tx("Shoulder press en máquina", 2, 10, 12, 90),
        tx("Jalón triángulo", 2, 10, 12, 90),
        tx("Curl con barra Z", 3, 8, 12, 60),
        tx(TRI_OH, 3, 10, 12, 60),
        tx(LAT, 2, 12, 15, 60),
      ],
      lower: () => [
        tx("Sentadilla en la hack", 3, 6, 10, 180),
        tx("Seated leg curl", 3, 10, 15, 120),
        tx("Extensión de pierna", 2, 10, 15, 90),
        tx("Gemelos", 3, 10, 15, 60),
        tx("Curl martillo", 2, 10, 12, 60),
        tx(TRI_ONE, 2, 10, 15, 60),
      ],
      full_a: () => [
        tx("Sentadilla en la hack", 3, 6, 10, 180),
        tx("Press pecho en máquina", 3, 8, 10, 150),
        tx("Remo pecho apoyado", 3, 8, 10, 120),
        tx("Curl con barra Z", 3, 8, 12, 60),
        tx(TRI_OH, 3, 10, 12, 60),
      ],
      full_b: () => [
        tx("Prensa (leg press)", 3, 8, 12, 150),
        tx("Press inclinado mancuernas", 3, 8, 12, 120),
        tx("Jalón triángulo", 3, 10, 12, 90),
        tx("Curl martillo", 3, 10, 12, 60),
        tx(TRI_ONE, 3, 10, 15, 60),
        tx(LAT, 2, 12, 15, 60),
      ],
    },
  },

  powerlifting: {
    label: "Fuerza (powerlifting)",
    emoji: "🏋️",
    desc: "Levantar lo máximo posible en sentadilla, banca y peso muerto: pocas reps (2-5), mucho peso y descansos largos.",
    slotLabels: { push: "Día de banca", pull: "Día de peso muerto", leg: "Día de sentadilla" },
    templates: {
      push: () => [
        tx("Press banca con barra", 5, 3, 5, 240),
        tx("Press banca pausado", 3, 4, 6, 180, "1 s de pausa en el pecho"),
        tx("Press militar con barra", 3, 5, 8, 150),
        tx("Remo con barra", 3, 6, 8, 120),
        tx("Extensión tríceps en polea", 3, 10, 12, 90),
      ],
      pull: () => [
        tx("Peso muerto", 4, 2, 5, 300),
        tx("Peso muerto rumano", 3, 6, 8, 180),
        tx("Dominadas", 3, 5, 8, 150),
        tx("Remo con barra", 3, 6, 8, 120),
        tx("Curl con barra Z", 2, 8, 12, 60),
      ],
      leg: () => [
        tx("Sentadilla con barra", 5, 3, 5, 300),
        tx("Sentadilla pausada", 3, 3, 5, 180, "2 s de pausa abajo"),
        tx("Prensa (leg press)", 3, 8, 10, 150),
        tx("Seated leg curl", 3, 8, 12, 90),
        tx("Rueda abdominal", 3, 8, 12, 60),
      ],
      upper: () => [
        tx("Press banca con barra", 4, 3, 5, 240),
        tx("Remo con barra", 4, 5, 8, 150),
        tx("Press militar con barra", 3, 5, 8, 150),
        tx("Dominadas", 3, 5, 8, 120),
        tx("Extensión tríceps en polea", 2, 10, 12, 60),
      ],
      lower: () => [
        tx("Sentadilla con barra", 4, 3, 5, 300),
        tx("Peso muerto", 3, 2, 4, 300),
        tx("Seated leg curl", 3, 8, 12, 90),
        tx("Rueda abdominal", 3, 8, 12, 60),
      ],
      full_a: () => [
        tx("Sentadilla con barra", 4, 3, 5, 300),
        tx("Press banca con barra", 4, 3, 5, 240),
        tx("Remo con barra", 3, 6, 8, 120),
        tx("Rueda abdominal", 2, 8, 12, 60),
      ],
      full_b: () => [
        tx("Peso muerto", 3, 2, 4, 300),
        tx("Press banca pausado", 3, 4, 6, 180),
        tx("Press militar con barra", 3, 5, 8, 150),
        tx("Dominadas", 3, 5, 8, 120),
      ],
    },
  },

  hiit: {
    label: "Quemar grasa (fuerza + HIIT)",
    emoji: "🔥",
    desc: "Fuerza con descansos cortos y un finisher de HIIT al final de cada día. En los HIIT, apunta las reps (o segundos) con peso 0.",
    templates: {
      push: () => [
        tx("Press pecho en máquina", 3, 10, 12, 75),
        tx("Shoulder press en máquina", 3, 10, 12, 75),
        tx("Fondos en máquina", 3, 10, 15, 60),
        tx(LAT, 2, 12, 15, 45),
        tx("HIIT: burpees", 6, 10, 15, 30, "Rondas de 20 s a tope / 40 s suave"),
      ],
      pull: () => [
        tx("Jalón triángulo", 3, 10, 12, 75),
        tx("Remo sentado triángulo", 3, 10, 12, 75),
        tx("Face pull", 2, 15, 20, 45),
        tx("Bíceps con cuerda", 2, 12, 15, 45),
        tx("HIIT: kettlebell swing", 6, 15, 20, 30),
      ],
      leg: () => [
        tx("Prensa (leg press)", 3, 10, 12, 90),
        tx("Peso muerto rumano", 3, 10, 12, 90),
        tx("Zancadas", 3, 10, 12, 60),
        tx("Gemelos", 2, 12, 15, 45),
        tx("HIIT: bici sprints", 8, 20, 30, 40, "Reps = segundos de sprint"),
      ],
      upper: () => [
        tx("Press pecho en máquina", 3, 10, 12, 75),
        tx("Remo pecho apoyado", 3, 10, 12, 75),
        tx("Shoulder press en máquina", 2, 10, 12, 60),
        tx("Jalón triángulo", 2, 10, 12, 60),
        tx("HIIT: burpees", 6, 10, 15, 30, "Rondas de 20 s a tope / 40 s suave"),
      ],
      lower: () => [
        tx("Sentadilla goblet", 3, 10, 15, 75),
        tx("Peso muerto rumano", 3, 10, 12, 90),
        tx("Zancadas", 3, 10, 12, 60),
        tx("Hip thrust en máquina", 2, 10, 15, 60),
        tx("HIIT: bici sprints", 8, 20, 30, 40, "Reps = segundos de sprint"),
      ],
      full_a: () => [
        tx("Sentadilla goblet", 3, 10, 15, 60),
        tx("Press pecho en máquina", 3, 10, 12, 60),
        tx("Remo sentado triángulo", 3, 10, 12, 60),
        tx("Hip thrust en máquina", 2, 10, 15, 60),
        tx("HIIT: kettlebell swing", 6, 15, 20, 30),
      ],
      full_b: () => [
        tx("Prensa (leg press)", 3, 10, 12, 60),
        tx("Press inclinado mancuernas", 3, 10, 12, 60),
        tx("Jalón triángulo", 3, 10, 12, 60),
        tx("Zancadas", 2, 10, 12, 60),
        tx("HIIT: bici sprints", 8, 20, 30, 40, "Reps = segundos de sprint"),
      ],
    },
  },
};

/** Alternativas por nombre de ejercicio (ademas de las del PPL de fabrica). */
const EXTRA_ALTERNATIVES = {
  "Press inclinado mancuernas": ["Press inclinado en máquina", "Press inclinado con barra"],
  "Prensa (leg press)": ["Sentadilla en la hack", "Sentadilla goblet"],
  "Hip thrust con barra": ["Hip thrust en máquina", "Puente de glúteo con mancuerna"],
  "Sentadilla búlgara": ["Zancadas", "Step-up al cajón"],
  "Peso muerto rumano": ["Peso muerto rumano con mancuernas", "Buenos días"],
  "Patada de glúteo en polea": ["Patada de glúteo en máquina", "Hiperextensión enfocada a glúteo"],
  "Curl con barra Z": ["Curl con mancuernas", "Bíceps máquina"],
  "Curl martillo": ["Curl martillo en polea con cuerda", "Curl cruzado"],
  "Press banca con barra": ["Press banca con mancuernas", "Press pecho en máquina"],
  "Press banca pausado": ["Press banca agarre cerrado", "Press banca con mancuernas"],
  "Press militar con barra": ["Press militar mancuernas", "Shoulder press en máquina"],
  "Remo con barra": ["Remo pecho apoyado", "Remo con mancuerna a una mano"],
  "Peso muerto": ["Peso muerto sumo", "Peso muerto con trap bar"],
  Dominadas: ["Jalón agarre ancho", "Dominadas asistidas"],
  "Sentadilla con barra": ["Sentadilla en la hack", "Sentadilla frontal"],
  "Sentadilla pausada": ["Sentadilla frontal", "Sentadilla en la hack"],
  "Extensión tríceps en polea": ["Press francés", "Fondos en máquina"],
  "Rueda abdominal": ["Plancha", "Crunch en polea"],
  "Fondos en máquina": ["Fondos en paralelas", "Extensión tríceps en polea"],
  Zancadas: ["Sentadilla búlgara", "Step-up al cajón"],
  "Sentadilla goblet": ["Prensa (leg press)", "Sentadilla en la hack"],
  "HIIT: burpees": ["HIIT: comba", "HIIT: mountain climbers"],
  "HIIT: kettlebell swing": ["HIIT: thrusters con mancuernas", "HIIT: burpees"],
  "HIIT: bici sprints": ["HIIT: remo ergómetro sprints", "HIIT: cinta en cuesta sprints"],
};

function alternativesFor(name) {
  const seed = SEED_EXERCISES.find((e) => e.name === name);
  if (seed) return seed.alternatives.map((a) => ({ ...a }));
  return (EXTRA_ALTERNATIVES[name] || []).map((n) => ({ name: n }));
}

function slotLabel(goal, slot) {
  return TRAINING_GOALS[goal]?.slotLabels?.[slot] || DEFAULT_SLOT_LABELS[slot] || slot;
}

/** Crea (una sola vez por objetivo) los dias que le falten a ese objetivo,
 * con sus ejercicios de plantilla. Lo que ya existe no se toca nunca. */
async function ensureProgramDays(goal) {
  const settings = await DB.get("settings", "main");
  const training = settings.training;
  if (training.generated?.[goal]) return;

  const days = await DB.getAll("days");
  const templates = TRAINING_GOALS[goal].templates;
  for (const slot of SLOT_ORDER) {
    if (days.some((d) => d.program === goal && d.slot === slot)) continue;
    const dayId = `${goal}_${slot}`;
    await DB.put("days", { id: dayId, name: slotLabel(goal, slot), order: SLOT_ORDER.indexOf(slot), program: goal, slot });
    const exercises = templates[slot]();
    for (let i = 0; i < exercises.length; i++) {
      await DB.add("exercises", {
        ...exercises[i],
        dayId,
        order: i,
        machineFields: [],
        machineValues: {},
        swapToday: null,
        alternatives: alternativesFor(exercises[i].name),
      });
    }
  }

  training.generated = { ...(training.generated || {}), [goal]: true };
  await DB.put("settings", settings);
}

/** Lunes (fecha ISO) de la semana de una fecha ISO. Mismo formato UTC que
 * usan las series guardadas. */
function weekStartISO(dateISO) {
  const d = new Date(`${dateISO}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

function dayIdForSlot(goal, slot) {
  return getDays().find((d) => d.program === goal && d.slot === slot)?.id || null;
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
  const { goal, daysPerWeek } = settings.training;
  const split = SPLITS[daysPerWeek] || SPLITS[3];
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
  const nextAvailable = (slots) => slots.map((s) => dayIdForSlot(goal, s)).find(Boolean) || null;

  let dayId = null;
  let status;
  if (settings.suggestedDayOverride && getDays().some((d) => d.id === settings.suggestedDayOverride)) {
    dayId = settings.suggestedDayOverride;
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
    goal,
    daysPerWeek,
    split,
    weekStart,
    dayId,
    status,
    trainedToday,
    dayNumber: trainedToday ? doneCount : doneCount + 1,
    nextDayId: nextAvailable(trainedToday || status === "override" ? remaining : remaining.slice(1)),
    weekQuestionPending: settings.training.weekAsked !== weekStart,
  };
}

function splitDescription(goal, n) {
  return (SPLITS[n] || []).map((slot) => slotLabel(goal, slot)).join(" · ");
}

window.TRAINING_GOALS = TRAINING_GOALS;
window.SPLITS = SPLITS;
window.ensureProgramDays = ensureProgramDays;
window.computeTodayPlan = computeTodayPlan;
window.splitDescription = splitDescription;
window.weekStartISO = weekStartISO;
