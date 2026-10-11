// Pantalla de nutricion: en vez de contar calorias por alimento (haria
// falta una base de datos de alimentos, mucho mas complejo), calcula los
// macros objetivo de la fase de definicion a partir del peso actual (el
// mismo que se registra en la pestana Peso) y una proteina fija que no
// baja aunque el peso baje.
//
// Formulas (fase de definicion avanzada, minimizando perdida de musculo):
//   Kcal      = peso_actual x 24
//   Proteina  = fija, no se recalcula con el peso (protege el musculo)
//   Grasas    = peso_actual x 0.8 (minimo para salud hormonal)
//   Carbohidratos = lo que sobra del presupuesto calorico

function computeMacros(currentWeightKg, proteinG) {
  const kcal = Math.round(currentWeightKg * 24);
  const fatG = Math.round(currentWeightKg * 0.8);
  const proteinKcal = proteinG * 4;
  const fatKcal = fatG * 9;
  const carbsG = Math.max(0, Math.round((kcal - proteinKcal - fatKcal) / 4));
  return { kcal, proteinG, fatG, carbsG };
}

async function renderNutritionView(container) {
  const [settings, weights] = await Promise.all([DB.get("settings", "main"), DB.getAll("bodyWeights")]);
  const sortedWeights = weights.slice().sort((a, b) => b.date.localeCompare(a.date));
  const latestWeight = sortedWeights[0]?.weightKg ?? null;
  const currentWeight = latestWeight ?? settings.dietStartWeightKg;

  if (!settings.dietStartWeightKg || !settings.proteinTargetG) {
    renderDietSetup(container, settings, currentWeight);
    return;
  }

  const macros = computeMacros(currentWeight, settings.proteinTargetG);
  const droppedKg =
    settings.dietStartWeightKg && latestWeight
      ? Math.round((settings.dietStartWeightKg - latestWeight) * 10) / 10
      : null;

  container.innerHTML = `
    <div class="nutrition-view">
      <h2 class="section-title">Nutrición</h2>

      <div class="weight-card">
        <div>
          <div class="weight-current">${currentWeight} kg</div>
          <div class="weight-date">Peso actual</div>
        </div>
        ${
          droppedKg !== null
            ? `
          <div class="bmi-box">
            <div class="bmi-value ${droppedKg > 0 ? "pct-up" : "pct-equal"}">${
                droppedKg > 0 ? "−" : droppedKg < 0 ? "+" : ""
              }${Math.abs(droppedKg)} kg</div>
            <div class="bmi-label">desde que empezaste</div>
          </div>
        `
            : ""
        }
      </div>

      <div class="macro-grid">
        <div class="macro-card">
          <div class="macro-value">${macros.kcal}</div>
          <div class="macro-label">kcal</div>
        </div>
        <div class="macro-card">
          <div class="macro-value">${macros.proteinG} g</div>
          <div class="macro-label">Proteína (fija)</div>
        </div>
        <div class="macro-card">
          <div class="macro-value">${macros.fatG} g</div>
          <div class="macro-label">Grasas (mín.)</div>
        </div>
        <div class="macro-card">
          <div class="macro-value">${macros.carbsG} g</div>
          <div class="macro-label">Carbohidratos</div>
        </div>
      </div>

      <p class="hint">Calculado con tu peso actual (${currentWeight} kg) — se recalcula solo según vayas registrando el peso en la pestaña Peso. La proteína se queda fija aunque bajes de peso, para proteger el músculo.</p>

      <button class="secondary-btn" id="nutrition-reset-btn">⚙️ Cambiar peso de inicio / proteína</button>
    </div>
  `;

  document.getElementById("nutrition-reset-btn").addEventListener("click", () => {
    renderDietSetup(container, settings, currentWeight);
  });
}

function renderDietSetup(container, settings, currentWeight) {
  const suggestedWeight = settings.dietStartWeightKg ?? currentWeight ?? "";
  const suggestedProtein = settings.proteinTargetG ?? (suggestedWeight ? Math.round(suggestedWeight * 2.3) : "");

  container.innerHTML = `
    <div class="nutrition-view">
      <h2 class="section-title">Nutrición</h2>
      <p class="hint">En vez de contar calorías de cada comida, aquí se calculan los macros objetivo de tu fase de definición a partir de tu peso (el mismo que registras en Peso). Esto solo hay que meterlo una vez al empezar la dieta.</p>

      <label class="field-label" for="diet-start-weight">Peso con el que empiezas la dieta (kg)</label>
      <input type="text" inputmode="decimal" id="diet-start-weight" class="note-input" value="${suggestedWeight}" placeholder="ej. 80" />

      <label class="field-label" for="diet-protein">Proteína objetivo (g) — se queda fija aunque bajes de peso</label>
      <input type="number" inputmode="numeric" pattern="[0-9]*" id="diet-protein" class="note-input" value="${suggestedProtein}" placeholder="ej. 190" />
      <p class="hint">Sugerencia automática: peso × 2.3. Cámbiala si tú (o tu entrenador) preferís otro número.</p>

      <button class="primary-btn" id="diet-setup-save">Guardar</button>
      ${
        settings.dietStartWeightKg
          ? `<button class="secondary-btn" id="diet-setup-cancel">Cancelar</button>`
          : ""
      }
    </div>
  `;

  document.getElementById("diet-setup-save").addEventListener("click", async () => {
    const w = Number(document.getElementById("diet-start-weight").value.replace(",", "."));
    const p = Number(document.getElementById("diet-protein").value);
    if (!w || w <= 0 || !p || p <= 0) return;
    settings.dietStartWeightKg = w;
    settings.proteinTargetG = p;
    await DB.put("settings", settings);
    renderNutritionView(container);
  });

  const cancelBtn = document.getElementById("diet-setup-cancel");
  if (cancelBtn) {
    cancelBtn.addEventListener("click", () => renderNutritionView(container));
  }
}

window.renderNutritionView = renderNutritionView;
