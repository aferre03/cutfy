// Pantalla de peso corporal: registro de peso por fecha (store bodyWeights)
// + altura (perfil en settings) para calcular el IMC. El IMC no distingue
// musculo de grasa, asi que se muestra siempre junto a un aviso de que es
// solo una referencia orientativa, no un diagnostico.

function computeBmi(weightKg, heightCm) {
  if (!weightKg || !heightCm) return null;
  const heightM = heightCm / 100;
  return weightKg / (heightM * heightM);
}

function bmiCategory(bmi) {
  if (bmi < 18.5) return { label: "Bajo peso", cls: "pct-equal" };
  if (bmi < 25) return { label: "Normal", cls: "pct-up" };
  if (bmi < 30) return { label: "Sobrepeso", cls: "pct-equal" };
  return { label: "Obesidad", cls: "pct-down" };
}

// Reaccion segun si subiste, bajaste o te quedaste igual respecto al
// registro anterior. Por defecto es solo emoji + texto (sin depender de
// ninguna imagen con derechos de autor de terceros); si quieres poner tus
// propios memes, deja archivos en icons/reactions/ siguiendo el patron
// <up|down|equal>-<numero>.<png|gif|jpg>, por ejemplo up-1.gif, up-2.png,
// down-1.gif... hasta 8 huecos por categoria. Se comprueba una vez que
// existen (si no hay ninguno, no pasa nada, se queda el emoji) y cada vez
// que entras se elige uno al azar entre los que SI existen.
const TREND_REACTIONS = {
  up: { emoji: "🐯", text: "¡Subiste!" },
  down: { emoji: "🙀", text: "¡Bajaste!" },
  equal: { emoji: "😐", text: "Igual que la última vez" },
};
const REACTION_SLOTS = 8;
const REACTION_EXTENSIONS = ["gif", "png", "jpg"];
const reactionImageCache = {};

async function getReactionImages(trend) {
  if (reactionImageCache[trend]) return reactionImageCache[trend];
  const candidates = [];
  for (let i = 1; i <= REACTION_SLOTS; i++) {
    for (const ext of REACTION_EXTENSIONS) {
      candidates.push(`icons/reactions/${trend}-${i}.${ext}`);
    }
  }
  const checks = await Promise.all(
    candidates.map((path) =>
      fetch(path, { method: "HEAD" })
        .then((res) => (res.ok ? path : null))
        .catch(() => null)
    )
  );
  reactionImageCache[trend] = checks.filter(Boolean);
  return reactionImageCache[trend];
}

// Frase random opcional debajo de la reaccion: icons/reactions/<trend>-
// phrases.txt, una frase por linea. Si no existe el archivo, no pasa nada.
const reactionPhraseCache = {};

async function getReactionPhrase(trend) {
  if (!(trend in reactionPhraseCache)) {
    try {
      const res = await fetch(`icons/reactions/${trend}-phrases.txt`);
      const lines = res.ok
        ? (await res.text())
            .split("\n")
            .map((l) => l.trim())
            .filter(Boolean)
        : [];
      reactionPhraseCache[trend] = lines;
    } catch (e) {
      reactionPhraseCache[trend] = [];
    }
  }
  const lines = reactionPhraseCache[trend];
  return lines.length ? lines[Math.floor(Math.random() * lines.length)] : null;
}

function weightTrend(latest, prev) {
  if (!latest || !prev) return null;
  const diff = Math.round((latest.weightKg - prev.weightKg) * 10) / 10;
  if (diff === 0) return "equal";
  return diff > 0 ? "up" : "down";
}

async function renderWeightView(container) {
  const [settings, weightsRaw] = await Promise.all([DB.get("settings", "main"), DB.getAll("bodyWeights")]);
  const weights = weightsRaw.slice().sort((a, b) => b.date.localeCompare(a.date));
  const latest = weights[0];
  const heightCm = settings.heightCm || null;
  const today = todayISO();
  const todayEntry = weights.find((w) => w.date === today);

  const bmi = latest && heightCm ? computeBmi(latest.weightKg, heightCm) : null;
  const category = bmi ? bmiCategory(bmi) : null;
  const trend = weightTrend(latest, weights[1]);
  const reaction = trend ? TREND_REACTIONS[trend] : null;
  const reactionImages = trend ? await getReactionImages(trend) : [];
  const reactionImg = reactionImages.length
    ? reactionImages[Math.floor(Math.random() * reactionImages.length)]
    : null;
  const reactionPhrase = trend ? await getReactionPhrase(trend) : null;

  const WEIGHT_ROWS_SHOWN = 6;
  const rowHtml = weights.map((w, i) => {
      const prev = weights[i + 1];
      const delta = prev ? Math.round((w.weightKg - prev.weightKg) * 10) / 10 : null;
      return `
        <div class="weight-row" data-weight-id="${w.id}">
          <div>
            <div class="weight-row-date">${formatDateLabel(w.date)}</div>
            <div class="weight-row-value">${fmtW(w.weightKg)}${
        delta !== null ? ` <span class="hint">(${delta > 0 ? "+" : ""}${fmtW(delta)})</span>` : ""
      }</div>
          </div>
          <button class="row-icon-btn" data-delete-weight="${w.id}" title="Borrar" aria-label="Borrar el peso del ${formatDateLabel(w.date)}">🗑️</button>
        </div>
      `;
    });
  // Los ultimos a la vista; el resto, plegado.
  const historyRows =
    rowHtml.slice(0, WEIGHT_ROWS_SHOWN).join("") +
    (rowHtml.length > WEIGHT_ROWS_SHOWN
      ? `<details class="fold-mini weight-more"><summary>Ver todos (${rowHtml.length})</summary>${rowHtml.slice(WEIGHT_ROWS_SHOWN).join("")}</details>`
      : "");

  container.innerHTML = `
    <div class="weight-view">
      <h2 class="section-title">Peso corporal</h2>

      <div class="weight-card">
        ${
          latest
            ? `
          <div>
            <div class="weight-current">${fmtW(latest.weightKg)}</div>
            <div class="weight-date">${formatDateLabel(latest.date)}</div>
          </div>
        `
            : `<p class="hint">Registra tu peso más abajo para empezar.</p>`
        }
        ${
          bmi
            ? `
          <div class="bmi-box">
            <div class="bmi-value ${category.cls}">${bmi.toFixed(1)}</div>
            <div class="bmi-label ${category.cls}">${category.label}</div>
          </div>
        `
            : ""
        }
      </div>

      ${
        reaction
          ? `
        <div class="weight-reaction">
          ${reactionImg ? `<img src="${reactionImg}" alt="" class="weight-reaction-img" />` : ""}
          <div class="weight-reaction-body">
            <div>
              <span class="weight-reaction-emoji">${reaction.emoji}</span>
              <span class="weight-reaction-text">${reaction.text}</span>
            </div>
            ${reactionPhrase ? `<div class="weight-reaction-phrase">${escapeHtml(reactionPhrase)}</div>` : ""}
          </div>
        </div>
      `
          : ""
      }

      ${
        latest && !heightCm
          ? `<p class="hint">Añade tu altura en Ajustes para ver también tu IMC.</p>`
          : ""
      }
      ${
        bmi
          ? `<p class="hint">El IMC no distingue músculo de grasa: si entrenas fuerza y tienes poca grasa, no te fíes de la categoría literal — úsalo solo como referencia de tendencia, no como diagnóstico.</p>`
          : ""
      }

      <label class="field-label" for="weight-date">Registrar peso</label>
      <div class="weight-log-row">
        <input type="date" id="weight-date" class="note-input" max="${today}" value="${today}" />
        <input type="text" inputmode="decimal" id="weight-input" class="note-input" placeholder="${wUnit()}" value="${
          todayEntry ? displayW(todayEntry.weightKg) : ""
        }" />
      </div>
      <button class="primary-btn" id="save-weight-btn">Guardar</button>

      ${historyRows}
    </div>
  `;

  document.getElementById("save-weight-btn").addEventListener("click", async () => {
    const date = document.getElementById("weight-date").value;
    // El teclado decimal en español usa coma ("83,5"); un <input type="number">
    // solo admite punto y se queda vacio por dentro si escribes una coma, asi
    // que el campo es type="text" y aqui se normaliza antes de convertir.
    const weightKg = storeW(Number(document.getElementById("weight-input").value.replace(",", ".")));
    if (!date || !weightKg || weightKg <= 0) return;

    const existing = weights.find((w) => w.date === date);
    if (existing) {
      existing.weightKg = weightKg;
      await DB.put("bodyWeights", existing);
    } else {
      await DB.add("bodyWeights", { date, weightKg });
    }
    renderWeightView(container);
  });

  container.querySelectorAll("[data-delete-weight]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!confirm("¿Borrar este registro de peso?")) return;
      await DB.delete("bodyWeights", Number(btn.dataset.deleteWeight));
      renderWeightView(container);
    });
  });
}

window.renderWeightView = renderWeightView;
