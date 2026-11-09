// Capa de acceso a IndexedDB. Todo el resto de la app guarda y lee datos
// a traves de las funciones de `DB`, nunca hablando con IndexedDB directamente.

const DB_NAME = "cutfy-db";
const DB_VERSION = 3;

function openDatabase() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = (event) => {
      const db = event.target.result;

      if (!db.objectStoreNames.contains("days")) {
        db.createObjectStore("days", { keyPath: "id" });
      }

      if (!db.objectStoreNames.contains("exercises")) {
        const store = db.createObjectStore("exercises", {
          keyPath: "id",
          autoIncrement: true,
        });
        store.createIndex("byDay", "dayId");
      }

      if (!db.objectStoreNames.contains("sets")) {
        const store = db.createObjectStore("sets", {
          keyPath: "id",
          autoIncrement: true,
        });
        store.createIndex("byExercise", "exerciseId");
        store.createIndex("byExerciseDate", ["exerciseId", "date"]);
      }

      if (!db.objectStoreNames.contains("mealTemplates")) {
        db.createObjectStore("mealTemplates", {
          keyPath: "id",
          autoIncrement: true,
        });
      }

      if (!db.objectStoreNames.contains("mealLogs")) {
        const store = db.createObjectStore("mealLogs", {
          keyPath: "id",
          autoIncrement: true,
        });
        store.createIndex("byDate", "date");
      }

      if (!db.objectStoreNames.contains("bodyWeights")) {
        const store = db.createObjectStore("bodyWeights", {
          keyPath: "id",
          autoIncrement: true,
        });
        store.createIndex("byDate", "date");
      }

      if (!db.objectStoreNames.contains("settings")) {
        db.createObjectStore("settings", { keyPath: "id" });
      }

      if (!db.objectStoreNames.contains("sessions")) {
        const store = db.createObjectStore("sessions", { keyPath: "id" });
        store.createIndex("byDate", "date");
      }

      // v3: registros de cardio (no cuentan como dia de entreno de fuerza).
      if (!db.objectStoreNames.contains("cardio")) {
        const store = db.createObjectStore("cardio", { keyPath: "id", autoIncrement: true });
        store.createIndex("byDate", "date");
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

let dbPromise = null;
function getDB() {
  if (!dbPromise) dbPromise = openDatabase();
  return dbPromise;
}

function reqToPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

// Las series se leen enteras muchas veces al pintar una pantalla (Inicio,
// Hoy, graficas...): se guardan en memoria tras leerlas y se vuelven a leer
// solo cuando se escribe algo en ese almacen. Cada llamada recibe su propia
// copia, para que nadie modifique sin querer lo guardado.
const READ_CACHED = new Set(["sets", "exercises", "sessions"]);
const readCache = new Map();
const copyOf = (v) => (typeof structuredClone === "function" ? structuredClone(v) : JSON.parse(JSON.stringify(v)));
function invalidateRead(store) {
  readCache.delete(store);
}

const DB = {
  async getAll(store) {
    if (READ_CACHED.has(store) && readCache.has(store)) return copyOf(await readCache.get(store));
    const db = await getDB();
    const read = reqToPromise(db.transaction(store).objectStore(store).getAll());
    if (READ_CACHED.has(store)) {
      readCache.set(store, read);
      read.catch(() => invalidateRead(store));
      return copyOf(await read);
    }
    return read;
  },

  async get(store, key) {
    const db = await getDB();
    return reqToPromise(db.transaction(store).objectStore(store).get(key));
  },

  async put(store, value) {
    invalidateRead(store);
    const db = await getDB();
    return reqToPromise(
      db.transaction(store, "readwrite").objectStore(store).put(value)
    );
  },

  async add(store, value) {
    invalidateRead(store);
    const db = await getDB();
    return reqToPromise(
      db.transaction(store, "readwrite").objectStore(store).add(value)
    );
  },

  async delete(store, key) {
    invalidateRead(store);
    const db = await getDB();
    return reqToPromise(
      db.transaction(store, "readwrite").objectStore(store).delete(key)
    );
  },

  async getByIndex(store, indexName, query) {
    const db = await getDB();
    return reqToPromise(
      db.transaction(store).objectStore(store).index(indexName).getAll(query)
    );
  },

  /** Copia de todo (para exportar a un archivo): { store: [registros] }. */
  async exportAll() {
    const db = await getDB();
    const data = {};
    for (const store of db.objectStoreNames) {
      data[store] = await DB.getAll(store);
    }
    return data;
  },

  /** Sustituye todos los datos por los de una copia, en una sola transaccion:
   * si algo falla a medias no se queda nada a medio importar. */
  async replaceAll(data) {
    readCache.clear();
    const db = await getDB();
    const stores = Array.from(db.objectStoreNames);
    const tx = db.transaction(stores, "readwrite");
    for (const store of stores) {
      const os = tx.objectStore(store);
      os.clear();
      for (const record of data[store] || []) os.put(record);
    }
    return new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  },

  /** Todas las series de un ejercicio, ordenadas de mas reciente a mas antigua. */
  async getSetsForExercise(exerciseId) {
    const all = await DB.getByIndex("sets", "byExercise", exerciseId);
    return all.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  },
};

window.DB = DB;
