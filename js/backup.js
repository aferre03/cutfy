// Copia de seguridad en la nube, CIFRADA en el propio movil.
//  - Al activarla se crea un codigo de recuperacion (20 letras). De el salen
//    la clave para cifrar y el "id" de la copia en el servidor (un hash, que
//    no sirve para descifrar). El servidor solo guarda un bloque ilegible.
//  - Se sube sola al terminar cada entreno y, si hace mas de 14 dias de la
//    ultima, al abrir la app.
//  - Para recuperarla (movil nuevo, app borrada...): Ajustes o la bienvenida
//    → "Recuperar con mi código". Sin el codigo NO se puede recuperar: ni
//    siquiera el servidor puede leerla.
// Guardado en settings.cloudBackup ({ code, lastAt }) y
// settings.backupNudgeAt (ultima vez que se aviso de activarla).

const BACKUP_EVERY_DAYS = 14;
const BACKUP_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sin 0/O/1/I

function newBackupCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(20));
  const chars = [...bytes].map((b) => BACKUP_CODE_ALPHABET[b % 32]).join("");
  return chars.match(/.{4}/g).join("-");
}

/** "abcd efgh-..." → "ABCD-EFGH-..." (o null si no tiene 20 letras validas). */
function cleanBackupCode(raw) {
  const chars = String(raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (chars.length !== 20 || [...chars].some((c) => !BACKUP_CODE_ALPHABET.includes(c))) return null;
  return chars.match(/.{4}/g).join("-");
}

function bytesToB64(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

function b64ToBytes(b64) {
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

async function backupIdOf(code) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`cutfy-backup-id:${code}`));
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function backupKeyOf(code) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(code), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: new TextEncoder().encode("cutfy-backup-v1"), iterations: 150000, hash: "SHA-256" },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

async function gzip(bytes) {
  if (!window.CompressionStream) return null;
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());
}

async function gunzip(bytes) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
}

/** Formato: [version=1][comprimido 0/1][iv 12 bytes][datos cifrados]. */
async function encryptBackup(code, obj) {
  const plain = new TextEncoder().encode(JSON.stringify(obj));
  const zipped = await gzip(plain);
  const body = zipped || plain;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await backupKeyOf(code), body));
  const out = new Uint8Array(2 + 12 + cipher.length);
  out.set([1, zipped ? 1 : 0]);
  out.set(iv, 2);
  out.set(cipher, 14);
  return bytesToB64(out);
}

async function decryptBackup(code, b64) {
  const bytes = b64ToBytes(b64);
  if (bytes[0] !== 1) throw new Error("Esta copia es de una versión de Cutfy más nueva. Actualiza la app.");
  let plain;
  try {
    plain = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.subarray(2, 14) }, await backupKeyOf(code), bytes.subarray(14)));
  } catch (e) {
    throw new Error("No se ha podido abrir la copia con ese código.");
  }
  if (bytes[1] === 1) plain = await gunzip(plain);
  return JSON.parse(new TextDecoder().decode(plain));
}

async function backupFetch(id, options = {}) {
  let res;
  try {
    res = await fetchWithTimeout(`/api/backup/${id}`, { ...options, headers: { "content-type": "application/json" } }, 30000);
  } catch (e) {
    if (e.name === "TimeoutError") throw e;
    throw new Error("Sin conexión. La copia en la nube necesita internet.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Algo ha fallado");
  return data;
}

/** Sube la copia ahora (cifrada). Devuelve la hora o lanza un error. */
async function uploadCloudBackup() {
  const settings = await DB.get("settings", "main");
  const code = settings.cloudBackup?.code;
  if (!code) throw new Error("La copia en la nube no está activada.");
  const backup = { app: BACKUP_APP_ID, version: 1, dbVersion: DB_VERSION, exportedAt: new Date().toISOString(), data: await DB.exportAll() };
  const data = await encryptBackup(code, backup);
  await backupFetch(await backupIdOf(code), { method: "PUT", body: JSON.stringify({ data }) });
  const fresh = await DB.get("settings", "main");
  fresh.cloudBackup = { ...fresh.cloudBackup, lastAt: Date.now() };
  await DB.put("settings", fresh);
  return fresh.cloudBackup.lastAt;
}

/** En segundo plano: al terminar un entreno, o al abrir si toca (14 dias). */
async function autoCloudBackup({ force = false } = {}) {
  try {
    const settings = await DB.get("settings", "main");
    const cb = settings?.cloudBackup;
    if (!cb?.code) return;
    if (!force && cb.lastAt && Date.now() - cb.lastAt < BACKUP_EVERY_DAYS * 86400000) return;
    await uploadCloudBackup();
  } catch (e) {
    // sin conexion: se intentara la proxima vez
  }
}

function backupAgoText(ts) {
  if (!ts) return "aún ninguna";
  const days = Math.floor((Date.now() - ts) / 86400000);
  if (days <= 0) return "hoy";
  if (days === 1) return "ayer";
  return `hace ${days} días`;
}

/** Hoja para activarla: ensena el codigo y pide confirmar que se ha guardado. */
/** Hoja para activarla o, con `replacing`, para cambiar a un codigo nuevo
 * (la copia se sube con el nuevo y la del viejo se borra). */
function openActivateBackupSheet(onDone, { replacing = null } = {}) {
  const code = newBackupCode();
  const overlay = openSheetOverlay(`
    <div class="sheet">
      <div class="sheet-title">${replacing ? "🔄 Tu código nuevo" : "☁️ Copia en la nube"}</div>
      <p class="hint">Este es tu ${replacing ? "<strong>nuevo</strong> " : ""}<strong>código de recuperación</strong>. Con él recuperas todo si pierdes o cambias de móvil.${
        replacing ? " El de antes dejará de servir." : ""
      }</p>
      <div class="backup-code">${code}</div>
      <div class="row-btn-pair">
        <button class="secondary-btn" id="bk-copy">📋 Copiar</button>
        <button class="secondary-btn" id="bk-share">📤 Guardarlo</button>
      </div>
      <div class="privacy-box">🔐 Tus datos se cifran en tu móvil con este código antes de subirse: el servidor no puede leerlos. Por eso, <strong>si pierdes el código nadie puede recuperar la copia</strong>. Guárdalo en tus notas, en una foto o mándatelo por WhatsApp.</div>
      <label class="consent-row"><input type="checkbox" id="bk-saved" /> He guardado mi código</label>
      <button class="primary-btn" id="bk-go" disabled>${replacing ? "Cambiar al código nuevo" : "Activar y hacer la primera copia"}</button>
      <button class="secondary-btn" id="bk-close">Cancelar</button>
    </div>
  `);
  const go = overlay.querySelector("#bk-go");
  overlay.querySelector("#bk-saved").addEventListener("change", (e) => (go.disabled = !e.target.checked));
  overlay.querySelector("#bk-close").addEventListener("click", () => overlay.remove());
  overlay.querySelector("#bk-copy").addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    try {
      await navigator.clipboard.writeText(code);
      btn.textContent = "✅ Copiado";
    } catch (err) {
      prompt("Copia tu código:", code);
    }
  });
  overlay.querySelector("#bk-share").addEventListener("click", async () => {
    const text = `Mi código de recuperación de Cutfy: ${code}\n(Guárdalo y no lo compartas: abre tu copia de seguridad.)`;
    if (navigator.share) navigator.share({ text }).catch(() => {});
    else prompt("Guarda tu código:", code);
  });
  go.addEventListener("click", async () => {
    go.disabled = true;
    go.textContent = "Subiendo...";
    const settings = await DB.get("settings", "main");
    const previous = settings.cloudBackup || null;
    settings.cloudBackup = { code, lastAt: null, codeCheckedAt: Date.now() };
    await DB.put("settings", settings);
    try {
      await uploadCloudBackup();
      // La del codigo viejo solo se borra cuando la nueva ya esta subida.
      if (replacing) await backupFetch(await backupIdOf(replacing), { method: "DELETE" }).catch(() => {});
      overlay.remove();
      alert(replacing ? "✅ Código cambiado. Guarda bien el nuevo: el de antes ya no sirve." : "✅ Copia hecha. A partir de ahora se guarda sola al terminar cada entreno.");
    } catch (err) {
      overlay.remove();
      if (replacing) {
        const back = await DB.get("settings", "main");
        back.cloudBackup = previous;
        await DB.put("settings", back);
        alert(`No se ha podido cambiar el código (${err.message}). Sigues con el de siempre.`);
      } else {
        alert(`Copia activada, pero no se pudo subir ahora (${err.message}). Se intentará al terminar el próximo entreno.`);
      }
    }
    onDone();
  });
}

/** Hoja para recuperar una copia con el codigo (sustituye lo que haya). */
function openRestoreBackupSheet() {
  const overlay = openSheetOverlay(`
    <div class="sheet">
      <div class="sheet-title">🔑 Recuperar mi copia</div>
      <p class="hint">Escribe tu código de recuperación (20 letras y números; los guiones dan igual).</p>
      <input type="text" id="rs-code" class="note-input backup-input" placeholder="ABCD-EFGH-JKLM-NPQR-STUV" autocomplete="off" autocapitalize="characters" spellcheck="false" />
      <p class="hint" id="rs-msg"></p>
      <button class="primary-btn" id="rs-go">Recuperar</button>
      <button class="secondary-btn" id="rs-close">Cancelar</button>
    </div>
  `);
  const msg = overlay.querySelector("#rs-msg");
  overlay.querySelector("#rs-close").addEventListener("click", () => overlay.remove());
  overlay.querySelector("#rs-go").addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    const code = cleanBackupCode(overlay.querySelector("#rs-code").value);
    if (!code) {
      msg.textContent = "⚠️ El código tiene 20 letras y números. Revisa que esté completo.";
      return;
    }
    btn.disabled = true;
    msg.textContent = "Buscando tu copia...";
    try {
      const { data, updatedAt } = await backupFetch(await backupIdOf(code));
      const backup = await decryptBackup(code, data);
      if (backup.app !== BACKUP_APP_ID || !backup.data?.settings) throw new Error("La copia no es válida.");
      const sets = (backup.data.sets || []).length;
      const when = new Date(updatedAt).toLocaleString("es-ES");
      if (!confirm(`Copia del ${when} (${sets} series).\n\nEsto SUSTITUYE todo lo que hay ahora en esta app por lo de la copia. ¿Seguir?`)) {
        btn.disabled = false;
        msg.textContent = "";
        return;
      }
      // Se sigue usando el mismo codigo en este movil.
      const main = backup.data.settings.find((s) => s.id === "main");
      if (main) main.cloudBackup = { code, lastAt: updatedAt };
      await DB.replaceAll(backup.data);
      alert("¡Copia recuperada! 💪");
      location.reload();
    } catch (err) {
      msg.textContent = `⚠️ ${err.message}`;
      btn.disabled = false;
    }
  });
}

/** Seccion de Ajustes. */
async function renderCloudBackupSettings(el) {
  const settings = await DB.get("settings", "main");
  const cb = settings.cloudBackup;
  el.innerHTML = `
    <h2 class="section-title">☁️ Copia en la nube</h2>
    ${
      cb?.code
        ? `<p class="hint">Activada ✅ · última copia: <strong>${backupAgoText(cb.lastAt)}</strong>. Se guarda sola al terminar cada entreno, cifrada con tu código.</p>
           <button class="secondary-btn" id="bk-now">⬆️ Hacer copia ahora</button>
           <button class="secondary-btn" id="bk-show">🔑 Ver mi código</button>
           <button class="secondary-btn" id="bk-change">🔄 Cambiar mi código</button>
           <button class="secondary-btn danger-btn" id="bk-off">Borrar la copia y desactivar</button>`
        : `<p class="hint">Si pierdes o cambias de móvil, recuperas todo con un código. Se cifra en tu móvil: nadie más puede leerla.</p>
           <button class="primary-btn" id="bk-on">Activar copia en la nube</button>`
    }
    <button class="secondary-btn" id="bk-restore">🔑 Recuperar con mi código</button>
  `;
  const rerender = () => renderCloudBackupSettings(el);
  el.querySelector("#bk-on")?.addEventListener("click", () => openActivateBackupSheet(rerender));
  el.querySelector("#bk-restore").addEventListener("click", openRestoreBackupSheet);
  el.querySelector("#bk-show")?.addEventListener("click", () => openShowCodeSheet(rerender));
  el.querySelector("#bk-change")?.addEventListener("click", () => {
    if (confirm("¿Crear un código nuevo? El de ahora dejará de servir (por ejemplo, si crees que alguien lo ha visto o lo has perdido).")) {
      openActivateBackupSheet(rerender, { replacing: cb.code });
    }
  });
  el.querySelector("#bk-now")?.addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.textContent = "Subiendo...";
    try {
      await uploadCloudBackup();
    } catch (err) {
      alert(err.message);
    }
    rerender();
  });
  el.querySelector("#bk-off")?.addEventListener("click", async () => {
    if (!confirm("¿Borrar tu copia del servidor y desactivarla? Tus datos de este móvil no se tocan.")) return;
    try {
      await backupFetch(await backupIdOf(cb.code), { method: "DELETE" });
    } catch (err) {
      alert(err.message);
      return;
    }
    const fresh = await DB.get("settings", "main");
    delete fresh.cloudBackup;
    await DB.put("settings", fresh);
    rerender();
  });
}

/** Hoja con tu codigo (para volver a guardarlo). Cuenta como revisado. */
async function openShowCodeSheet(onDone = () => {}) {
  const settings = await DB.get("settings", "main");
  const code = settings.cloudBackup?.code;
  if (!code) return;
  settings.cloudBackup.codeCheckedAt = Date.now();
  await DB.put("settings", settings);
  const overlay = openSheetOverlay(`
    <div class="sheet">
      <div class="sheet-title">🔑 Tu código de recuperación</div>
      <div class="backup-code">${code}</div>
      <div class="row-btn-pair">
        <button class="secondary-btn" id="sc-copy">📋 Copiar</button>
        <button class="secondary-btn" id="sc-share">📤 Guardarlo</button>
      </div>
      <p class="hint">Guárdalo en tus notas, en una foto o mándatelo por WhatsApp. No se lo des a nadie: abre tu copia.</p>
      <button class="primary-btn" id="sc-close">Hecho</button>
    </div>
  `);
  overlay.querySelector("#sc-close").addEventListener("click", () => {
    overlay.remove();
    onDone();
  });
  overlay.querySelector("#sc-copy").addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    try {
      await navigator.clipboard.writeText(code);
      btn.textContent = "✅ Copiado";
    } catch (err) {
      prompt("Copia tu código:", code);
    }
  });
  overlay.querySelector("#sc-share").addEventListener("click", () => {
    const text = `Mi código de recuperación de Cutfy: ${code} (guárdalo y no lo compartas: abre tu copia de seguridad).`;
    if (navigator.share) navigator.share({ text }).catch(() => {});
    else prompt("Guarda tu código:", code);
  });
}

const CODE_REMINDER_DAYS = 90;

/** Cada 90 dias: "¿sigues teniendo tu codigo?" (en Inicio). */
function codeReminderHtml(settings) {
  const cb = settings.cloudBackup;
  if (!cb?.code || !cb.codeCheckedAt) return "";
  if (Date.now() - cb.codeCheckedAt < CODE_REMINDER_DAYS * 86400000) return "";
  return `
    <div class="week-card backup-card" id="code-reminder">
      <div class="week-card-title">🔑 ¿Sigues teniendo tu código?</div>
      <p class="hint">Sin él no se puede recuperar tu copia si pierdes el móvil. Compruébalo un momento.</p>
      <div class="today-actions">
        <button class="primary-btn" id="code-show">Ver mi código</button>
        <button class="secondary-btn" id="code-ok">Sí, lo tengo</button>
      </div>
    </div>`;
}

async function bindCodeReminder(onChanged) {
  // Quien ya tenia la copia antes de esto empieza a contar desde hoy.
  const settings = await DB.get("settings", "main");
  if (settings.cloudBackup?.code && !settings.cloudBackup.codeCheckedAt) {
    settings.cloudBackup.codeCheckedAt = Date.now();
    await DB.put("settings", settings);
  }
  document.getElementById("code-show")?.addEventListener("click", () => openShowCodeSheet(onChanged));
  document.getElementById("code-ok")?.addEventListener("click", async () => {
    const s = await DB.get("settings", "main");
    s.cloudBackup.codeCheckedAt = Date.now();
    await DB.put("settings", s);
    onChanged();
  });
}

/** Tarjeta de Hoy cada 14 dias mientras no este activada. */
function backupNudgeHtml(settings, setCount) {
  if (settings.cloudBackup?.code) return "";
  const last = settings.backupNudgeAt || 0;
  if (Date.now() - last < BACKUP_EVERY_DAYS * 86400000) return "";
  if (setCount < 10) return ""; // al principio no hay nada que perder
  return `
    <div class="week-card backup-card">
      <div class="week-card-title">💾 Protege tus entrenos</div>
      <p class="hint">Todo está solo en este móvil. Activa la copia en la nube (cifrada) y, si lo pierdes, lo recuperas con un código.</p>
      <div class="today-actions">
        <button class="primary-btn" id="bk-nudge-on">Activar</button>
        <button class="secondary-btn" id="bk-nudge-later">Ahora no</button>
      </div>
    </div>`;
}

function bindBackupNudge(onChanged) {
  const snooze = async () => {
    const s = await DB.get("settings", "main");
    s.backupNudgeAt = Date.now();
    await DB.put("settings", s);
    onChanged();
  };
  document.getElementById("bk-nudge-later")?.addEventListener("click", snooze);
  document.getElementById("bk-nudge-on")?.addEventListener("click", () => openActivateBackupSheet(onChanged));
}

/** Borra la copia del servidor (si hay). Devuelve false si no se pudo. */
async function deleteCloudBackup() {
  const code = (await DB.get("settings", "main"))?.cloudBackup?.code;
  if (!code) return true;
  try {
    await backupFetch(await backupIdOf(code), { method: "DELETE" });
    return true;
  } catch (e) {
    return false;
  }
}

window.deleteCloudBackup = deleteCloudBackup;
window.codeReminderHtml = codeReminderHtml;
window.bindCodeReminder = bindCodeReminder;
window.openShowCodeSheet = openShowCodeSheet;
window.autoCloudBackup = autoCloudBackup;
window.renderCloudBackupSettings = renderCloudBackupSettings;
window.openRestoreBackupSheet = openRestoreBackupSheet;
window.backupNudgeHtml = backupNudgeHtml;
window.bindBackupNudge = bindBackupNudge;
