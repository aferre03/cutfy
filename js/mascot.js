// La mascota: el yorki (dibujo elegido por el usuario, a partir de su perro).
// La imagen va partida en capas del mismo tamano (cuerpo, oreja izquierda,
// oreja derecha y cola: icons/yorki-*.webp) para mover cada parte por
// separado; encima se dibujan en SVG los parpados (parpadear, dormir, pena)
// y los extras de cada pose (zzz, confeti, lagrimita, mancuerna, sudor).
// Poses: idle (contento), party (record), sleep (descanso), sad (te echa de
// menos), train (entrenando). Las animaciones van en css (clases .yk-*).
// Coordenadas: las de la imagen original recortada (610 x 927).

let MASCOT_DIR = "icons/";
/** Para las pruebas o para incrustar las imagenes (data:) en otra pagina. */
function setMascotImages(dirOrMap) {
  MASCOT_DIR = dirOrMap;
}
function ykImg(part) {
  return typeof MASCOT_DIR === "string" ? `${MASCOT_DIR}yorki-${part}.webp` : MASCOT_DIR[part];
}

const YK_W = 610;
const YK_H = 927;
// Ojos (centro y tamano del parpado) y color del pelo de alrededor.
const YK_EYES = [
  { id: "l", cx: 243, cy: 345, rx: 42, ry: 45 },
  { id: "r", cx: 422, cy: 305, rx: 42, ry: 45 },
];

function ykLids() {
  const lid = (e) => `
    <g class="yk-lid yk-lid-${e.id}">
      <g clip-path="url(#yk-eye-${e.id})">
        <ellipse cx="${e.cx}" cy="${e.cy}" rx="${e.rx + 4}" ry="${e.ry + 4}" fill="url(#yk-fur)"/>
        <g stroke="#b8743a" stroke-width="5" stroke-linecap="round" fill="none" opacity=".75">
          <path d="M${e.cx - 22} ${e.cy - 38} q8 12 4 26"/><path d="M${e.cx + 2} ${e.cy - 42} q-2 14 2 28"/><path d="M${e.cx + 22} ${e.cy - 36} q-8 12 -4 24"/>
        </g>
      </g>
      <path d="M${e.cx - 32} ${e.cy + 4} Q${e.cx} ${e.cy + 26} ${e.cx + 32} ${e.cy + 4}" stroke="#3b2316" stroke-width="9" fill="none" stroke-linecap="round"/>
    </g>`;
  return YK_EYES.map(lid).join("");
}

function ykDefs() {
  return `<defs>
    <radialGradient id="yk-fur" cx="50%" cy="40%" r="60%"><stop offset="0" stop-color="#e6a462"/><stop offset=".75" stop-color="#d8954f"/><stop offset="1" stop-color="#c4813f"/></radialGradient>
    ${YK_EYES.map((e) => `<clipPath id="yk-eye-${e.id}"><ellipse cx="${e.cx}" cy="${e.cy}" rx="${e.rx}" ry="${e.ry}"/></clipPath>`).join("")}
  </defs>`;
}

function ykExtras(mood) {
  if (mood === "sleep") {
    return `<g class="yk-zzz" font-family="Baloo 2, Nunito, system-ui, sans-serif" font-weight="800" fill="#9aa4b5">
      <text x="520" y="150" font-size="70">z</text><text x="565" y="90" font-size="54">z</text><text x="600" y="42" font-size="40">z</text></g>`;
  }
  if (mood === "party") {
    const cols = ["#e5484d", "#f5b301", "#2bb673", "#3b82f6", "#ec4899"];
    return `<g class="yk-confetti">${Array.from(
      { length: 18 },
      (_, i) => `<rect x="${20 + i * 33}" y="-60" width="16" height="28" rx="4" fill="${cols[i % 5]}" style="animation-delay:${(i * 0.08).toFixed(2)}s"/>`
    ).join("")}</g>`;
  }
  if (mood === "sad") {
    return `<path class="yk-tear" d="M472 352 q14 26 0 38 q-14 -12 0 -38 Z" fill="#8cc0ee"/>
      <g class="yk-cloud" fill="#9aa4b5"><ellipse cx="300" cy="-34" rx="80" ry="34"/><ellipse cx="248" cy="-20" rx="48" ry="28"/><ellipse cx="356" cy="-18" rx="52" ry="28"/></g>
      <g class="yk-rain" stroke="#8cc0ee" stroke-width="6" stroke-linecap="round"><path d="M262 14 l-8 26"/><path d="M302 18 l-8 26"/><path d="M342 14 l-8 26"/></g>`;
  }
  if (mood === "train") return `<path class="yk-sweat" d="M560 178 q16 28 0 40 q-16 -12 0 -40 Z" fill="#8cc0ee"/>`;
  return "";
}

// Poses que se ven de verdad con este dibujo: contento y record. El resto
// (dormir, correr, triste) necesitan su propio dibujo; mientras no lo haya,
// se ve contento (el texto de al lado ya dice lo que pasa).
const YK_DRAWN_POSES = ["idle", "party"];

/** SVG completo de la mascota en una pose. */
function mascotSvg(mood = "idle", label = "") {
  const pose = YK_DRAWN_POSES.includes(mood) ? mood : "idle";
  const layer = (part) => `<image href="${ykImg(part)}" x="0" y="0" width="${YK_W}" height="${YK_H}"/>`;
  return `<svg class="yk yk-${pose}" data-mood="${mood}" viewBox="0 0 ${YK_W} ${YK_H}" role="img" aria-label="${label || MASCOT_LABELS[mood] || "Mascota"}">
    ${ykDefs()}
    <ellipse cx="305" cy="905" rx="250" ry="22" fill="#000" opacity=".22"/>
    <g class="yk-dog">
      <g class="yk-tail">${layer("tail")}</g>
      ${layer("base")}
      <g class="yk-ear-l">${layer("ear-l")}</g>
      <g class="yk-ear-r">${layer("ear-r")}</g>
      ${ykLids()}
    </g>
    ${ykExtras(pose)}
  </svg>`;
}

const MASCOT_LABELS = {
  idle: "El yorki, contento",
  party: "El yorki celebrando un récord",
  sleep: "El yorki durmiendo",
  sad: "El yorki con las orejas gachas, te echa de menos",
  train: "El yorki entrenando con una mancuerna",
};

// --- Tocar al perro: cada vez una gracia distinta ---
const YK_TRICKS = ["spin", "flip", "tilt", "shake", "bark"];
let lastTrick = null;

/** Hace una gracia al azar (nunca la misma dos veces seguidas). */
function playMascotTrick(button) {
  const svg = button.querySelector(".yk");
  if (!svg || svg.dataset.trick) return null;
  const options = YK_TRICKS.filter((t) => t !== lastTrick);
  const trick = options[Math.floor(Math.random() * options.length)];
  lastTrick = trick;
  svg.dataset.trick = trick;
  svg.classList.add(`yk-trick-${trick}`);
  if (trick === "bark") {
    const bubble = document.createElement("span");
    bubble.className = "yk-bark";
    bubble.textContent = ["¡Guau!", "¡Guau guau!", "¡Wof!"][Math.floor(Math.random() * 3)];
    button.appendChild(bubble);
    setTimeout(() => bubble.remove(), 1100);
  }
  if (navigator.vibrate) navigator.vibrate(15);
  setTimeout(() => {
    svg.classList.remove(`yk-trick-${trick}`);
    delete svg.dataset.trick;
  }, 1000);
  return trick;
}

window.playMascotTrick = playMascotTrick;
window.mascotSvg = mascotSvg;
window.setMascotImages = setMascotImages;
