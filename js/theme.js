// Personalizacion del color de acento de la app (por defecto el rojo del
// tema). Se aplica pisando las variables CSS en tiempo de ejecucion, asi
// que no hace falta re-escribir el CSS por color - el resto de la app ya
// usa var(--accent)/var(--accent-dark)/var(--accent-rgb) en todas partes.

const ACCENT_PRESETS = [
  "#d11507", // rojo (por defecto)
  "#f97316", // naranja
  "#eab308", // amarillo
  "#22c55e", // verde
  "#14b8a6", // turquesa
  "#3b82f6", // azul
  "#8b5cf6", // morado
  "#ec4899", // rosa
];

function hexToRgbTriplet(hex) {
  const clean = hex.replace("#", "");
  const bigint = parseInt(clean, 16);
  return `${(bigint >> 16) & 255}, ${(bigint >> 8) & 255}, ${bigint & 255}`;
}

function darkenHex(hex, factor = 0.75) {
  const clean = hex.replace("#", "");
  const bigint = parseInt(clean, 16);
  const r = Math.round(((bigint >> 16) & 255) * factor);
  const g = Math.round(((bigint >> 8) & 255) * factor);
  const b = Math.round((bigint & 255) * factor);
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

function applyAccentColor(hex) {
  const root = document.documentElement.style;
  if (!hex) {
    root.removeProperty("--accent");
    root.removeProperty("--accent-rgb");
    root.removeProperty("--accent-dark");
    return;
  }
  root.setProperty("--accent", hex);
  root.setProperty("--accent-rgb", hexToRgbTriplet(hex));
  root.setProperty("--accent-dark", darkenHex(hex));
}


// Colores del entreno: "en curso" (ya has empezado, ejercicio a medias) y
// "terminado" (ejercicio completo, dia cerrado), para distinguir de un
// vistazo en que punto vas. Personalizables en Ajustes.
const STATUS_COLOR_DEFAULTS = { live: "#f59e0b", done: "#22c55e" };
const STATUS_COLOR_PRESETS = ["#f59e0b", "#22c55e", "#3b82f6", "#14b8a6", "#8b5cf6", "#ec4899", "#f97316", "#d11507"];

function applyStatusColors(settings) {
  const root = document.documentElement.style;
  for (const kind of ["live", "done"]) {
    const hex = settings?.[`${kind}Color`] || STATUS_COLOR_DEFAULTS[kind];
    root.setProperty(`--${kind}`, hex);
    root.setProperty(`--${kind}-rgb`, hexToRgbTriplet(hex));
  }
}

async function initTheme() {
  const settings = await DB.get("settings", "main");
  if (settings.accentColor) applyAccentColor(settings.accentColor);
  applyStatusColors(settings);
}

window.ACCENT_PRESETS = ACCENT_PRESETS;
window.applyAccentColor = applyAccentColor;
window.initTheme = initTheme;
window.applyStatusColors = applyStatusColors;
window.STATUS_COLOR_DEFAULTS = STATUS_COLOR_DEFAULTS;
window.STATUS_COLOR_PRESETS = STATUS_COLOR_PRESETS;
