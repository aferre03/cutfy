// Ligas entre amigos (temporadas de un mes):
//  - 💪 Fuerza relativa: mejor fuerza estimada (1RM) / peso corporal.
//  - 📈 Progreso: cuanto ha mejorado cada uno su fuerza estimada en la
//    temporada respecto a como empezo.
//  - 📅 Constancia: dias entrenados en la temporada.
// Ademas chat de la liga y "toques" para quien no esta yendo al gym.
//
// Perfil sin email ni nombre: un token secreto que da el servidor la primera
// vez que te unes o creas una liga (se guarda en settings.league y va en la
// copia de seguridad). El apodo es POR LIGA: en cada una eliges el tuyo y lo
// puedes cambiar. Para unirse hace falta el
// enlace o el codigo, que es aleatorio y el creador puede cambiar cuando
// quiera (el viejo deja de valer).
//
// De cada uno solo se sube un resumen por liga (ver buildLeagueStats); el
// resto de datos sigue solo en el movil. Servidor: worker/index.js.

const leagueState = { openId: null, tab: "ranking", metric: "strength", exercise: null, pendingCode: null };

const NUDGE_PRESETS = [
  "¿Te has perdido de camino al gym? 🗺️",
  "Las pesas te echan de menos 🏋️",
  "Hoy no se libra nadie: ¡al gym! 💪",
  "Ese sofá ya tiene tu forma 🛋️",
  "Mientras descansas, yo te adelanto en la liga 😏",
];

class ApiError extends Error {}

async function getLeagueProfile() {
  const settings = await DB.get("settings", "main");
  return settings.league || null;
}

async function api(path, { method = "GET", body } = {}) {
  const profile = await getLeagueProfile();
  let res;
  try {
    res = await fetchWithTimeout(`/api/${path}`, {
      method,
      headers: {
        "content-type": "application/json",
        ...(profile ? { authorization: `Bearer ${profile.token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (e) {
    if (e.name === "TimeoutError") throw new ApiError(e.message);
    throw new ApiError("Sin conexión. Las ligas necesitan internet.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error || "Algo ha fallado");
  return data;
}

function daysAgoText(dateISO) {
  if (!dateISO) return "aún no ha entrenado";
  const days = Math.round((Date.parse(todayISO()) - Date.parse(dateISO)) / 86400000);
  if (days <= 0) return "entrenó hoy";
  if (days === 1) return "entrenó ayer";
  return `hace ${days} días que no entrena`;
}

/** Resumen de esta temporada para una liga: lo unico que se comparte. */
async function buildLeagueStats(league) {
  const [sets, exercises, weights, settings] = await Promise.all([
    DB.getAll("sets"),
    DB.getAll("exercises"),
    DB.getAll("bodyWeights"),
    DB.get("settings", "main"),
  ]);
  const seasonStart = new Date(league.seasonStart).toISOString().slice(0, 10);
  const nameById = new Map(exercises.map((e) => [e.id, e.name]));
  const setName = (s) => normExerciseName(s.name || nameById.get(s.exerciseId));
  // Peso total: lo apuntado (solo discos) + la barra/maquina (estandar o la
  // que cada uno haya marcado como suya).
  const loadScore = (s, base) => {
    const sc = setScore(s.segments, base);
    return sc.kind === "load" ? sc.value : 0;
  };

  const ex = {};
  for (const name of league.exercises) {
    const key = normExerciseName(name);
    const equipment = baseWeightFor(name, equipmentBaseFor(settings));
    const score = (s) => loadScore(s, equipment);
    const mine = sets.filter((s) => setName(s) === key);
    const inSeason = mine.filter((s) => s.date >= seasonStart);
    const before = mine.filter((s) => s.date < seasonStart);
    const best = Math.max(0, ...inSeason.map(score));
    if (!best) continue;
    // Punto de partida para el progreso: lo mejor antes de la temporada o,
    // si no hay, lo del primer dia de la temporada.
    let start = Math.max(0, ...before.map(score));
    if (!start) {
      const firstDate = inSeason.map((s) => s.date).sort()[0];
      start = Math.max(0, ...inSeason.filter((s) => s.date === firstDate).map(score));
    }
    ex[name] = { best: Math.round(best * 10) / 10, base: Math.round(start * 10) / 10 };
  }

  // Privacidad: el peso corporal NO sale del movil. Solo la fuerza relativa
  // (kg estimados / tu peso) de cada ejercicio, que es lo que se compara.
  const latestWeight = weights.slice().sort((a, b) => b.date.localeCompare(a.date))[0];
  if (latestWeight?.weightKg) {
    for (const e of Object.values(ex)) e.rel = Math.round((e.best / latestWeight.weightKg) * 1000) / 1000;
  }
  const dates = [...new Set(sets.map((s) => s.date))].sort();
  return {
    trainedDays: dates.filter((d) => d >= seasonStart).length,
    lastTrained: dates[dates.length - 1] || null,
    ex,
  };
}

async function uploadLeagueStats(league) {
  await api(`leagues/${league.id}/stats`, { method: "PUT", body: { stats: await buildLeagueStats(league) } });
}

/** Sube el resumen a todas las ligas (al abrir la app y al terminar un dia).
 * Si no hay perfil o no hay conexion, no pasa nada. */
async function syncAllLeagues() {
  try {
    if (!(await getLeagueProfile())) return;
    const leagues = await api("leagues");
    for (const l of leagues) await uploadLeagueStats(l);
  } catch (e) {
    // sin conexion: ya se subira la proxima vez
  }
}

/** Toques pendientes: al abrir la app, al volver a ella (desde segundo
 * plano) y cada 30 s mientras esta abierta. */
let nudgeSheetOpen = false;
async function checkNudges() {
  if (nudgeSheetOpen || document.hidden) return;
  try {
    if (!(await getLeagueProfile())) return;
    const nudges = await api("nudges");
    if (!nudges.length || nudgeSheetOpen) return;
    nudgeSheetOpen = true;
    if (navigator.vibrate) navigator.vibrate(200);
    const overlay = openSheetOverlay(`
      <div class="sheet">
        <div class="sheet-title">🔔 Te han dado ${nudges.length === 1 ? "un toque" : `${nudges.length} toques`}</div>
        <div class="sheet-options">
          ${nudges
            .map(
              (n) => `
            <div class="nudge-item">
              <strong>${escapeHtml(n.from)}</strong> <span class="hint">· ${escapeHtml(n.league)}</span>
              <div>${escapeHtml(n.text)}</div>
            </div>`
            )
            .join("")}
        </div>
        <button class="primary-btn" id="nudges-ok">Vale, vale… 😤</button>
      </div>
    `);
    overlay.querySelector("#nudges-ok").addEventListener("click", () => {
      overlay.remove();
      nudgeSheetOpen = false;
    });
  } catch (e) {
    // sin conexion
  }
}

/** Con avisos push activos, el servidor avisa al momento (y la app abierta
 * mira los toques al llegar el aviso). Sin ellos, se miran al volver a la
 * app y cada minuto mientras esta abierta. */
function startNudgeWatch() {
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) checkNudges();
  });
  navigator.serviceWorker?.addEventListener("message", (e) => {
    if (e.data?.type === "league-push") checkNudges();
  });
  setInterval(async () => {
    if ((await pushState()) !== "on") checkNudges();
  }, 60000);
  refreshPushSubscription();
}

/** Enlace de invitacion: #liga=CODIGO. Si se abre la app con el, va
 * directa a la seccion Liga para unirse. */
function consumeJoinLinkFromUrl() {
  const match = location.hash.match(/liga=([A-Za-z0-9]+)/);
  if (!match) return false;
  leagueState.pendingCode = match[1].toUpperCase();
  history.replaceState(null, "", location.pathname + location.search);
  return true;
}

function inviteLink(code) {
  return `${location.origin}${location.pathname}#liga=${code}`;
}

async function shareInvite(league) {
  const link = inviteLink(league.code);
  const text = `Únete a mi liga "${league.name}" en Cutfy 💪`;
  if (navigator.share) {
    try {
      await navigator.share({ title: "Cutfy", text, url: link });
      return;
    } catch (e) {
      if (e.name === "AbortError") return;
    }
  }
  try {
    await navigator.clipboard.writeText(`${text}\n${link}`);
    alert("Enlace copiado. Pásaselo a tus amigos.");
  } catch (e) {
    prompt("Copia este enlace y pásaselo a tus amigos:", link);
  }
}

// --- Rankings ---------------------------------------------------------------

/** Si un miembro compite en ese ejercicio (los datos antiguos sin lista,
 * en todos). */
function competes(member, league, name) {
  return memberExercises(member, league).includes(name);
}

function relativeStrength(s, name) {
  const e = s?.ex?.[name];
  if (!e) return null;
  // rel = fuerza / peso corporal (calculada en el movil); bw solo en datos antiguos.
  if (Number.isFinite(e.rel)) return e.rel;
  return s.bw ? e.best / s.bw : null;
}

/** Fuerza relativa. Por ejercicio: fuerza estimada / peso corporal, solo
 * entre quienes hacen ESE ejercicio. General: puntos - en cada ejercicio de
 * la liga el mejor saca 100 y el resto en proporcion, y se suman. Asi cada
 * ejercicio pesa lo mismo aunque uno mueva mas kilos que otro (prensa vs
 * hack), y no hacer un ejercicio da 0 en vez de mejorar la media. */
function strengthRows(data, exerciseName) {
  if (exerciseName) {
    return data.members
      .filter((m) => competes(m, data.league, exerciseName))
      .map((m) => {
        const s = m.stats;
        if (!s) return { m, value: null, hint: "aún sin datos" };
        const value = relativeStrength(s, exerciseName);
        if (value === null) return { m, value: null, hint: s.ex?.[exerciseName] ? "sin peso corporal registrado" : "aún sin marcas en este ejercicio" };
        return {
          m,
          value,
          display: `${value.toFixed(2).replace(".", ",")}×`,
          hint: `${fmtW(s.ex[exerciseName].best)} estimados`,
        };
      })
      .sort(byValue);
  }

  const names = data.league.exercises;
  const bestByName = new Map(
    names.map((n) => [n, Math.max(0, ...data.members.filter((m) => competes(m, data.league, n)).map((m) => relativeStrength(m.stats, n) || 0))])
  );
  return data.members
    .map((m) => {
      const s = m.stats;
      if (!s) return { m, value: null, hint: "aún sin datos" };
      const theirs = names.filter((n) => competes(m, data.league, n));
      const done = theirs.filter((n) => relativeStrength(s, n) !== null);
      if (!done.length) return { m, value: null, hint: Object.keys(s.ex || {}).length ? "sin peso corporal registrado" : "aún sin marcas" };
      const value = done.reduce((acc, n) => acc + (relativeStrength(s, n) / bestByName.get(n)) * 100, 0);
      return {
        m,
        value,
        display: `${Math.round(value)} pts`,
        hint: `${done.length} de ${theirs.length} ejercicios · máx. ${theirs.length * 100} pts`,
      };
    })
    .sort(byValue);
}

const LEAGUE_RULES_HTML = `
  <ul class="tips-list league-rules">
    <li>Apunta siempre <strong>solo los discos</strong>. El peso de la barra o de la máquina <strong>lo suma la app</strong>.</li>
    <li><strong>Barra olímpica</strong> (banca, sentadilla, peso muerto…): el estándar son <strong>20 kg</strong> y se suman solos. Si la de tu gimnasio pesa otra cosa, márcalo al registrar el ejercicio y se sumará la tuya.</li>
    <li><strong>Máquinas de cargar discos</strong> (hack, prensa, perfect squat…) y <strong>barra Z</strong>: su peso <strong>cambia según el gimnasio</strong>, así que se asume uno típico (p.ej. 30 kg el carro de la hack). Si la tuya pesa otra cosa, cámbialo y se usará el tuyo.</li>
    <li><strong>Máquinas de pila y poleas</strong>: el número que marca. <strong>Mancuernas</strong>: el peso de una.</li>
    <li>Se compara por <strong>nombre exacto</strong> del ejercicio: si alguien lo renombra, deja de contar.</li>
    <li>Registra tu <strong>peso corporal</strong> (Progreso → Peso): la fuerza se divide entre él en tu móvil. <strong>Tu peso no se comparte</strong>: solo el resultado.</li>
  </ul>
`;

/** Reglas antes de crear o unirse a una liga; onAccept al darle a Entendido. */
function openLeagueRulesSheet(onAccept, acceptLabel = "Entendido") {
  const overlay = openSheetOverlay(`
    <div class="sheet">
      <div class="sheet-title">📏 Reglas para que sea justo</div>
      ${LEAGUE_RULES_HTML}
      <div class="privacy-box">
        <div class="field-label">🔒 Qué verán los de la liga</div>
        <ul class="tips-list">
          <li>El <strong>apodo</strong> que elijas (no hace falta tu nombre real).</li>
          <li>Tus <strong>marcas</strong> en los ejercicios de la liga (kg estimados) y tu <strong>fuerza relativa</strong> a tu peso, sin tu peso.</li>
          <li>Cuántos <strong>días entrenas</strong> en la temporada y cuándo fue el último.</li>
          <li>Los <strong>mensajes</strong> y toques que mandes.</li>
        </ul>
        <p class="hint">Se guarda en un servidor de Cloudflare. El resto (series, dieta, peso, historial) sigue solo en tu móvil. Al salir de la liga se borra todo lo tuyo de ella, y en ⚙️ Ajustes → Privacidad puedes borrarlo todo. Más en <a href="#" id="rules-privacy">la política de privacidad</a>.</p>
        ${
          onAccept
            ? `<label class="consent-row"><input type="checkbox" id="rules-consent" /> <span>Tengo 14 años o más y acepto compartir estos datos con los miembros de la liga.</span></label>`
            : ""
        }
      </div>
      <button class="primary-btn" id="rules-ok" ${onAccept ? "disabled" : ""}>${acceptLabel}</button>
      <button class="secondary-btn" id="rules-cancel">Cancelar</button>
    </div>
  `);
  const ok = overlay.querySelector("#rules-ok");
  overlay.querySelector("#rules-consent")?.addEventListener("change", (e) => (ok.disabled = !e.target.checked));
  overlay.querySelector("#rules-privacy").addEventListener("click", (e) => {
    e.preventDefault();
    overlay.remove();
    switchToView("privacy");
  });
  overlay.querySelector("#rules-cancel").addEventListener("click", () => overlay.remove());
  overlay.querySelector("#rules-ok").addEventListener("click", () => {
    overlay.remove();
    if (onAccept) onAccept();
  });
}

function progressRows(data) {
  return data.members
    .map((m) => {
      const s = m.stats;
      const pcts = Object.entries(s?.ex || {})
        .filter(([n, e]) => e.base > 0 && (!data.league || competes(m, data.league, n)))
        .map(([, e]) => e)
        .map((e) => (e.best - e.base) / e.base);
      if (!pcts.length) return { m, value: null, hint: "aún sin marcas" };
      const value = (pcts.reduce((a, b) => a + b, 0) / pcts.length) * 100;
      return { m, value, display: `${value >= 0 ? "+" : ""}${value.toFixed(1).replace(".", ",")}%`, hint: `media de ${pcts.length} ejercicio(s)` };
    })
    .sort(byValue);
}

function consistencyRows(data) {
  return data.members
    .map((m) => {
      const s = m.stats;
      if (!s) return { m, value: null, hint: "aún sin datos" };
      return { m, value: s.trainedDays, display: `${s.trainedDays} días`, hint: daysAgoText(s.lastTrained) };
    })
    .sort(byValue);
}

function byValue(a, b) {
  if (a.value === null) return 1;
  if (b.value === null) return -1;
  return b.value - a.value;
}

const MEDALS = ["🥇", "🥈", "🥉"];

function rankingHtml(rows, me) {
  return `
    <ol class="rank-list">
      ${rows
        .map(
          (r, i) => `
        <li class="rank-row ${r.m.id === me ? "me" : ""}">
          <span class="rank-pos">${r.value === null ? "–" : MEDALS[i] || `${i + 1}º`}</span>
          <span class="rank-name">${escapeHtml(r.m.nickname)}${r.m.isOwner ? " 👑" : ""}<span class="rank-hint">${r.hint}</span></span>
          <span class="rank-value">${r.value === null ? "" : r.display}</span>
        </li>`
        )
        .join("")}
    </ol>
  `;
}

// --- Vistas -----------------------------------------------------------------

async function renderLeagueView(container) {
  if (leagueState.pendingCode) {
    // Enlace de invitacion: primero las reglas, luego el apodo y se une.
    const code = leagueState.pendingCode;
    leagueState.pendingCode = null;
    openLeagueRulesSheet(() => askNicknameAndJoin(container, code), "Entendido, unirme");
  }
  const profile = await getLeagueProfile();
  if (profile && leagueState.openId) return renderLeagueDetail(container, leagueState.openId);

  let leagues = [];
  if (profile) {
    container.innerHTML = `<p class="hint">Cargando ligas…</p>`;
    try {
      leagues = await api("leagues");
    } catch (e) {
      container.innerHTML = `<p class="hint">${escapeHtml(e.message)}</p>`;
      return;
    }
  }
  const pushCard = profile ? await pushCardHtml() : "";

  container.innerHTML = `
    <h2 class="section-title">🏆 Tus ligas</h2>
    <p class="hint">Compite con tus amigos en temporadas de un mes: quién levanta más para su peso, quién progresa más y quién va más al gym. En cada liga eliges tu apodo.</p>
    ${profile ? pushCard : ""}
    ${
      leagues.length
        ? `<div class="sheet-options">${leagues
            .map(
              (l) => `
          <button class="secondary-btn burger-item" data-league-id="${l.id}">
            ${escapeHtml(l.name)}${l.isOwner ? " 👑" : l.isAdmin ? " ⭐" : ""}
            <span class="hint">· temporada ${l.seasonNo}${l.myNickname ? ` · eres ${escapeHtml(l.myNickname)}` : ""}</span>
          </button>`
            )
            .join("")}</div>`
        : `<p class="hint">Aún no estás en ninguna liga. Solo se comparte el apodo que elijas y un resumen de tus marcas en los ejercicios de cada liga; todo lo demás sigue solo en tu móvil.</p>`
    }
    <button class="primary-btn" id="league-create">+ Crear liga</button>
    <label class="field-label" for="league-code">¿Te han pasado un código?</label>
    <div class="field-row-inline">
      <input type="text" id="league-code" class="note-input" placeholder="Código de la liga" autocapitalize="characters" maxlength="12" />
      <button class="secondary-btn" id="league-join">Unirme</button>
    </div>
  `;

  container.querySelectorAll("[data-league-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      leagueState.openId = btn.dataset.leagueId;
      leagueState.tab = "ranking";
      armBackTrap();
      renderLeagueView(container);
    });
  });
  bindPushCard(container, () => renderLeagueView(container));
  document.getElementById("league-create").addEventListener("click", () =>
    openLeagueRulesSheet(() => openLeagueEditor(container, null), "Entendido, crear liga")
  );
  document.getElementById("league-join").addEventListener("click", () => {
    const code = document.getElementById("league-code").value.trim().toUpperCase();
    if (code) openLeagueRulesSheet(() => askNicknameAndJoin(container, code), "Entendido, unirme");
  });
}

/** El perfil (identidad anonima) se crea solo la primera vez que hace falta:
 * no tiene nombre visible, el apodo va en cada liga. */
async function ensureLeagueProfile() {
  const existing = await getLeagueProfile();
  if (existing) return existing;
  const profile = await api("profile", { method: "POST", body: { nickname: "Cutfy" } });
  const settings = await DB.get("settings", "main");
  settings.league = { userId: profile.id, token: profile.token, lastNickname: "" };
  await DB.put("settings", settings);
  return settings.league;
}

/** Recuerda el ultimo apodo usado para proponerlo en la siguiente liga. */
async function rememberNickname(nickname) {
  const settings = await DB.get("settings", "main");
  if (!settings.league) return;
  settings.league.lastNickname = nickname;
  await DB.put("settings", settings);
}

/** Hoja "¿Como te llamas en esta liga?". onSave(nickname). */
async function openNicknameSheet({ title, current, button }, onSave) {
  const profile = await getLeagueProfile();
  const value = current ?? profile?.lastNickname ?? profile?.nickname ?? "";
  const overlay = openSheetOverlay(`
    <div class="sheet">
      <div class="sheet-title">${title}</div>
      <p class="hint">Es el nombre que verán los demás en esta liga. En cada liga puedes usar uno distinto.</p>
      <input type="text" id="nick-input" class="note-input" maxlength="24" placeholder="ej. Adri" value="${escapeHtml(value)}" />
      <button class="primary-btn" id="nick-save">${button}</button>
      <button class="secondary-btn" id="nick-cancel">Cancelar</button>
    </div>
  `);
  overlay.querySelector("#nick-cancel").addEventListener("click", () => overlay.remove());
  overlay.querySelector("#nick-save").addEventListener("click", async (e) => {
    const nickname = overlay.querySelector("#nick-input").value.trim();
    if (!nickname) return;
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      await onSave(nickname);
      overlay.remove();
    } catch (err) {
      alert(err.message);
      btn.disabled = false;
    }
  });
}

function askNicknameAndJoin(container, code) {
  openNicknameSheet({ title: "¿Cómo te llamas en esta liga?", button: "Unirme" }, async (nickname) => {
    await ensureLeagueProfile();
    // Antes de entrar: elegir como participar (adaptar la rutina o no).
    const preview = await api(`leagues/preview?code=${encodeURIComponent(code)}`);
    const join = async ({ exercises, share }) => {
      const league = await api("leagues/join", { method: "POST", body: { code, nickname, exercises, share } });
      await rememberNickname(nickname);
      await uploadLeagueStats(league);
      leagueState.openId = league.id;
      leagueState.tab = "ranking";
      renderLeagueView(container);
    };
    await openParticipationSheet(preview, { joining: true }, join);
  });
}

/** Ejercicios de tu rutina guardada (los dias de tu programa actual). */
async function myRoutineExercises() {
  const settings = await DB.get("settings", "main");
  const t = settings.training;
  const dayIds = routineDayIds(t, t.daysPerWeek);
  const exercises = [];
  for (const dayId of dayIds) exercises.push(...(await getDayExercises(dayId)));
  return { dayIds, exercises };
}

/** Ejercicios para elegir al crear o editar una liga: los de la rutina de
 * quien la crea (y los que ya tenga la liga). */
async function leagueExerciseChoices(current = []) {
  const { exercises } = await myRoutineExercises();
  const names = [...new Set([...current, ...exercises.map((e) => canonicalExerciseName(e.name))])];
  return names.sort((a, b) => a.localeCompare(b, "es"));
}

/** Que cambiar en tu rutina para tener todos los ejercicios de una liga:
 * cada uno que falte sustituye a uno del mismo tipo (una sentadilla por otra)
 * o, si no hay, se añade al dia que mas trabaja sus musculos. */
async function planLeagueAdaptation(leagueNames) {
  const { dayIds, exercises } = await myRoutineExercises();
  const have = new Set(exercises.map((e) => normExerciseName(e.name)));
  const leagueKeys = new Set(leagueNames.map(normExerciseName));
  const used = new Set();
  const steps = [];
  const kept = [];
  for (const name of leagueNames) {
    if (have.has(normExerciseName(name))) {
      kept.push(name);
      continue;
    }
    const info = getExerciseInfo(name);
    const twin =
      info &&
      exercises.find((e) => !used.has(e.id) && !leagueKeys.has(normExerciseName(e.name)) && getExerciseInfo(e.name)?.group === info.group);
    if (twin) {
      used.add(twin.id);
      steps.push({ type: "swap", exercise: twin, name, dayId: twin.dayId });
      continue;
    }
    let dayId = dayIds[0];
    let best = -1;
    for (const id of dayIds) {
      const score = exercises.filter((e) => e.dayId === id && (getExerciseInfo(e.name)?.primary || []).some((m) => info?.primary.includes(m))).length;
      if (score > best) {
        best = score;
        dayId = id;
      }
    }
    steps.push({ type: "add", name, dayId });
  }
  return { steps, kept };
}

async function applyLeagueAdaptation(steps) {
  for (const s of steps) {
    if (s.type === "swap") {
      await swapExercisePermanently(s.exercise, s.name);
      continue;
    }
    const siblings = await getDayExercises(s.dayId);
    const compound = COMPOUND_GROUPS.includes(getExerciseInfo(s.name)?.group);
    await DB.add("exercises", {
      dayId: s.dayId,
      order: siblings.length ? Math.max(...siblings.map((e) => e.order)) + 1 : 0,
      name: s.name,
      repsLow: compound ? 6 : 10,
      repsHigh: compound ? 10 : 15,
      plannedSets: 3,
      defaultRestSeconds: compound ? 150 : 90,
      note: "",
      machineFields: [],
      machineValues: {},
      swapToday: null,
      alternatives: [],
    });
  }
  await markRoutineCustomized();
}

/** Hoja "¿Como quieres participar?" (al unirse y al cambiarlo despues):
 *  - Adaptar toda la rutina: se hacen todos los cambios y compites en todo.
 *  - Adaptar una parte: eliges que cambios hacer.
 *  - Solo en lo que ya hago: sin tocar la rutina, eliges en cuales compites.
 * Y aparte, compartir ejercicios de tu rutina con la liga (por si otros
 * tambien los hacen). onDone({ exercises, share }) tras aplicar los cambios
 * de rutina; exercises = null es "en todos". */
async function openParticipationSheet(league, { joining, current = null }, onDone) {
  const pool = league.exercises;
  const plan = await planLeagueAdaptation(pool);
  const { exercises: mine } = await myRoutineExercises();
  const poolKeys = new Set(pool.map(normExerciseName));
  const shareable = [...new Set(mine.map((e) => canonicalExerciseName(e.name)))].filter((n) => !poolKeys.has(normExerciseName(n)));
  const state = {
    mode: current === null ? "all" : "mine",
    steps: new Set(plan.steps.map((_, i) => i)),
    kept: new Set(current === null ? plan.kept : plan.kept.filter((n) => current.includes(n))),
    share: new Set(),
  };

  const overlay = openSheetOverlay(`<div class="sheet" id="part-sheet"></div>`);
  const sheet = overlay.querySelector("#part-sheet");
  const stepText = (s) =>
    s.type === "swap"
      ? `🔁 <strong>${escapeHtml(s.exercise.name)}</strong> → <strong>${escapeHtml(s.name)}</strong> <span class="hint">(${escapeHtml(dayLabel(s.dayId))})</span>`
      : `➕ Añadir <strong>${escapeHtml(s.name)}</strong> <span class="hint">(${escapeHtml(dayLabel(s.dayId))})</span>`;
  const check = (attr, i, checked, html) =>
    `<label class="check-row"><input type="checkbox" ${attr}="${i}" ${checked ? "checked" : ""} /> <span>${html}</span></label>`;

  function paint() {
    const modes = [
      ["all", plan.steps.length ? "Adaptar toda mi rutina" : "En todos"],
      ["part", "Adaptar una parte"],
      ["mine", plan.steps.length ? "Solo en lo que ya hago" : "Solo en algunos"],
    ].filter(([id]) => id !== "part" || plan.steps.length);
    let body = "";
    if (state.mode === "all") {
      body = plan.steps.length
        ? `<p class="hint">Se hacen estos cambios y compites en todos los ejercicios de la liga (también en los que se añadan después):</p>
        <ul class="tips-list">${plan.steps.map((s) => `<li>${stepText(s)}</li>`).join("")}</ul>`
        : `<p class="hint">Ya tienes todos en tu rutina: compites en todos (también en los que se añadan después).</p>`;
      body += `
        ${plan.kept.length ? `<p class="hint">✅ Ya tienes: ${plan.kept.map(escapeHtml).join(", ")}.</p>` : ""}`;
    } else if (state.mode === "part") {
      body = `<p class="hint">Marca los cambios que quieres hacer. Compites en los que ya tienes y en los que añadas.</p>
        <div class="sheet-options">${plan.steps.map((s, i) => check("data-step", i, state.steps.has(i), stepText(s))).join("")}</div>
        ${plan.kept.length ? `<p class="hint">✅ Ya tienes: ${plan.kept.map(escapeHtml).join(", ")}.</p>` : ""}`;
    } else {
      body = plan.kept.length
        ? `<p class="hint">Tu rutina no se toca. Marca en cuáles de los que ya haces quieres competir:</p>
           <div class="sheet-options">${plan.kept.map((n, i) => check("data-kept", i, state.kept.has(n), escapeHtml(n))).join("")}</div>`
        : `<p class="hint">No tienes ninguno de los ejercicios de esta liga en tu rutina. Adapta tu rutina o comparte abajo los tuyos.</p>`;
    }
    sheet.innerHTML = `
      <div class="sheet-title">🏆 ¿Cómo quieres participar en «${escapeHtml(league.name)}»?</div>
      <p class="hint">Ejercicios de la liga: ${pool.map(escapeHtml).join(", ")}.</p>
      <div class="choice-row">${modes.map(([id, label]) => `<button class="choice-chip ${state.mode === id ? "active" : ""}" data-mode="${id}">${label}</button>`).join("")}</div>
      ${body}
      ${
        shareable.length && pool.length < 12
          ? `<details class="share-box" ${state.share.size ? "open" : ""}>
               <summary>➕ Compartir ejercicios tuyos con la liga</summary>
               <p class="hint">Se añaden a la liga (máx. 12 en total) y compites en ellos; a los demás les llega un aviso por si también los hacen.</p>
               <div class="sheet-options">${shareable.map((n, i) => check("data-share", i, state.share.has(n), escapeHtml(n))).join("")}</div>
             </details>`
          : ""
      }
      ${plan.steps.length && state.mode !== "mine" ? `<p class="hint">Los ejercicios cambiados empiezan su propio historial; el de los antiguos se conserva.</p>` : ""}
      <button class="primary-btn" id="part-ok">${joining ? "Unirme" : "Guardar"}</button>
      <button class="secondary-btn" id="part-cancel">${joining ? "No unirme" : "Cancelar"}</button>
    `;
    sheet.querySelectorAll("[data-mode]").forEach((b) =>
      b.addEventListener("click", () => {
        state.mode = b.dataset.mode;
        paint();
      })
    );
    sheet.querySelectorAll("[data-step]").forEach((cb) =>
      cb.addEventListener("change", () => (cb.checked ? state.steps.add(Number(cb.dataset.step)) : state.steps.delete(Number(cb.dataset.step))))
    );
    sheet.querySelectorAll("[data-kept]").forEach((cb) =>
      cb.addEventListener("change", () => {
        const n = plan.kept[Number(cb.dataset.kept)];
        cb.checked ? state.kept.add(n) : state.kept.delete(n);
      })
    );
    sheet.querySelectorAll("[data-share]").forEach((cb) =>
      cb.addEventListener("change", () => {
        const n = shareable[Number(cb.dataset.share)];
        if (cb.checked && pool.length + state.share.size >= 12) {
          cb.checked = false;
          return alert("Una liga puede tener como mucho 12 ejercicios.");
        }
        cb.checked ? state.share.add(n) : state.share.delete(n);
      })
    );
    sheet.querySelector("#part-cancel").addEventListener("click", () => overlay.remove());
    sheet.querySelector("#part-ok").addEventListener("click", async (e) => {
      const share = [...state.share];
      let apply = [];
      let exercises;
      if (state.mode === "all") {
        apply = plan.steps;
        exercises = null;
      } else if (state.mode === "part") {
        apply = plan.steps.filter((_, i) => state.steps.has(i));
        exercises = [...plan.kept, ...apply.map((s) => s.name), ...share];
      } else {
        exercises = [...state.kept, ...share];
      }
      if (exercises !== null && !exercises.length) return alert("Elige al menos un ejercicio en el que competir.");
      const btn = e.currentTarget;
      btn.disabled = true;
      try {
        if (apply.length) await applyLeagueAdaptation(apply);
        await onDone({ exercises, share });
        overlay.remove();
      } catch (err) {
        alert(err.message);
        btn.disabled = false;
      }
    });
  }
  paint();
}

/** Ejercicios en los que compite un miembro (null = en todos los de la liga). */
function memberExercises(member, league) {
  return member.exercises || league.exercises;
}

/** Tras guardar series: se sube el resumen a las ligas (agrupado, para no
 * mandar una peticion por serie). */
let leagueSyncTimer = null;
function scheduleLeagueSync() {
  clearTimeout(leagueSyncTimer);
  leagueSyncTimer = setTimeout(syncAllLeagues, 15000);
}

async function openLeagueEditor(container, league) {
  const isNew = !league;
  const selected = new Set(league ? league.exercises : []);
  const choices = await leagueExerciseChoices(league ? league.exercises : []);
  const profile = await getLeagueProfile();
  const overlay = openSheetOverlay(`
    <div class="sheet">
      <div class="sheet-title">${isNew ? "Nueva liga" : "Editar liga"}</div>
      <label class="field-label" for="le-name">Nombre</label>
      <input type="text" id="le-name" class="note-input" maxlength="60" value="${league ? escapeHtml(league.name) : ""}" placeholder="ej. Los del gym" />
      ${
        isNew
          ? `<label class="field-label" for="le-nick">Tu apodo en esta liga</label>
             <input type="text" id="le-nick" class="note-input" maxlength="24" placeholder="ej. Adri" value="${escapeHtml(profile?.lastNickname || profile?.nickname || "")}" />`
          : ""
      }
      <label class="field-label">Ejercicios de la liga (hasta 12)</label>
      <p class="hint">Salen los de tu rutina. Quien se una elige si adapta la suya o compite solo en algunos, y puede compartir los suyos. ${
        isNew ? "" : "Puedes cambiarlos a mitad de temporada."
      }</p>
      <div class="sheet-options le-choices">
        ${choices
          .map(
            (n) => `
          <label class="check-row">
            <input type="checkbox" value="${escapeHtml(n)}" ${selected.has(n) ? "checked" : ""} />
            ${escapeHtml(n)}
          </label>`
          )
          .join("")}
      </div>
      <button class="primary-btn" id="le-save">${isNew ? "Crear liga y empezar temporada" : "Guardar"}</button>
      <button class="secondary-btn" id="le-cancel">Cancelar</button>
    </div>
  `);
  overlay.querySelector("#le-cancel").addEventListener("click", () => overlay.remove());
  overlay.querySelector("#le-save").addEventListener("click", async (e) => {
    const name = overlay.querySelector("#le-name").value.trim();
    const exercises = [...overlay.querySelectorAll(".le-choices input:checked")].map((cb) => cb.value);
    if (!name) return alert("Ponle un nombre a la liga.");
    const nickname = isNew ? overlay.querySelector("#le-nick").value.trim() : null;
    if (isNew && !nickname) return alert("Pon tu apodo en esta liga.");
    if (!exercises.length) return alert("Elige al menos un ejercicio.");
    if (exercises.length > 12) return alert("Máximo 12 ejercicios.");
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      if (isNew) await ensureLeagueProfile();
      const saved = await api(isNew ? "leagues" : `leagues/${league.id}`, {
        method: isNew ? "POST" : "PATCH",
        body: isNew ? { name, exercises, nickname } : { name, exercises },
      });
      if (isNew) await rememberNickname(nickname);
      overlay.remove();
      leagueState.openId = saved.id;
      if (isNew) {
        leagueState.tab = "settings";
        armBackTrap();
      }
      renderLeagueView(container);
    } catch (err) {
      alert(err.message);
      btn.disabled = false;
    }
  });
}

async function renderLeagueDetail(container, leagueId) {
  container.innerHTML = `<p class="hint">Cargando liga…</p>`;
  let data;
  try {
    const summary = (await api("leagues")).find((l) => l.id === leagueId);
    if (summary) await uploadLeagueStats(summary);
    data = await api(`leagues/${leagueId}`);
  } catch (e) {
    container.innerHTML = `<button class="back-btn" id="league-back">← Ligas</button><p class="hint">${escapeHtml(e.message)}</p>`;
    document.getElementById("league-back").addEventListener("click", () => {
      leagueState.openId = null;
      renderLeagueView(container);
    });
    return;
  }

  // Si compites en ejercicios que no estan en tu rutina (p.ej. un admin ha
  // cambiado los de la liga), se avisa con un boton para elegir que hacer.
  const meMember = data.members.find((m) => m.id === data.me);
  const adaptPlan = await planLeagueAdaptation(meMember ? memberExercises(meMember, data.league) : []);
  const { league, me } = data;
  const daysLeft = Math.max(0, Math.ceil((league.seasonEnd - Date.now()) / 86400000));
  const tabs = [
    ["ranking", "🏆 Ranking"],
    ["chat", "💬 Chat"],
    ["members", "👥 Miembros"],
    ["settings", "⚙️ Liga"],
  ];

  container.innerHTML = `
    <button class="back-btn" id="league-back">← Ligas</button>
    <h2 class="exercise-title">${escapeHtml(league.name)}</h2>
    <div class="exercise-meta">Temporada ${league.seasonNo} · ${daysLeft === 0 ? "termina hoy" : `quedan ${daysLeft} días`}</div>
    ${
      adaptPlan.steps.length
        ? `<div class="privacy-box">⚠️ Tu rutina no tiene: <strong>${adaptPlan.steps.map((s) => escapeHtml(s.name)).join(", ")}</strong>. Sin ellos no sumas en esos ejercicios.
             <button class="primary-btn" id="league-adapt">Elegir cómo participar</button></div>`
        : ""
    }
    <div class="choice-row league-tabs">
      ${tabs.map(([id, label]) => `<button class="choice-chip ${leagueState.tab === id ? "active" : ""}" data-tab="${id}">${label}</button>`).join("")}
    </div>
    <div id="league-tab"></div>
  `;

  const rerender = () => renderLeagueDetail(container, leagueId);
  document.getElementById("league-adapt")?.addEventListener("click", () =>
    openMyParticipation(league, meMember, rerender)
  );
  document.getElementById("league-back").addEventListener("click", () => {
    leagueState.openId = null;
    renderLeagueView(container);
  });
  container.querySelectorAll("[data-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      leagueState.tab = btn.dataset.tab;
      rerender();
    });
  });

  const tabEl = document.getElementById("league-tab");
  if (leagueState.tab === "chat") renderLeagueChat(tabEl, data, rerender);
  else if (leagueState.tab === "members") renderLeagueMembers(tabEl, data, rerender);
  else if (leagueState.tab === "settings") renderLeagueSettings(tabEl, data, container, rerender);
  else renderLeagueRanking(tabEl, data);
}

function renderLeagueRanking(el, data) {
  const { league, me } = data;
  if (leagueState.exercise && !league.exercises.includes(leagueState.exercise)) leagueState.exercise = null;
  const metrics = [
    ["strength", "💪 Fuerza relativa"],
    ["progress", "📈 Progreso"],
    ["consistency", "📅 Constancia"],
  ];

  let rows;
  let explain;
  if (leagueState.metric === "progress") {
    rows = progressRows(data);
    explain = "Cuánto ha mejorado cada uno su fuerza estimada esta temporada respecto a cómo empezó.";
  } else if (leagueState.metric === "consistency") {
    rows = consistencyRows(data);
    explain = "Días entrenados esta temporada.";
  } else {
    rows = strengthRows(data, leagueState.exercise);
    explain = leagueState.exercise
      ? "Fuerza estimada (1RM) dividida entre el peso corporal: 1,5× = levantas 1,5 veces lo que pesas. Solo compara a quienes hacen este ejercicio."
      : "Puntos: en cada ejercicio el mejor (para su peso) saca 100 y el resto en proporción; se suman todos. Así cuenta igual la hack que la prensa, aunque en una se mueva mucho más peso.";
  }

  el.innerHTML = `
    <div class="choice-row">
      ${metrics.map(([id, label]) => `<button class="choice-chip ${leagueState.metric === id ? "active" : ""}" data-metric="${id}">${label}</button>`).join("")}
    </div>
    ${
      leagueState.metric === "strength"
        ? `<details class="ex-picker">
            <summary>🏋️ ${leagueState.exercise ? escapeHtml(leagueState.exercise) : "General (todos los ejercicios)"} <span class="hint">▾ cambiar</span></summary>
            <div class="sheet-options">
              <button class="secondary-btn burger-item ${!leagueState.exercise ? "active" : ""}" data-exercise="">General<span class="hint burger-sub">Puntos sumando todos tus ejercicios</span></button>
              ${league.exercises
                .map((n) => {
                  const count = data.members.filter((m) => competes(m, league, n)).length;
                  return `<button class="secondary-btn burger-item ${leagueState.exercise === n ? "active" : ""}" data-exercise="${escapeHtml(n)}">${escapeHtml(
                    n
                  )}<span class="hint burger-sub">${count} ${count === 1 ? "compite" : "compiten"}</span></button>`;
                })
                .join("")}
            </div>
          </details>`
        : ""
    }
    <details class="fold-mini rank-explain"><summary>¿Cómo se puntúa?</summary><p class="hint">${explain}</p></details>
    ${rankingHtml(rows, me)}
    ${
      data.pastSeasons.length
        ? `<h3 class="section-subtitle">Temporadas anteriores</h3>
           <ul class="split-list">${data.pastSeasons.map((s) => `<li>Temporada ${s.seasonNo}: ${pastSeasonWinners(s, league)}</li>`).join("")}</ul>`
        : ""
    }
  `;

  el.querySelectorAll("[data-metric]").forEach((btn) => {
    btn.addEventListener("click", () => {
      leagueState.metric = btn.dataset.metric;
      renderLeagueRanking(el, data);
    });
  });
  el.querySelectorAll("[data-exercise]").forEach((btn) => {
    btn.addEventListener("click", () => {
      leagueState.exercise = btn.dataset.exercise || null;
      renderLeagueRanking(el, data);
    });
  });
}

function pastSeasonWinners(season, league) {
  const fake = {
    league,
    members: season.results.map((r) => ({ id: r.userId, nickname: r.nickname, stats: r.data })),
  };
  const top = (rows) => (rows[0] && rows[0].value !== null ? escapeHtml(rows[0].m.nickname) : "–");
  return `💪 ${top(strengthRows(fake, null))} · 📈 ${top(progressRows(fake))} · 📅 ${top(consistencyRows(fake))}`;
}

const CHAT_POLL_MS = 2000;

function chatMsgHtml(m, me) {
  const when = new Date(m.at).toLocaleString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  return `
    <div class="chat-msg ${m.userId === me ? "me" : ""}">
      <div class="chat-author">${escapeHtml(m.nickname)} · ${when}</div>
      <div>${escapeHtml(m.text)}</div>
    </div>`;
}

/** Chat de la liga: mientras esta abierto pide los mensajes nuevos cada
 * pocos segundos (solo los nuevos, sin recargar todo). */
function renderLeagueChat(el, data) {
  let lastId = data.messages.length ? data.messages[data.messages.length - 1].id : 0;
  el.innerHTML = `
    <div class="chat-list">
      ${
        data.messages.length
          ? data.messages.map((m) => chatMsgHtml(m, data.me)).join("")
          : `<p class="hint chat-empty">Aún no hay mensajes. ¡Rompe el hielo!</p>`
      }
    </div>
    <div class="field-row-inline">
      <input type="text" id="chat-text" class="note-input" maxlength="300" placeholder="Escribe un mensaje…" enterkeyhint="send" />
      <button class="primary-btn" id="chat-send">Enviar</button>
    </div>
    <p class="hint">Los mensajes nuevos aparecen solos.</p>
  `;
  const list = el.querySelector(".chat-list");
  list.scrollTop = list.scrollHeight;

  let polling = false;
  const poll = async () => {
    if (!el.isConnected || leagueState.tab !== "chat") {
      clearInterval(timer);
      return;
    }
    if (document.hidden || polling) return;
    polling = true;
    try {
      const fresh = (await api(`leagues/${data.league.id}/messages?after=${lastId}`)).filter((m) => m.id > lastId);
      if (fresh.length && el.isConnected) {
        const atBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 60;
        list.querySelector(".chat-empty")?.remove();
        list.insertAdjacentHTML("beforeend", fresh.map((m) => chatMsgHtml(m, data.me)).join(""));
        lastId = fresh[fresh.length - 1].id;
        if (atBottom || fresh.some((m) => m.userId === data.me)) list.scrollTop = list.scrollHeight;
      }
    } catch (e) {
      // sin conexion: se reintenta en el siguiente
    }
    polling = false;
  };
  const timer = setInterval(poll, CHAT_POLL_MS);

  const input = el.querySelector("#chat-text");
  const btn = el.querySelector("#chat-send");
  const send = async () => {
    const text = input.value.trim();
    if (!text) return;
    btn.disabled = true;
    try {
      await api(`leagues/${data.league.id}/messages`, { method: "POST", body: { text } });
      input.value = "";
      await poll();
    } catch (err) {
      alert(err.message);
    }
    btn.disabled = false;
  };
  btn.addEventListener("click", send);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") send();
  });
}

function memberBadges(m) {
  return `${m.isOwner ? " 👑" : m.isAdmin ? " ⭐" : ""}`;
}

function renderLeagueMembers(el, data, rerender) {
  const { league, me } = data;
  el.innerHTML = `
    <p class="hint">Toca a alguien para ver en qué compite. 👑 creó la liga · ⭐ admin.</p>
    <div class="sheet-options">
      ${data.members
        .map(
          (m) => `
        <div class="alt-option">
          <button class="member-open" data-member="${m.id}">
            <div class="alt-name">${escapeHtml(m.nickname)}${memberBadges(m)}${m.id === me ? " (tú)" : ""}</div>
            <div class="hint">${memberExercises(m, league).length} ejercicios · ${m.stats ? daysAgoText(m.stats.lastTrained) : "aún sin datos"} ›</div>
          </button>
          ${m.id !== me ? `<div class="alt-actions"><button class="secondary-btn" data-nudge="${m.id}">🔔 Toque</button></div>` : ""}
        </div>`
        )
        .join("")}
    </div>
    <button class="secondary-btn" id="league-invite">📨 Invitar amigos</button>
  `;

  el.querySelector("#league-invite").addEventListener("click", () => {
    if (league.code) shareInvite(league);
    else alert("Pídele el enlace de invitación a un admin (👑 o ⭐).");
  });
  el.querySelectorAll("[data-nudge]").forEach((btn) =>
    btn.addEventListener("click", () => openNudgeSheet(league, data.members.find((m) => m.id === btn.dataset.nudge)))
  );
  el.querySelectorAll("[data-member]").forEach((btn) =>
    btn.addEventListener("click", () => openMemberSheet(data, data.members.find((m) => m.id === btn.dataset.member), rerender))
  );
}

/** Ficha de un miembro: en que compite y sus marcas; los admins pueden
 * nombrarle admin o echarle. */
function openMemberSheet(data, m, rerender) {
  const { league, me } = data;
  const isMe = m.id === me;
  const canManage = league.isAdmin && !isMe && !m.isOwner;
  const rows = memberExercises(m, league)
    .map((n) => {
      const e = m.stats?.ex?.[n];
      const rel = relativeStrength(m.stats, n);
      return `<li><strong>${escapeHtml(n)}</strong>${
        e ? ` · <span class="hint">${fmtW(e.best)} estimados${rel !== null ? ` · ${rel.toFixed(2).replace(".", ",")}× su peso` : ""}</span>` : ` · <span class="hint">aún sin marca</span>`
      }</li>`;
    })
    .join("");
  const overlay = openSheetOverlay(`
    <div class="sheet">
      <div class="sheet-title">${escapeHtml(m.nickname)}${memberBadges(m)}${isMe ? " (tú)" : ""}</div>
      <p class="hint">${m.stats ? `${daysAgoText(m.stats.lastTrained)} · ${m.stats.trainedDays} días esta temporada` : "Aún sin datos esta temporada"}</p>
      <div class="field-label">🎯 Compite en${m.exercises ? "" : " todos"}</div>
      <ul class="tips-list">${rows}</ul>
      <div class="sheet-options">
        ${isMe ? `<button class="primary-btn" id="mem-mine">Cambiar en qué compito</button>` : `<button class="secondary-btn" id="mem-nudge">🔔 Darle un toque</button>`}
        ${canManage ? `<button class="secondary-btn" id="mem-admin">${m.isAdmin ? "Quitar de admin" : "⭐ Hacer admin"}</button>` : ""}
        ${canManage ? `<button class="secondary-btn danger-btn" id="mem-kick">🚫 Echar de la liga</button>` : ""}
      </div>
      <button class="secondary-btn" id="mem-close">Cerrar</button>
    </div>
  `);
  const close = () => overlay.remove();
  overlay.querySelector("#mem-close").addEventListener("click", close);
  overlay.querySelector("#mem-nudge")?.addEventListener("click", () => {
    close();
    openNudgeSheet(league, m);
  });
  overlay.querySelector("#mem-mine")?.addEventListener("click", () => {
    close();
    openMyParticipation(league, m, rerender);
  });
  overlay.querySelector("#mem-admin")?.addEventListener("click", async () => {
    const make = !m.isAdmin;
    if (make && !confirm(`¿Hacer admin a ${m.nickname}? Podrá cambiar el nombre y los ejercicios de la liga, invitar, echar a gente y nombrar más admins.`)) return;
    try {
      await api(`leagues/${league.id}/members/${m.id}`, { method: "PATCH", body: { admin: make } });
      close();
      rerender();
    } catch (e) {
      alert(e.message);
    }
  });
  overlay.querySelector("#mem-kick")?.addEventListener("click", async () => {
    if (!confirm(`¿Echar a ${m.nickname} de la liga?\n\nSe borrarán sus marcas, mensajes y toques de esta liga.`)) return;
    try {
      await api(`leagues/${league.id}/members/${m.id}`, { method: "DELETE" });
      close();
      rerender();
    } catch (e) {
      alert(e.message);
    }
  });
}

function openNudgeSheet(league, target) {
  const overlay = openSheetOverlay(`
    <div class="sheet">
      <div class="sheet-title">🔔 Toque a ${escapeHtml(target.nickname)}</div>
      <p class="hint">Le saldrá al momento si tiene Cutfy abierta, o en cuanto la abra. Máximo 10 toques por minuto.</p>
      <div class="sheet-options">
        ${NUDGE_PRESETS.map((t, i) => `<button class="secondary-btn burger-item" data-preset="${i}">${escapeHtml(t)}</button>`).join("")}
      </div>
      <input type="text" id="nudge-custom" class="note-input" maxlength="140" placeholder="…o escribe el tuyo" />
      <button class="primary-btn" id="nudge-send-custom">Enviar</button>
      <button class="secondary-btn" id="nudge-cancel">Cancelar</button>
    </div>
  `);
  async function send(text) {
    try {
      await api(`leagues/${league.id}/nudges`, { method: "POST", body: { to: target.id, text } });
      overlay.remove();
      alert(`Toque enviado a ${target.nickname} 😈`);
    } catch (e) {
      alert(e.message);
    }
  }
  overlay.querySelectorAll("[data-preset]").forEach((btn) => btn.addEventListener("click", () => send(NUDGE_PRESETS[Number(btn.dataset.preset)])));
  overlay.querySelector("#nudge-send-custom").addEventListener("click", () => {
    const text = overlay.querySelector("#nudge-custom").value.trim();
    if (text) send(text);
  });
  overlay.querySelector("#nudge-cancel").addEventListener("click", () => overlay.remove());
}

function renderLeagueSettings(el, data, container, rerender) {
  const { league } = data;
  const meMember = data.members.find((m) => m.id === data.me);
  const myNickname = meMember?.nickname || "";
  const myExercises = meMember ? memberExercises(meMember, league) : [];
  const admins = data.members.filter((m) => m.isAdmin);
  el.innerHTML = `
    <div class="theme-section">
      <h3 class="section-subtitle">🏷️ Tu apodo en esta liga</h3>
      <div class="field-row-inline">
        <p class="league-nick">${escapeHtml(myNickname)}</p>
        <button class="secondary-btn" id="ls-nick">Cambiar</button>
      </div>
    </div>
    <div class="theme-section">
      <h3 class="section-subtitle">🎯 En qué compites</h3>
      <p class="hint">${meMember?.exercises ? myExercises.map(escapeHtml).join(", ") : "En todos los ejercicios de la liga."} Basta con apuntar tus series en el día: se suben solas a la liga.</p>
      <button class="secondary-btn" id="ls-mine">Cambiar o compartir ejercicios</button>
    </div>
    <div class="theme-section">
      <h3 class="section-subtitle">🏋️ Ejercicios de la liga (${league.exercises.length}/12)</h3>
      <ul class="split-list">${league.exercises.map((n) => `<li>${escapeHtml(n)}</li>`).join("")}</ul>
      ${
        league.isAdmin
          ? `<button class="secondary-btn" id="ls-edit">✏️ Cambiar nombre o ejercicios</button>`
          : `<p class="hint">Solo los admins pueden cambiarlos: ${admins.map((m) => escapeHtml(m.nickname)).join(", ")}. Tú puedes compartir los tuyos arriba.</p>`
      }
    </div>
    ${
      league.isAdmin
        ? `<div class="theme-section">
        <h3 class="section-subtitle">📨 Invitar</h3>
        <p class="hint">Código: <strong class="league-code">${escapeHtml(league.code)}</strong></p>
        <button class="primary-btn" id="ls-share">Compartir enlace de invitación</button>
        <button class="secondary-btn" id="ls-code">🔁 Cambiar código</button>
        <p class="hint">Si el enlace llega a quien no debe, cambia el código: el anterior deja de valer y los que ya están siguen dentro.</p>
      </div>
      <div class="theme-section">
        <h3 class="section-subtitle">⭐ Admins</h3>
        <p class="hint">${admins.map((m) => `${escapeHtml(m.nickname)}${memberBadges(m)}`).join(", ")}. Para nombrar a otro, tócale en Miembros.</p>
      </div>`
        : ""
    }
    <button class="secondary-btn" id="ls-rules">📏 Reglas de la liga</button>
    <button class="secondary-btn" id="ls-leave">🚪 Salir de la liga</button>
  `;

  el.querySelector("#ls-rules").addEventListener("click", () => openLeagueRulesSheet(null));
  el.querySelector("#ls-mine").addEventListener("click", () => openMyParticipation(league, meMember, rerender));
  el.querySelector("#ls-nick").addEventListener("click", () =>
    openNicknameSheet({ title: "Tu apodo en esta liga", current: myNickname, button: "Guardar" }, async (nickname) => {
      await api(`leagues/${league.id}/me`, { method: "PATCH", body: { nickname } });
      await rememberNickname(nickname);
      rerender();
    })
  );

  if (league.isAdmin) {
    el.querySelector("#ls-share").addEventListener("click", () => shareInvite(league));
    el.querySelector("#ls-edit").addEventListener("click", () => openLeagueEditor(container, league));
    el.querySelector("#ls-code").addEventListener("click", async () => {
      if (!confirm("¿Cambiar el código? El enlace anterior dejará de funcionar.")) return;
      try {
        await api(`leagues/${league.id}/code`, { method: "POST" });
        rerender();
      } catch (e) {
        alert(e.message);
      }
    });
  }
  el.querySelector("#ls-leave").addEventListener("click", async () => {
    if (!confirm(`¿Salir de "${league.name}"?\n\nSe borrarán del servidor tus marcas, mensajes y toques de esta liga.`)) return;
    try {
      await api(`leagues/${league.id}/members/${data.me}`, { method: "DELETE" });
      leagueState.openId = null;
      renderLeagueView(container);
    } catch (e) {
      alert(e.message);
    }
  });
}

window.renderLeagueView = renderLeagueView;
window.syncAllLeagues = syncAllLeagues;
window.checkNudges = checkNudges;
window.startNudgeWatch = startNudgeWatch;
window.consumeJoinLinkFromUrl = consumeJoinLinkFromUrl;

/** Cambiar en que compito en una liga (y compartir ejercicios mios). */
function openMyParticipation(league, meMember, rerender) {
  openParticipationSheet(league, { joining: false, current: meMember?.exercises ?? null }, async ({ exercises, share }) => {
    if (share.length) await api(`leagues/${league.id}/exercises`, { method: "POST", body: { names: share } });
    await api(`leagues/${league.id}/me`, { method: "PATCH", body: { exercises } });
    const summary = (await api("leagues")).find((l) => l.id === league.id);
    if (summary) await uploadLeagueStats(summary);
    rerender();
  });
}
window.scheduleLeagueSync = scheduleLeagueSync;
