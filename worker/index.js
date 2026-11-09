// Servidor de Cutfy (Cloudflare Worker): sirve la app (archivos estaticos)
// y una pequena API en /api/ para las ligas entre amigos, guardada en D1.
//
// Lo unico que sale del movil de cada uno es: el apodo que use en cada liga
// y, por cada liga en la que este, un resumen de esa temporada (fuerza
// estimada y relativa en los ejercicios de la liga, dias entrenados...; el
// peso corporal no). Ademas, si se activan los avisos, la direccion de avisos
// del movil y la hora a la que acaba el descanso; y las rutinas que alguien
// pasa con un codigo (24 h). El resto de datos sigue solo en el movil.
//
// Identidad sin email: al crear el perfil el servidor da un token secreto
// aleatorio que la app guarda (y que va en la copia de seguridad). Solo se
// guarda su hash.

import { DurableObject } from "cloudflare:workers";

const SEASON_DAYS = 30;
const MAX_TEXT = 300;
const MAX_LEAGUE_NAME = 60;
const MAX_LEAGUE_EXERCISES = 12;
const APP_URL = "https://cutfy.aferre2003.workers.dev";
const NUDGES_PER_MINUTE = 10;
const MAX_BACKUP_CHARS = 1900000; // una fila de D1 admite hasta ~2 MB
const MAX_GROUP_MEMBERS = 12;
const MAX_GROUPS_PER_USER = 20;
const JOINT_MODES = ["all", "start", "middle", "end"];
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sin 0/O/1/I para no confundir

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, nickname TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, created_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS leagues (id TEXT PRIMARY KEY, name TEXT NOT NULL, code TEXT NOT NULL UNIQUE, owner_id TEXT NOT NULL, exercises TEXT NOT NULL, season_no INTEGER NOT NULL, season_start INTEGER NOT NULL, season_end INTEGER NOT NULL, created_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS members (league_id TEXT NOT NULL, user_id TEXT NOT NULL, joined_at INTEGER NOT NULL, PRIMARY KEY (league_id, user_id))`,
  `CREATE TABLE IF NOT EXISTS stats (league_id TEXT NOT NULL, user_id TEXT NOT NULL, season_no INTEGER NOT NULL, data TEXT NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY (league_id, user_id, season_no))`,
  `CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY AUTOINCREMENT, league_id TEXT NOT NULL, user_id TEXT NOT NULL, text TEXT NOT NULL, created_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS nudges (id INTEGER PRIMARY KEY AUTOINCREMENT, league_id TEXT NOT NULL, from_id TEXT NOT NULL, to_id TEXT NOT NULL, text TEXT NOT NULL, created_at INTEGER NOT NULL, seen INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS seasons (league_id TEXT NOT NULL, season_no INTEGER NOT NULL, season_start INTEGER NOT NULL, season_end INTEGER NOT NULL, results TEXT NOT NULL, PRIMARY KEY (league_id, season_no))`,
  `CREATE INDEX IF NOT EXISTS idx_messages_league ON messages (league_id, id)`,
  `CREATE INDEX IF NOT EXISTS idx_nudges_to ON nudges (to_id, seen)`,
  // Notificaciones push: a que moviles avisar y que les toca mostrar.
  `CREATE TABLE IF NOT EXISTS push_subs (endpoint TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS push_queue (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL, url TEXT, created_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
  // Rutinas para pasar de un dispositivo a otro con un codigo (24 h).
  `CREATE TABLE IF NOT EXISTS routine_codes (code TEXT PRIMARY KEY, text TEXT NOT NULL, created_at INTEGER NOT NULL)`,
  // Copias de seguridad CIFRADAS en el movil: el servidor solo guarda un
  // bloque ilegible; la clave es el codigo de recuperacion, que no sale del movil.
  `CREATE TABLE IF NOT EXISTS backups (id TEXT PRIMARY KEY, data TEXT NOT NULL, updated_at INTEGER NOT NULL)`,
  // Grupos de entreno: calendario conjunto y sesiones juntos. Se guarda la
  // disponibilidad (dias de la semana + excepciones) y un resumen de la
  // rutina (dias, musculos y nombres de ejercicios; nada de pesos).
  `CREATE TABLE IF NOT EXISTS train_groups (id TEXT PRIMARY KEY, name TEXT NOT NULL, code TEXT NOT NULL UNIQUE, owner_id TEXT NOT NULL, created_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS train_group_members (group_id TEXT NOT NULL, user_id TEXT NOT NULL, nickname TEXT NOT NULL, availability TEXT NOT NULL, routine TEXT NOT NULL, joined_at INTEGER NOT NULL, PRIMARY KEY (group_id, user_id))`,
  `CREATE TABLE IF NOT EXISTS train_sessions (id TEXT PRIMARY KEY, group_id TEXT NOT NULL, date TEXT NOT NULL, mode TEXT NOT NULL, created_by TEXT NOT NULL, responses TEXT NOT NULL, created_at INTEGER NOT NULL, UNIQUE (group_id, date))`,
  `CREATE INDEX IF NOT EXISTS idx_tgm_user ON train_group_members (user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_push_subs_user ON push_subs (user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_push_queue_user ON push_queue (user_id, id)`,
];

let schemaReady = null;
function ensureSchema(db) {
  if (!schemaReady) {
    schemaReady = db
      .batch(SCHEMA.map((sql) => db.prepare(sql)))
      // Apodo por liga (anadido despues): si la columna ya existe, falla y se ignora.
      .then(() => db.prepare("ALTER TABLE members ADD COLUMN nickname TEXT").run().catch(() => {}))
      // Admins (role = "admin") y en que ejercicios compite cada uno (JSON; null = todos).
      .then(() => db.prepare("ALTER TABLE members ADD COLUMN role TEXT").run().catch(() => {}))
      .then(() => db.prepare("ALTER TABLE members ADD COLUMN exercises TEXT").run().catch(() => {}))
      // Etiqueta del aviso (p.ej. el de descanso sustituye al anterior).
      .then(() => db.prepare("ALTER TABLE push_queue ADD COLUMN tag TEXT").run().catch(() => {}))
      // Privacidad: el peso corporal guardado antes se cambia por la fuerza relativa.
      .then(() => stripBodyWeights(db))
      .catch((e) => {
        schemaReady = null;
        throw e;
      });
  }
  return schemaReady;
}

/** Una vez: quita el peso corporal (bw) de los resumenes y temporadas ya
 * guardados, dejando la fuerza relativa calculada. */
async function stripBodyWeights(db) {
  const stats = await db.prepare(`SELECT league_id, user_id, season_no, data FROM stats WHERE data LIKE '%"bw"%'`).all();
  for (const r of stats.results) {
    await db
      .prepare("UPDATE stats SET data = ? WHERE league_id = ? AND user_id = ? AND season_no = ?")
      .bind(JSON.stringify(cleanStats(JSON.parse(r.data))), r.league_id, r.user_id, r.season_no)
      .run();
  }
  const seasons = await db.prepare(`SELECT league_id, season_no, results FROM seasons WHERE results LIKE '%"bw"%'`).all();
  for (const s of seasons.results) {
    const results = JSON.parse(s.results).map((r) => ({ ...r, data: cleanStats(r.data || {}) }));
    await db.prepare("UPDATE seasons SET results = ? WHERE league_id = ? AND season_no = ?").bind(JSON.stringify(results), s.league_id, s.season_no).run();
  }
}

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

function randomId(bytes = 16) {
  const buf = crypto.getRandomValues(new Uint8Array(bytes));
  return [...buf].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function randomCode(len = 8) {
  const buf = crypto.getRandomValues(new Uint8Array(len));
  return [...buf].map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
}

async function sha256(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function cleanText(value, max = MAX_TEXT) {
  const text = String(value ?? "").trim().slice(0, max);
  if (!text) throw new HttpError(400, "Texto vacío");
  return text;
}

function cleanExercises(list) {
  if (!Array.isArray(list)) throw new HttpError(400, "Ejercicios no válidos");
  const names = [...new Set(list.map((n) => String(n).trim().slice(0, 80)).filter(Boolean))].slice(0, MAX_LEAGUE_EXERCISES);
  if (!names.length) throw new HttpError(400, "Elige al menos un ejercicio");
  return names;
}

async function readJson(request) {
  try {
    return await request.json();
  } catch {
    throw new HttpError(400, "JSON no válido");
  }
}

// --- Grupos de entreno ---
function cleanAvailability(a) {
  const weekly = Array.isArray(a?.weekly) ? [...new Set(a.weekly.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort() : [];
  const exceptions = {};
  for (const [date, v] of Object.entries(a?.exceptions || {}).slice(0, 120)) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(date)) exceptions[date] = Boolean(v);
  }
  return { weekly, exceptions };
}

function cleanRoutine(r) {
  const str = (v, n) => String(v ?? "").slice(0, n);
  const days = (Array.isArray(r?.days) ? r.days : []).slice(0, 8).map((d) => ({
    id: str(d.id, 40),
    label: str(d.label, 40),
    groups: (Array.isArray(d.groups) ? d.groups : []).slice(0, 20).map((g) => str(g, 30)),
    exercises: (Array.isArray(d.exercises) ? d.exercises : []).slice(0, 15).map((e) => ({
      name: str(e.name, 80),
      sets: Math.min(10, Math.max(0, Math.round(Number(e.sets) || 0))),
      rest: Math.min(600, Math.max(0, Math.round(Number(e.rest) || 0))),
      groups: (Array.isArray(e.groups) ? e.groups : []).slice(0, 6).map((g) => str(g, 30)),
    })),
  }));
  return { days };
}

function cleanResponse(r) {
  const answer = r?.answer === "no" ? "no" : "yes";
  return { answer, dayId: String(r?.dayId ?? "").slice(0, 40) || null, dayLabel: String(r?.dayLabel ?? "").slice(0, 40) || null, at: Date.now() };
}

async function requireGroupMember(db, groupId, userId) {
  const group = await db.prepare("SELECT * FROM train_groups WHERE id = ?").bind(groupId).first();
  if (!group) throw new HttpError(404, "Grupo no encontrado");
  const me = await db.prepare("SELECT * FROM train_group_members WHERE group_id = ? AND user_id = ?").bind(groupId, userId).first();
  if (!me) throw new HttpError(403, "No estás en este grupo");
  return { group, me };
}

async function groupDetail(db, group, userId) {
  const since = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const [members, sessions] = await Promise.all([
    db.prepare("SELECT user_id, nickname, availability, routine, joined_at FROM train_group_members WHERE group_id = ? ORDER BY joined_at").bind(group.id).all(),
    db.prepare("SELECT * FROM train_sessions WHERE group_id = ? AND date >= ? ORDER BY date").bind(group.id, since).all(),
  ]);
  return {
    group: { id: group.id, name: group.name, code: group.code, isOwner: group.owner_id === userId },
    me: userId,
    members: members.results.map((m) => ({ id: m.user_id, nickname: m.nickname, availability: JSON.parse(m.availability), routine: JSON.parse(m.routine) })),
    sessions: sessions.results.map((s) => ({ id: s.id, date: s.date, mode: s.mode, createdBy: s.created_by, responses: JSON.parse(s.responses) })),
  };
}

/** Sale del grupo (si era el creador, pasa al mas antiguo; si no queda nadie, se borra). */
async function leaveGroup(db, groupId, userId) {
  await db.prepare("DELETE FROM train_group_members WHERE group_id = ? AND user_id = ?").bind(groupId, userId).run();
  const next = await db.prepare("SELECT user_id FROM train_group_members WHERE group_id = ? ORDER BY joined_at LIMIT 1").bind(groupId).first();
  if (!next) {
    await db.batch([db.prepare("DELETE FROM train_sessions WHERE group_id = ?").bind(groupId), db.prepare("DELETE FROM train_groups WHERE id = ?").bind(groupId)]);
    return;
  }
  await db.prepare("UPDATE train_groups SET owner_id = ? WHERE id = ? AND owner_id = ?").bind(next.user_id, groupId, userId).run();
  // Sus respuestas en las sesiones dejan de contar.
  for (const s of (await db.prepare("SELECT id, responses FROM train_sessions WHERE group_id = ?").bind(groupId).all()).results) {
    const r = JSON.parse(s.responses);
    if (r[userId]) {
      delete r[userId];
      await db.prepare("UPDATE train_sessions SET responses = ? WHERE id = ?").bind(JSON.stringify(r), s.id).run();
    }
  }
}

async function requireUser(request, db) {
  const auth = request.headers.get("authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!token) throw new HttpError(401, "Falta el perfil");
  const user = await db.prepare("SELECT id, nickname FROM users WHERE token_hash = ?").bind(await sha256(token)).first();
  if (!user) throw new HttpError(401, "Perfil no encontrado");
  return user;
}

async function requireMember(db, leagueId, userId) {
  const league = await db.prepare("SELECT * FROM leagues WHERE id = ?").bind(leagueId).first();
  if (!league) throw new HttpError(404, "Liga no encontrada");
  const member = await db
    .prepare("SELECT user_id, role, exercises, nickname FROM members WHERE league_id = ? AND user_id = ?")
    .bind(leagueId, userId)
    .first();
  if (!member) throw new HttpError(403, "No estás en esta liga");
  league.me = member;
  return league;
}

/** Si la temporada ha terminado, guarda la clasificacion final y empieza
 * otra (las que hagan falta si nadie ha abierto la liga en meses). */
async function rollSeason(db, league) {
  const now = Date.now();
  let changed = false;
  while (league.season_end <= now) {
    const rows = await db
      .prepare(
        `SELECT s.user_id, COALESCE(m.nickname, u.nickname) AS nickname, s.data FROM stats s JOIN users u ON u.id = s.user_id
         LEFT JOIN members m ON m.league_id = s.league_id AND m.user_id = s.user_id
         WHERE s.league_id = ? AND s.season_no = ?`
      )
      .bind(league.id, league.season_no)
      .all();
    const results = rows.results.map((r) => ({ userId: r.user_id, nickname: r.nickname, data: JSON.parse(r.data) }));
    await db
      .prepare("INSERT OR REPLACE INTO seasons (league_id, season_no, season_start, season_end, results) VALUES (?, ?, ?, ?, ?)")
      .bind(league.id, league.season_no, league.season_start, league.season_end, JSON.stringify(results))
      .run();
    league.season_no += 1;
    league.season_start = league.season_end;
    league.season_end = league.season_start + SEASON_DAYS * 86400000;
    changed = true;
  }
  if (changed) {
    await db
      .prepare("UPDATE leagues SET season_no = ?, season_start = ?, season_end = ? WHERE id = ?")
      .bind(league.season_no, league.season_start, league.season_end, league.id)
      .run();
  }
  return league;
}

/** Borra lo de un usuario en una liga: sus resumenes, sus mensajes, sus
 * toques y su fila en las clasificaciones de temporadas pasadas. Si era quien
 * la creo, la liga pasa al miembro mas antiguo; si no queda nadie, se borra
 * entera. Devuelve true si la liga se ha borrado. */
async function removeFromLeague(db, league, userId) {
  if (userId === league.owner_id) {
    const next = await db
      .prepare("SELECT user_id FROM members WHERE league_id = ? AND user_id != ? ORDER BY joined_at LIMIT 1")
      .bind(league.id, userId)
      .first();
    if (!next) {
      await db.batch(
        ["leagues WHERE id", "members WHERE league_id", "stats WHERE league_id", "messages WHERE league_id", "nudges WHERE league_id", "seasons WHERE league_id"].map(
          (t) => db.prepare(`DELETE FROM ${t} = ?`).bind(league.id)
        )
      );
      return true;
    }
    await db.prepare("UPDATE leagues SET owner_id = ? WHERE id = ?").bind(next.user_id, league.id).run();
  }
  await db.batch([
    db.prepare("DELETE FROM members WHERE league_id = ? AND user_id = ?").bind(league.id, userId),
    db.prepare("DELETE FROM stats WHERE league_id = ? AND user_id = ?").bind(league.id, userId),
    db.prepare("DELETE FROM messages WHERE league_id = ? AND user_id = ?").bind(league.id, userId),
    db.prepare("DELETE FROM nudges WHERE league_id = ? AND (from_id = ? OR to_id = ?)").bind(league.id, userId, userId),
  ]);
  const seasons = await db.prepare("SELECT season_no, results FROM seasons WHERE league_id = ?").bind(league.id).all();
  for (const s of seasons.results) {
    const results = JSON.parse(s.results);
    const kept = results.filter((r) => r.userId !== userId);
    if (kept.length !== results.length) {
      await db
        .prepare("UPDATE seasons SET results = ? WHERE league_id = ? AND season_no = ?")
        .bind(JSON.stringify(kept), league.id, s.season_no)
        .run();
    }
  }
  return false;
}

/** Lo que se guarda de cada uno: sin peso corporal. Las apps antiguas aun
 * mandan el peso (bw): se usa para calcular la fuerza relativa y se descarta. */
function cleanStats(stats) {
  const out = { ex: {} };
  if (Number.isFinite(stats.trainedDays)) out.trainedDays = stats.trainedDays;
  if (typeof stats.lastTrained === "string") out.lastTrained = stats.lastTrained.slice(0, 10);
  for (const [name, e] of Object.entries(stats.ex || {}).slice(0, MAX_LEAGUE_EXERCISES)) {
    if (!e || !Number.isFinite(e.best)) continue;
    const rel = Number.isFinite(e.rel) ? e.rel : stats.bw > 0 ? e.best / stats.bw : null;
    out.ex[String(name).slice(0, 80)] = {
      best: e.best,
      base: Number.isFinite(e.base) ? e.base : 0,
      ...(rel !== null ? { rel: Math.round(rel * 1000) / 1000 } : {}),
    };
  }
  return out;
}

// --- Notificaciones push (Web Push con VAPID) --------------------------------
// El servidor avisa al movil aunque la app este cerrada (en iPhone, si esta
// anadida a la pantalla de inicio). El aviso va vacio, sin datos: al llegar,
// el service worker pide al servidor el texto (GET /api/push/pending) con su
// clave. Asi no hace falta cifrar nada y ningun dato pasa por Apple o Google.
// Las claves VAPID se crean solas la primera vez y se guardan en la tabla meta.

function b64url(bytes) {
  let s = "";
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

let vapidCache = null;
async function vapidKeys(db) {
  if (vapidCache) return vapidCache;
  let row = await db.prepare("SELECT value FROM meta WHERE key = 'vapid'").first();
  if (!row) {
    const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
    const value = JSON.stringify({
      publicKey: b64url(await crypto.subtle.exportKey("raw", pair.publicKey)),
      privateJwk: await crypto.subtle.exportKey("jwk", pair.privateKey),
    });
    await db.prepare("INSERT OR IGNORE INTO meta (key, value) VALUES ('vapid', ?)").bind(value).run();
    row = await db.prepare("SELECT value FROM meta WHERE key = 'vapid'").first();
  }
  const { publicKey, privateJwk } = JSON.parse(row.value);
  const privateKey = await crypto.subtle.importKey("jwk", privateJwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  vapidCache = { publicKey, privateKey };
  return vapidCache;
}

async function vapidHeader(db, endpoint) {
  const { publicKey, privateKey } = await vapidKeys(db);
  const enc = (obj) => b64url(new TextEncoder().encode(JSON.stringify(obj)));
  const unsigned = `${enc({ typ: "JWT", alg: "ES256" })}.${enc({
    aud: new URL(endpoint).origin,
    exp: Math.floor(Date.now() / 1000) + 12 * 3600,
    sub: APP_URL,
  })}`;
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, privateKey, new TextEncoder().encode(unsigned));
  return `vapid t=${unsigned}.${b64url(sig)}, k=${publicKey}`;
}

/** Deja el aviso en la cola de cada usuario y despierta sus moviles. */
async function notifyUsers(db, userIds, title, body, url = "./", tag = null) {
  const ids = [...new Set(userIds)];
  if (!ids.length) return;
  const now = Date.now();
  await db.batch(ids.map((id) => db.prepare("INSERT INTO push_queue (user_id, title, body, url, tag, created_at) VALUES (?, ?, ?, ?, ?, ?)").bind(id, title, body, url, tag, now)));
  const subs = await db
    .prepare(`SELECT endpoint FROM push_subs WHERE user_id IN (${ids.map(() => "?").join(",")})`)
    .bind(...ids)
    .all();
  await Promise.all(
    subs.results.map(async ({ endpoint }) => {
      try {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: { authorization: await vapidHeader(db, endpoint), ttl: "86400", urgency: "high", "content-length": "0" },
        });
        // Suscripcion caducada o anulada: fuera.
        if (res.status === 404 || res.status === 410) await db.prepare("DELETE FROM push_subs WHERE endpoint = ?").bind(endpoint).run();
      } catch (e) {
        // el servicio de avisos no responde: se reintentara con el siguiente
      }
    })
  );
}

function isAdmin(league, member) {
  return league.owner_id === member?.user_id || member?.role === "admin";
}

function leagueSummary(league, userId, myNickname, me = league.me) {
  const admin = league.owner_id === userId || me?.role === "admin";
  return {
    id: league.id,
    name: league.name,
    code: admin ? league.code : undefined,
    isOwner: league.owner_id === userId,
    isAdmin: admin,
    myExercises: me?.exercises ? JSON.parse(me.exercises) : null,
    exercises: JSON.parse(league.exercises),
    seasonNo: league.season_no,
    seasonStart: league.season_start,
    seasonEnd: league.season_end,
    myNickname: myNickname ?? league.my_nickname ?? null,
  };
}

async function handleApi(request, env, path, ctx) {
  const db = env.DB;
  // Los avisos push se mandan despues de responder (no hacen esperar a nadie).
  const later = (promise) => (ctx ? ctx.waitUntil(promise.catch(() => {})) : promise.catch(() => {}));
  await ensureSchema(db);
  const method = request.method;
  const parts = path.split("/").filter(Boolean); // ["api", ...]

  // POST /api/profile -> crea perfil
  if (parts[1] === "profile" && parts.length === 2) {
    if (method === "POST") {
      const body = await readJson(request);
      const nickname = cleanText(body.nickname, 24);
      const id = randomId(8);
      const token = randomId(32);
      await db
        .prepare("INSERT INTO users (id, nickname, token_hash, created_at) VALUES (?, ?, ?, ?)")
        .bind(id, nickname, await sha256(token), Date.now())
        .run();
      return json({ id, nickname, token });
    }
    if (method === "PATCH") {
      const user = await requireUser(request, db);
      const body = await readJson(request);
      const nickname = cleanText(body.nickname, 24);
      await db.prepare("UPDATE users SET nickname = ? WHERE id = ?").bind(nickname, user.id).run();
      return json({ id: user.id, nickname });
    }
  }

  // --- Rutinas con codigo (sin perfil: p.ej. escrita en el ordenador) ---
  // POST /api/routines {text} -> codigo de 24 h
  if (parts[1] === "routines" && parts.length === 2 && method === "POST") {
    const body = await readJson(request);
    const text = String(body.text || "").slice(0, 20000);
    if (!text.trim()) throw new HttpError(400, "La rutina está vacía");
    await db.prepare("DELETE FROM routine_codes WHERE created_at < ?").bind(Date.now() - 86400000).run();
    const code = randomCode(6);
    await db.prepare("INSERT INTO routine_codes (code, text, created_at) VALUES (?, ?, ?)").bind(code, text, Date.now()).run();
    return json({ code });
  }
  // GET /api/routines/:code -> el texto de la rutina
  if (parts[1] === "routines" && parts[2] && method === "GET") {
    const row = await db
      .prepare("SELECT text FROM routine_codes WHERE code = ? AND created_at > ?")
      .bind(parts[2].toUpperCase(), Date.now() - 86400000)
      .first();
    if (!row) throw new HttpError(404, "Código no válido o caducado (duran 24 horas)");
    return json({ text: row.text });
  }

  // --- Copia cifrada (sin perfil) ---
  // PUT/GET/DELETE /api/backup/:id. El id sale del codigo de recuperacion
  // (un hash: no sirve para descifrar). Las de mas de 1 ano sin tocar se borran.
  if (parts[1] === "backup" && parts.length === 3) {
    const id = parts[2];
    if (!/^[0-9a-f]{64}$/.test(id)) throw new HttpError(400, "Copia no válida");
    if (method === "PUT") {
      const body = await readJson(request);
      const data = String(body.data || "");
      if (!data || data.length > MAX_BACKUP_CHARS) throw new HttpError(413, "La copia es demasiado grande");
      if (!/^[A-Za-z0-9+/=]+$/.test(data)) throw new HttpError(400, "Copia no válida");
      const now = Date.now();
      await db.batch([
        db.prepare("INSERT INTO backups (id, data, updated_at) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at").bind(id, data, now),
        db.prepare("DELETE FROM backups WHERE updated_at < ?").bind(now - 365 * 86400000),
      ]);
      return json({ updatedAt: now });
    }
    if (method === "GET") {
      const row = await db.prepare("SELECT data, updated_at FROM backups WHERE id = ?").bind(id).first();
      if (!row) throw new HttpError(404, "No hay ninguna copia con ese código. Revisa que esté bien escrito.");
      return json({ data: row.data, updatedAt: row.updated_at });
    }
    if (method === "DELETE") {
      await db.prepare("DELETE FROM backups WHERE id = ?").bind(id).run();
      return json({ ok: true });
    }
  }

  const user = await requireUser(request, db);

  // DELETE /api/profile -> borrar todo lo mio del servidor (sale de todas las
  // ligas, se borran sus datos, mensajes y toques, y el perfil).
  if (parts[1] === "profile" && parts.length === 2 && method === "DELETE") {
    const leagues = await db.prepare("SELECT l.* FROM leagues l JOIN members m ON m.league_id = l.id WHERE m.user_id = ?").bind(user.id).all();
    for (const l of leagues.results) await removeFromLeague(db, l, user.id);
    for (const g of (await db.prepare("SELECT group_id FROM train_group_members WHERE user_id = ?").bind(user.id).all()).results) {
      await leaveGroup(db, g.group_id, user.id);
    }
    await db.batch([
      db.prepare("DELETE FROM nudges WHERE from_id = ? OR to_id = ?").bind(user.id, user.id),
      db.prepare("DELETE FROM stats WHERE user_id = ?").bind(user.id),
      db.prepare("DELETE FROM messages WHERE user_id = ?").bind(user.id),
      db.prepare("DELETE FROM push_subs WHERE user_id = ?").bind(user.id),
      db.prepare("DELETE FROM push_queue WHERE user_id = ?").bind(user.id),
      db.prepare("DELETE FROM users WHERE id = ?").bind(user.id),
    ]);
    return json({ ok: true });
  }

  // --- Avisos push ---
  // GET /api/push/key -> clave publica para suscribirse
  if (parts[1] === "push" && parts[2] === "key" && method === "GET") {
    return json({ publicKey: (await vapidKeys(db)).publicKey });
  }
  // POST /api/push/subscribe {endpoint} -> este movil quiere avisos
  if (parts[1] === "push" && parts[2] === "subscribe" && method === "POST") {
    const body = await readJson(request);
    const endpoint = String(body.endpoint || "");
    if (!/^https:\/\//.test(endpoint) || endpoint.length > 1000) throw new HttpError(400, "Suscripción no válida");
    await db.prepare("INSERT OR REPLACE INTO push_subs (endpoint, user_id, created_at) VALUES (?, ?, ?)").bind(endpoint, user.id, Date.now()).run();
    return json({ ok: true });
  }
  // POST /api/push/unsubscribe {endpoint}
  if (parts[1] === "push" && parts[2] === "unsubscribe" && method === "POST") {
    const body = await readJson(request);
    await db.prepare("DELETE FROM push_subs WHERE endpoint = ? AND user_id = ?").bind(String(body.endpoint || ""), user.id).run();
    return json({ ok: true });
  }
  // POST /api/push/rest {at} o {cancel: true} -> avisar cuando acabe el
  // descanso aunque la app este cerrada (lo programa un Durable Object con
  // una alarma a esa hora; uno por persona, el nuevo sustituye al anterior).
  if (parts[1] === "push" && parts[2] === "rest" && method === "POST") {
    const body = await readJson(request);
    const at = Number(body.at);
    if (!body.cancel && !(at > Date.now() - 5000 && at < Date.now() + 30 * 60000)) throw new HttpError(400, "Hora no válida");
    if (!env.REST_TIMERS) return json({ ok: false });
    const stub = env.REST_TIMERS.get(env.REST_TIMERS.idFromName(user.id));
    await stub.fetch("https://rest/", { method: "POST", body: JSON.stringify({ userId: user.id, at, cancel: !!body.cancel }) });
    return json({ ok: true });
  }

  // GET /api/push/pending -> el aviso mas antiguo por mostrar (y se borra).
  // Uno por cada push: asi cada aviso que llega al movil tiene su texto.
  if (parts[1] === "push" && parts[2] === "pending" && method === "GET") {
    await db.prepare("DELETE FROM push_queue WHERE created_at < ?").bind(Date.now() - 86400000).run();
    const item = await db.prepare("SELECT id, title, body, url, tag FROM push_queue WHERE user_id = ? ORDER BY id LIMIT 1").bind(user.id).first();
    if (item) await db.prepare("DELETE FROM push_queue WHERE id = ?").bind(item.id).run();
    return json(item ? { title: item.title, body: item.body, url: item.url, tag: item.tag } : null);
  }

  // GET /api/profile/export -> todo lo que hay de mi en el servidor
  if (parts[1] === "profile" && parts[2] === "export" && method === "GET") {
    const groups = await db
      .prepare("SELECT m.group_id, g.name AS group_name, m.nickname, m.availability, m.routine, m.joined_at FROM train_group_members m JOIN train_groups g ON g.id = m.group_id WHERE m.user_id = ?")
      .bind(user.id)
      .all();
    const [u, members, stats, messages, nudges] = await Promise.all([
      db.prepare("SELECT id, nickname, created_at FROM users WHERE id = ?").bind(user.id).first(),
      db.prepare("SELECT m.league_id, l.name AS league_name, m.nickname, m.joined_at FROM members m JOIN leagues l ON l.id = m.league_id WHERE m.user_id = ?").bind(user.id).all(),
      db.prepare("SELECT league_id, season_no, data, updated_at FROM stats WHERE user_id = ?").bind(user.id).all(),
      db.prepare("SELECT league_id, text, created_at FROM messages WHERE user_id = ?").bind(user.id).all(),
      db.prepare("SELECT league_id, from_id, to_id, text, created_at FROM nudges WHERE from_id = ? OR to_id = ?").bind(user.id, user.id).all(),
    ]);
    return json({
      exportedAt: new Date().toISOString(),
      profile: u,
      leagues: members.results,
      stats: stats.results.map((s) => ({ ...s, data: JSON.parse(s.data) })),
      messages: messages.results,
      nudges: nudges.results,
      groups: groups.results.map((g) => ({ ...g, availability: JSON.parse(g.availability), routine: JSON.parse(g.routine) })),
    });
  }

  // --- Grupos de entreno ---
  if (parts[1] === "groups") {
    // GET /api/groups -> mis grupos
    if (parts.length === 2 && method === "GET") {
      const rows = await db
        .prepare(
          `SELECT g.id, g.name, (SELECT COUNT(*) FROM train_group_members x WHERE x.group_id = g.id) AS members
           FROM train_groups g JOIN train_group_members m ON m.group_id = g.id WHERE m.user_id = ? ORDER BY m.joined_at`
        )
        .bind(user.id)
        .all();
      return json(rows.results);
    }
    // POST /api/groups {name, nickname} -> crear
    if (parts.length === 2 && method === "POST") {
      const body = await readJson(request);
      const mine = await db.prepare("SELECT COUNT(*) AS n FROM train_group_members WHERE user_id = ?").bind(user.id).first();
      if (mine.n >= MAX_GROUPS_PER_USER) throw new HttpError(400, "Ya estás en demasiados grupos");
      const id = randomId(8);
      const code = randomCode(8);
      const now = Date.now();
      await db.batch([
        db.prepare("INSERT INTO train_groups (id, name, code, owner_id, created_at) VALUES (?, ?, ?, ?, ?)").bind(id, cleanText(body.name, MAX_LEAGUE_NAME), code, user.id, now),
        db.prepare("INSERT INTO train_group_members (group_id, user_id, nickname, availability, routine, joined_at) VALUES (?, ?, ?, ?, ?, ?)")
          .bind(id, user.id, cleanText(body.nickname || user.nickname, 24), JSON.stringify(cleanAvailability(body.availability)), JSON.stringify(cleanRoutine(body.routine)), now),
      ]);
      return json(await groupDetail(db, { id, name: body.name, code, owner_id: user.id }, user.id));
    }
    // GET /api/groups/preview?code= -> nombre antes de unirse
    if (parts[2] === "preview" && method === "GET") {
      const code = String(new URL(request.url).searchParams.get("code") || "").toUpperCase();
      const g = await db.prepare("SELECT id, name FROM train_groups WHERE code = ?").bind(code).first();
      if (!g) throw new HttpError(404, "Código no válido");
      const n = await db.prepare("SELECT COUNT(*) AS n FROM train_group_members WHERE group_id = ?").bind(g.id).first();
      return json({ name: g.name, members: n.n });
    }
    // POST /api/groups/join {code, nickname, availability, routine}
    if (parts[2] === "join" && method === "POST") {
      const body = await readJson(request);
      const g = await db.prepare("SELECT * FROM train_groups WHERE code = ?").bind(String(body.code || "").toUpperCase()).first();
      if (!g) throw new HttpError(404, "Código no válido");
      const n = await db.prepare("SELECT COUNT(*) AS n FROM train_group_members WHERE group_id = ?").bind(g.id).first();
      const already = await db.prepare("SELECT 1 FROM train_group_members WHERE group_id = ? AND user_id = ?").bind(g.id, user.id).first();
      if (!already) {
        if (n.n >= MAX_GROUP_MEMBERS) throw new HttpError(400, "El grupo está lleno");
        const nickname = cleanText(body.nickname || user.nickname, 24);
        await db
          .prepare("INSERT INTO train_group_members (group_id, user_id, nickname, availability, routine, joined_at) VALUES (?, ?, ?, ?, ?, ?)")
          .bind(g.id, user.id, nickname, JSON.stringify(cleanAvailability(body.availability)), JSON.stringify(cleanRoutine(body.routine)), Date.now())
          .run();
        const others = (await db.prepare("SELECT user_id FROM train_group_members WHERE group_id = ? AND user_id != ?").bind(g.id, user.id).all()).results.map((r) => r.user_id);
        later(notifyUsers(db, others, `👥 ${nickname} se ha unido a ${g.name}`, "Marca tu disponibilidad para entrenar juntos.", "./"));
      }
      return json(await groupDetail(db, g, user.id));
    }
    const gid = parts[2];
    if (gid && parts.length >= 3) {
      const { group, me } = await requireGroupMember(db, gid, user.id);
      // GET /api/groups/:id
      if (parts.length === 3 && method === "GET") return json(await groupDetail(db, group, user.id));
      // PATCH /api/groups/:id/me {nickname?, availability?, routine?}
      if (parts[3] === "me" && method === "PATCH") {
        const body = await readJson(request);
        await db
          .prepare("UPDATE train_group_members SET nickname = ?, availability = ?, routine = ? WHERE group_id = ? AND user_id = ?")
          .bind(
            body.nickname !== undefined ? cleanText(body.nickname, 24) : me.nickname,
            body.availability !== undefined ? JSON.stringify(cleanAvailability(body.availability)) : me.availability,
            body.routine !== undefined ? JSON.stringify(cleanRoutine(body.routine)) : me.routine,
            gid,
            user.id
          )
          .run();
        return json(await groupDetail(db, group, user.id));
      }
      // POST /api/groups/:id/leave
      if (parts[3] === "leave" && method === "POST") {
        await leaveGroup(db, gid, user.id);
        return json({ ok: true });
      }
      // POST /api/groups/:id/sessions {date, mode, dayId, dayLabel} -> proponer
      if (parts[3] === "sessions" && parts.length === 4 && method === "POST") {
        const body = await readJson(request);
        const date = String(body.date || "");
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new HttpError(400, "Fecha no válida");
        const mode = JOINT_MODES.includes(body.mode) ? body.mode : "all";
        const existing = await db.prepare("SELECT * FROM train_sessions WHERE group_id = ? AND date = ?").bind(gid, date).first();
        const responses = existing ? JSON.parse(existing.responses) : {};
        responses[user.id] = cleanResponse({ answer: "yes", dayId: body.dayId, dayLabel: body.dayLabel });
        if (existing) {
          await db.prepare("UPDATE train_sessions SET mode = ?, responses = ? WHERE id = ?").bind(mode, JSON.stringify(responses), existing.id).run();
        } else {
          await db
            .prepare("INSERT INTO train_sessions (id, group_id, date, mode, created_by, responses, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
            .bind(randomId(8), gid, date, mode, user.id, JSON.stringify(responses), Date.now())
            .run();
          const others = (await db.prepare("SELECT user_id FROM train_group_members WHERE group_id = ? AND user_id != ?").bind(gid, user.id).all()).results.map((r) => r.user_id);
          later(notifyUsers(db, others, `👥 ${me.nickname} propone entrenar juntos`, `${date} · ${group.name}. Entra para decir si vas.`, "./"));
        }
        return json(await groupDetail(db, group, user.id));
      }
      // POST /api/groups/:id/sessions/:sid/move {date} -> mover a otro dia
      // (percances): se queda solo quien la mueve y los demas vuelven a confirmar.
      if (parts[3] === "sessions" && parts[4] && parts[5] === "move" && method === "POST") {
        const body = await readJson(request);
        const date = String(body.date || "");
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new HttpError(400, "Fecha no válida");
        const s = await db.prepare("SELECT * FROM train_sessions WHERE id = ? AND group_id = ?").bind(parts[4], gid).first();
        if (!s) throw new HttpError(404, "Sesión no encontrada");
        if (s.date !== date) {
          const taken = await db.prepare("SELECT 1 FROM train_sessions WHERE group_id = ? AND date = ?").bind(gid, date).first();
          if (taken) throw new HttpError(400, "Ese día ya hay otra sesión");
          const old = JSON.parse(s.responses);
          const responses = { [user.id]: { ...(old[user.id] || cleanResponse({})), answer: "yes", at: Date.now() } };
          await db.prepare("UPDATE train_sessions SET date = ?, responses = ? WHERE id = ?").bind(date, JSON.stringify(responses), s.id).run();
          const others = Object.keys(old).filter((id) => id !== user.id);
          later(notifyUsers(db, others, `📅 ${me.nickname} ha movido la sesión`, `Del ${s.date} al ${date} · ${group.name}. Entra para confirmar si vas.`, "./"));
        }
        return json(await groupDetail(db, group, user.id));
      }
      // POST /api/groups/:id/sessions/:sid {answer, dayId?, dayLabel?, mode?} -> responder
      if (parts[3] === "sessions" && parts[4] && parts.length === 5 && method === "POST") {
        const body = await readJson(request);
        const s = await db.prepare("SELECT * FROM train_sessions WHERE id = ? AND group_id = ?").bind(parts[4], gid).first();
        if (!s) throw new HttpError(404, "Sesión no encontrada");
        const responses = JSON.parse(s.responses);
        responses[user.id] = cleanResponse(body);
        const mode = JOINT_MODES.includes(body.mode) ? body.mode : s.mode;
        await db.prepare("UPDATE train_sessions SET responses = ?, mode = ? WHERE id = ?").bind(JSON.stringify(responses), mode, s.id).run();
        // Avisa a los que van (si alguien se borra por un percance, lo saben).
        const others = Object.entries(responses).filter(([id, r]) => id !== user.id && r.answer === "yes").map(([id]) => id);
        const notify = [...new Set([...others, s.created_by].filter((id) => id !== user.id))];
        later(notifyUsers(db, notify, `👥 ${me.nickname} ${responses[user.id].answer === "yes" ? "se apunta" : "no puede ir"}`, `Sesión del ${s.date} · ${group.name}`, "./"));
        return json(await groupDetail(db, group, user.id));
      }
      // DELETE /api/groups/:id/sessions/:sid -> cancelar (quien la propuso)
      if (parts[3] === "sessions" && parts[4] && method === "DELETE") {
        const s = await db.prepare("SELECT * FROM train_sessions WHERE id = ? AND group_id = ?").bind(parts[4], gid).first();
        if (!s) throw new HttpError(404, "Sesión no encontrada");
        if (s.created_by !== user.id) throw new HttpError(403, "Solo la puede cancelar quien la propuso");
        await db.prepare("DELETE FROM train_sessions WHERE id = ?").bind(s.id).run();
        return json(await groupDetail(db, group, user.id));
      }
    }
  }

  // GET /api/nudges) -> toques pendientes (y los marca como vistos)
  if (parts[1] === "nudges" && method === "GET") {
    const rows = await db
      .prepare(
        `SELECT n.id, n.text, n.created_at, COALESCE(m.nickname, u.nickname) AS from_name, l.name AS league_name
         FROM nudges n JOIN users u ON u.id = n.from_id JOIN leagues l ON l.id = n.league_id
         LEFT JOIN members m ON m.league_id = n.league_id AND m.user_id = n.from_id
         WHERE n.to_id = ? AND n.seen = 0 ORDER BY n.id`
      )
      .bind(user.id)
      .all();
    if (rows.results.length) {
      await db.prepare("UPDATE nudges SET seen = 1 WHERE to_id = ? AND seen = 0").bind(user.id).run();
    }
    // Los toques ya vistos no se guardan para siempre: fuera a los 30 dias.
    await db.prepare("DELETE FROM nudges WHERE seen = 1 AND created_at < ?").bind(Date.now() - 30 * 86400000).run();
    return json(rows.results.map((r) => ({ text: r.text, at: r.created_at, from: r.from_name, league: r.league_name })));
  }

  if (parts[1] !== "leagues") throw new HttpError(404, "No existe");

  // GET /api/leagues -> mis ligas
  if (parts.length === 2 && method === "GET") {
    const rows = await db
      .prepare(
        "SELECT l.*, m.nickname AS my_nickname, m.role AS my_role, m.exercises AS my_exercises FROM leagues l JOIN members m ON m.league_id = l.id WHERE m.user_id = ? ORDER BY l.created_at"
      )
      .bind(user.id)
      .all();
    const leagues = [];
    for (const l of rows.results) {
      leagues.push(leagueSummary(await rollSeason(db, l), user.id, l.my_nickname, { role: l.my_role, exercises: l.my_exercises }));
    }
    return json(leagues);
  }

  // POST /api/leagues -> crear liga (empieza la temporada 1)
  if (parts.length === 2 && method === "POST") {
    const body = await readJson(request);
    const nickname = body.nickname ? cleanText(body.nickname, 24) : user.nickname;
    const now = Date.now();
    const league = {
      id: randomId(8),
      name: cleanText(body.name, MAX_LEAGUE_NAME),
      code: randomCode(),
      owner_id: user.id,
      exercises: JSON.stringify(cleanExercises(body.exercises)),
      season_no: 1,
      season_start: now,
      season_end: now + SEASON_DAYS * 86400000,
      created_at: now,
    };
    await db.batch([
      db
        .prepare(
          "INSERT INTO leagues (id, name, code, owner_id, exercises, season_no, season_start, season_end, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
        )
        .bind(league.id, league.name, league.code, league.owner_id, league.exercises, 1, league.season_start, league.season_end, now),
      db
        .prepare("INSERT INTO members (league_id, user_id, joined_at, nickname) VALUES (?, ?, ?, ?)")
        .bind(league.id, user.id, now, nickname),
    ]);
    return json(leagueSummary(league, user.id, nickname));
  }

  // GET /api/leagues/preview?code= -> nombre y ejercicios antes de unirse
  // (para adaptar la rutina primero).
  if (parts[2] === "preview" && method === "GET") {
    const code = String(new URL(request.url).searchParams.get("code") || "").trim().toUpperCase();
    const league = await db.prepare("SELECT name, exercises FROM leagues WHERE code = ?").bind(code).first();
    if (!league) throw new HttpError(404, "Código no válido (puede que lo hayan cambiado)");
    return json({ name: league.name, exercises: JSON.parse(league.exercises) });
  }

  // POST /api/leagues/join {code}
  if (parts[2] === "join" && method === "POST") {
    const body = await readJson(request);
    const code = String(body.code || "").trim().toUpperCase();
    const league = await db.prepare("SELECT * FROM leagues WHERE code = ?").bind(code).first();
    if (!league) throw new HttpError(404, "Código no válido (puede que lo hayan cambiado)");
    const nickname = body.nickname ? cleanText(body.nickname, 24) : user.nickname;
    const already = await db.prepare("SELECT role FROM members WHERE league_id = ? AND user_id = ?").bind(league.id, user.id).first();
    // Ejercicios suyos que comparte con la liga (se anaden a los de la liga).
    let pool = JSON.parse(league.exercises);
    if (Array.isArray(body.share) && body.share.length) {
      pool = cleanExercises([...pool, ...body.share]);
      league.exercises = JSON.stringify(pool);
      await db.prepare("UPDATE leagues SET exercises = ? WHERE id = ?").bind(league.exercises, league.id).run();
    }
    // En que compite (de los de la liga); null = en todos.
    const mine = Array.isArray(body.exercises) ? JSON.stringify(body.exercises.filter((n) => pool.includes(n))) : null;
    await db
      .prepare("INSERT OR IGNORE INTO members (league_id, user_id, joined_at, nickname) VALUES (?, ?, ?, ?)")
      .bind(league.id, user.id, Date.now(), nickname)
      .run();
    // Si ya estaba dentro (p.ej. vuelve a abrir el enlace), se actualiza el apodo.
    await db
      .prepare("UPDATE members SET nickname = ?, exercises = ? WHERE league_id = ? AND user_id = ?")
      .bind(nickname, mine, league.id, user.id)
      .run();
    if (!already) {
      const others = await db.prepare("SELECT user_id FROM members WHERE league_id = ? AND user_id != ?").bind(league.id, user.id).all();
      const shared = Array.isArray(body.share) && body.share.length ? ` y comparte: ${body.share.slice(0, 3).join(", ")}` : "";
      later(notifyUsers(db, others.results.map((r) => r.user_id), `🏆 ${league.name}`, `${nickname} se ha unido a la liga${shared}.`));
    }
    return json(leagueSummary(await rollSeason(db, league), user.id, nickname, { role: already?.role, exercises: mine }));
  }

  const leagueId = parts[2];
  let league = await requireMember(db, leagueId, user.id);
  league = await rollSeason(db, league);
  const iAmAdmin = isAdmin(league, league.me);
  const sub = parts[3];

  // GET /api/leagues/:id -> todo lo de la liga
  if (!sub && method === "GET") {
    const [members, stats, messages, seasons] = await Promise.all([
      db
        .prepare(
          "SELECT u.id, COALESCE(m.nickname, u.nickname) AS nickname, m.joined_at, m.role, m.exercises FROM members m JOIN users u ON u.id = m.user_id WHERE m.league_id = ?"
        )
        .bind(league.id)
        .all(),
      db.prepare("SELECT user_id, data, updated_at FROM stats WHERE league_id = ? AND season_no = ?").bind(league.id, league.season_no).all(),
      db
        .prepare(
          `SELECT msg.id, msg.text, msg.created_at, msg.user_id, COALESCE(mm.nickname, u.nickname) AS nickname FROM messages msg JOIN users u ON u.id = msg.user_id
           LEFT JOIN members mm ON mm.league_id = msg.league_id AND mm.user_id = msg.user_id
           WHERE msg.league_id = ? ORDER BY msg.id DESC LIMIT 60`
        )
        .bind(league.id)
        .all(),
      db.prepare("SELECT season_no, season_end, results FROM seasons WHERE league_id = ? ORDER BY season_no DESC LIMIT 6").bind(league.id).all(),
    ]);
    const statsByUser = new Map(stats.results.map((s) => [s.user_id, { ...JSON.parse(s.data), updatedAt: s.updated_at }]));
    return json({
      league: leagueSummary(league, user.id),
      me: user.id,
      members: members.results.map((m) => ({
        id: m.id,
        nickname: m.nickname,
        isOwner: m.id === league.owner_id,
        isAdmin: m.id === league.owner_id || m.role === "admin",
        exercises: m.exercises ? JSON.parse(m.exercises) : null,
        stats: statsByUser.get(m.id) || null,
      })),
      messages: messages.results.reverse().map((m) => ({ id: m.id, text: m.text, at: m.created_at, userId: m.user_id, nickname: m.nickname })),
      pastSeasons: seasons.results.map((s) => ({ seasonNo: s.season_no, end: s.season_end, results: JSON.parse(s.results) })),
    });
  }

  // GET /api/leagues/:id/messages?after=ID -> solo los mensajes nuevos (el
  // chat los pide cada pocos segundos mientras esta abierto).
  if (sub === "messages" && method === "GET") {
    const after = Number(new URL(request.url).searchParams.get("after")) || 0;
    const rows = await db
      .prepare(
        `SELECT msg.id, msg.text, msg.created_at, msg.user_id, COALESCE(mm.nickname, u.nickname) AS nickname FROM messages msg JOIN users u ON u.id = msg.user_id
         LEFT JOIN members mm ON mm.league_id = msg.league_id AND mm.user_id = msg.user_id
         WHERE msg.league_id = ? AND msg.id > ? ORDER BY msg.id LIMIT 60`
      )
      .bind(league.id, after)
      .all();
    return json(rows.results.map((m) => ({ id: m.id, text: m.text, at: m.created_at, userId: m.user_id, nickname: m.nickname })));
  }

  // PATCH /api/leagues/:id {name, exercises} (admins; vale a mitad de temporada)
  if (!sub && method === "PATCH") {
    if (!iAmAdmin) throw new HttpError(403, "Solo los admins pueden cambiar la liga");
    const body = await readJson(request);
    const name = body.name !== undefined ? cleanText(body.name, MAX_LEAGUE_NAME) : league.name;
    const exercises = body.exercises !== undefined ? JSON.stringify(cleanExercises(body.exercises)) : league.exercises;
    await db.prepare("UPDATE leagues SET name = ?, exercises = ? WHERE id = ?").bind(name, exercises, league.id).run();
    return json(leagueSummary({ ...league, name, exercises }, user.id));
  }

  // PATCH /api/leagues/:id/me {nickname?, exercises?} -> mi apodo y en que
  // ejercicios compito (de los de la liga; null = en todos)
  if (sub === "me" && method === "PATCH") {
    const body = await readJson(request);
    const nickname = body.nickname !== undefined ? cleanText(body.nickname, 24) : league.me.nickname;
    const pool = JSON.parse(league.exercises);
    const exercises =
      body.exercises === undefined ? league.me.exercises : Array.isArray(body.exercises) ? JSON.stringify(body.exercises.filter((n) => pool.includes(n))) : null;
    await db
      .prepare("UPDATE members SET nickname = ?, exercises = ? WHERE league_id = ? AND user_id = ?")
      .bind(nickname, exercises, league.id, user.id)
      .run();
    return json({ ok: true, nickname, exercises: exercises ? JSON.parse(exercises) : null });
  }

  // POST /api/leagues/:id/exercises {names} -> compartir ejercicios mios con
  // la liga (se anaden a la lista y yo compito en ellos); se avisa a todos.
  if (sub === "exercises" && method === "POST") {
    const body = await readJson(request);
    const pool = JSON.parse(league.exercises);
    const added = cleanExercises(body.names).filter((n) => !pool.includes(n));
    if (!added.length) return json({ ok: true, exercises: pool });
    if (pool.length + added.length > MAX_LEAGUE_EXERCISES) throw new HttpError(400, `Máximo ${MAX_LEAGUE_EXERCISES} ejercicios por liga`);
    const next = [...pool, ...added];
    const mine = league.me.exercises ? [...JSON.parse(league.me.exercises), ...added] : null;
    await db.batch([
      db.prepare("UPDATE leagues SET exercises = ? WHERE id = ?").bind(JSON.stringify(next), league.id),
      db.prepare("UPDATE members SET exercises = ? WHERE league_id = ? AND user_id = ?").bind(mine ? JSON.stringify(mine) : null, league.id, user.id),
    ]);
    const others = await db.prepare("SELECT user_id FROM members WHERE league_id = ? AND user_id != ?").bind(league.id, user.id).all();
    later(
      notifyUsers(db, others.results.map((r) => r.user_id), `🏆 ${league.name}`, `${league.me.nickname || "Alguien"} compite también en: ${added.join(", ")}. ¿Te apuntas?`)
    );
    return json({ ok: true, exercises: next });
  }

  // PATCH /api/leagues/:id/members/:userId {admin: true|false} -> hacer o
  // quitar admin (solo un admin; a quien la creo no se le puede quitar)
  if (sub === "members" && parts[4] && method === "PATCH") {
    if (!iAmAdmin) throw new HttpError(403, "Solo los admins pueden nombrar admins");
    const target = parts[4];
    if (target === league.owner_id) throw new HttpError(400, "Quien creó la liga siempre es admin");
    const body = await readJson(request);
    await requireMember(db, league.id, target);
    await db
      .prepare("UPDATE members SET role = ? WHERE league_id = ? AND user_id = ?")
      .bind(body.admin ? "admin" : null, league.id, target)
      .run();
    if (body.admin) later(notifyUsers(db, [target], `🏆 ${league.name}`, "Te han hecho admin de la liga 👑"));
    return json({ ok: true });
  }

  // POST /api/leagues/:id/code -> nuevo codigo (el viejo deja de valer)
  if (sub === "code" && method === "POST") {
    if (!iAmAdmin) throw new HttpError(403, "Solo los admins pueden cambiar el código");
    const code = randomCode();
    await db.prepare("UPDATE leagues SET code = ? WHERE id = ?").bind(code, league.id).run();
    return json({ code });
  }

  // DELETE /api/leagues/:id/members/:userId -> echar a alguien o salirse
  if (sub === "members" && parts[4] && method === "DELETE") {
    const target = parts[4];
    if (target !== user.id && !iAmAdmin) throw new HttpError(403, "Solo puedes salirte tú");
    if (target !== user.id && target === league.owner_id) throw new HttpError(403, "A quien creó la liga no se le puede echar");
    // Al salir (o echar a alguien) se borra todo lo suyo de esta liga.
    const deleted = await removeFromLeague(db, league, target);
    return json(deleted ? { ok: true, deleted: true } : { ok: true });
  }

  // PUT /api/leagues/:id/stats -> mi resumen de esta temporada
  if (sub === "stats" && method === "PUT") {
    const body = await readJson(request);
    const data = JSON.stringify(cleanStats(body.stats || {}));
    if (data.length > 8000) throw new HttpError(400, "Demasiados datos");
    await db
      .prepare("INSERT OR REPLACE INTO stats (league_id, user_id, season_no, data, updated_at) VALUES (?, ?, ?, ?, ?)")
      .bind(league.id, user.id, league.season_no, data, Date.now())
      .run();
    return json({ ok: true, seasonNo: league.season_no });
  }

  // POST /api/leagues/:id/messages {text}
  if (sub === "messages" && method === "POST") {
    const body = await readJson(request);
    const text = cleanText(body.text);
    await db
      .prepare("INSERT INTO messages (league_id, user_id, text, created_at) VALUES (?, ?, ?, ?)")
      .bind(league.id, user.id, text, Date.now())
      .run();
    return json({ ok: true });
  }

  // POST /api/leagues/:id/nudges {to, text} -> dar un toque
  if (sub === "nudges" && method === "POST") {
    const body = await readJson(request);
    const to = String(body.to || "");
    if (to === user.id) throw new HttpError(400, "No te puedes dar un toque a ti mismo");
    await requireMember(db, league.id, to);
    // Maximo 10 toques por minuto (contando todos los que manda cada uno).
    const recent = await db
      .prepare("SELECT COUNT(*) AS n FROM nudges WHERE from_id = ? AND created_at > ?")
      .bind(user.id, Date.now() - 60000)
      .first();
    if (recent.n >= NUDGES_PER_MINUTE) throw new HttpError(429, "Máximo 10 toques por minuto. Espera un poco 😅");
    await db
      .prepare("INSERT INTO nudges (league_id, from_id, to_id, text, created_at) VALUES (?, ?, ?, ?, ?)")
      .bind(league.id, user.id, to, cleanText(body.text, 140), Date.now())
      .run();
    later(notifyUsers(db, [to], `🔔 ${league.me.nickname || "Alguien"} te ha dado un toque`, cleanText(body.text, 140)));
    return json({ ok: true });
  }

  throw new HttpError(404, "No existe");
}

// Cabeceras de seguridad: la app solo carga codigo, estilos e imagenes de
// su propio dominio (nada de terceros), no se puede meter en un iframe de
// otra web y no manda la direccion de la pagina a otras webs.
const SECURITY_HEADERS = {
  "content-security-policy":
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "permissions-policy": "camera=(), microphone=(), geolocation=(), interest-cohort=()",
  "x-frame-options": "DENY",
};

function withSecurityHeaders(response) {
  const res = new Response(response.body, response);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.headers.set(k, v);
  return res;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      try {
        return withSecurityHeaders(await handleApi(request, env, url.pathname, ctx));
      } catch (e) {
        if (e instanceof HttpError) return withSecurityHeaders(json({ error: e.message }, e.status));
        return withSecurityHeaders(json({ error: "Error del servidor" }, 500));
      }
    }
    return withSecurityHeaders(await env.ASSETS.fetch(request));
  },
};

/** Aviso de "descanso terminado" con la app cerrada: guarda a que hora acaba
 * el descanso de una persona y pone una alarma; al sonar, le manda el aviso
 * push. Uno por persona (idFromName del usuario): un descanso nuevo sustituye
 * al anterior y saltarse el descanso lo cancela. */
export class RestTimer extends DurableObject {
  async fetch(request) {
    const { userId, at, cancel } = await request.json();
    if (cancel) {
      await this.ctx.storage.deleteAlarm();
      await this.ctx.storage.delete("rest");
    } else {
      await this.ctx.storage.put("rest", { userId, at });
      await this.ctx.storage.setAlarm(at);
    }
    return new Response("ok");
  }

  async alarm() {
    const rest = await this.ctx.storage.get("rest");
    if (!rest) return;
    await this.ctx.storage.delete("rest");
    await ensureSchema(this.env.DB);
    await notifyUsers(this.env.DB, [rest.userId], "¡Descanso terminado! 💪", "A por la siguiente serie. Toca para volver a Cutfy.", "./", "cutfy-rest-done");
  }
}
