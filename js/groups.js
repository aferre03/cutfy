// Grupos de entreno (Amigos → Grupos): calendario conjunto con amigos.
//  - Cada uno marca su disponibilidad: dias de la semana + excepciones en
//    fechas concretas. El calendario resalta los dias en que coincidis.
//  - En un dia comun se puede proponer una sesion conjunta (nadie esta
//    obligado): cada uno dice si va y que dia de SU rutina hace, y entre
//    todos elegis como coincidir: toda la sesion, empezar juntos, a mitad o
//    terminar juntos.
//  - Ese dia, Entrenar pone ese dia de tu rutina (el resto de la semana se
//    recoloca sola), ordena tus ejercicios para que los compartidos caigan
//    en el tramo elegido y te dice a que hora llegar para coincidir.
// Se comparte con el grupo (con permiso): apodo, disponibilidad y un resumen
// de la rutina (dias, musculos y nombres de ejercicios). Pesos e historial no.

const groupState = { openId: null, data: null };
const WEEKDAYS = ["L", "M", "X", "J", "V", "S", "D"];
const WEEKDAY_NAMES = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];
const JOINT_MODE_INFO = {
  all: { icon: "🤝", label: "Toda la sesión", hint: "Hacéis juntos todo el entreno" },
  start: { icon: "🏁", label: "Empezar juntos", hint: "Lo compartido primero; luego cada uno a lo suyo" },
  middle: { icon: "🔀", label: "A mitad", hint: "Cada uno empieza con lo suyo y os juntáis en medio" },
  end: { icon: "🎯", label: "Terminar juntos", hint: "Cada uno a lo suyo y lo compartido al final" },
};
// Cuanto calendario ver (se recuerda en el movil): de 1 semana a 1 mes.
const CAL_RANGES = [
  { weeks: 1, label: "1 sem" },
  { weeks: 2, label: "2 sem" },
  { weeks: 3, label: "3 sem" },
  { weeks: 5, label: "1 mes" },
];

function weekdayOf(iso) {
  return (new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7;
}

/** ¿Puede ir este miembro ese dia? (la excepcion manda sobre lo semanal) */
function isAvailable(member, iso) {
  const a = member.availability || {};
  if (a.exceptions && iso in a.exceptions) return Boolean(a.exceptions[iso]);
  return (a.weekly || []).includes(weekdayOf(iso));
}

/** Resumen de tu rutina para el grupo: dias, musculos y ejercicios (sin pesos). */
async function myRoutineSummary() {
  const settings = await DB.get("settings", "main");
  const t = settings.training;
  const boosts = await weeklySetBoosts(t);
  const days = [];
  for (const dayId of routineDayIds(t, t.daysPerWeek)) {
    const exs = (await getDayExercises(dayId)).filter((e) => !e.onlyDate);
    const exercises = exs.map((e) => ({
      name: e.name,
      sets: effectivePlannedSets(e.plannedSets, e.id, boosts, false),
      rest: e.defaultRestSeconds,
      groups: primaryGroupsOf(e.name),
    }));
    days.push({ id: dayId, label: dayLabel(dayId), groups: [...new Set(exercises.flatMap((e) => e.groups))], exercises });
  }
  return { days };
}

/** Cuanto se parecen dos dias (musculos en comun). */
function dayOverlap(a, b) {
  if (!a || !b) return 0;
  const set = new Set(a.groups || []);
  return (b.groups || []).filter((g) => set.has(g)).length;
}

/** Que dia de tu rutina te conviene para coincidir con los demas. */
function suggestMyDay(myRoutine, others) {
  let best = null;
  for (const d of myRoutine.days || []) {
    const score = others.reduce((acc, o) => acc + dayOverlap(d, o), 0);
    if (!best || score > best.score) best = { day: d, score };
  }
  return best?.day || null;
}

/** Ejercicios de un dia separados en compartidos (trabajan musculos que
 * tambien hacen los demas ese dia) y propios, colocados segun el modo. */
function jointOrder(exercises, otherGroups, mode, groupsOf = (e) => e.groups || []) {
  const shared = exercises.filter((e) => groupsOf(e).some((g) => otherGroups.has(g)));
  const own = exercises.filter((e) => !shared.includes(e));
  if (mode === "start") return { order: [...shared, ...own], shared, before: [] };
  if (mode === "end") return { order: [...own, ...shared], shared, before: own };
  if (mode === "middle") {
    const half = Math.ceil(own.length / 2);
    return { order: [...own.slice(0, half), ...shared, ...own.slice(half)], shared, before: own.slice(0, half) };
  }
  return { order: exercises, shared, before: [] };
}

function minutesOf(exs) {
  return sessionMinutes(exs.map((e) => ({ sets: e.sets, rest: e.rest })));
}

// --- Vista ---
async function renderGroupsView(container) {
  if (groupState.openId) return renderGroupDetail(container);
  const profile = await getLeagueProfile();
  if (!profile) return paintGroupsList(container, [], "");
  // Lo ultimo que se vio, al instante; luego se actualiza con el servidor.
  if (groupState.listCache) paintGroupsList(container, groupState.listCache, "");
  let groups = groupState.listCache || [];
  let error = "";
  try {
    groups = await api("groups");
  } catch (e) {
    error = groupState.listCache ? "" : e.message;
  }
  const changed = JSON.stringify(groups) !== JSON.stringify(groupState.listCache);
  groupState.listCache = groups;
  if (changed || error || !container.querySelector("#group-create")) paintGroupsList(container, groups, error);
}

function paintGroupsList(container, groups, error) {
  if (appState.view !== "groups" || groupState.openId) return;
  container.innerHTML = `
    <div class="groups-view">
      <h2 class="section-title">👥 Grupos de entreno</h2>
      <p class="hint">Quedad para entrenar: cada uno marca cuándo puede ir, la app os dice qué días coincidís y adapta vuestras rutinas para hacer lo mismo juntos (si queréis).</p>
      ${error ? `<p class="hint">⚠️ ${escapeHtml(error)}</p>` : ""}
      ${groups
        .map((g) => `<button class="secondary-btn burger-item" data-group="${g.id}">${escapeHtml(g.name)}<span class="hint burger-sub">${g.members} ${g.members === 1 ? "miembro" : "miembros"}</span></button>`)
        .join("")}
      <button class="primary-btn" id="group-create">+ Crear grupo</button>
      <div class="plate-add">
        <input type="text" id="group-code" class="note-input" maxlength="12" placeholder="Código del grupo" aria-label="Código del grupo" autocapitalize="characters" />
        <button class="secondary-btn" id="group-join">Unirme</button>
      </div>
    </div>`;
  container.querySelectorAll("[data-group]").forEach((b) =>
    b.addEventListener("click", () => {
      groupState.openId = b.dataset.group;
      armBackTrap();
      renderGroupsView(container);
    })
  );
  container.querySelector("#group-create").addEventListener("click", () => openGroupConsent(container, "create"));
  container.querySelector("#group-join").addEventListener("click", () => {
    const code = container.querySelector("#group-code").value.trim().toUpperCase();
    if (code) openGroupConsent(container, "join", code);
  });
}

/** Antes de crear o unirse: que se comparte, nombre/apodo y permiso. */
async function openGroupConsent(container, kind, code = "") {
  let groupName = "";
  if (kind === "join") {
    try {
      await ensureLeagueProfile();
      groupName = (await api(`groups/preview?code=${encodeURIComponent(code)}`)).name;
    } catch (e) {
      alert(e.message);
      return;
    }
  }
  const settings = await DB.get("settings", "main");
  const overlay = openSheetOverlay(`
    <div class="sheet">
      <div class="sheet-title">${kind === "create" ? "+ Crear grupo" : `Unirme a ${escapeHtml(groupName)}`}</div>
      ${kind === "create" ? `<label class="field-label" for="gc-name">Nombre del grupo</label><input type="text" id="gc-name" class="note-input" maxlength="60" placeholder="Los del gym" />` : ""}
      <label class="field-label" for="gc-nick">Tu nombre en el grupo</label>
      <input type="text" id="gc-nick" class="note-input" maxlength="24" value="${escapeHtml(settings.league?.lastNickname || "")}" />
      <div class="privacy-box">🔒 El grupo verá tu nombre, los días que puedes ir y un resumen de tu rutina (días, músculos y nombres de ejercicios). Tus pesos e historial no salen de tu móvil.</div>
      <label class="consent-row"><input type="checkbox" id="gc-ok" /> Acepto compartir esto con el grupo</label>
      <button class="primary-btn" id="gc-go" disabled>${kind === "create" ? "Crear" : "Unirme"}</button>
      <button class="secondary-btn" id="gc-close">Cancelar</button>
    </div>`);
  const go = overlay.querySelector("#gc-go");
  overlay.querySelector("#gc-ok").addEventListener("change", (e) => (go.disabled = !e.target.checked));
  overlay.querySelector("#gc-close").addEventListener("click", () => overlay.remove());
  go.addEventListener("click", async () => {
    const nickname = overlay.querySelector("#gc-nick").value.trim() || "Yo";
    go.disabled = true;
    try {
      await ensureLeagueProfile();
      const routine = await myRoutineSummary();
      const data =
        kind === "create"
          ? await api("groups", { method: "POST", body: { name: overlay.querySelector("#gc-name").value.trim() || "Mi grupo", nickname, routine } })
          : await api("groups/join", { method: "POST", body: { code, nickname, routine } });
      overlay.remove();
      groupState.openId = data.group.id;
      groupState.data = data;
      renderGroupsView(container);
    } catch (e) {
      alert(e.message);
      go.disabled = false;
    }
  });
}

async function renderGroupDetail(container) {
  let data;
  try {
    data = await api(`groups/${groupState.openId}`);
    // Tu rutina al dia para el grupo (si ha cambiado desde la ultima vez).
    const routine = await myRoutineSummary();
    const mine = data.members.find((m) => m.id === data.me);
    if (JSON.stringify(mine?.routine) !== JSON.stringify(routine)) {
      data = await api(`groups/${groupState.openId}/me`, { method: "PATCH", body: { routine } });
    }
  } catch (e) {
    container.innerHTML = `<button class="back-btn" id="group-back">← Grupos</button><p class="hint">⚠️ ${escapeHtml(e.message)}</p>`;
    container.querySelector("#group-back").addEventListener("click", () => ((groupState.openId = null), renderGroupsView(container)));
    return;
  }
  groupState.data = data;
  await cacheJointToday([data]);
  const me = data.members.find((m) => m.id === data.me);
  const today = todayISO();
  const settings = await DB.get("settings", "main");
  const weeks = CAL_RANGES.some((r) => r.weeks === settings.groupCalWeeks) ? settings.groupCalWeeks : 3;
  const start = weekStartISO(today);
  const dates = Array.from({ length: weeks * 7 }, (_, i) => addDaysISO(start, i));
  const sessionsByDate = new Map(data.sessions.map((s) => [s.date, s]));
  const cell = (iso) => {
    if (iso < today) return `<span class="gcal-day past" aria-hidden="true"><span class="gcal-num">${new Date(`${iso}T00:00:00Z`).getUTCDate()}</span></span>`;
    const who = data.members.filter((m) => isAvailable(m, iso));
    const meIn = isAvailable(me, iso);
    const common = meIn && who.length >= 2;
    const s = sessionsByDate.get(iso);
    const yes = s ? Object.values(s.responses).filter((r) => r.answer === "yes").length : 0;
    const d = new Date(`${iso}T00:00:00Z`);
    return `<button class="gcal-day ${common ? "common" : ""} ${meIn ? "me" : ""} ${s ? "has-session" : ""} ${iso === today ? "today" : ""}" data-date="${iso}" aria-label="${WEEKDAY_NAMES[weekdayOf(iso)]} ${d.getUTCDate()}: ${who.length} pueden${s ? `, sesión conjunta (${yes} van)` : ""}">
      <span class="gcal-num">${d.getUTCDate()}</span>
      <span class="gcal-mark">${s ? (yes >= 2 ? "🤝" : "❓") : common ? `${who.length}👥` : ""}</span>
    </button>`;
  };
  container.innerHTML = `
    <div class="groups-view">
      <button class="back-btn" id="group-back">← Grupos</button>
      <div class="title-row">
        <h2 class="exercise-title">${escapeHtml(data.group.name)}</h2>
        <button class="row-icon-btn" id="group-menu" title="Opciones del grupo" aria-label="Opciones del grupo">⋯</button>
      </div>
      <p class="hint">${data.members.map((m) => escapeHtml(m.nickname)).join(" · ")}</p>

      <div class="field-label">Cuándo puedes ir (cada semana)</div>
      <div class="choice-row weekday-row">
        ${WEEKDAYS.map((w, i) => `<button class="choice-chip ${(me.availability?.weekly || []).includes(i) ? "active" : ""}" data-weekday="${i}" aria-pressed="${(me.availability?.weekly || []).includes(i)}" aria-label="${WEEKDAY_NAMES[i]}">${w}</button>`).join("")}
      </div>

      <div class="gcal-head">
        <span class="field-label">Calendario <span class="hint">· toca un día para cambiarlo o quedar</span></span>
      </div>
      <div class="choice-row gcal-range" role="group" aria-label="Cuánto ver">
        ${CAL_RANGES.map((r) => `<button class="choice-chip ${r.weeks === weeks ? "active" : ""}" data-weeks="${r.weeks}" aria-pressed="${r.weeks === weeks}">${r.label}</button>`).join("")}
      </div>
      <div class="gcal gcal-wds" aria-hidden="true">${WEEKDAYS.map((w) => `<span>${w}</span>`).join("")}</div>
      <div class="gcal">${dates.map(cell).join("")}</div>
      <p class="hint gcal-legend">Resaltado: coincidís · 🤝 sesión juntos · ❓ propuesta</p>
    </div>`;
  container.querySelector("#group-back").addEventListener("click", () => {
    groupState.openId = null;
    renderGroupsView(container);
  });
  container.querySelector("#group-menu").addEventListener("click", () => openGroupMenu(container, data));
  container.querySelectorAll("[data-weekday]").forEach((b) =>
    b.addEventListener("click", async () => {
      const i = Number(b.dataset.weekday);
      const weekly = new Set(me.availability?.weekly || []);
      if (weekly.has(i)) weekly.delete(i);
      else weekly.add(i);
      await saveMyAvailability({ ...me.availability, weekly: [...weekly] });
      renderGroupDetail(container);
    })
  );
  container.querySelectorAll("[data-date]").forEach((b) => b.addEventListener("click", () => openGroupDay(container, data, b.dataset.date)));
  container.querySelectorAll("[data-weeks]").forEach((b) =>
    b.addEventListener("click", async () => {
      const s = await DB.get("settings", "main");
      s.groupCalWeeks = Number(b.dataset.weeks);
      await DB.put("settings", s);
      renderGroupDetail(container);
    })
  );
}

async function saveMyAvailability(availability) {
  groupState.data = await api(`groups/${groupState.openId}/me`, { method: "PATCH", body: { availability } });
}

/** Un dia del calendario: quien puede, tu disponibilidad y la sesion conjunta. */
function openGroupDay(container, data, iso) {
  const me = data.members.find((m) => m.id === data.me);
  const others = data.members.filter((m) => m.id !== data.me);
  const session = data.sessions.find((s) => s.date === iso);
  const available = data.members.filter((m) => isAvailable(m, iso));
  const meIn = isAvailable(me, iso);
  const myResp = session?.responses[data.me];
  let mode = session?.mode || "start";
  const d = new Date(`${iso}T00:00:00Z`);
  // Tu dia sugerido: el que mas se parece a lo que hacen los que van.
  const othersDays = others
    .map((o) => {
      const r = session?.responses[o.id];
      if (r?.answer === "yes") return o.routine.days?.find((x) => x.id === r.dayId) || null;
      // Aun no ha dicho que dia hace: el suyo que mas se parece a los tuyos.
      return isAvailable(o, iso) ? suggestMyDay(o.routine, me.routine.days || []) : null;
    })
    .filter(Boolean);
  let myDayId = myResp?.dayId || suggestMyDay(me.routine, othersDays)?.id || me.routine.days?.[0]?.id;

  const overlay = openSheetOverlay(`<div class="sheet" id="gday-sheet"></div>`);
  const el = overlay.querySelector("#gday-sheet");
  function paint() {
    const myDay = me.routine.days?.find((x) => x.id === myDayId);
    const partnerGroups = new Set(othersDays.flatMap((x) => x.groups || []));
    const preview = myDay ? jointOrder(myDay.exercises, partnerGroups, mode) : null;
    el.innerHTML = `
      <div class="sheet-title">${WEEKDAY_NAMES[weekdayOf(iso)][0].toUpperCase() + WEEKDAY_NAMES[weekdayOf(iso)].slice(1)} ${d.getUTCDate()}</div>
      <p class="hint">Pueden ir: ${available.length ? available.map((m) => escapeHtml(m.nickname)).join(", ") : "nadie aún"}</p>
      <div class="choice-row">
        <button class="choice-chip ${meIn ? "active" : ""}" data-avail="1">Puedo ir</button>
        <button class="choice-chip ${meIn ? "" : "active"}" data-avail="0">No puedo</button>
      </div>
      ${
        session
          ? `<div class="field-label">Sesión conjunta</div>
             <ul class="routine-day-list">${data.members
               .map((m) => {
                 const r = session.responses[m.id];
                 return `<li><span>${escapeHtml(m.nickname)}</span><span class="hint">${r ? (r.answer === "yes" ? `✅ ${escapeHtml(r.dayLabel || "va")}` : "❌ no va") : "⏳ sin contestar"}</span></li>`;
               })
               .join("")}</ul>`
          : ""
      }
      ${
        meIn && available.length >= 2
          ? `<div class="field-label">Cómo coincidir</div>
             <div class="sheet-options">${Object.entries(JOINT_MODE_INFO)
               .map(([k, m]) => `<button class="secondary-btn burger-item ${k === mode ? "active" : ""}" data-mode="${k}">${m.icon} ${m.label}<span class="hint burger-sub">${m.hint}</span></button>`)
               .join("")}</div>
             <label class="field-label" for="gday-myday">Qué día de tu rutina haces</label>
             <select id="gday-myday" class="note-input">${(me.routine.days || []).map((x) => `<option value="${escapeHtml(x.id)}" ${x.id === myDayId ? "selected" : ""}>${escapeHtml(x.label)}</option>`).join("")}</select>
             ${
               preview && preview.shared.length
                 ? `<p class="hint">🤝 Juntos: ${preview.shared.map((e) => escapeHtml(e.name)).join(", ")}</p>`
                 : `<p class="hint">Ese día no compartís músculos: podéis ir juntos pero cada uno a lo suyo.</p>`
             }
             <button class="primary-btn" id="gday-yes">${session ? (myResp?.answer === "yes" ? "Guardar cambios" : "✅ Me apunto") : "👥 Proponer sesión juntos"}</button>
             ${session && myResp?.answer !== "no" ? `<button class="secondary-btn" id="gday-no">❌ Esta vez no</button>` : ""}`
          : ""
      }
      ${session && myResp?.answer === "yes" ? `<button class="secondary-btn" id="gday-move">📅 Mover a otro día</button>` : ""}
      ${session && session.createdBy === data.me ? `<button class="secondary-btn" id="gday-cancel">Cancelar la sesión</button>` : ""}
      <button class="secondary-btn" id="gday-close">Cerrar</button>`;
    el.querySelector("#gday-close").addEventListener("click", () => overlay.remove());
    el.querySelectorAll("[data-avail]").forEach((b) =>
      b.addEventListener("click", async () => {
        const exceptions = { ...(me.availability?.exceptions || {}) };
        const want = b.dataset.avail === "1";
        // Si coincide con lo semanal, no hace falta excepcion.
        if (want === (me.availability?.weekly || []).includes(weekdayOf(iso))) delete exceptions[iso];
        else exceptions[iso] = want;
        await saveMyAvailability({ ...me.availability, exceptions });
        // Percance: si ibas a la sesion de ese dia, se avisa de que no vas.
        if (!want && session && myResp?.answer === "yes") {
          groupState.data = await api(`groups/${groupState.openId}/sessions/${session.id}`, { method: "POST", body: { answer: "no" } });
        }
        overlay.remove();
        renderGroupDetail(container);
      })
    );
    el.querySelectorAll("[data-mode]").forEach((b) => b.addEventListener("click", () => ((mode = b.dataset.mode), paint())));
    el.querySelector("#gday-myday")?.addEventListener("change", (e) => ((myDayId = e.target.value), paint()));
    el.querySelector("#gday-yes")?.addEventListener("click", async () => {
      const day = me.routine.days?.find((x) => x.id === myDayId);
      const body = { date: iso, mode, answer: "yes", dayId: myDayId, dayLabel: day?.label };
      try {
        groupState.data = session
          ? await api(`groups/${groupState.openId}/sessions/${session.id}`, { method: "POST", body })
          : await api(`groups/${groupState.openId}/sessions`, { method: "POST", body });
        overlay.remove();
        renderGroupDetail(container);
      } catch (e) {
        alert(e.message);
      }
    });
    el.querySelector("#gday-no")?.addEventListener("click", async () => {
      groupState.data = await api(`groups/${groupState.openId}/sessions/${session.id}`, { method: "POST", body: { answer: "no" } });
      overlay.remove();
      renderGroupDetail(container);
    });
    el.querySelector("#gday-move")?.addEventListener("click", () => {
      overlay.remove();
      openMoveSession(container, data, session);
    });
    el.querySelector("#gday-cancel")?.addEventListener("click", async () => {
      if (!confirm("¿Cancelar la sesión conjunta de ese día?")) return;
      groupState.data = await api(`groups/${groupState.openId}/sessions/${session.id}`, { method: "DELETE" });
      overlay.remove();
      renderGroupDetail(container);
    });
  }
  paint();
}

/** Mover una sesion: los dias que coincidis (y sin otra sesion) en el proximo mes. */
function openMoveSession(container, data, session) {
  const me = data.members.find((m) => m.id === data.me);
  const today = todayISO();
  const going = data.members.filter((m) => session.responses[m.id]?.answer === "yes" && m.id !== data.me);
  const taken = new Set(data.sessions.map((s) => s.date));
  const options = Array.from({ length: 35 }, (_, i) => addDaysISO(today, i)).filter(
    (iso) => iso !== session.date && !taken.has(iso) && isAvailable(me, iso)
  );
  const label = (iso) => {
    const d = new Date(`${iso}T00:00:00Z`);
    const all = going.every((m) => isAvailable(m, iso));
    return `<button class="secondary-btn burger-item" data-move="${iso}">${WEEKDAY_NAMES[weekdayOf(iso)]} ${d.getUTCDate()}${
      all ? `<span class="hint burger-sub">✅ Pueden todos los que iban</span>` : `<span class="hint burger-sub">No todos pueden: tendrán que confirmar</span>`
    }</button>`;
  };
  const best = options.filter((iso) => going.every((m) => isAvailable(m, iso)));
  const rest = options.filter((iso) => !best.includes(iso));
  const overlay = openSheetOverlay(`
    <div class="sheet">
      <div class="sheet-title">📅 Mover la sesión</div>
      <p class="hint">A los demás les llega un aviso para que vuelvan a confirmar.</p>
      <div class="sheet-options">${[...best, ...rest].slice(0, 12).map(label).join("") || `<p class="hint">No hay otros días en que puedas en el próximo mes.</p>`}</div>
      <button class="secondary-btn" id="move-close">Cerrar</button>
    </div>`);
  overlay.querySelector("#move-close").addEventListener("click", () => overlay.remove());
  overlay.querySelectorAll("[data-move]").forEach((b) =>
    b.addEventListener("click", async () => {
      try {
        groupState.data = await api(`groups/${groupState.openId}/sessions/${session.id}/move`, { method: "POST", body: { date: b.dataset.move } });
        overlay.remove();
        renderGroupDetail(container);
      } catch (e) {
        alert(e.message);
      }
    })
  );
}

function openGroupMenu(container, data) {
  const link = `${location.origin}${location.pathname}`;
  const overlay = openSheetOverlay(`
    <div class="sheet">
      <div class="sheet-title">${escapeHtml(data.group.name)}</div>
      <p class="hint">Código para invitar: <strong>${escapeHtml(data.group.code)}</strong> (Amigos → Grupos → Unirme)</p>
      <button class="secondary-btn" id="gm-share">📤 Invitar</button>
      <button class="secondary-btn danger-btn" id="gm-leave">Salir del grupo</button>
      <button class="secondary-btn" id="gm-close">Cerrar</button>
    </div>`);
  overlay.querySelector("#gm-close").addEventListener("click", () => overlay.remove());
  overlay.querySelector("#gm-share").addEventListener("click", () => {
    const text = `Únete a mi grupo de entreno "${data.group.name}" en Cutfy: ${link} → Amigos → Grupos → código ${data.group.code}`;
    if (navigator.share) navigator.share({ text }).catch(() => {});
    else prompt("Copia la invitación:", text);
  });
  overlay.querySelector("#gm-leave").addEventListener("click", async () => {
    if (!confirm("¿Salir del grupo? Se borran tu disponibilidad y tus respuestas.")) return;
    await api(`groups/${data.group.id}/leave`, { method: "POST" });
    overlay.remove();
    groupState.openId = null;
    renderGroupsView(container);
  });
}

// --- Entrenar el dia de la sesion conjunta ---
/** Guarda en el movil la sesion conjunta de hoy (si vas y hay al menos otro). */
async function cacheJointToday(details) {
  const today = todayISO();
  let found = null;
  for (const data of details) {
    const s = data.sessions.find((x) => x.date === today);
    const mine = s?.responses[data.me];
    if (!s || mine?.answer !== "yes") continue;
    const partners = data.members
      .filter((m) => m.id !== data.me && s.responses[m.id]?.answer === "yes")
      .map((m) => ({ nickname: m.nickname, day: m.routine.days?.find((x) => x.id === s.responses[m.id].dayId) || null }));
    if (!partners.length) continue;
    found = { date: today, groupId: data.group.id, groupName: data.group.name, sessionId: s.id, mode: s.mode, dayId: mine.dayId, partners };
    break;
  }
  const settings = await DB.get("settings", "main");
  const before = JSON.stringify(settings.jointToday || null);
  settings.jointToday = found;
  // Ese dia toca el de tu rutina que elegiste (una vez; luego mandas tu).
  if (found?.dayId && settings.jointApplied !== today && getDays().some((d) => d.id === found.dayId)) {
    settings.suggestedDayOverride = found.dayId;
    settings.jointApplied = today;
  }
  if (found && !todaySession(settings)?.partner) {
    settings.sessionToday = { ...(todaySession(settings) || {}), date: today, partner: found.partners.map((p) => p.nickname).join(" y ") };
  }
  if (before !== JSON.stringify(found) || found) await DB.put("settings", settings);
  return found;
}

/** Al abrir la app: mira si hoy hay sesion conjunta (en segundo plano). */
async function refreshJointToday() {
  try {
    if (!(await getLeagueProfile())) return;
    const groups = await api("groups");
    const details = [];
    for (const g of groups.slice(0, 5)) details.push(await api(`groups/${g.id}`));
    const found = await cacheJointToday(details);
    if (found && ["workout", "home"].includes(appState.view)) renderView();
  } catch (e) {
    // sin conexion: se queda lo que hubiera
  }
}

/** Para Entrenar: la sesion conjunta de hoy (o null). */
function jointTodayOf(settings) {
  const j = settings.jointToday;
  return j && j.date === todayISO() ? j : null;
}

/** Banner de Entrenar con lo compartido, el modo y a que hora llegar. */
function jointBannerHtml(joint, exercises) {
  const info = JOINT_MODE_INFO[joint.mode] || JOINT_MODE_INFO.all;
  const otherGroups = new Set(joint.partners.flatMap((p) => p.day?.groups || []));
  const mine = exercises.map((e) => ({ name: effectiveExercise(e).name, sets: e.plannedSets, rest: e.defaultRestSeconds, groups: primaryGroupsOf(effectiveExercise(e).name) }));
  const { shared, before } = jointOrder(mine, otherGroups, joint.mode);
  let arrive = "";
  if (joint.mode === "middle" || joint.mode === "end") {
    // Cuanto tarda cada uno en llegar a lo compartido.
    const myBefore = minutesOf(before);
    const theirs = joint.partners
      .filter((p) => p.day)
      .map((p) => {
        const myGroups = new Set(mine.flatMap((e) => e.groups));
        return { nickname: p.nickname, before: minutesOf(jointOrder(p.day.exercises, myGroups, joint.mode).before) };
      });
    arrive = theirs
      .map((t) => {
        const diff = t.before - myBefore;
        if (Math.abs(diff) < 5) return `Empezad a la vez que ${escapeHtml(t.nickname)}.`;
        return diff > 0 ? `Llega ~${diff} min después que ${escapeHtml(t.nickname)}.` : `Llega ~${-diff} min antes que ${escapeHtml(t.nickname)}.`;
      })
      .join(" ");
  }
  return `
    <div class="joint-banner">
      <div class="joint-title">👥 Hoy con ${joint.partners.map((p) => escapeHtml(p.nickname)).join(" y ")} · ${info.icon} ${info.label}</div>
      ${shared.length ? `<div class="hint">🤝 Juntos: ${shared.map((e) => escapeHtml(e.name)).join(", ")}</div>` : `<div class="hint">Hoy no compartís músculos: cada uno a lo suyo.</div>`}
      ${arrive ? `<div class="hint">⏰ ${arrive}</div>` : ""}
      <button class="link-btn joint-cant" id="joint-cant">No puedo ir hoy</button>
    </div>`;
}

/** Percance el mismo dia: te borras de la sesion (se avisa a los demas) y
 * vuelves a tu rutina normal de hoy. */
async function cancelJointToday() {
  const settings = await DB.get("settings", "main");
  const joint = jointTodayOf(settings);
  if (!joint) return;
  try {
    if (joint.sessionId) await api(`groups/${joint.groupId}/sessions/${joint.sessionId}`, { method: "POST", body: { answer: "no" } });
  } catch (e) {
    alert(`${e.message}\n\nNo se ha podido avisar al grupo; inténtalo con conexión.`);
    return;
  }
  const fresh = await DB.get("settings", "main");
  if (fresh.suggestedDayOverride === joint.dayId) fresh.suggestedDayOverride = null;
  const s = todaySession(fresh);
  if (s && s.partner === joint.partners.map((p) => p.nickname).join(" y ")) delete s.partner;
  fresh.jointToday = null;
  await DB.put("settings", fresh);
}

/** Ordena los ejercicios de hoy segun el modo de la sesion conjunta. */
function jointSortExercises(joint, exercises) {
  const otherGroups = new Set(joint.partners.flatMap((p) => p.day?.groups || []));
  return jointOrder(exercises, otherGroups, joint.mode, (e) => primaryGroupsOf(effectiveExercise(e).name)).order;
}

window.renderGroupsView = renderGroupsView;
window.refreshJointToday = refreshJointToday;
window.jointTodayOf = jointTodayOf;
window.jointBannerHtml = jointBannerHtml;
window.jointSortExercises = jointSortExercises;
window.cancelJointToday = cancelJointToday;
