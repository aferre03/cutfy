// Privacidad: la politica (Mas → Privacidad) y, en Ajustes, los botones para
// descargar o borrar los datos (del movil y del servidor de las ligas).
// Cutfy guarda datos de salud (peso, medidas, entrenos), que el RGPD protege
// especialmente: por defecto todo se queda en el movil y solo sale lo que se
// comparte en una liga, con permiso expreso al entrar.

const PRIVACY_UPDATED = "13 de octubre de 2026";
// Email de contacto para dudas y derechos. Hay que rellenarlo antes de publicar.
const PRIVACY_CONTACT = "";

function renderPrivacyView(container) {
  const contact = PRIVACY_CONTACT
    ? `escribe a <strong>${escapeHtml(PRIVACY_CONTACT)}</strong>`
    : "usa los botones de ⚙️ Ajustes → Privacidad (el email de contacto se añadirá cuando la app se publique)";
  container.innerHTML = `
    <div class="privacy-page">
      <h2 class="section-title">🔒 Tu privacidad</h2>
      <p class="hint">Actualizada el ${PRIVACY_UPDATED}.</p>

      <div class="privacy-box">
        <strong>En resumen:</strong> todo lo que apuntas se queda <strong>en tu móvil</strong>. Solo si entras en una <strong>liga</strong> se comparte un resumen con sus miembros, y siempre te lo preguntamos antes. Sin publicidad, sin rastreadores y no vendemos nada a nadie.
      </div>

      <h3>📱 Lo que se guarda en tu móvil</h3>
      <p>Tu rutina, tus series, tu historial, tu peso, tu altura, tu dieta, el cardio y los ajustes. Se guardan en el navegador de tu móvil y <strong>no se envían a ningún sitio</strong>. Si borras los datos del navegador o desinstalas la app, se pierden (por eso existe la copia de seguridad).</p>

      <h3>🏆 Lo que sale del móvil (solo si usas ligas)</h3>
      <ul>
        <li>El <strong>apodo</strong> que elijas en cada liga.</li>
        <li>Tus <strong>marcas</strong> en los ejercicios de la liga (kg estimados) y tu <strong>fuerza relativa a tu peso</strong>. Tu peso corporal <strong>no</strong> se envía: se calcula en el móvil.</li>
        <li>Cuántos <strong>días entrenas</strong> en la temporada y cuándo fue el último.</li>
        <li>Los <strong>mensajes</strong> del chat y los <strong>toques</strong> que mandes.</li>
        <li>Si activas los <strong>avisos</strong>: la dirección de avisos de tu móvil (la crea Apple o Google). Para avisarte del fin del descanso con la app cerrada, también la hora a la que acaba (se borra al avisarte). Los avisos llegan vacíos y el texto se lo pide tu móvil a Cutfy, así que Apple y Google no ven lo que pone. Se borra al desactivarlos o al borrar tus datos de las ligas.</li>
        <li>Una <strong>clave secreta</strong> aleatoria que identifica tu móvil (no hace falta email ni nombre). El servidor solo guarda una huella de ella, no la clave.</li>
      </ul>
      <p>Lo ven los miembros de esa liga. Se guarda en un servidor de <strong>Cloudflare</strong>, que aloja la app. Cloudflare, como cualquier servidor, registra datos técnicos (dirección IP, navegador, hora) durante un tiempo limitado por seguridad.</p>

      <h3>🎯 Para qué y con qué permiso</h3>
      <p>Los datos del móvil, para que la app funcione. Los de las ligas, para la clasificación entre amigos. Como son datos relacionados con tu salud y forma física, solo se comparten con tu <strong>consentimiento expreso</strong> (la casilla que marcas al entrar o crear una liga). Puedes retirarlo cuando quieras saliendo de la liga.</p>

      <h3>📋 Rutinas con código</h3>
      <p>Si pasas una rutina con un código, su texto se guarda en el servidor <strong>24 horas</strong> y luego se borra. No lleva tu nombre ni ningún otro dato.</p>

      <h3>👥 Grupos de entreno</h3>
      <p>Solo si creas o te unes a un grupo (y lo aceptas): el grupo ve tu nombre, los días que puedes ir y un resumen de tu rutina (días, músculos y nombres de ejercicios), y las sesiones conjuntas que propongáis. Tus pesos y tu historial no se envían. Se borra al salir del grupo o al borrar tus datos del servidor.</p>

      <h3>☁️ Copia en la nube</h3>
      <p>Solo si la activas. Antes de subirse, tus datos se <strong>cifran en tu móvil</strong> con tu código de recuperación, que no se envía nunca: en el servidor solo hay un bloque ilegible y una huella del código para encontrarlo. Ni Cutfy ni Cloudflare pueden leerla, y por eso sin el código no se puede recuperar. Se borra cuando la desactivas, al borrar todos tus datos, o sola si pasa un año sin actualizarse.</p>

      <h3>⏳ Cuánto tiempo</h3>
      <ul>
        <li>En el móvil: hasta que tú lo borres.</li>
        <li>En una liga: hasta que salgas de ella (o te echen). Al salir se borran tus marcas, mensajes y toques de esa liga y tu fila en las temporadas pasadas.</li>
        <li>Los toques ya vistos se borran a los 30 días, y los avisos pendientes a las 24 horas.</li>
      </ul>

      <h3>✋ Tus derechos</h3>
      <p>Puedes <strong>ver, descargar, corregir y borrar</strong> tus datos en cualquier momento desde <strong>⚙️ Ajustes → Privacidad</strong>: descargar tu copia, ver lo que hay de ti en el servidor, borrar tus datos de las ligas o borrarlo todo. Para cualquier duda, ${contact}. Si crees que no se respetan tus derechos, puedes reclamar ante la <strong>Agencia Española de Protección de Datos</strong> (aepd.es).</p>

      <h3>🔞 Edad</h3>
      <p>Para usar las ligas tienes que tener <strong>14 años o más</strong>.</p>

      <h3>🩺 Aviso de salud</h3>
      <p>Cutfy da <strong>orientaciones generales</strong> sobre entreno y nutrición. <strong>No es consejo médico</strong> ni sustituye a un médico, fisioterapeuta, nutricionista o entrenador. Si tienes alguna lesión, enfermedad, estás embarazada o tienes dudas, consulta antes con un profesional. Si algo te duele, para.</p>

      <h3>🛡️ Seguridad</h3>
      <p>La app solo carga código de su propia web (nada de terceros) y las ligas van cifradas (https). La <strong>copia de seguridad</strong> contiene todos tus datos y la clave de tus ligas: guárdala en un sitio seguro y no la compartas.</p>

      <h3>📝 Cambios</h3>
      <p>Si esta política cambia, se actualizará la fecha de arriba y, si el cambio es importante, te avisaremos en la app.</p>
    </div>
  `;
}

/** Seccion de Ajustes con los botones de datos. */
function privacySettingsHtml(settings) {
  const hasLeague = !!settings.league;
  return `
    <div class="theme-section">
      <h2 class="section-title">🔒 Privacidad y datos</h2>
      <p class="hint">Tus datos se quedan en este móvil. ${
        hasLeague ? "Por estar en ligas, en el servidor hay tu apodo y un resumen de tus marcas." : "No estás en ninguna liga: no hay nada tuyo en ningún servidor."
      }</p>
      <button class="secondary-btn" id="privacy-policy-btn">📄 Política de privacidad</button>
      ${
        hasLeague
          ? `<button class="secondary-btn" id="privacy-server-export">☁️ Ver qué hay de mí en el servidor</button>
             <button class="secondary-btn" id="privacy-server-delete">🗑️ Borrar mis datos de las ligas</button>`
          : ""
      }
      <button class="secondary-btn danger-btn" id="privacy-wipe">⚠️ Borrar todos mis datos</button>
    </div>
  `;
}

function downloadJson(obj, fileName) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/** Borra el perfil del servidor (sale de todas las ligas) y la clave local. */
async function deleteServerProfile() {
  await disablePush();
  await api("profile", { method: "DELETE" });
  const settings = await DB.get("settings", "main");
  delete settings.league;
  await DB.put("settings", settings);
}

function bindPrivacySettings(container, rerender) {
  container.querySelector("#privacy-policy-btn").addEventListener("click", () => switchToView("privacy"));
  container.querySelector("#privacy-server-export")?.addEventListener("click", async () => {
    try {
      downloadJson(await api("profile/export"), `cutfy-servidor-${todayISO()}.json`);
    } catch (e) {
      alert(e.message);
    }
  });
  container.querySelector("#privacy-server-delete")?.addEventListener("click", async () => {
    if (
      !confirm(
        "Se te sacará de todas tus ligas y se borrará del servidor tu apodo, tus marcas, tus mensajes y tus toques.\n\nTus datos del móvil no se tocan. ¿Seguir?"
      )
    )
      return;
    try {
      await deleteServerProfile();
      alert("Hecho: ya no hay nada tuyo en el servidor.");
      rerender();
    } catch (e) {
      alert(e.message);
    }
  });
  container.querySelector("#privacy-wipe").addEventListener("click", async () => {
    if (
      !confirm(
        "Se borrará TODO: rutina, series, historial, peso, dieta y ajustes de este móvil" +
          ((await getLeagueProfile()) ? ", y tus datos de las ligas en el servidor" : "") +
          ((await DB.get("settings", "main"))?.cloudBackup ? ", y tu copia en la nube" : "") +
          ".\n\nNo se puede deshacer. Si quieres guardar algo, exporta antes una copia. ¿Seguir?"
      )
    )
      return;
    if (!confirm("¿Seguro? Esta es la última confirmación.")) return;
    if (await getLeagueProfile()) {
      try {
        await deleteServerProfile();
      } catch (e) {
        alert(`${e.message}\n\nNo se ha borrado nada. Prueba otra vez con conexión (o borra antes tus datos de las ligas).`);
        return;
      }
    }
    if (!(await deleteCloudBackup())) {
      alert("No se ha podido borrar tu copia en la nube (¿sin conexión?). No se ha borrado nada: prueba otra vez con conexión.");
      return;
    }
    await DB.replaceAll({});
    location.reload();
  });
}

window.renderPrivacyView = renderPrivacyView;
window.privacySettingsHtml = privacySettingsHtml;
window.bindPrivacySettings = bindPrivacySettings;
