// Pantalla de nutricion: plan de dieta segun objetivo (definicion,
// mantenimiento o volumen). No cuenta calorias por alimento; calcula los
// macros diarios a partir del gasto estimado (Mifflin-St Jeor x nivel de
// actividad) y del ritmo semanal elegido, y se recalcula solo con cada peso
// nuevo que se registre en la pestana Peso.
//
// Todo lo que tiene limites razonables (ritmo semanal, peso objetivo,
// calorias minimas...) avisa si te sales del rango recomendado: se permite,
// pero hay que marcar que se hace bajo tu responsabilidad. Lo que es
// directamente irreal o peligroso (p.ej. mas de 2 kg/semana) no se deja.

const KCAL_PER_KG = 7700; // energia aprox. de 1 kg de tejido corporal

const DIET_GOALS = {
  cut: {
    label: "Definición",
    emoji: "🔥",
    desc: "Bajar grasa conservando el músculo: comes por debajo de lo que gastas.",
  },
  maintain: {
    label: "Mantenimiento",
    emoji: "⚖️",
    desc: "Ni subir ni bajar: comes lo que gastas. Ideal como pausa de la dieta.",
  },
  bulk: {
    label: "Volumen",
    emoji: "💪",
    desc: "Ganar músculo: comes un poco por encima de lo que gastas.",
  },
};

const ACTIVITY_LEVELS = [
  { value: 1.2, label: "Sedentario", hint: "Trabajo sentado, poco o nada de ejercicio" },
  { value: 1.375, label: "Ligero", hint: "Ejercicio 1-3 días por semana" },
  { value: 1.55, label: "Moderado", hint: "Ejercicio 3-5 días por semana" },
  { value: 1.725, label: "Activo", hint: "Ejercicio 6-7 días por semana" },
  { value: 1.9, label: "Muy activo", hint: "Entreno diario intenso o trabajo físico" },
];

const PROTEIN_OPTIONS = [1.6, 1.8, 2.0, 2.2, 2.4];
const PROTEIN_RECOMMENDED = { cut: [2.0, 2.4], maintain: [1.6, 2.0], bulk: [1.6, 2.2] };
const PROTEIN_DEFAULT = { cut: 2.2, maintain: 1.8, bulk: 2.0 };
const FAT_OPTIONS = [0.8, 1.0, 1.2];
const FAT_DEFAULT = { cut: 0.8, maintain: 1.0, bulk: 1.0 };

// Ritmo semanal en % del peso actual: recomendado (min-max), a partir de
// strongMax se avisa en rojo, y por encima de MAX_RATE_KG no se deja.
const RATE_RANGES = {
  cut: { min: 0.5, max: 1.0, strongMax: 1.5, suggested: 0.75 },
  bulk: { min: 0.25, max: 0.5, strongMax: 1.0, suggested: 0.35 },
};
const MAX_RATE_KG = 2;

const DIET_TIPS = {
  cut: [
    "Proteína en cada comida: sacia y ayuda a no perder músculo.",
    "Mucha verdura y fibra: llenan con muy pocas calorías.",
    "Sigue entrenando fuerza pesado: es lo que le dice al cuerpo que conserve el músculo.",
    "Duerme 7-9 horas: dormir poco dispara el hambre.",
    "Si llevas muchas semanas, una o dos en Mantenimiento (pausa de dieta) ayudan a seguir.",
  ],
  maintain: [
    "Buen momento para descansar de la dieta, física y mentalmente.",
    "Pésate varias veces por semana y fíjate en la media: si se mueve más de ~0,5 kg, ajusta.",
    "Mantén la proteína alta y el entreno de fuerza igual que siempre.",
  ],
  bulk: [
    "Superávit pequeño: subir rápido es sobre todo grasa.",
    "Prioriza comida real y densa: arroz, avena, pasta, patata, legumbres, frutos secos, aceite de oliva, huevos y lácteos.",
    "Evita el \"volumen sucio\" (bollería, ultraprocesados): sube el peso, pero no lo que quieres.",
    "Reparte la proteína en 3-5 comidas.",
    "Si en 2-3 semanas no subes nada, añade 100-200 kcal al día.",
  ],
};

const DIET_DISCLAIMER =
  "Cálculos orientativos con fórmulas generales (Mifflin-St Jeor). No sustituyen a un nutricionista o médico, sobre todo si tienes alguna condición de salud, estás embarazada o eres menor de edad.";

const ETA_FORMATTER = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long" });

function toNum(v) {
  return Number(String(v ?? "").replace(",", "."));
}

/** Peso guardado (kg) -> valor del formulario en la unidad elegida. */
function toFormW(kg) {
  return typeof kg === "number" ? displayW(kg) : kg ?? "";
}

function fmtNum(x, maxDecimals = 1) {
  return x.toLocaleString("es-ES", { maximumFractionDigits: maxDecimals });
}

function fmtFactor(x) {
  return x.toLocaleString("es-ES", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

function calcBmr({ sex, age, heightCm }, weightKg) {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
  return Math.round(sex === "female" ? base - 161 : base + 5);
}

function calcPlan(p, currentW) {
  const bmr = calcBmr(p, currentW);
  const tdee = Math.round(bmr * p.activity);
  const dailyDelta = p.goal === "maintain" ? 0 : Math.round((p.weeklyRateKg * KCAL_PER_KG) / 7);
  const kcal = p.goal === "cut" ? tdee - dailyDelta : p.goal === "bulk" ? tdee + dailyDelta : tdee;
  const proteinG = Math.round(p.startWeightKg * p.proteinFactor);
  const fatG = Math.round(currentW * p.fatFactor);
  const carbsG = Math.max(0, Math.round((kcal - proteinG * 4 - fatG * 9) / 4));

  let weeksLeft = null;
  if (p.goal !== "maintain" && p.weeklyRateKg > 0) {
    const remaining = p.goal === "cut" ? currentW - p.targetWeightKg : p.targetWeightKg - currentW;
    weeksLeft = Math.max(0, Math.ceil(remaining / p.weeklyRateKg));
  }
  return { bmr, tdee, dailyDelta, kcal, proteinG, fatG, carbsG, weeksLeft };
}

/** Errores que impiden guardar (datos que faltan o que no tienen sentido). */
function validatePlan(p, currentW) {
  const errs = [];
  if (!(p.age >= 14 && p.age <= 100)) errs.push("Pon tu edad (entre 14 y 100).");
  if (!(p.heightCm >= 120 && p.heightCm <= 230)) errs.push("Pon tu altura en cm (entre 120 y 230).");
  if (!(p.startWeightKg >= 30 && p.startWeightKg <= 300)) errs.push(`Pon tu peso de inicio (entre ${fmtW(30)} y ${fmtW(300)}).`);
  if (p.goal !== "maintain") {
    if (!(p.targetWeightKg >= 30 && p.targetWeightKg <= 300)) {
      errs.push("Pon el peso al que quieres llegar.");
    } else if (!(currentW > 0)) {
      // sin peso actual todavia no se puede comparar; ya avisa el error de arriba
    } else if (p.goal === "cut" && p.targetWeightKg >= currentW) {
      errs.push(`Para definir, el objetivo tiene que ser menor que tu peso actual (${fmtW(currentW)}).`);
    } else if (p.goal === "bulk" && p.targetWeightKg <= currentW) {
      errs.push(`Para volumen, el objetivo tiene que ser mayor que tu peso actual (${fmtW(currentW)}).`);
    }
    if (!(p.weeklyRateKg > 0)) {
      errs.push(`Pon cuánto (${wUnit()}) por semana.`);
    } else if (p.weeklyRateKg > MAX_RATE_KG) {
      errs.push(`Más de ${fmtW(MAX_RATE_KG)} por semana no es un ritmo realista ni seguro. Pon un valor menor.`);
    }
  }
  return errs;
}

/** Avisos: info (solo informa), warn y danger (piden aceptar responsabilidad). */
function planWarnings(p, currentW, r) {
  const out = [];
  if (p.goal !== "maintain") {
    const range = RATE_RANGES[p.goal];
    const pct = (p.weeklyRateKg / currentW) * 100;
    if (pct > range.strongMax) {
      out.push({
        level: "danger",
        text: `${fmtW(p.weeklyRateKg)}/semana es un ${fmtNum(pct)}% de tu peso. ${
          p.goal === "cut"
            ? "A ese ritmo se pierde bastante músculo, cuesta mucho aguantarlo y hay más riesgo de efecto rebote."
            : "A ese ritmo casi todo lo que subes es grasa."
        } Lo recomendado es ${fmtNum(range.min, 2)}-${fmtNum(range.max, 2)}% por semana.`,
      });
    } else if (pct > range.max) {
      out.push({
        level: "warn",
        text: `Ritmo por encima de lo recomendado (${fmtNum(pct)}% de tu peso por semana; máximo recomendado ${fmtNum(
          range.max,
          2
        )}%). ${p.goal === "cut" ? "Más riesgo de perder músculo y de pasar hambre." : "Subirás más grasa de la necesaria."}`,
      });
    } else if (pct < range.min) {
      out.push({ level: "info", text: `Ritmo suave (${fmtNum(pct, 2)}% por semana): es sano, solo que tardarás más.` });
    }

    if (r.weeksLeft > 52) {
      out.push({
        level: "info",
        text: `A este ritmo tardarías más de un año (${r.weeksLeft} semanas). Puede valer la pena ir por etapas.`,
      });
    }

    const targetBmi = p.targetWeightKg / (p.heightCm / 100) ** 2;
    if (p.goal === "cut" && targetBmi < 18.5) {
      out.push({
        level: "danger",
        text: `Tu peso objetivo da un IMC de ${fmtNum(targetBmi)}, por debajo del rango saludable (18,5). El IMC no es perfecto, pero esto conviene hablarlo con un profesional.`,
      });
    }
    if (p.goal === "bulk" && targetBmi >= 30) {
      out.push({
        level: "warn",
        text: `Tu peso objetivo da un IMC de ${fmtNum(targetBmi)}. Si no es casi todo músculo, es un rango con más riesgos para la salud.`,
      });
    }
  }

  if (r.kcal < r.bmr) {
    out.push({
      level: "warn",
      text: `${r.kcal} kcal está por debajo de tu metabolismo basal estimado (${r.bmr} kcal), lo que gasta tu cuerpo solo en reposo. Mejor bajar el ritmo semanal.`,
    });
  }
  const floor = p.sex === "female" ? 1200 : 1500;
  if (r.kcal < floor) {
    out.push({ level: "danger", text: `Menos de ${floor} kcal al día no se recomienda sin supervisión de un profesional.` });
  }
  if (r.carbsG < 50) {
    out.push({
      level: "warn",
      text: `Te quedan solo ${r.carbsG} g de carbohidratos: rendirás peor entrenando. Prueba bajando las grasas o el ritmo semanal.`,
    });
  }
  if (p.age < 18) {
    out.push({ level: "warn", text: "Si eres menor de 18 años, cualquier dieta mejor con supervisión de un profesional." });
  }
  const [pMin, pMax] = PROTEIN_RECOMMENDED[p.goal];
  if (p.proteinFactor < pMin || p.proteinFactor > pMax) {
    out.push({
      level: "info",
      text: `Para ${DIET_GOALS[p.goal].label.toLowerCase()} se recomienda entre ${fmtFactor(pMin)} y ${fmtFactor(
        pMax
      )} g de proteína por kg.`,
    });
  }
  return out;
}

const WARN_ICONS = { info: "ℹ️", warn: "⚠️", danger: "🛑", error: "✋" };

function warnItemHtml(level, text) {
  return `<div class="warn-item ${level}">${WARN_ICONS[level]} ${text}</div>`;
}

function macroGridHtml(r) {
  return `
    <div class="macro-grid">
      <div class="macro-card"><div class="macro-value">${r.kcal}</div><div class="macro-label">kcal al día</div></div>
      <div class="macro-card"><div class="macro-value">${r.proteinG} g</div><div class="macro-label">Proteína (fija)</div></div>
      <div class="macro-card"><div class="macro-value">${r.fatG} g</div><div class="macro-label">Grasas</div></div>
      <div class="macro-card"><div class="macro-value">${r.carbsG} g</div><div class="macro-label">Carbohidratos</div></div>
    </div>
  `;
}

function energyText(p, r) {
  const delta =
    p.goal === "cut"
      ? `déficit de ${r.dailyDelta} kcal al día`
      : p.goal === "bulk"
      ? `superávit de ${r.dailyDelta} kcal al día`
      : "sin déficit ni superávit";
  return `Gasto estimado (mantenimiento): ${r.tdee} kcal · ${delta}.`;
}

function etaText(p, r) {
  if (p.goal === "maintain" || r.weeksLeft === null) return "";
  if (r.weeksLeft === 0) return "¡Ya estás en tu objetivo!";
  const eta = new Date(Date.now() + r.weeksLeft * 7 * 86400000);
  return `Unas ${r.weeksLeft} semanas a ${fmtW(p.weeklyRateKg)}/semana (hacia el ${ETA_FORMATTER.format(eta)}).`;
}

async function renderNutritionView(container) {
  const [settings, weights] = await Promise.all([DB.get("settings", "main"), DB.getAll("bodyWeights")]);
  const latest = weights.slice().sort((a, b) => b.date.localeCompare(a.date))[0];
  const latestWeight = latest ? latest.weightKg : null;
  const plan = settings.dietPlan;

  if (!plan) {
    renderPlanForm(container, settings, latestWeight, null);
    return;
  }

  const curW = latestWeight ?? plan.startWeightKg;
  const r = calcPlan(plan, curW);
  const warnings = planWarnings(plan, curW, r).filter((w) => w.level !== "info");
  const goal = DIET_GOALS[plan.goal];

  let progressHtml = "";
  let reached = false;
  if (plan.goal !== "maintain") {
    const total = Math.abs(plan.startWeightKg - plan.targetWeightKg);
    const done = plan.goal === "cut" ? plan.startWeightKg - curW : curW - plan.startWeightKg;
    const pct = total > 0 ? Math.min(100, Math.max(0, (done / total) * 100)) : 100;
    reached = plan.goal === "cut" ? curW <= plan.targetWeightKg : curW >= plan.targetWeightKg;
    progressHtml = `
      <div class="plan-progress">
        <div class="plan-progress-labels">
          <span>${fmtW(plan.startWeightKg)}</span>
          <span>${Math.round(pct)}%</span>
          <span>${fmtW(plan.targetWeightKg)}</span>
        </div>
        <div class="progress-bar"><div class="progress-fill" style="width:${pct}%"></div></div>
        ${reached ? "" : `<p class="hint">${etaText(plan, r)}</p>`}
      </div>
    `;
  }

  container.innerHTML = `
    <div class="nutrition-view">
      <h2 class="section-title">Nutrición</h2>

      <div class="weight-card">
        <div>
          <div class="weight-current">${goal.emoji} ${goal.label}</div>
          <div class="weight-date">desde ${formatDateLabel(plan.startDate).toLowerCase()}</div>
        </div>
        <div class="bmi-box">
          <div class="bmi-value">${fmtW(curW)}</div>
          <div class="bmi-label">peso actual</div>
        </div>
      </div>

      ${progressHtml}

      ${
        reached
          ? `
        <div class="complete-banner">🎉 ¡Objetivo alcanzado!</div>
        <button class="primary-btn" id="plan-to-maintain">Pasar a Mantenimiento</button>
      `
          : ""
      }

      ${macroGridHtml(r)}
      <p class="hint">${energyText(plan, r)} Se recalcula solo con cada peso nuevo que registres en Peso.</p>

      ${warnings.length ? `<div class="warn-list">${warnings.map((w) => warnItemHtml(w.level, w.text)).join("")}</div>` : ""}

      <details class="fold"><summary>💡 Consejos</summary>
        <ul class="tips-list">${DIET_TIPS[plan.goal].map((t) => `<li>${t}</li>`).join("")}</ul>
      </details>

      <button class="secondary-btn" id="plan-edit">⚙️ Cambiar plan</button>
      <details class="fold-mini"><summary>🩺 Aviso de salud</summary><p class="hint">${DIET_DISCLAIMER}</p></details>
    </div>
  `;

  document.getElementById("plan-edit").addEventListener("click", () => {
    renderPlanForm(container, settings, latestWeight, plan);
  });

  const toMaintainBtn = document.getElementById("plan-to-maintain");
  if (toMaintainBtn) {
    toMaintainBtn.addEventListener("click", async () => {
      settings.dietPlan = {
        ...plan,
        goal: "maintain",
        targetWeightKg: null,
        weeklyRateKg: null,
        startWeightKg: curW,
        startDate: todayISO(),
      };
      await DB.put("settings", settings);
      renderNutritionView(container);
    });
  }
}

/** Ajusta proteina, grasa y ritmo sugerido al cambiar de objetivo. */
function applyGoalDefaults(state, currentW) {
  state.proteinFactor = PROTEIN_DEFAULT[state.goal];
  state.fatFactor = FAT_DEFAULT[state.goal];
  state.targetWeightKg = "";
  state.weeklyRateKg = "";
  const range = RATE_RANGES[state.goal];
  if (range && currentW) {
    state.weeklyRateKg = displayW(Math.round(((currentW * range.suggested) / 100) * 20) / 20);
  }
}

function renderPlanForm(container, settings, latestWeight, existingPlan) {
  const base = existingPlan || {};
  const state = {
    goal: base.goal || "cut",
    sex: base.sex || settings.sex || "male",
    age: base.age ?? settings.age ?? "",
    heightCm: base.heightCm ?? settings.heightCm ?? "",
    // Los pesos del formulario van en la unidad elegida (kg o lb); se guardan en kg.
    startWeightKg: toFormW(base.startWeightKg ?? latestWeight ?? settings.dietStartWeightKg),
    activity: base.activity || 1.55,
    targetWeightKg: toFormW(base.targetWeightKg),
    weeklyRateKg: toFormW(base.weeklyRateKg),
    proteinFactor: base.proteinFactor || PROTEIN_DEFAULT.cut,
    fatFactor: base.fatFactor || FAT_DEFAULT.cut,
    ack: false,
  };

  function currentWeight() {
    return latestWeight ?? storeW(toNum(state.startWeightKg));
  }

  if (!existingPlan) applyGoalDefaults(state, currentWeight());

  function planFromState() {
    const maintain = state.goal === "maintain";
    return {
      goal: state.goal,
      sex: state.sex,
      age: toNum(state.age),
      heightCm: toNum(state.heightCm),
      startWeightKg: storeW(toNum(state.startWeightKg)),
      activity: state.activity,
      targetWeightKg: maintain ? null : storeW(toNum(state.targetWeightKg)),
      weeklyRateKg: maintain ? null : storeW(toNum(state.weeklyRateKg)),
      proteinFactor: state.proteinFactor,
      fatFactor: state.fatFactor,
    };
  }

  function chip(field, value, label, extraClass = "") {
    const active = state[field] === value ? "active" : "";
    return `<button class="choice-chip ${active} ${extraClass}" data-choice="${field}" data-value="${value}">${label}</button>`;
  }

  function paint() {
    const advancedOpen = Boolean(container.querySelector("#pf-advanced")?.open);
    const [pMin, pMax] = PROTEIN_RECOMMENDED[state.goal];
    container.innerHTML = `
      <div class="nutrition-view">
        <h2 class="section-title">Plan de dieta</h2>
        <details class="fold-mini health-note"><summary>🩺 Orientación general, no consejo médico</summary><p class="hint">Si tienes alguna enfermedad, estás embarazada o has tenido problemas con la comida, consulta antes con un profesional.</p></details>

        <label class="field-label">¿Qué quieres hacer?</label>
        <div class="choice-row">
          ${Object.entries(DIET_GOALS)
            .map(([id, g]) => chip("goal", id, `${g.emoji} ${g.label}`))
            .join("")}
        </div>
        <p class="hint">${DIET_GOALS[state.goal].desc}</p>

        <label class="field-label">Sexo (la fórmula del gasto es distinta)</label>
        <div class="choice-row">
          ${chip("sex", "male", "Hombre")}
          ${chip("sex", "female", "Mujer")}
        </div>

        <div class="form-row-2">
          <div>
            <label class="field-label" for="pf-age">Edad</label>
            <input type="number" inputmode="numeric" pattern="[0-9]*" id="pf-age" class="note-input" data-field="age" value="${state.age}" />
          </div>
          <div>
            <label class="field-label" for="pf-height">Altura (cm)</label>
            <input type="number" inputmode="numeric" pattern="[0-9]*" id="pf-height" class="note-input" data-field="heightCm" value="${state.heightCm}" />
          </div>
        </div>

        <label class="field-label" for="pf-start">Peso con el que empiezas (${wUnit()})</label>
        <input type="text" inputmode="decimal" id="pf-start" class="note-input" data-field="startWeightKg" value="${state.startWeightKg}" />
        ${
          latestWeight
            ? `<p class="hint">Tu último peso registrado en Peso: ${fmtW(latestWeight)}.</p>`
            : `<p class="hint">Luego ve registrando tu peso en la pestaña Peso y el plan se recalcula solo.</p>`
        }

        <label class="field-label">Nivel de actividad</label>
        <div class="choice-row wrap">
          ${ACTIVITY_LEVELS.map((a) => chip("activity", a.value, a.label)).join("")}
        </div>
        <p class="hint">${ACTIVITY_LEVELS.find((a) => a.value === state.activity)?.hint || ""}</p>

        ${
          state.goal === "maintain"
            ? ""
            : `
          <div class="form-row-2">
            <div>
              <label class="field-label" for="pf-target">¿A cuánto quieres llegar? (${wUnit()})</label>
              <input type="text" inputmode="decimal" id="pf-target" class="note-input" data-field="targetWeightKg" value="${state.targetWeightKg}" />
            </div>
            <div>
              <label class="field-label" for="pf-rate">¿Cuánto por semana? (${wUnit()})</label>
              <input type="text" inputmode="decimal" id="pf-rate" class="note-input" data-field="weeklyRateKg" value="${state.weeklyRateKg}" />
            </div>
          </div>
          <p class="hint" id="pf-rate-hint"></p>
        `
        }

        <details class="fold" id="pf-advanced" ${advancedOpen ? "open" : ""}>
        <summary>⚙️ Proteína y grasa <span class="hint">${fmtFactor(state.proteinFactor)} · ${fmtFactor(state.fatFactor)} g/kg</span></summary>
        <label class="field-label">Proteína (g por kg de peso)</label>
        <div class="choice-row">
          ${PROTEIN_OPTIONS.map((v) =>
            chip("proteinFactor", v, fmtFactor(v), v >= pMin && v <= pMax ? "recommended" : "")
          ).join("")}
        </div>
        <p class="hint">★ = recomendado para ${DIET_GOALS[state.goal].label.toLowerCase()}. Se calcula con tu peso de inicio y se queda fija aunque cambie tu peso.</p>

        <label class="field-label">Grasas (g por kg de peso)</label>
        <div class="choice-row">
          ${FAT_OPTIONS.map((v) => chip("fatFactor", v, fmtFactor(v))).join("")}
        </div>
        <p class="hint">0,8 es el mínimo saludable. Más grasa = menos carbohidratos.</p>
        </details>

        <h3 class="section-subtitle">Tu plan</h3>
        <div id="pf-preview"></div>
        <div id="pf-warnings" class="warn-list"></div>

        <label class="ack-row" id="pf-ack-row" hidden>
          <input type="checkbox" id="pf-ack" ${state.ack ? "checked" : ""} />
          <span>Entiendo las advertencias y sigo adelante bajo mi responsabilidad.</span>
        </label>

        <button class="primary-btn" id="pf-save">Guardar plan</button>
        ${existingPlan ? `<button class="secondary-btn" id="pf-cancel">Cancelar</button>` : ""}
        <p class="hint">${DIET_DISCLAIMER}</p>
      </div>
    `;

    container.querySelectorAll("[data-choice]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const field = btn.dataset.choice;
        const raw = btn.dataset.value;
        const value = field === "goal" || field === "sex" ? raw : Number(raw);
        if (field === "goal" && value !== state.goal) {
          state.goal = value;
          applyGoalDefaults(state, currentWeight());
        } else {
          state[field] = value;
        }
        paint();
      });
    });

    container.querySelectorAll("[data-field]").forEach((input) => {
      input.addEventListener("input", () => {
        state[input.dataset.field] = input.value;
        updatePreview();
      });
    });

    document.getElementById("pf-ack").addEventListener("change", (e) => {
      state.ack = e.target.checked;
      updatePreview();
    });

    document.getElementById("pf-save").addEventListener("click", async () => {
      const plan = planFromState();
      if (validatePlan(plan, latestWeight ?? plan.startWeightKg).length) return;
      const keepStart =
        existingPlan && existingPlan.goal === plan.goal && existingPlan.startWeightKg === plan.startWeightKg;
      settings.dietPlan = {
        ...plan,
        startDate: keepStart ? existingPlan.startDate : todayISO(),
        acknowledgedRisks: state.ack,
      };
      settings.sex = plan.sex;
      settings.age = plan.age;
      settings.heightCm = plan.heightCm;
      await DB.put("settings", settings);
      renderNutritionView(container);
    });

    const cancelBtn = document.getElementById("pf-cancel");
    if (cancelBtn) cancelBtn.addEventListener("click", () => renderNutritionView(container));

    updatePreview();
  }

  /** Recalcula solo la vista previa y los avisos (sin repintar el formulario,
   * para no perder el foco del campo que se esta escribiendo). */
  function updatePreview() {
    const plan = planFromState();
    const curW = latestWeight ?? plan.startWeightKg;
    const previewEl = document.getElementById("pf-preview");
    const warnEl = document.getElementById("pf-warnings");
    const ackRow = document.getElementById("pf-ack-row");
    const saveBtn = document.getElementById("pf-save");

    const rateHint = document.getElementById("pf-rate-hint");
    const range = RATE_RANGES[plan.goal];
    if (rateHint && range && curW > 0) {
      rateHint.textContent = `Recomendado: ${fmtW((curW * range.min) / 100, false)}-${fmtW((curW * range.max) / 100)} por semana (${fmtNum(range.min, 2)}-${fmtNum(range.max, 2)}% de tu peso).`;
    }

    const errors = validatePlan(plan, curW);
    if (errors.length) {
      previewEl.innerHTML = "";
      // Con el formulario a medias, un solo aviso (no una lista de errores en rojo).
      warnEl.innerHTML =
        errors.length >= 3
          ? `<p class="hint pf-pending">✍️ Rellena tus datos de arriba y aquí verás tu plan (calorías y macros).</p>`
          : errors.map((t) => warnItemHtml("error", t)).join("");
      ackRow.hidden = true;
      saveBtn.disabled = true;
      return;
    }

    const r = calcPlan(plan, curW);
    const warnings = planWarnings(plan, curW, r);
    const eta = etaText(plan, r);
    previewEl.innerHTML = `
      ${macroGridHtml(r)}
      <p class="hint">${energyText(plan, r)}${eta ? ` ${eta}` : ""}</p>
    `;
    warnEl.innerHTML = warnings.map((w) => warnItemHtml(w.level, w.text)).join("");

    const needsAck = warnings.some((w) => w.level === "warn" || w.level === "danger");
    ackRow.hidden = !needsAck;
    saveBtn.disabled = needsAck && !state.ack;
  }

  paint();
}

window.renderNutritionView = renderNutritionView;
