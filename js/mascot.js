// La mascota: un yorki dibujado en vector (SVG), con cada parte por separado
// para poder animarla (orejas, ojos, boca, cola, cabeza). Estilo: pelo con
// mechones, cara dorada, manta oscura en el lomo, ojos grandes y lengua fuera.
// Poses: idle (contento), party (record), sleep (descanso), sad (te echa de
// menos), train (entrenando). Las animaciones van en css (clases .yk-*).

const YK = {
  tan: "#c98b4c",
  tanLight: "#e0ab6c",
  tanPale: "#eec48d",
  tanShade: "#a86a32",
  saddle: "#3f3a38",
  saddleLight: "#5b5450",
  earIn: "#d98a7e",
  eye: "#24150d",
  eyeRing: "#5c3a22",
  nose: "#1d1513",
  mouth: "#5a2e22",
  tongue: "#ec7f8c",
  tongueDark: "#d0606f",
  outline: "#7a4a22",
};

/** Contorno peludo: elipse con mechones en punta (siempre igual). */
function ykFur(cx, cy, rx, ry, n, amp, phase = 0) {
  let d = "";
  for (let i = 0; i <= n * 2; i++) {
    const a = (i / (n * 2)) * Math.PI * 2 + phase;
    const k = i % 2 ? 1 + amp : 1 - amp * 0.3;
    const x = cx + Math.cos(a) * rx * k;
    const y = cy + Math.sin(a) * ry * k;
    if (i === 0) d += `M${x.toFixed(1)} ${y.toFixed(1)}`;
    else {
      // curva suave hacia la punta: mechon, no estrella
      const am = ((i - 0.5) / (n * 2)) * Math.PI * 2 + phase;
      const qx = cx + Math.cos(am) * rx * (1 + amp * 0.25);
      const qy = cy + Math.sin(am) * ry * (1 + amp * 0.25);
      d += ` Q${qx.toFixed(1)} ${qy.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`;
    }
  }
  return d + " Z";
}

/** Mechones sueltos (trazos) para dar textura de pelo. */
function ykStrands(list, color, width = 2.2) {
  return `<g stroke="${color}" stroke-width="${width}" stroke-linecap="round" fill="none">${list.map((d) => `<path d="${d}"/>`).join("")}</g>`;
}

function ykEyes(mood) {
  if (mood === "sleep") {
    return `<g stroke="${YK.eye}" stroke-width="3.6" stroke-linecap="round" fill="none"><path d="M90 108 Q99 115 108 108"/><path d="M132 108 Q141 115 150 108"/></g>`;
  }
  const sad = mood === "sad";
  const eye = (cx) => `
    <ellipse cx="${cx}" cy="107" rx="12.5" ry="${sad ? 11.5 : 13.5}" fill="${YK.eyeRing}"/>
    <ellipse cx="${cx}" cy="107.5" rx="10.6" ry="${sad ? 9.8 : 11.6}" fill="${YK.eye}"/>
    <circle cx="${cx + 3.8}" cy="102" r="4" fill="#fff"/>
    <circle cx="${cx - 3.4}" cy="110.5" r="1.5" fill="#fff" opacity=".75"/>`;
  const brows =
    sad
      ? ykStrands(["M86 92 L104 97", "M154 92 L136 97"], YK.saddle, 3.2)
      : mood === "train"
      ? ykStrands(["M87 95 L105 92", "M153 95 L135 92"], YK.saddle, 3.4)
      : "";
  return `<g class="yk-eyes">${eye(99)}${eye(141)}</g>${brows}`;
}

function ykMouth(mood) {
  if (mood === "sleep") return `<path d="M112 134 Q120 138 128 134" stroke="${YK.mouth}" stroke-width="2.6" fill="none" stroke-linecap="round"/>`;
  if (mood === "sad") return `<path d="M111 139 Q120 133 129 139" stroke="${YK.mouth}" stroke-width="2.6" fill="none" stroke-linecap="round"/>`;
  const open = mood === "party" || mood === "train";
  return `
    <path d="M108 132 Q114 ${open ? 144 : 139} 120 136 Q126 ${open ? 144 : 139} 132 132" stroke="${YK.mouth}" stroke-width="2.6" fill="${open ? "#7a2f2b" : "none"}" stroke-linecap="round" stroke-linejoin="round"/>
    <g class="yk-tongue"><path d="M113.5 ${open ? 139 : 137} Q113 155 120 156 Q127 155 126.5 ${open ? 139 : 137} Z" fill="${YK.tongue}"/>
    <path d="M120 141 L120 151" stroke="${YK.tongueDark}" stroke-width="1.5" stroke-linecap="round"/></g>`;
}

function ykExtras(mood) {
  if (mood === "sleep") {
    return `<g class="yk-zzz" font-family="Baloo 2, Nunito, system-ui, sans-serif" font-weight="800" fill="${YK.saddleLight}">
      <text x="176" y="62" font-size="22">z</text><text x="190" y="44" font-size="17">z</text><text x="202" y="29" font-size="13">z</text></g>`;
  }
  if (mood === "party") {
    const cols = ["#e5484d", "#f5b301", "#2bb673", "#3b82f6", "#ec4899"];
    return `<g class="yk-confetti">${Array.from(
      { length: 16 },
      (_, i) => `<rect x="${12 + i * 14}" y="-14" width="6" height="11" rx="1.6" fill="${cols[i % 5]}" style="animation-delay:${(i * 0.09).toFixed(2)}s"/>`
    ).join("")}</g>`;
  }
  if (mood === "sad") return `<path class="yk-tear" d="M155 116 q5 9 0 13 q-5 -4 0 -13 Z" fill="#8cc0ee"/>`;
  if (mood === "train") return `<path class="yk-sweat" d="M168 78 q6 10 0 15 q-6 -5 0 -15 Z" fill="#8cc0ee"/>`;
  return "";
}

/** Mancuerna pequena entre las patas (pose entrenando). */
function ykDumbbell() {
  return `<g class="yk-dumbbell">
    <rect x="92" y="212" width="56" height="6" rx="3" fill="#8b8f96"/>
    <rect x="84" y="203" width="12" height="24" rx="3" fill="#3a3d44"/><rect x="144" y="203" width="12" height="24" rx="3" fill="#3a3d44"/>
    <rect x="78" y="207" width="7" height="16" rx="2.5" fill="#55595f"/><rect x="155" y="207" width="7" height="16" rx="2.5" fill="#55595f"/>
  </g>`;
}

/** SVG completo de la mascota en una pose. */
function mascotSvg(mood = "idle", label = "") {
  const tailDown = mood === "sad" || mood === "sleep";
  const body = `
    <ellipse cx="120" cy="250" rx="68" ry="7" fill="#000" opacity=".18"/>
    <g class="yk-tail ${tailDown ? "down" : ""}">
      <path d="${ykFur(70, 216, 15, 12, 10, 0.2, 0.6)}" fill="${YK.saddle}"/>
      <path d="${ykFur(62, 205, 10, 9, 8, 0.22, 0.3)}" fill="${YK.tan}"/>
    </g>
    <path d="${ykFur(120, 208, 54, 42, 30, 0.06, 0.15)}" fill="${YK.saddle}"/>
    <path d="${ykFur(120, 214, 42, 36, 28, 0.07)}" fill="${YK.tan}"/>
    <path d="${ykFur(120, 206, 24, 30, 18, 0.08, 0.2)}" fill="${YK.tanLight}"/>
    ${ykStrands(["M103 190 l-4 12", "M112 196 l-2 13", "M128 196 l2 13", "M137 190 l4 12", "M120 186 l0 12"], YK.tanShade, 2)}
    <g class="yk-paws">
      <path d="${ykFur(101, 239, 15, 10, 10, 0.08)}" fill="${YK.tan}"/>
      <path d="${ykFur(139, 239, 15, 10, 10, 0.08)}" fill="${YK.tan}"/>
      ${ykStrands(["M95 243 l0 4", "M101 244 l0 4", "M135 244 l0 4", "M141 243 l0 4"], YK.tanShade, 1.8)}
    </g>
    ${mood === "train" ? ykDumbbell() : ""}`;

  const head = `
    <g class="yk-head"><g transform="translate(120 118) scale(1.24) translate(-120 -118)">
      <path d="${ykFur(120, 148, 50, 18, 26, 0.12, 0.1)}" fill="${YK.saddle}"/>
      <g class="yk-ear-l">
        <path d="M78 84 Q66 50 66 26 Q66 16 75 21 Q98 36 114 62 Z" fill="${YK.tan}"/>
        <path d="M83 76 Q74 52 74 32 Q92 44 105 63 Z" fill="${YK.earIn}"/>
        ${ykStrands(["M66 34 l-7 -1", "M67 46 l-8 2", "M71 60 l-8 4"], YK.tan, 2.6)}
      </g>
      <g class="yk-ear-r">
        <path d="M162 84 Q174 50 174 26 Q174 16 165 21 Q142 36 126 62 Z" fill="${YK.tan}"/>
        <path d="M157 76 Q166 52 166 32 Q148 44 135 63 Z" fill="${YK.earIn}"/>
        ${ykStrands(["M174 34 l7 -1", "M173 46 l8 2", "M169 60 l8 4"], YK.tan, 2.6)}
      </g>
      <path d="${ykFur(120, 108, 52, 47, 36, 0.06, 0.05)}" fill="${YK.tan}"/>
      <path d="${ykFur(120, 120, 40, 33, 30, 0.07, 0.1)}" fill="${YK.tanLight}"/>
      ${ykStrands(["M96 70 Q104 82 102 92", "M110 64 Q114 78 113 88", "M130 64 Q126 78 127 88", "M144 70 Q136 82 138 92", "M120 62 L120 84"], YK.saddleLight, 2.6)}
      ${ykStrands(["M74 104 l-9 6", "M76 118 l-9 8", "M166 104 l9 6", "M164 118 l9 8"], YK.tan, 2.6)}
      ${ykEyes(mood)}
      <path d="${ykFur(120, 130, 21, 14, 16, 0.08)}" fill="${YK.tanPale}"/>
      <path d="M110 121 Q120 113 130 121 Q131 128 120 130 Q109 128 110 121 Z" fill="${YK.nose}"/>
      <ellipse cx="116" cy="119.5" rx="3.6" ry="1.8" fill="#fff" opacity=".45"/>
      ${ykMouth(mood)}
      ${ykStrands(["M100 134 l-9 9", "M104 140 l-6 12", "M140 134 l9 9", "M136 140 l6 12"], YK.tanPale, 2.4)}
    </g></g>`;

  return `<svg class="yk yk-${mood}" viewBox="0 0 240 262" role="img" aria-label="${label || MASCOT_LABELS[mood] || "Mascota"}">
    ${ykExtras(mood)}
    <g class="yk-dog">${body}${head}</g>
  </svg>`;
}

const MASCOT_LABELS = {
  idle: "El yorki, contento",
  party: "El yorki celebrando un récord",
  sleep: "El yorki durmiendo",
  sad: "El yorki con las orejas gachas, te echa de menos",
  train: "El yorki entrenando con una mancuerna",
};

window.mascotSvg = mascotSvg;
