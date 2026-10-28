// Temporizador de descanso a pantalla completa. Se abre automaticamente al
// guardar una serie y llama a `onDone` cuando el usuario decide continuar.
//
// La cuenta atras se basa en una hora de fin absoluta (Date.now() + segundos),
// no en un contador que se va restando - asi, si el navegador pausa el
// intervalo (movil bloqueado, app en segundo plano), al volver se recalcula
// el tiempo real que queda en vez de arrastrar el desfase. Ademas pide
// mantener la pantalla encendida mientras dura el descanso (Wake Lock) y, si
// hay permiso, lanza una notificacion del sistema al terminar por si el
// movil se ha bloqueado de todas formas.

function playBeep() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const ctx = new Ctx();
    [0, 0.22, 0.44].forEach((offset) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.001, ctx.currentTime + offset);
      gain.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + offset + 0.18);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + offset);
      osc.stop(ctx.currentTime + offset + 0.2);
    });
  } catch (e) {
    // Web Audio no disponible en este navegador; el aviso visual basta.
  }
}

function formatSeconds(total) {
  const safe = Math.max(0, total);
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

async function requestScreenWakeLock() {
  if (!("wakeLock" in navigator)) return null;
  try {
    return await navigator.wakeLock.request("screen");
  } catch (e) {
    return null; // p.ej. pestana no visible en ese instante; no es grave
  }
}

function notifyRestDone() {
  if (!window.Notification || Notification.permission !== "granted") return;
  if (!navigator.serviceWorker) return;
  navigator.serviceWorker.ready
    .then((reg) =>
      reg.showNotification("¡Descanso terminado! 💪", {
        body: "Toca para volver a Cutfy",
        icon: "icons/icon-192.png",
        tag: "cutfy-rest-done",
      })
    )
    .catch(() => {});
}

// Temporizador en curso (solo puede haber uno). Al cambiar de pestana se
// minimiza a una barrita bajo la cabecera que sigue contando; tocandola
// vuelve a pantalla completa.
let activeRestTimer = null;

function minimizeRestTimer() {
  if (activeRestTimer) activeRestTimer.minimize();
}

/** `onRestEnd(at)` (opcional): se llama con la hora real en que acaba el
 * descanso (al terminar, o ahora si lo saltas), antes de `onDone`. */
function showRestTimer(initialSeconds, comparison, onDone, onRestEnd) {
  // Por si un doble tap en "Guardar serie" ya habia disparado un temporizador:
  // sin esto, el overlay viejo se queda apilado encima de todo (y su interval
  // sigue corriendo de fondo), bloqueando cualquier toque aunque no se vea
  // (el bug de "las pestañas no reaccionan").
  if (activeRestTimer) activeRestTimer.discard();
  document.querySelectorAll(".rest-overlay, .rest-pill").forEach((el) => {
    clearInterval(el._restInterval);
    el.remove();
  });

  // Pide permiso de notificaciones la primera vez que hace falta (si el
  // navegador lo soporta) para poder avisar aunque el movil se bloquee.
  if (window.Notification && Notification.permission === "default") {
    Notification.requestPermission().catch(() => {});
  }

  let endTime = Date.now() + initialSeconds * 1000;
  let finished = false;
  // Aviso desde el servidor al acabar (llega aunque cierres la app).
  scheduleRestPush(endTime);
  let offerPush = false;
  pushState().then((s) => (offerPush = s === "off"));
  let wakeLock = null;
  let minimized = false;

  const overlay = document.createElement("div");
  overlay.className = "rest-overlay";
  // Deja la barra de arriba (con el boton de menu hamburguesa) siempre
  // visible y tocable, para poder irse a otra pestana sin tener que
  // cancelar el descanso primero.
  const topbarEl = document.querySelector(".topbar");
  if (topbarEl) {
    overlay.style.top = `${topbarEl.getBoundingClientRect().height}px`;
  }
  document.body.appendChild(overlay);

  const pill = document.createElement("button");
  pill.className = "rest-pill";
  pill.hidden = true;
  if (topbarEl) topbarEl.after(pill);
  else document.body.prepend(pill);
  pill.addEventListener("click", () => (finished ? close() : expand()));

  function minimize() {
    minimized = true;
    overlay.hidden = true;
    pill.hidden = false;
    paint();
  }

  function expand() {
    minimized = false;
    pill.hidden = true;
    overlay.hidden = false;
    if (topbarEl) overlay.style.top = `${topbarEl.getBoundingClientRect().height}px`;
    paint();
  }

  requestScreenWakeLock().then((lock) => {
    wakeLock = lock;
  });

  // El Wake Lock se libera solo si la pestana deja de estar visible; al
  // volver a estarlo (se desbloquea el movil) se vuelve a pedir.
  function onVisibilityChange() {
    if (document.visibilityState === "visible" && !wakeLock && !finished) {
      requestScreenWakeLock().then((lock) => {
        wakeLock = lock;
      });
    }
  }
  document.addEventListener("visibilitychange", onVisibilityChange);

  function remainingSeconds() {
    return Math.max(0, Math.ceil((endTime - Date.now()) / 1000));
  }

  function paint() {
    const remaining = remainingSeconds();
    if (minimized) {
      pill.className = `rest-pill ${finished ? "done" : ""}`;
      pill.textContent = finished
        ? "✅ ¡Descanso terminado! Toca para continuar"
        : `⏱️ Descanso ${formatSeconds(remaining)} · toca para abrir`;
      return;
    }
    overlay.innerHTML = `
      ${
        comparison
          ? `<div class="compare-chip compare-${comparison.kind}">${comparison.label}</div><div class="compare-detail">${comparison.detail}</div>`
          : ""
      }
      ${window.workoutStartedAt ? `<div class="rest-total">⏱️ Entreno ${fmtClock((Date.now() - window.workoutStartedAt) / 1000)}</div>` : ""}
      <div class="rest-label">${finished ? "¡Descanso terminado!" : "Descanso"}</div>
      <div class="rest-countdown ${finished ? "done" : ""}">${finished ? "✅" : formatSeconds(remaining)}</div>
      ${
        finished
          ? ""
          : `<div class="rest-adjust">
               <button class="secondary-btn" id="rest-minus">−15s</button>
               <button class="secondary-btn" id="rest-plus">+15s</button>
             </div>`
      }
      <button class="primary-btn" id="rest-continue">${finished ? "Continuar" : "Saltar descanso"}</button>
      ${finished ? "" : `<button class="rest-minimize-btn" id="rest-minimize">Minimizar y seguir usando la app ⬇️</button>`}
      ${offerPush && !finished ? `<button class="rest-minimize-btn" id="rest-push">🔔 Avisarme aunque cierre la app</button>` : ""}
    `;

    overlay.querySelector("#rest-push")?.addEventListener("click", async () => {
      try {
        await enablePush();
        offerPush = false;
        scheduleRestPush(endTime);
        paint();
      } catch (e) {
        alert(e.message);
      }
    });
    const minimizeBtn = overlay.querySelector("#rest-minimize");
    if (minimizeBtn) minimizeBtn.addEventListener("click", minimize);

    if (!finished) {
      overlay.querySelector("#rest-minus").addEventListener("click", () => {
        endTime = Math.max(Date.now(), endTime - 15000);
        scheduleRestPush(endTime);
        paint();
      });
      overlay.querySelector("#rest-plus").addEventListener("click", () => {
        endTime += 15000;
        scheduleRestPush(endTime);
        paint();
      });
    }

    overlay.querySelector("#rest-continue").addEventListener("click", close);
  }

  /** Quita el temporizador sin llamar a onDone (lo sustituye otro nuevo). */
  function discard() {
    clearInterval(interval);
    if (!finished) cancelRestPush();
    document.removeEventListener("visibilitychange", onVisibilityChange);
    if (wakeLock) wakeLock.release().catch(() => {});
    overlay.remove();
    pill.remove();
    if (activeRestTimer && activeRestTimer.discard === discard) activeRestTimer = null;
  }

  async function close() {
    const ending = finished ? null : onRestEnd?.(Date.now());
    discard();
    await ending;
    onDone();
  }

  const interval = setInterval(() => {
    if (remainingSeconds() <= 0 && !finished) {
      finished = true;
      onRestEnd?.(endTime);
      playBeep();
      if (navigator.vibrate) navigator.vibrate([300, 100, 300]);
      notifyRestDone();
      if (wakeLock) {
        wakeLock.release().catch(() => {});
        wakeLock = null;
      }
    }
    paint();
  }, 1000);
  overlay._restInterval = interval;
  activeRestTimer = { minimize, discard };

  paint();
}

window.showRestTimer = showRestTimer;
window.minimizeRestTimer = minimizeRestTimer;
