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
  return segments.map((s) => `${s.reps}×${s.weight}kg`).join(" + ");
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

