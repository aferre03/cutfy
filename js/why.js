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

const ROUTINE_FAQ = [
  {
    q: "¿Y si no tengo tiempo para el entreno entero?",
    a: "En Entreno de hoy toca ⏱️ y dile cuánto tiempo tienes. Te propone una versión más corta: primero quita las series extra y los ejercicios de aislamiento, y deja los principales. Lo que no hagas se guarda; el próximo día de esa semana que trabajes esos músculos te pregunta si quieres sumarlo, y si dices que no, no pasa nada.",
  },
  {
    q: "No entreno por semanas (p.ej. 3 días sí y 1 no). ¿Cómo lo hago?",
    a: "En Mi rutina elige \"Ciclo seguido\": la app rota tus días (Push, Pull, Leg…) y sigue por donde lo dejaste, descanses cuando descanses. Unas semanas harás 5 días y otras 6, y no pasa nada.",
  },
  {
    q: "¿Por qué ese orden de ejercicios?",
    a: "Primero van los ejercicios grandes (sentadilla, press, remo, peso muerto), que mueven más peso y necesitan que estés fresco y con buena técnica. Después, los de aislamiento (curl, extensiones, laterales), que cansan solo un músculo y se pueden hacer bien aunque ya estés cansado.",
  },
  {
    q: "¿Por qué hay abductor y no aductor?",
    a: "El aductor (interior del muslo) ya trabaja mucho en sentadillas, prensa y zancadas. El abductor (lateral de la cadera, el glúteo medio) apenas trabaja en esos ejercicios y es importante para estabilizar la rodilla y para la forma del glúteo. Por eso, si hay que elegir, se aísla el abductor. Si quieres hacer también aductor, añádelo en Editar rutina → Ejercicios.",
  },
  {
    q: "¿Qué es eso de \"+1 por tus días\"?",
    a: "Lo recomendable es que cada músculo sume unas 10 series a la semana (6 si empiezas, 12 si eres avanzado, más en la zona de tu enfoque). Según cuántos días entrenes, un músculo se repite más o menos veces. Si se queda corto, la app suma alguna serie a los ejercicios que lo trabajan, con un tope para que las sesiones no se alarguen. Se puede desactivar en Editar rutina.",
  },
  {
    q: "¿Por qué trabajo cada músculo dos veces por semana y no todo un día?",
    a: "Con el mismo número de series, repartirlas en 2 días por semana suele dar mejores resultados que meterlas todas en un día: llegas más fresco a cada serie y el músculo recibe estímulo más a menudo.",
  },
  {
    q: "¿Por qué esas repeticiones?",
    a: "Entre 6 y 15 reps es lo más práctico para ganar músculo; con 3-5 y mucho peso se trabaja más la fuerza máxima, y con 15-20 la resistencia. Lo importante es acabar cada serie cerca del fallo (dejando 1-3 reps en recámara).",
  },
  {
    q: "¿Por qué descanso tanto en algunos ejercicios?",
    a: "En los ejercicios grandes y pesados, descansar 2-3 minutos te deja hacer más repeticiones en la siguiente serie, y eso es lo que hace progresar. En los de aislamiento basta con 1-1,5 minutos.",
  },
  {
    q: "¿Mi peso o mi sexo cambian la rutina?",
    a: "No. Hombres y mujeres responden al entrenamiento prácticamente igual, y el peso corporal no cambia qué ejercicios convienen. Sí influyen en la dieta (Nutrición) y en la Liga (la fuerza se divide entre tu peso).",
  },
  {
    q: "¿Y el cardio y los abdominales?",
    a: "Caminar o hacer cardio suave los días de descanso es bueno para la salud y ayuda a gastar más. Los abdominales ya trabajan en los ejercicios pesados; si quieres más, el objetivo Tonificación los incluye, o puedes añadirlos en Editar rutina.",
  },
];

/** Hoja "¿Por qué este ejercicio?". ctx: { position, total, boost }. */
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
    parts.push(`<p>Este ejercicio no está en el catálogo de Cutfy, así que no tengo su explicación.</p>`);
  }
  if (ctx.boost) {
    parts.push(
      `<h3 class="section-subtitle">Por qué +${ctx.boost} ${ctx.boost === 1 ? "serie" : "series"}</h3><p>Con los días que entrenas esta semana, este músculo se quedaba corto de series a la semana; la app le suma ${
        ctx.boost === 1 ? "una" : ctx.boost
      } para llegar a lo recomendado.</p>`
    );
  }

  const overlay = openSheetOverlay(`
    <div class="sheet">
      <div class="sheet-title">❓ ${escapeHtml(name)}</div>
      <div class="why-body">${parts.join("")}</div>
      <button class="secondary-btn" id="why-faq">Ver dudas frecuentes</button>
      <button class="secondary-btn" id="why-close">Cerrar</button>
    </div>
  `);
  overlay.querySelector("#why-close").addEventListener("click", () => overlay.remove());
  overlay.querySelector("#why-faq").addEventListener("click", () => openRoutineFaqSheet());
}

function routineFaqHtml() {
  return ROUTINE_FAQ.map((f) => `<details class="faq-item"><summary>${f.q}</summary><p>${f.a}</p></details>`).join("");
}

function openRoutineFaqSheet() {
  const overlay = openSheetOverlay(`
    <div class="sheet">
      <div class="sheet-title">❓ Dudas frecuentes sobre la rutina</div>
      ${routineFaqHtml()}
      <button class="secondary-btn" id="faq-close">Cerrar</button>
    </div>
  `);
  overlay.querySelector("#faq-close").addEventListener("click", () => overlay.remove());
}

window.openWhySheet = openWhySheet;
window.openRoutineFaqSheet = openRoutineFaqSheet;
window.routineFaqHtml = routineFaqHtml;
