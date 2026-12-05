// Progreso de cada ejercicio, mas alla de "has puesto mas peso o no":
//
//  - Comparacion de series por FUERZA ESTIMADA (1RM estimado, formula de
//    Epley: peso x (1 + reps/30)). Asi 10x20 kg (~26,7) cuenta como mas que
//    1x21 kg (~21,7), y subir peso perdiendo muchas reps no sale como mejora.
//    Hay un margen: pequenas diferencias son "mantienes", y en definicion
//    (dieta en deficit) o si el ejercicio se hace mas tarde que la ultima vez
//    el margen para "bajaste" es mas amplio, para no desmotivar por algo que
//    es normal.
//  - Sugerencia para hoy (doble progresion): si la ultima vez llegaste al
//    tope de reps en todas las series, toca subir peso; si no llegaste al
//    minimo, bajar; si llevas 3 sesiones sin mejorar tu mejor marca, aviso de
//    estancamiento (y a las 5, semana de descarga).
//  - Orden: en que posicion hiciste el ejercicio la ultima vez y hoy.
//
// El historial de un ejercicio va por NOMBRE (no por el hueco de la rutina),
// para que la misma maquina comparta progreso entre Leg, Lower, Full Body...
// y un ejercicio sustituido "solo hoy" no se mezcle con el original.

const E1RM_UP = 0.015; // > +1,5% = mejoraste
const E1RM_DOWN = -0.03; // < -3% = algo menos
const E1RM_DOWN_CUT = -0.06; // en definicion se tolera mas
const E1RM_DOWN_LATER = -0.03; // margen extra si hoy va mas tarde en el orden

function normExerciseName(name) {
  return canonicalExerciseName(name).toLowerCase();
}

// Como se mide cada ejercicio: "weight" (peso y reps), "reps" (solo reps, sin
// peso) o "time" (segundos, con cronometro). Se elige en ⚙️ del ejercicio; si
// no, las planchas van por tiempo y el resto con peso.
const MEASURES = [
  ["weight", "🏋️ Peso y reps"],
  ["reps", "🔢 Solo reps"],
  ["time", "⏱️ Tiempo"],
];
const TIMED_BY_DEFAULT = new Set(["plancha", "plancha lateral", "plancha de copenhague"]);

/** Lo que asume la app para un nombre de ejercicio. */
function defaultMeasureFor(name) {
  return TIMED_BY_DEFAULT.has(normExerciseName(name || "")) ? "time" : "weight";
}

/** Como se mide un ejercicio (el cambiado hoy usa lo de su propio nombre). */
function measureOf(exercise) {
  if (!exercise) return "weight";
  if (exercise.measure && !exercise.isSwapped) return exercise.measure;
  return defaultMeasureFor(exercise.name);
}

/** Fuerza estimada de un segmento con el peso TOTAL: lo apuntado (solo
 * discos) + el peso de la barra o maquina (base, ver baseWeightFor). */
function segmentE1rm(seg, base = 0) {
  if (seg.time) return 0; // segundos, no peso
  const total = seg.weight > 0 || base > 0 ? seg.weight + base : 0;
  return total > 0 ? total * (1 + seg.reps / 30) : 0;
}

/** Puntuacion de una serie: fuerza estimada del mejor segmento o, si es
 * sin peso (peso corporal, HIIT), el total de repeticiones. */
function setScore(segments, base = 0) {
  const best = Math.max(0, ...segments.map((seg) => segmentE1rm(seg, base)));
  if (best > 0) return { kind: "load", value: best };
  return { kind: "reps", value: segments.reduce((acc, s) => acc + s.reps, 0) };
}

/** Peso (guardado en kg) en la unidad elegida, sin la unidad. */
function fmtKg(x) {
  return fmtW(x, false);
}

/** Cuanto subir (en kg): saltos tipicos de discos en la unidad elegida. */
function weightIncrement(w) {
  if (wUnit() === "lb") {
    const lb = kgToUnit(w);
    return unitToKg(lb < 20 ? 2.5 : lb < 175 ? 5 : 10);
  }
  if (w < 10) return 1;
  if (w < 80) return 2.5;
  return 5;
}

function isInCut(settings) {
  return settings?.dietPlan?.goal === "cut";
}

/** Historial de un ejercicio por nombre: sesiones anteriores (sin hoy), de
 * la mas reciente a la mas antigua, cada una con sus series y la posicion
 * en la que se hizo ese dia; y la posicion que ocupa hoy. */
async function loadExerciseHistory(name, today) {
  const [sets, exercises] = await Promise.all([DB.getAll("sets"), DB.getAll("exercises")]);
  const nameById = new Map(exercises.map((e) => [e.id, e.name]));
  const setName = (s) => normExerciseName(s.name || nameById.get(s.exerciseId));
  const key = normExerciseName(name);

  const byDate = new Map();
  for (const s of sets) {
    if (!byDate.has(s.date)) byDate.set(s.date, []);
    byDate.get(s.date).push(s);
  }

  /** Orden de los ejercicios de un dia segun la primera serie de cada uno. */
  function orderOfDay(dateSets) {
    const first = new Map();
    for (const s of dateSets) {
      const n = setName(s);
      if (!first.has(n) || s.timestamp < first.get(n)) first.set(n, s.timestamp);
    }
    return [...first.entries()].sort((a, b) => a[1].localeCompare(b[1])).map(([n]) => n);
  }

  const sessions = [...byDate.entries()]
    .filter(([date, dateSets]) => date !== today && dateSets.some((s) => setName(s) === key))
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([date, dateSets]) => ({
      date,
      sets: dateSets
        .filter((s) => setName(s) === key)
        .sort((a, b) => a.setNumber - b.setNumber || a.timestamp.localeCompare(b.timestamp)),
      position: orderOfDay(dateSets).indexOf(key) + 1,
    }));

  const todayOrder = orderOfDay(byDate.get(today) || []);
  const todayIdx = todayOrder.indexOf(key);
  const todayPosition = todayIdx === -1 ? todayOrder.length + 1 : todayIdx + 1;

  return { sessions, todayPosition };
}

/** Compara una serie nueva con la misma serie de la ultima vez.
 * Devuelve { kind: up|equal|down, label, detail } o null si no hay con que
 * comparar. ctx: { inCut, laterBy, repsLow, base } (laterBy = cuantos
 * puestos mas tarde se hace hoy el ejercicio que la ultima vez; repsLow =
 * minimo del rango de reps; base = kg de la barra/maquina que se suman). */
function compareSets(newSegments, prevSegments, ctx = {}) {
  if (!prevSegments || prevSegments.length === 0) return null;
  const prev = setScore(prevSegments, ctx.base);
  const now = setScore(newSegments, ctx.base);
  if (prev.kind !== now.kind || prev.value === 0) return null;

  const diff = (now.value - prev.value) / prev.value;
  let downLimit = ctx.inCut ? E1RM_DOWN_CUT : E1RM_DOWN;
  if (ctx.laterBy >= 2) downLimit += E1RM_DOWN_LATER;

  const timed = ctx.measure === "time" || newSegments.some((s) => s.time);
  const scoreText =
    now.kind === "load"
      ? `Fuerza estimada: ${fmtKg(prev.value)} → ${fmtKg(now.value)} ${wUnit()}`
      : timed
      ? `Tiempo: ${fmtSecs(prev.value)} → ${fmtSecs(now.value)}`
      : `Reps: ${prev.value} → ${now.value}`;

  // Subir de peso sin salirse del rango de reps es progresar (es justo lo
  // que se sugiere al llegar al tope de reps), aunque la fuerza estimada
  // baje un poco por hacer menos reps.
  const prevTop = prevSegments[0];
  const newTop = newSegments[0];
  if (now.kind === "load" && newTop.weight > prevTop.weight && ctx.repsLow && newTop.reps >= ctx.repsLow) {
    return {
      kind: "up",
      label: "⬆️ Subiste peso",
      detail: `+${fmtKg(newTop.weight - prevTop.weight)} ${wUnit()} y dentro de tu rango (${newTop.reps} reps)`,
    };
  }

  if (diff > E1RM_UP) {
    return { kind: "up", label: "⬆️ Mejoraste", detail: scoreText };
  }
  if (diff >= downLimit) {
    let extra = "";
    if (ctx.inCut) extra = " · En déficit, mantener ya es ganar 💪";
    else if (ctx.laterBy >= 2) extra = " · Y eso que hoy iba más tarde 💪";
    return { kind: "equal", label: "➡️ Mantienes", detail: scoreText + extra };
  }
  let why = "Un mal día lo tiene cualquiera: descansa bien y a por la siguiente.";
  if (ctx.inCut) why = "Normal en déficit: tienes menos energía. Lo importante es no bajar mucho.";
  else if (ctx.laterBy >= 2) why = "Hoy iba más tarde en el orden, llegas más cansado: es normal.";
  return { kind: "down", label: "⬇️ Algo menos", detail: `${scoreText} · ${why}` };
}

/** Consejo para hoy segun las ultimas sesiones. Devuelve
 * { kind: first|up|keep|down|plateau, text, suggestedWeight? }. */
function suggestForToday(exercise, history, ctx = {}) {
  const { repsLow: lo, repsHigh: hi, plannedSets } = exercise;
  const last = history.sessions[0];
  if (ctx.measure === "time") return suggestTimed(exercise, last);
  if (!last) {
    return {
      kind: "first",
      text: `Primera vez: elige un peso con el que llegues a ${lo}-${hi} reps dejando 1-2 en recámara.`,
    };
  }

  const tops = last.sets.map((s) => s.segments[0]);
  const topW = Math.max(...tops.map((s) => s.weight));
  const atTop = tops.filter((s) => s.weight === topW);
  const repsList = tops.map((s) => s.reps).join(", ");
  const inc = weightIncrement(topW);

  const allAtTop = last.sets.length >= plannedSets && atTop.length >= plannedSets && atTop.every((s) => s.reps >= hi);
  if (allAtTop) {
    if (topW === 0) {
      return { kind: "up", text: `Ya haces todas las series a ${hi}+ reps: añade peso/lastre o pasa a una variante más difícil.` };
    }
    return {
      kind: "up",
      text: `La última vez hiciste todas las series a ${hi}+ reps con ${fmtKg(topW)} ${wUnit()}. ¡Toca subir! Prueba con ${fmtKg(
        topW + inc
      )} ${wUnit()} y vuelve a buscar ${lo} reps.`,
      suggestedWeight: topW + inc,
    };
  }

  if (topW > 0 && atTop[0] && atTop[0].reps < lo) {
    return {
      kind: "down",
      text: `La última vez la primera serie con ${fmtKg(topW)} ${wUnit()} se quedó en ${atTop[0].reps} reps (mínimo ${lo}). Si hoy tampoco llegas, baja a ${fmtKg(
        Math.max(0, topW - inc)
      )} ${wUnit()}.`,
    };
  }

  // Estancamiento: cuantas sesiones seguidas llevas sin superar tu mejor
  // marca (1RM estimado), aunque hayas cambiado el peso.
  if (topW > 0) {
    const bests = history.sessions.map((sess) => Math.max(...sess.sets.map((s) => setScore(s.segments, ctx.base).value)));
    // Sesiones al mismo nivel: desde la ultima que de verdad mejoro (>1 %) a
    // todas las anteriores, incluida esa.
    let stuck = bests.length;
    for (let i = 0; i < bests.length - 1; i++) {
      if (bests[i] > Math.max(...bests.slice(i + 1)) * 1.01) {
        stuck = i + 1;
        break;
      }
    }
    if (stuck >= 5 && !ctx.inCut) {
      const deload = Math.max(0, Math.round((topW * 0.9) / inc) * inc);
      return {
        kind: "plateau",
        text: `⚠️ Llevas ${stuck} sesiones sin mejorar. Haz una semana de descarga: baja a ${fmtKg(deload)} ${wUnit()} (−10 %) y vuelve a subir poco a poco. Si después sigue igual, cámbialo por una variante (🔄 Cambiar ejercicio).`,
        suggestedWeight: deload,
      };
    }
    if (stuck >= 3) {
      return ctx.inCut
        ? {
            kind: "plateau",
            text: `Llevas ${stuck} sesiones sin mejorar. En déficit, mantener ya es buena señal; si hoy te ves fuerte, intenta 1 rep más.`,
          }
        : {
            kind: "plateau",
            text: `⚠️ Estancado: llevas ${stuck} sesiones sin mejorar. Intenta 1 rep más por serie, o sube a ${fmtKg(topW + inc)} ${wUnit()} aunque salgan menos reps. Revisa también que duermas y comas suficiente.`,
            suggestedWeight: topW + inc,
          };
    }
  }

  return {
    kind: "keep",
    text: `Objetivo: ${topW > 0 ? `${fmtKg(topW)} ${wUnit()}` : "mismo ejercicio"} y 1 rep más que la última vez (${repsList}).`,
  };
}

/** Consejo de un ejercicio por tiempo (plancha...): aguantar algo mas. */
function suggestTimed({ repsLow: lo, repsHigh: hi, plannedSets }, last) {
  const range = lo === hi ? `${lo} s` : `${lo}-${hi} s`;
  if (!last) {
    return { kind: "first", text: `Primera vez: aguanta ${range} con buena postura. Pulsa ▶️ y para cuando se te rompa la postura.` };
  }
  const secs = last.sets.map((s) => s.segments[0].reps);
  if (last.sets.length >= plannedSets && secs.every((x) => x >= hi)) {
    return { kind: "up", text: `Ya aguantas ${hi} s o más en todas las series: sube el objetivo (Objetivo ✏️) o pasa a una variante más difícil.` };
  }
  return { kind: "keep", text: `Objetivo: aguantar un poco más que la última vez (${secs.map(fmtSecs).join(", ")}).` };
}

/** Nota sobre el orden: si hoy el ejercicio va bastante antes o despues
 * que la ultima vez. */
function positionNote(history) {
  const last = history.sessions[0];
  if (!last || !last.position) return null;
  const diff = history.todayPosition - last.position;
  if (diff >= 2) {
    return `📍 Hoy lo haces el ${history.todayPosition}º (la última vez el ${last.position}º): llegarás más cansado, mantener el peso ya está bien.`;
  }
  if (diff <= -2) {
    return `📍 Hoy lo haces el ${history.todayPosition}º (la última vez el ${last.position}º): llegas más fresco, buen día para apretar.`;
  }
  return null;
}

window.loadExerciseHistory = loadExerciseHistory;
window.compareSets = compareSets;
window.suggestForToday = suggestForToday;
window.positionNote = positionNote;
window.isInCut = isInCut;
window.normExerciseName = normExerciseName;
