import { buildKeypad, bindArrows } from "./keys.js";
import { createOS } from "./os.js";

const NATIVE = { w: 320, h: 780 };
const MIN_ZOOM = 0.7;
const MAX_ZOOM = 1.7;
const STEP = 0.1;
const ZOOM_KEY = "locus-zoom";

const $ = (id) => document.getElementById(id);
const shell = $("calc-shell");
const scaleEl = $("calc-scale");
const calc = $("calc");

const os = createOS({
  statusEl: $("status"),
  bodyEl: $("lcd-body"),
  canvas: $("graph-canvas"),
  calcEl: calc,
});

buildKeypad($("keypad"), (id) => {
  calc.focus();
  os.press(id);
});
bindArrows($("arrows"), (id) => {
  calc.focus();
  os.press(id);
});

let zoom = readZoom();

function readZoom() {
  const saved = Number(localStorage.getItem(ZOOM_KEY));
  if (Number.isFinite(saved) && saved >= MIN_ZOOM && saved <= MAX_ZOOM) return saved;
  return clamp((window.innerHeight - 150) / NATIVE.h, 0.9, 1.25);
}
function clamp(n, min, max) { return Math.min(max, Math.max(min, n)); }
function applyZoom() {
  shell.style.width = `${NATIVE.w * zoom}px`;
  shell.style.height = `${NATIVE.h * zoom}px`;
  scaleEl.style.transform = `scale(${zoom})`;
  scaleEl.style.transformOrigin = "top left";
  $("zoom-level").textContent = `${Math.round(zoom * 100)}%`;
  localStorage.setItem(ZOOM_KEY, String(zoom));
}
function setZoom(next) {
  zoom = clamp(Number(next.toFixed(2)), MIN_ZOOM, MAX_ZOOM);
  applyZoom();
}

$("zoom-in").addEventListener("click", () => setZoom(zoom + STEP));
$("zoom-out").addEventListener("click", () => setZoom(zoom - STEP));
$("reset-btn").addEventListener("click", () => os.resetRAM());
calc.addEventListener("keydown", (e) => os.keydown(e));
calc.addEventListener("click", () => calc.focus());

applyZoom();
calc.focus();
