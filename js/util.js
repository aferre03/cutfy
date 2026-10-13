// Funciones compartidas por las distintas pantallas.

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str ?? "";
  return div.innerHTML;
}

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

const DATE_LABEL_FORMATTER = new Intl.DateTimeFormat("es-ES", {
  day: "numeric",
  month: "short",
});

/** "Hoy", "Ayer" o "9 sept" para una fecha ISO (YYYY-MM-DD). */
function formatDateLabel(dateISO) {
  const today = todayISO();
  if (dateISO === today) return "Hoy";
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  if (dateISO === yesterday) return "Ayer";
  return DATE_LABEL_FORMATTER.format(new Date(`${dateISO}T00:00:00`));
}

function formatSegments(segments) {
  return segments.map((s) => `${s.reps}×${fmtW(s.weight)}`).join(" + ");
}

async function getTodaySets(exerciseId, today) {
  const sets = await DB.getSetsForExercise(exerciseId);
  return sets.filter((s) => s.date === today).sort((a, b) => a.setNumber - b.setNumber);
}

/** Crea una hoja modal (.sheet-overlay) con el HTML dado: quita cualquier
 * otra hoja que hubiera quedado abierta (p.ej. por un doble tap) y permite
 * cerrarla tocando fuera del panel, para que nunca se quede algo invisible
 * bloqueando la pantalla. Devuelve el overlay para que el que la abre le
 * anada sus propios listeners a los botones de dentro. */
function openSheetOverlay(innerHtml) {
  document.querySelectorAll(".sheet-overlay").forEach((el) => el.remove());
  const overlay = document.createElement("div");
  overlay.className = "sheet-overlay";
  overlay.innerHTML = innerHtml;
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) overlay.remove();
  });
  // ✕ arriba a la derecha (se queda fija al hacer scroll) para cerrar sin
  // tener que bajar hasta el boton de Cerrar/Cancelar.
  // Algunas hojas reescriben su contenido al actualizarse (pasos, listas);
  // el observer vuelve a poner la ✕ si desaparece.
  const sheet = overlay.querySelector(".sheet");
  if (sheet) {
    const addCloseX = () => {
      if (sheet.querySelector(":scope > .sheet-close-x")) return;
      const closeBtn = document.createElement("button");
      closeBtn.className = "sheet-close-x";
      closeBtn.title = "Cerrar";
      closeBtn.textContent = "✕";
      closeBtn.addEventListener("click", () => overlay.remove());
      sheet.prepend(closeBtn);
    };
    addCloseX();
    new MutationObserver(addCloseX).observe(sheet, { childList: true });
  }
  document.body.appendChild(overlay);
  armBackTrap();
  return overlay;
}


// --- Unidad de peso (kg / lb) ---
// Todo se guarda SIEMPRE en kg (series, peso corporal, barras); solo se
// convierte al mostrarlo y al apuntarlo. Asi cambiar de unidad no toca datos.
const LB_PER_KG = 2.20462;
let weightUnit = "kg";
function setWeightUnit(unit) {
  weightUnit = unit === "lb" ? "lb" : "kg";
}
function wUnit() {
  return weightUnit;
}
function kgToUnit(kg) {
  return weightUnit === "lb" ? kg * LB_PER_KG : kg;
}
function unitToKg(value) {
  return weightUnit === "lb" ? value / LB_PER_KG : value;
}
/** kg -> numero en la unidad elegida, redondeado a 0,1. */
function displayW(kg) {
  return Math.round(kgToUnit(kg) * 10) / 10;
}
/** Lo apuntado en la unidad elegida -> kg para guardar. */
function storeW(value) {
  return Math.round(unitToKg(value) * 1000) / 1000;
}
/** "102,5 kg" / "226 lb" (sin unidad si withUnit es false). */
function fmtW(kg, withUnit = true) {
  return `${displayW(kg).toLocaleString("es-ES")}${withUnit ? ` ${weightUnit}` : ""}`;
}
