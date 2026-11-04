// La mascota: el yorki (dibujos elegidos por el usuario, a partir de su
// perro). Cada pose es su propio dibujo, partido en capas del mismo tamano
// (icons/yorki-*.webp) para mover orejas y cola por separado; encima se
// dibujan en SVG los parpados (parpadear) y los extras (zzz, confeti,
// lineas de velocidad). Poses:
//   idle  -> sentado, boca cerrada (lo normal)
//   party -> lengua fuera, dando vueltas con confeti (record)
//   sleep -> tumbado durmiendo (descanso)
//   train -> corriendo (ya has empezado a entrenar)
//   sad   -> triste (si llevas dias sin ir); hasta tener su dibujo, idle
// Coordenadas de cada pose: las de su imagen original recortada.

let MASCOT_DIR = "icons/";
/** Para las pruebas o para incrustar las imagenes (data:) en otra pagina. */
function setMascotImages(dirOrMap) {
  MASCOT_DIR = dirOrMap;
}
function ykImg(file) {
  return typeof MASCOT_DIR === "string" ? `${MASCOT_DIR}yorki-${file}.webp` : MASCOT_DIR[file];
}

const YK_POSES = {
  idle: {
    w: 707, h: 1016,
    layers: [["tail", "normal-tail"], ["base", "normal-base"], ["ear-l", "normal-ear-l"], ["ear-r", "normal-ear-r"]],
    origins: { dog: "354px 1000px", "ear-l": "235px 195px", "ear-r": "520px 185px", tail: "105px 860px" },
    eyes: [{ id: "l", cx: 285, cy: 361, rx: 41, ry: 47 }, { id: "r", cx: 486, cy: 331, rx: 41, ry: 47 }],
  },
  party: {
    w: 610, h: 927,
    layers: [["tail", "tail"], ["base", "base"], ["ear-l", "ear-l"], ["ear-r", "ear-r"]],
    origins: { dog: "305px 905px", "ear-l": "190px 205px", "ear-r": "455px 182px", tail: "96px 790px" },
  },
  sleep: {
    w: 1044, h: 598,
    layers: [["base", "sleep-base"], ["ear-r", "sleep-ear"]],
    origins: { dog: "520px 590px", "ear-r": "470px 168px" },
  },
  train: {
    w: 1225, h: 710,
    // Patas separadas del cuerpo para moverlas a la contra (galope).
    layers: [["legs-back", "run-legs-back"], ["legs-front", "run-legs-front"], ["base", "run-base"]],
    origins: { dog: "640px 680px", "legs-back": "300px 520px", "legs-front": "905px 560px" },
  },
};
const YK_DRAWN = Object.keys(YK_POSES);

function ykLids(eyes, uid) {
  return eyes
    .map(
      (e) => `
    <g class="yk-lid" style="transform-origin:${e.cx}px ${e.cy - e.ry}px">
      <g clip-path="url(#${uid}-eye-${e.id})">
        <ellipse cx="${e.cx}" cy="${e.cy}" rx="${e.rx + 4}" ry="${e.ry + 4}" fill="url(#${uid}-fur)"/>
        <g stroke="#b8743a" stroke-width="5" stroke-linecap="round" fill="none" opacity=".7">
          <path d="M${e.cx - 20} ${e.cy - 40} q8 12 4 26"/><path d="M${e.cx + 2} ${e.cy - 44} q-2 14 2 28"/><path d="M${e.cx + 20} ${e.cy - 38} q-8 12 -4 24"/>
        </g>
      </g>
      <path d="M${e.cx - 30} ${e.cy + 4} Q${e.cx} ${e.cy + 24} ${e.cx + 30} ${e.cy + 4}" stroke="#3b2316" stroke-width="8" fill="none" stroke-linecap="round"/>
    </g>`
    )
    .join("");
}

function ykDefs(eyes, uid) {
  if (!eyes) return "";
  return `<defs>
    <radialGradient id="${uid}-fur" cx="50%" cy="40%" r="60%"><stop offset="0" stop-color="#eba862"/><stop offset=".75" stop-color="#e09a55"/><stop offset="1" stop-color="#c98845"/></radialGradient>
    ${eyes.map((e) => `<clipPath id="${uid}-eye-${e.id}"><ellipse cx="${e.cx}" cy="${e.cy}" rx="${e.rx}" ry="${e.ry}"/></clipPath>`).join("")}
  </defs>`;
}

function ykExtras(pose) {
  if (pose === "sleep") {
    return `<g class="yk-zzz" font-family="Baloo 2, Nunito, system-ui, sans-serif" font-weight="800" fill="#9aa8c0">
      <text x="640" y="150" font-size="90">z</text><text x="700" y="80" font-size="70">z</text><text x="750" y="26" font-size="54">z</text></g>`;
  }
  if (pose === "party") {
    const cols = ["#e5484d", "#f5b301", "#2bb673", "#3b82f6", "#ec4899"];
    return `<g class="yk-confetti">${Array.from(
      { length: 18 },
      (_, i) => `<rect x="${20 + i * 33}" y="-60" width="16" height="28" rx="4" fill="${cols[i % 5]}" style="animation-delay:${(i * 0.08).toFixed(2)}s"/>`
    ).join("")}</g>`;
  }
  if (pose === "train") {
    // Lineas de velocidad detras y polvo en el suelo.
    return `<g class="yk-speed" stroke="#9aa8c0" stroke-width="14" stroke-linecap="round">
        <path d="M170 175 h-150"/><path d="M120 395 h-100"/><path d="M150 452 h-120"/>
      </g>
      <g class="yk-dust" fill="#8a7a6a"><circle cx="160" cy="700" r="26"/><circle cx="90" cy="690" r="18"/><circle cx="30" cy="704" r="12"/></g>`;
  }
  return "";
}

let ykUid = 0;

/** SVG completo de la mascota en una pose. */
function mascotSvg(mood = "idle", label = "") {
  const pose = YK_DRAWN.includes(mood) ? mood : "idle";
  const p = YK_POSES[pose];
  const uid = `yk${++ykUid}`;
  const vars = Object.entries(p.origins).map(([k, v]) => `--o-${k}:${v}`).join(";");
  const layer = ([cls, file]) =>
    cls === "base"
      ? `<image href="${ykImg(file)}" x="0" y="0" width="${p.w}" height="${p.h}"/>`
      : `<g class="yk-${cls}"><image href="${ykImg(file)}" x="0" y="0" width="${p.w}" height="${p.h}"/></g>`;
  const before = pose === "train" ? ykExtras(pose) : "";
  return `<svg class="yk yk-${pose}" data-mood="${mood}" viewBox="0 0 ${p.w} ${p.h}" style="${vars}" role="img" aria-label="${label || MASCOT_LABELS[mood] || "Mascota"}">
    ${ykDefs(p.eyes, uid)}
    ${before}
    <g class="yk-dog">
      ${p.layers.map(layer).join("")}
      ${p.eyes ? ykLids(p.eyes, uid) : ""}
    </g>
    ${pose === "train" ? "" : ykExtras(pose)}
  </svg>`;
}

const MASCOT_LABELS = {
  idle: "El yorki, sentado y tranquilo",
  party: "El yorki celebrando un récord",
  sleep: "El yorki durmiendo",
  sad: "El yorki, te echa de menos",
  train: "El yorki corriendo contigo",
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
