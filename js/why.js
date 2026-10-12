// "¿Por que?": explica para que esta cada ejercicio en la rutina, por que
// va en ese orden y por que tiene esas series, mas unas dudas frecuentes.
// Pensado para quien no sabe de gimnasio y quiere entender lo que hace.

/** Para que sirve cada tipo de movimiento (grupo del catalogo) en la rutina. */
const GROUP_WHY = {
  chest_press:
    "Es el ejercicio principal de pecho: un movimiento grande que trabaja a la vez pecho, parte delantera del hombro y tríceps. Es el que más peso mueve de la zona, por eso va de los primeros, cuando estás fresco.",
  chest_fly:
    "Aísla el pecho (sin que ayude el tríceps) para sumarle trabajo cuando los press ya lo han cansado.",
  shoulder_press:
    "Empuje hacia arriba: trabaja sobre todo la parte delantera del hombro y el tríceps.",
  lateral_raise:
    "El lateral del hombro casi no trabaja en los press, y es el que da anchura a los hombros. Por eso se trabaja aparte.",
  rear_delt:
    "La parte trasera del hombro se queda corta con tanto press. Equilibra el hombro, ayuda a la postura y protege la articulación.",
  triceps:
    "Remata el tríceps, que ya ha ayudado en los press. Con el brazo por encima de la cabeza se trabaja más la cabeza larga, la más grande del tríceps.",
  biceps:
    "El bíceps ya ayuda en remos y jalones, pero trabajarlo aparte es la forma más directa de que crezca.",
  vertical_pull:
    "Tirón de arriba hacia abajo: el principal para el dorsal, que da anchura a la espalda (la forma de V).",
  horizontal_pull:
    "Remo: da grosor a la espalda (centro y dorsal) y equilibra todo el trabajo de empuje del pecho, que si no tira de los hombros hacia delante.",
  squat:
    "El principal de pierna: cuádriceps y glúteo con mucho peso. Va primero porque es el que más energía y técnica pide.",
  lunge:
    "A una pierna: corrige diferencias entre una pierna y otra y trabaja mucho glúteo y cuádriceps con menos peso.",
  hinge:
    "Bisagra de cadera (echar el culo atrás): trabaja la parte de atrás del muslo y el glúteo, que la sentadilla toca poco.",
  hip_thrust:
    "Es el ejercicio que más carga el glúteo, y justo en su posición más apretada, que es donde la sentadilla menos lo trabaja.",
  glute_iso:
    "Glúteo aislado: suma trabajo de glúteo sin cansar más la espalda ni las piernas.",
  knee_ext:
    "Aísla el cuádriceps (sobre todo la parte de encima de la rodilla). En la sentadilla comparte el trabajo con el glúteo; aquí trabaja él solo.",
  knee_flex:
    "Curl femoral: trabaja la parte de atrás del muslo doblando la rodilla, una función que el peso muerto rumano no cubre. Hacen falta los dos para trabajarla entera.",
  abductor:
    "Trabaja el glúteo medio (el lateral de la cadera): estabiliza cadera y rodilla y da forma al lateral del glúteo. Las sentadillas y el peso muerto apenas lo trabajan, por eso se aísla.",
  adductor:
    "Trabaja el interior del muslo. Ya trabaja bastante en sentadillas, prensa y zancadas, así que aislarlo es un extra opcional.",
  calves:
    "La pantorrilla casi no trabaja en el resto de ejercicios: si quieres que crezca hay que entrenarla aparte.",
  core: "Abdomen y zona media: estabilidad para los ejercicios pesados y, con la dieta adecuada, un abdomen más marcado.",
  hiit: "Intervalos a tope para gastar más energía y ganar resistencia en poco tiempo. Va al final para no restarle fuerza al resto del entreno.",
};

/** Grupos que son ejercicios grandes (multiarticulares). */
const COMPOUND_GROUPS = ["chest_press", "shoulder_press", "vertical_pull", "horizontal_pull", "squat", "lunge", "hinge", "hip_thrust"];


// --- Dudas de cada dia ------------------------------------------------------
// Se generan a partir de los ejercicios que tiene ESE dia (por su tipo en el
// catalogo), asi solo salen las que aplican: en un dia de empuje nunca sale
// la de abductores. Vale para las rutinas predeterminadas y para cualquier
// cambio de ejercicio, porque mira lo que hay de verdad.

/** Tipo de dia (para "¿por que hoy no entreno X?"). */
const SLOT_FOCUS_TEXT = {
  push: "Hoy es día de empuje (pecho, hombro y tríceps): la espalda, el bíceps y la pierna se trabajan en los otros días del reparto, así cada músculo descansa entre sesiones.",
  pull: "Hoy es día de tirón (espalda y bíceps): el pecho, el hombro y la pierna van en otros días del reparto, así cada músculo descansa entre sesiones.",
  leg: "Hoy es día de pierna y glúteo: el tren superior va en otros días del reparto, así cada zona descansa entre sesiones.",
  upper: "Hoy es día de tren superior: la pierna va en el día de tren inferior, así cada zona descansa entre sesiones.",
  lower: "Hoy es día de tren inferior: el tren superior va en otro día, así cada zona descansa entre sesiones.",
  full_a: "Hoy es cuerpo completo: con pocos días a la semana, así cada músculo se trabaja varias veces aunque no vayas todos los días.",
  full_b: "Hoy es cuerpo completo (la segunda versión, con otros ejercicios): así varías el estímulo y repartes el trabajo.",
};

const DAY_FAQ_RULES = [
  {
    when: (c) => c.exercises.length > 1,
    q: "¿Por qué este orden?",
    a: (c) => {
      const first = c.exercises.filter((e) => COMPOUND_GROUPS.includes(e.group)).map((e) => e.name);
      return `Primero van los ejercicios grandes${
        first.length ? ` (${first.slice(0, 3).join(", ")})` : ""
      }, que mueven más peso y necesitan que estés fresco y con buena técnica. Después, los de aislamiento, que cansan un solo músculo y se hacen bien aunque ya estés cansado.`;
    },
  },
  {
    when: (c) => Boolean(SLOT_FOCUS_TEXT[c.slot]),
    q: "¿Por qué hoy no entreno todo?",
    a: (c) => SLOT_FOCUS_TEXT[c.slot],
  },
  {
    when: (c) => c.has("abductor") && !c.has("adductor"),
    q: "¿Por qué abductores y no aductores?",
    a: () =>
      "El aductor (interior del muslo) ya trabaja mucho en sentadillas, prensa y zancadas. El abductor (lateral de la cadera, el glúteo medio) casi no trabaja en esos ejercicios y es clave para estabilizar cadera y rodilla y para la forma del glúteo. Si quieres hacer también aductores, añádelos en Entrenar → Rutina → Editar rutina → Ejercicios.",
  },
  {
    when: (c) => c.has("abductor") && c.has("adductor"),
    q: "¿Por qué abductores y aductores?",
    a: () =>
      "Son músculos opuestos: el abductor (lateral de la cadera) abre la pierna y el aductor (interior del muslo) la cierra. Trabajar los dos equilibra la cadera. El aductor ya trabaja algo en sentadillas, así que de los dos es el más prescindible si vas justo de tiempo.",
  },
  {
    when: (c) => c.has("knee_flex") && c.has("hinge"),
    q: "¿Por qué curl femoral y peso muerto rumano si los dos son de femoral?",
    a: () =>
      "El femoral hace dos cosas: estirar la cadera (peso muerto rumano) y doblar la rodilla (curl femoral). Cada ejercicio trabaja una función, así que con los dos se trabaja entero.",
  },
  {
    when: (c) => c.has("knee_ext") && (c.has("squat") || c.has("lunge")),
    q: "¿Por qué extensión de cuádriceps si ya hago sentadilla?",
    a: () =>
      "En la sentadilla el trabajo se reparte entre cuádriceps y glúteo, y te frena antes la técnica o el cansancio general. La extensión aísla el cuádriceps (sobre todo encima de la rodilla) para que reciba más trabajo.",
  },
  {
    when: (c) => c.has("hip_thrust") && (c.has("squat") || c.has("hinge")),
    q: "¿Por qué hip thrust si ya hago sentadilla o peso muerto?",
    a: () =>
      "La sentadilla y el peso muerto cargan el glúteo sobre todo estirado (abajo). El hip thrust lo carga cuando está más apretado (arriba). Juntos lo trabajan en todo su recorrido.",
  },
  {
    when: (c) => c.has("lunge"),
    q: "¿Para qué un ejercicio a una pierna?",
    a: () =>
      "Trabajando pierna a pierna corriges diferencias entre una y otra, mejoras el equilibrio y cargas mucho glúteo y cuádriceps con menos peso (menos carga para la espalda).",
  },
  {
    when: (c) => c.has("calves"),
    q: "¿Hace falta entrenar el gemelo aparte?",
    a: () =>
      "El gemelo casi no trabaja en el resto de ejercicios de pierna. Si quieres que crezca, hay que entrenarlo directamente; baja del todo y aguanta un segundo arriba.",
  },
  {
    when: (c) => c.has("chest_press") && c.has("chest_fly"),
    q: "¿Por qué aperturas después del press?",
    a: () =>
      "En el press el tríceps se cansa a la vez que el pecho. Las aperturas aíslan el pecho para darle más trabajo cuando el tríceps ya no puede más.",
  },
  {
    when: (c) => c.count("chest_press") >= 2,
    q: "¿Por qué dos press de pecho?",
    a: () =>
      "Con ángulos distintos (plano e inclinado) se reparte el trabajo entre la parte media y la parte alta del pecho, que suele quedarse atrás.",
  },
  {
    when: (c) => c.has("lateral_raise") && (c.has("shoulder_press") || c.has("chest_press")),
    q: "¿Por qué elevaciones laterales si ya hago press?",
    a: () =>
      "Los press trabajan sobre todo la parte delantera del hombro. El lateral, que es el que da anchura, apenas trabaja en ellos; por eso se trabaja aparte.",
  },
  {
    when: (c) => c.has("rear_delt"),
    q: "¿Para qué el hombro posterior?",
    a: () =>
      "Con tanto press, la parte delantera del hombro trabaja mucho más que la trasera. Equilibrarlas mejora la postura (hombros menos hacia delante) y protege la articulación.",
  },
  {
    when: (c) => c.has("vertical_pull") && c.has("horizontal_pull"),
    q: "¿Por qué jalón y remo?",
    a: () =>
      "Son los dos tirones básicos: el jalón (de arriba abajo) da anchura a la espalda y el remo (hacia ti) le da grosor. Con los dos se trabaja la espalda entera.",
  },
  {
    when: (c) => c.count("horizontal_pull") >= 2 || c.count("vertical_pull") >= 2,
    q: "¿Por qué dos ejercicios parecidos de espalda?",
    a: () =>
      "Cambiando el agarre o el ángulo se cargan zonas distintas de la espalda (dorsal, centro, parte alta) y se suma volumen sin repetir exactamente el mismo movimiento.",
  },
  {
    when: (c) => c.count("triceps") >= 2,
    q: "¿Por qué dos ejercicios de tríceps?",
    a: () =>
      "El tríceps tiene tres partes. Con el brazo por encima de la cabeza se trabaja más la cabeza larga (la más grande); con el brazo pegado al cuerpo, las otras dos.",
  },
  {
    when: (c) => c.count("biceps") >= 2,
    q: "¿Por qué dos ejercicios de bíceps?",
    a: () =>
      "Con agarre normal se trabaja más el bíceps; con agarre neutro (martillo, cuerda) más el braquial, que está debajo y da grosor al brazo.",
  },
  {
    when: (c) => (c.has("biceps") || c.has("triceps")) && (c.has("chest_press") || c.has("horizontal_pull") || c.has("vertical_pull")),
    q: "¿Por qué los brazos van al final?",
    a: () =>
      "Los brazos ya ayudan en los press y los tirones. Si los cansaras primero, rendirías menos en los ejercicios grandes, que son los que más músculo trabajan.",
  },
  {
    when: (c) => c.has("core"),
    q: "¿Por qué abdominales al final?",
    a: () =>
      "El abdomen trabaja estabilizando el cuerpo en los ejercicios pesados; si lo cansaras antes, perderías estabilidad (y seguridad) en ellos.",
  },
  {
    when: (c) => c.has("hiit"),
    q: "¿Por qué el HIIT al final?",
    a: () =>
      "Para que el cansancio del HIIT no te quite fuerza en los ejercicios de pesas. Hecho al final suma gasto y resistencia sin estropear el resto del entreno.",
  },
  {
    when: (c) => c.boosted,
    q: "¿Qué es \"+1 por tus días\"?",
    a: () =>
      "Con los días que entrenas, algún músculo se quedaba corto de series a la semana; la app le suma alguna a los ejercicios que lo trabajan (con un tope para que la sesión no se alargue). Se puede desactivar en Editar rutina.",
  },
];

/** Dudas que aplican a un dia: exercises = ejercicios del dia (con nombre),
 * slot = tipo de dia, boosted = si algun ejercicio lleva series extra. */
function dayFaqItems(exercises, slot, boosted) {
  const withInfo = exercises
    .map((ex) => ({ name: ex.name, info: getExerciseInfo(ex.name) }))
    .filter((e) => e.info)
    .map((e) => ({ name: e.name, group: e.info.group }));
  const ctx = {
    slot,
    boosted,
    exercises: withInfo,
    has: (g) => withInfo.some((e) => e.group === g),
    count: (g) => withInfo.filter((e) => e.group === g).length,
  };
  return DAY_FAQ_RULES.filter((r) => r.when(ctx)).map((r) => ({ q: r.q, a: r.a(ctx) }));
}

function faqItemsHtml(items) {
  return items.map((f) => `<details class="faq-item"><summary>${f.q}</summary><p>${f.a}</p></details>`).join("");
}

/** Hoja "¿Por que este ejercicio?". ctx: { position, total, boost, dayExercises, slot }. */
function openWhySheet(name, ctx = {}) {
  const info = getExerciseInfo(name);
  const parts = [];
  if (info) {
    parts.push(`<h3 class="section-subtitle">Para qué está</h3><p>${GROUP_WHY[info.group] || info.desc}</p>`);
    parts.push(`<p class="hint">${info.desc}</p>`);
    if (ctx.position && ctx.total) {
      const compound = COMPOUND_GROUPS.includes(info.group);
      parts.push(
        `<h3 class="section-subtitle">Por qué va el ${ctx.position}º de ${ctx.total}</h3><p>${
          compound
            ? "Es un ejercicio grande (trabaja varios músculos a la vez y mueve mucho peso), así que va al principio del día, cuando estás más fresco."
            : "Es un ejercicio de aislamiento (un solo músculo), así que va después de los grandes: no necesita que estés fresco para hacerlo bien."
        }</p>`
      );
    }
  } else {
    parts.push(
      `<p>Este ejercicio no está en el catálogo de Cutfy. Si en Entrenar → Rutina → Editar rutina → Ejercicios le dices qué tipo de ejercicio es, podré explicarte para qué sirve.</p>`
    );
  }
  if (ctx.boost) {
    parts.push(
      `<h3 class="section-subtitle">Por qué +${ctx.boost} ${ctx.boost === 1 ? "serie" : "series"}</h3><p>Con los días que entrenas esta semana, este músculo se quedaba corto de series a la semana; la app le suma ${
        ctx.boost === 1 ? "una" : ctx.boost
      } para llegar a lo recomendado.</p>`
    );
  }
  const dayItems = ctx.dayExercises ? dayFaqItems(ctx.dayExercises, ctx.slot, false) : [];

  const overlay = openSheetOverlay(`
    <div class="sheet">
      <div class="sheet-title">❓ ${escapeHtml(name)}</div>
      <div class="why-body">${parts.join("")}</div>
      ${dayItems.length ? `<h3 class="section-subtitle">Dudas de este día</h3>${faqItemsHtml(dayItems)}` : ""}
      <button class="secondary-btn" id="why-faq">Más preguntas (Más → Preguntas)</button>
      <button class="secondary-btn" id="why-close">Cerrar</button>
    </div>
  `);
  overlay.querySelector("#why-close").addEventListener("click", () => overlay.remove());
  overlay.querySelector("#why-faq").addEventListener("click", () => {
    overlay.remove();
    switchToView("faq");
  });
}

window.openWhySheet = openWhySheet;
window.dayFaqItems = dayFaqItems;
window.faqItemsHtml = faqItemsHtml;
