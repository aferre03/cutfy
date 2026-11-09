// Pagina de rescate (rescate.html): funciona aunque la app no arranque, sin
// usar nada del resto del codigo. Repara (borra la copia sin conexion y el
// service worker y recarga), descarga una copia de los datos leyendo
// IndexedDB directamente y ensena los ultimos errores guardados por la app.

const RESCUE_DB = "cutfy-db";
const ERROR_LOG_KEY = "cutfy-errors";

function rescueErrors() {
  try {
    return JSON.parse(localStorage.getItem(ERROR_LOG_KEY) || "[]");
  } catch (e) {
    return [];
  }
}

/** Todo lo de IndexedDB: { store: [registros] } (o null si no hay datos). */
function rescueReadAll() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(RESCUE_DB);
    req.onerror = () => reject(req.error);
    req.onupgradeneeded = () => {
      // No existia: no hay datos que rescatar (y no se crea nada).
      req.transaction.abort();
      resolve(null);
    };
    req.onsuccess = () => {
      const db = req.result;
      const names = Array.from(db.objectStoreNames);
      if (!names.length) return resolve({ version: db.version, data: {} });
      const tx = db.transaction(names, "readonly");
      const data = {};
      for (const n of names) {
        const r = tx.objectStore(n).getAll();
        r.onsuccess = () => (data[n] = r.result);
      }
      tx.oncomplete = () => resolve({ version: db.version, data });
      tx.onerror = () => reject(tx.error);
    };
  });
}

/** Mismo formato que "Exportar copia" de Ajustes (se puede importar). */
function rescueBackupFile(read) {
  return {
    app: "cutfy-backup",
    version: 1,
    dbVersion: read.version,
    exportedAt: new Date().toISOString(),
    data: read.data,
  };
}

async function rescueRepair() {
  // Cada paso por separado: si uno falla, el otro se hace igual.
  try {
    if ("serviceWorker" in navigator) {
      for (const reg of await navigator.serviceWorker.getRegistrations()) await reg.unregister();
    }
  } catch (e) {
    // sin service worker (o el navegador no deja): seguimos con la cache
  }
  if (window.caches) {
    for (const key of await caches.keys()) await caches.delete(key);
  }
}

async function rescueStatus() {
  const el = document.getElementById("status");
  const parts = [];
  try {
    const read = await rescueReadAll();
    if (!read) parts.push("No hay datos de Cutfy en este navegador.");
    else {
      const sets = (read.data.sets || []).length;
      const days = new Set((read.data.sets || []).map((s) => s.date)).size;
      parts.push(`<span class="ok">✅ Tus datos están aquí:</span> ${sets} series en ${days} días, ${(read.data.bodyWeights || []).length} pesos.`);
    }
  } catch (e) {
    parts.push(`<span class="bad">⚠️ No se pueden leer los datos:</span> ${String(e && e.message)}`);
  }
  const versions = window.caches ? (await caches.keys()).filter((k) => k.startsWith("cutfy-cache-")).map((k) => k.replace("cutfy-cache-", "")) : [];
  parts.push(`Versión guardada en el móvil: ${versions.join(", ") || "ninguna"}.`);
  el.innerHTML = parts.join("<br>");
}

function rescueShowErrors() {
  const list = rescueErrors();
  document.getElementById("errors").textContent = list.length
    ? list.slice(-10).reverse().map((e) => `${e.at} · ${e.text}`).join("\n\n")
    : "Ninguno guardado. 👍";
}

function rescueInit() {
  rescueStatus();
  rescueShowErrors();
  document.getElementById("repair").addEventListener("click", async (ev) => {
    const btn = ev.currentTarget;
    const msg = document.getElementById("repair-msg");
    btn.disabled = true;
    msg.textContent = "Reparando…";
    try {
      await rescueRepair();
      msg.textContent = "✅ Hecho. Abriendo Cutfy…";
      setTimeout(() => location.replace("./?r=" + Date.now()), 600);
    } catch (e) {
      msg.textContent = "⚠️ No se pudo: " + (e && e.message);
      btn.disabled = false;
    }
  });
  document.getElementById("backup").addEventListener("click", async () => {
    const msg = document.getElementById("backup-msg");
    try {
      const read = await rescueReadAll();
      if (!read) {
        msg.textContent = "No hay datos que guardar en este navegador.";
        return;
      }
      const name = `cutfy-copia-rescate-${new Date().toISOString().slice(0, 10)}.json`;
      const blob = new Blob([JSON.stringify(rescueBackupFile(read))], { type: "application/json" });
      const file = new File([blob], name, { type: "application/json" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: "Copia de Cutfy" });
          msg.textContent = "✅ Copia lista.";
          return;
        } catch (e) {
          if (e.name === "AbortError") return;
        }
      }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      msg.textContent = "✅ Copia descargada.";
    } catch (e) {
      msg.textContent = "⚠️ No se pudo: " + (e && e.message);
    }
  });
  document.getElementById("copy-errors").addEventListener("click", async (ev) => {
    const text = document.getElementById("errors").textContent;
    try {
      await navigator.clipboard.writeText(text);
      ev.currentTarget.textContent = "✅ Copiados";
    } catch (e) {
      prompt("Copia los errores:", text);
    }
  });
}

if (document.getElementById("repair")) rescueInit();
