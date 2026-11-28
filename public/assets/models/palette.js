import * as THREE from "three";

// Fallbacks mirror public/css/tokens.css so models still look right if the stylesheet is missing.
const FALLBACK = {
  "--bg": "#34495a",
  "--bg-grid": "#405869",
  "--pcb": "#16181a",
  "--pcb-edge": "#26292c",
  "--silk": "#f2f2ee",
  "--pad": "#c9a548",
  "--wire": "#a98be0",
  "--led-red": "#ff4a3d",
  "--led-red-dim": "#4a1a17",
  "--led-green": "#7dff9a",
  "--led-green-dim": "#17402a",
  "--fault": "#ff5a47",
  "--fixed": "#5dfc8a",
  "--meter-body": "#f0c02e",
  "--meter-lcd": "#b4c398",
  "--meter-ink": "#1e2618",
  "--font-mono": "\"Martian Mono\", ui-monospace, monospace",
};

export function readToken(name) {
  let value = "";
  if (typeof document !== "undefined") {
    value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }
  return value || FALLBACK[name] || "#ff00ff";
}

export function getPalette() {
  const c = (name) => new THREE.Color(readToken(name));
  return {
    bg: c("--bg"),
    bgGrid: c("--bg-grid"),
    pcb: c("--pcb"),
    pcbEdge: c("--pcb-edge"),
    silk: c("--silk"),
    pad: c("--pad"),
    wire: c("--wire"),
    ledRed: c("--led-red"),
    ledRedDim: c("--led-red-dim"),
    ledGreen: c("--led-green"),
    ledGreenDim: c("--led-green-dim"),
    fault: c("--fault"),
    fixed: c("--fixed"),
    meterBody: c("--meter-body"),
    meterLcd: c("--meter-lcd"),
    meterInk: c("--meter-ink"),
  };
}
