// Procedural 3D models for Fix the Circuit! (PRD section 7.1).
// Units: 1 = 1 cm, Y up, every group's origin is at its bottom center.
// Every call builds fresh geometries and materials so callers can tint one instance safely.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { getPalette, readToken } from "./palette.js";

const PITCH = 0.254; // 0.1 inch header pitch
const PCB_T = 0.16;
const HEADER_H = 0.85;

// Colors that are physical facts of the parts, not theme tokens.
const PART = {
  header: 0x141414,
  gold: 0xc9a548,
  steel: 0xb9bec4,
  chip: 0x1b1b1d,
  breadboard: 0xe6e8e3,
  railRed: "#d64541",
  railBlue: "#3b6fd4",
  bluePcb: 0x1d3f73,
  pirDome: 0xf4f4ef,
  trimpot: 0x2f5fb0,
  rubberDark: 0x2a2d30,
  probeRed: 0xc8322b,
  probeBlack: 0x1a1a1a,
  buttonCap: 0xd8d6cf,
  ldrBody: 0xd9a066,
  copper: 0xb87333,
};

// ---------- helpers ----------

function std(color, { roughness = 0.8, metalness = 0, ...rest } = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, ...rest });
}

function mesh(geometry, material, name) {
  const m = new THREE.Mesh(geometry, material);
  if (name) m.name = name;
  return m;
}

// Box whose bottom sits at y (instead of being centered on it).
function boxAt(w, h, d, material, { x = 0, y = 0, z = 0, radius = 0, name } = {}) {
  const r = Math.min(radius, w / 2, h / 2, d / 2);
  const geo = r > 0 ? new RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d);
  const m = mesh(geo, material, name);
  m.position.set(x, y + h / 2, z);
  return m;
}

function cylAt(rTop, rBottom, h, material, { x = 0, y = 0, z = 0, seg = 20, name, thetaLength } = {}) {
  const geo = new THREE.CylinderGeometry(rTop, rBottom, h, seg, 1, false, 0, thetaLength ?? Math.PI * 2);
  const m = mesh(geo, material, name);
  m.position.set(x, y + h / 2, z);
  return m;
}

function marker(name, x, y, z) {
  const o = new THREE.Object3D();
  o.name = name;
  o.position.set(x, y, z);
  return o;
}

function legs(group, count, { spacing = PITCH, length = 0.35, radius = 0.025, color = PART.steel, x0 = 0, z = 0 } = {}) {
  const mat = std(color, { roughness: 0.35, metalness: 0.9 });
  const start = x0 - ((count - 1) * spacing) / 2;
  for (let i = 0; i < count; i++) {
    group.add(cylAt(radius, radius, length, mat, { x: start + i * spacing, y: 0, z, seg: 6 }));
  }
}

// Canvas textures only exist in a browser; in Node (tests) they are skipped.
function canvasTexture(widthPx, heightPx, draw) {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = widthPx;
  canvas.height = heightPx;
  draw(canvas.getContext("2d"), widthPx, heightPx);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function decal(w, d, texture, { x = 0, y = 0, z = 0, name } = {}) {
  const mat = new THREE.MeshStandardMaterial({ map: texture, transparent: true, roughness: 0.9, depthWrite: false });
  const m = mesh(new THREE.PlaneGeometry(w, d), mat, name);
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, y, z);
  return m;
}

function shadows(group, { cast = true, receive = true } = {}) {
  group.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = cast;
      o.receiveShadow = receive;
    }
  });
  return group;
}

// Meshes board.js looks up or animates by name; everything else may be merged.
const KEEP_SEPARATE = new Set(["status_led", "lens", "body", "cap", "knob", "dome", "lcd_screen", "horn", "blades"]);

function insideKept(o, root) {
  for (let p = o; p && p !== root; p = p.parent) if (KEEP_SEPARATE.has(p.name)) return true;
  return false;
}

// Merge static meshes that share a material into one mesh each, so a model costs a
// handful of draw calls instead of dozens (the dev board went from 74 to ~12).
function mergeStatic(root) {
  root.updateMatrixWorld(true);
  const toRoot = root.matrixWorld.clone().invert();
  const buckets = new Map();
  root.traverse((o) => {
    if (!o.isMesh || insideKept(o, root) || Array.isArray(o.material)) return;
    if (!buckets.has(o.material)) buckets.set(o.material, []);
    buckets.get(o.material).push(o);
  });
  for (const [material, meshes] of buckets) {
    if (meshes.length < 2) continue;
    let geos = meshes.map((m) => {
      const g = m.geometry.clone();
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(toRoot, m.matrixWorld));
      for (const name of Object.keys(g.attributes)) {
        if (!["position", "normal", "uv"].includes(name)) g.deleteAttribute(name);
      }
      return g;
    });
    if (!geos.every((g) => g.index)) geos = geos.map((g) => (g.index ? g.toNonIndexed() : g));
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!merged) continue;
    for (const m of meshes) {
      m.parent.remove(m);
      m.geometry.dispose();
    }
    root.add(mesh(merged, material, `merged_${meshes[0].name || "static"}`));
  }
  return root;
}

function finalize(group) {
  return shadows(mergeStatic(group));
}

function hex(color) {
  return "#" + color.getHexString();
}

// ---------- dev board ----------

const BOARD_W = 6.9;
const BOARD_D = 5.3;
const DIGITAL_PINS = ["GND", "13", "12", "11", "10", "9", "8", "7", "6", "5", "4", "3", "2"];
const ANALOG_PINS = ["A0", "A1", "A2", "A3", "A4", "A5"];

function headerRow(group, names, { xStart, z, holeMat, bodyMat }) {
  const len = names.length * PITCH;
  group.add(boxAt(len, HEADER_H, PITCH * 1.05, bodyMat, { x: xStart + len / 2 - PITCH / 2, y: PCB_T, z }));
  const holeGeoW = PITCH * 0.45;
  names.forEach((name, i) => {
    const x = xStart + i * PITCH;
    const hole = boxAt(holeGeoW, 0.02, holeGeoW, holeMat, { x, y: PCB_T + HEADER_H - 0.015, z });
    group.add(hole);
    group.add(marker(`pin_${name}`, x, PCB_T + HEADER_H, z));
  });
}

export function createDevBoard() {
  const p = getPalette();
  const g = new THREE.Group();
  g.name = "dev_board";

  const pcbMat = std(p.pcb, { roughness: 0.85 });
  g.add(boxAt(BOARD_W, PCB_T, BOARD_D, pcbMat, { radius: 0.05, name: "pcb" }));

  // Mounting holes with gold rings.
  const ringMat = std(PART.gold, { roughness: 0.3, metalness: 1 });
  for (const [x, z] of [[-2.9, -2.2], [2.9, -2.2], [-2.9, 2.2], [2.9, 2.2]]) {
    const ring = mesh(new THREE.TorusGeometry(0.17, 0.04, 6, 16), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, PCB_T + 0.005, z);
    g.add(ring);
  }

  // Headers: digital along the back edge, power + analog along the front edge.
  const headerMat = std(PART.header, { roughness: 0.6 });
  const holeMat = std(0x050505, { roughness: 1 });
  const backZ = -BOARD_D / 2 + 0.3;
  const frontZ = BOARD_D / 2 - 0.3;
  headerRow(g, DIGITAL_PINS, { xStart: -1.4, z: backZ, holeMat, bodyMat: headerMat });
  headerRow(g, ["5V"], { xStart: -0.9, z: frontZ, holeMat, bodyMat: headerMat });
  headerRow(g, ANALOG_PINS, { xStart: 1.3, z: frontZ, holeMat, bodyMat: headerMat });

  // USB-C port and DC jack on the left edge.
  const steel = std(PART.steel, { roughness: 0.3, metalness: 0.9 });
  g.add(boxAt(0.75, 0.32, 0.9, steel, { x: -BOARD_W / 2 + 0.25, y: PCB_T, z: -1.1, radius: 0.12, name: "usb_port" }));
  g.add(boxAt(1.3, 1.05, 0.9, std(PART.chip, { roughness: 0.5 }), { x: -BOARD_W / 2 + 0.5, y: PCB_T, z: 1.3, radius: 0.08, name: "dc_jack" }));

  // Main MCU (square QFP) with legs on four sides, plus a smaller support chip.
  const chipMat = std(PART.chip, { roughness: 0.45 });
  g.add(boxAt(1.0, 0.14, 1.0, chipMat, { x: 0.9, y: PCB_T, z: 0.2, radius: 0.02, name: "mcu" }));
  const legMat = std(PART.steel, { roughness: 0.35, metalness: 0.9 });
  for (let i = 0; i < 8; i++) {
    const off = -0.4 + i * (0.8 / 7);
    g.add(boxAt(0.05, 0.03, 0.12, legMat, { x: 0.9 + off, y: PCB_T, z: 0.2 - 0.56 }));
    g.add(boxAt(0.05, 0.03, 0.12, legMat, { x: 0.9 + off, y: PCB_T, z: 0.2 + 0.56 }));
    g.add(boxAt(0.12, 0.03, 0.05, legMat, { x: 0.9 - 0.56, y: PCB_T, z: 0.2 + off }));
    g.add(boxAt(0.12, 0.03, 0.05, legMat, { x: 0.9 + 0.56, y: PCB_T, z: 0.2 + off }));
  }
  g.add(boxAt(0.55, 0.1, 0.55, chipMat, { x: -1.0, y: PCB_T, z: 0.1, radius: 0.02 }));

  // Crystal and reset button.
  g.add(boxAt(0.8, 0.3, 0.35, steel, { x: 2.1, y: PCB_T, z: -0.6, radius: 0.15, name: "crystal" }));
  g.add(boxAt(0.5, 0.2, 0.5, steel, { x: -2.4, y: PCB_T, z: -1.75, radius: 0.03, name: "reset_button" }));
  g.add(cylAt(0.13, 0.13, 0.12, std(0x8a1f1f, { roughness: 0.6 }), { x: -2.4, y: PCB_T + 0.2, z: -1.75 }));

  // Small SMD resistors/caps for texture.
  const smdMat = std(0x3b3226, { roughness: 0.7 });
  [[-0.2, 1.0], [0.0, 1.0], [0.2, 1.0], [2.0, 0.6], [2.0, 0.85], [-1.9, 0.6]].forEach(([x, z]) => {
    g.add(boxAt(0.16, 0.06, 0.08, smdMat, { x, y: PCB_T, z }));
  });

  // STATUS lamp: the brightest object in the scene, driven by board.js via emissive.
  const statusMat = std(p.fault, { roughness: 0.35, emissive: p.fault, emissiveIntensity: 0.6, transparent: true, opacity: 0.95 });
  g.add(boxAt(0.9, 0.32, 0.55, statusMat, { x: 2.6, y: PCB_T, z: 1.35, radius: 0.12, name: "status_led" }));

  // Silkscreen labels.
  const silk = canvasTexture(1380, 1060, (ctx, w, h) => {
    const s = w / BOARD_W; // px per cm
    const toX = (x) => (x + BOARD_W / 2) * s;
    const toY = (z) => (z + BOARD_D / 2) * s;
    ctx.fillStyle = hex(p.silk);
    ctx.strokeStyle = hex(p.silk);
    const mono = readToken("--font-mono");
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `600 ${Math.round(0.12 * s)}px ${mono}`;
    DIGITAL_PINS.forEach((n, i) => ctx.fillText(n === "GND" ? "G" : n, toX(-1.4 + i * PITCH), toY(backZ + 0.32)));
    ctx.fillText("5V", toX(-0.9), toY(frontZ - 0.32));
    ANALOG_PINS.forEach((n, i) => ctx.fillText(n, toX(1.3 + i * PITCH), toY(frontZ - 0.32)));
    ctx.font = `700 ${Math.round(0.16 * s)}px ${mono}`;
    ctx.fillText("STATUS", toX(2.6), toY(1.35 - 0.48));
    ctx.fillText("DIGITAL", toX(0.1), toY(backZ + 0.6));
    ctx.fillText("ANALOG IN", toX(1.95), toY(frontZ - 0.6));
    ctx.font = `800 ${Math.round(0.26 * s)}px ${mono}`;
    ctx.textAlign = "left";
    ctx.fillText("FTC-1", toX(-2.2), toY(1.9));
    ctx.lineWidth = 0.02 * s;
    ctx.strokeRect(toX(0.9 - 0.7), toY(0.2 - 0.7), 1.4 * s, 1.4 * s);
  });
  if (silk) g.add(decal(BOARD_W, BOARD_D, silk, { y: PCB_T + 0.003, name: "silkscreen" }));

  return finalize(g);
}

// ---------- breadboard ----------

export function createBreadboard() {
  const g = new THREE.Group();
  g.name = "breadboard";
  const W = 8.2;
  const H = 0.85;
  const D = 5.5;
  g.add(boxAt(W, H, D, std(PART.breadboard, { roughness: 0.9 }), { radius: 0.08, name: "body" }));

  const tex = canvasTexture(1640, 1100, (ctx, w, h) => {
    const s = w / W;
    ctx.fillStyle = "rgba(0,0,0,0)";
    ctx.clearRect(0, 0, w, h);
    // Center channel.
    ctx.fillStyle = "rgba(0,0,0,0.12)";
    ctx.fillRect(0, h / 2 - 0.08 * s, w, 0.16 * s);
    // Power rails.
    const rail = (y, color) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 0.03 * s;
      ctx.beginPath();
      ctx.moveTo(0.3 * s, y);
      ctx.lineTo(w - 0.3 * s, y);
      ctx.stroke();
    };
    rail(0.25 * s, PART.railRed);
    rail(1.0 * s, PART.railBlue);
    rail(h - 1.0 * s, PART.railRed);
    rail(h - 0.25 * s, PART.railBlue);
    // Holes.
    ctx.fillStyle = "#2b2b2b";
    const hole = 0.09 * s;
    const cols = Math.floor((W - 0.6) / PITCH);
    const x0 = (W - (cols - 1) * PITCH) / 2;
    const rowsTop = [1.45, 1.45 + PITCH, 1.45 + PITCH * 2, 1.45 + PITCH * 3, 1.45 + PITCH * 4];
    const rowsAll = [...rowsTop, ...rowsTop.map((r) => D - r)];
    for (let c = 0; c < cols; c++) {
      for (const r of rowsAll) ctx.fillRect((x0 + c * PITCH) * s - hole / 2, r * s - hole / 2, hole, hole);
    }
    for (let c = 0; c < cols; c++) {
      if (c % 6 === 5) continue;
      for (const r of [0.5, 0.5 + PITCH, D - 0.5, D - 0.5 - PITCH]) {
        ctx.fillRect((x0 + c * PITCH) * s - hole / 2, r * s - hole / 2, hole, hole);
      }
    }
  });
  if (tex) g.add(decal(W, D, tex, { y: H + 0.003, name: "breadboard_top" }));

  [-2.7, -0.9, 0.9, 2.7].forEach((x, i) => g.add(marker(`slot_${i}`, x, H, 0)));
  return finalize(g);
}

// ---------- LED ----------

export function createLed(color = "red") {
  const p = getPalette();
  const isRed = color === "red";
  const bright = isRed ? p.ledRed : p.ledGreen;
  const dim = isRed ? p.ledRedDim : p.ledGreenDim;
  const g = new THREE.Group();
  g.name = `led_${isRed ? "red" : "green"}`;

  // Polarity cues like a real LED: the anode (+x side) leg is longer and bent,
  // and the rim has a flat on the cathode (-x) side. Rotating the group 180° about Y
  // (what board.js does for "reversed") visibly moves both cues to the other side.
  const legMat = std(PART.steel, { roughness: 0.35, metalness: 0.9 });
  g.add(cylAt(0.025, 0.025, 0.35, legMat, { x: -PITCH / 2, seg: 6, name: "leg_cathode" }));
  const anode = new THREE.CatmullRomCurve3([
    new THREE.Vector3(PITCH / 2, 0.36, 0),
    new THREE.Vector3(PITCH / 2, 0.22, 0),
    new THREE.Vector3(PITCH / 2 + 0.12, 0.14, 0),
    new THREE.Vector3(PITCH / 2 + 0.12, 0, 0),
  ]);
  g.add(mesh(new THREE.TubeGeometry(anode, 8, 0.025, 6), legMat, "leg_anode"));

  const r = 0.25;
  // Rim with a flat: a partial cylinder plus a thin wall closing the cut on the cathode side.
  const rimMat = std(dim, { roughness: 0.3, transparent: true, opacity: 0.92 });
  const flatAngle = 0.9;
  const rim = mesh(new THREE.CylinderGeometry(r + 0.04, r + 0.04, 0.1, 24, 1, false, -Math.PI / 2 + flatAngle / 2, Math.PI * 2 - flatAngle), rimMat, "rim");
  rim.position.y = 0.35 + 0.05;
  g.add(rim);
  const flatX = -(r + 0.04) * Math.cos(flatAngle / 2);
  g.add(boxAt(0.02, 0.1, 2 * (r + 0.04) * Math.sin(flatAngle / 2), rimMat, { x: flatX, y: 0.35, z: 0 }));

  // Lens: straight barrel + dome as one lathe so "lens" is a single mesh.
  const pts = [
    new THREE.Vector2(0, 0.1),
    new THREE.Vector2(r, 0.1),
    new THREE.Vector2(r, 0.55),
  ];
  for (let i = 1; i <= 8; i++) {
    const a = (i / 8) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.cos(a) * r, 0.55 + Math.sin(a) * r));
  }
  const lensMat = std(dim, { roughness: 0.25, emissive: bright, emissiveIntensity: 0, transparent: true, opacity: 0.92 });
  const lens = mesh(new THREE.LatheGeometry(pts, 20), lensMat, "lens");
  lens.position.y = 0.35;
  g.add(lens);

  g.add(marker("anchor_leg", 0, 0.05, 0));
  return finalize(g);
}

// ---------- buzzer ----------

export function createBuzzer() {
  const g = new THREE.Group();
  g.name = "buzzer";
  legs(g, 2, { spacing: PITCH * 3, length: 0.25 });
  g.add(cylAt(0.6, 0.6, 0.85, std(0x151515, { roughness: 0.55 }), { y: 0.25, seg: 28, name: "body" }));
  const hole = cylAt(0.07, 0.07, 0.02, std(0x000000, { roughness: 1 }), { y: 1.1, seg: 12 });
  g.add(hole);
  // Small "+" mark on top.
  const plusMat = std(0xe8e8e8, { roughness: 0.8 });
  g.add(boxAt(0.2, 0.01, 0.04, plusMat, { x: 0.32, y: 1.1, z: 0 }));
  g.add(boxAt(0.04, 0.01, 0.2, plusMat, { x: 0.32, y: 1.1, z: 0 }));
  g.add(marker("anchor_leg", 0, 0.05, 0));
  return finalize(g);
}

// ---------- sensors ----------

function sensorLdr(g) {
  legs(g, 2, { spacing: PITCH * 1.5, length: 0.55, radius: 0.02 });
  const tex = canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = "#e8d9b8";
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, w / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#c2541f";
    ctx.lineWidth = 14;
    ctx.beginPath();
    for (let i = 0; i < 7; i++) {
      const y = 50 + i * 26;
      ctx.lineTo(i % 2 ? 200 : 56, y);
    }
    ctx.stroke();
  });
  const top = tex ? new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4 }) : std(PART.ldrBody, { roughness: 0.4 });
  const side = std(PART.ldrBody, { roughness: 0.4 });
  const disc = mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.12, 24), [side, top, side]);
  disc.position.y = 0.55 + 0.06;
  g.add(disc);
}

function sensorPot(g) {
  legs(g, 3, { spacing: PITCH * 2, length: 0.3 });
  g.add(boxAt(1.0, 0.55, 1.0, std(PART.trimpot, { roughness: 0.6 }), { y: 0.3, radius: 0.06 }));
  g.add(cylAt(0.2, 0.2, 0.5, std(PART.steel, { roughness: 0.3, metalness: 0.9 }), { y: 0.85 }));
  const knob = cylAt(0.38, 0.42, 0.45, std(0x222222, { roughness: 0.5 }), { y: 1.15, seg: 18, name: "knob" });
  g.add(knob);
  g.add(boxAt(0.06, 0.02, 0.3, std(0xf2f2ee), { y: 1.6, z: -0.15 }));
}

function sensorUltrasonic(g) {
  legs(g, 4, { spacing: PITCH, length: 0.35, color: PART.gold });
  const pcb = boxAt(4.5, 2.0, 0.16, std(PART.bluePcb, { roughness: 0.7 }), { y: 0.35 });
  g.add(pcb);
  const steel = std(PART.steel, { roughness: 0.35, metalness: 0.85 });
  const mesh2 = std(0x2a2a2a, { roughness: 1 });
  for (const x of [-1.3, 1.3]) {
    const can = mesh(new THREE.CylinderGeometry(0.8, 0.8, 1.2, 28), steel);
    can.rotation.x = Math.PI / 2;
    can.position.set(x, 1.35, 0.68);
    g.add(can);
    const grille = mesh(new THREE.CircleGeometry(0.68, 28), mesh2);
    grille.position.set(x, 1.35, 1.285);
    g.add(grille);
  }
  g.add(boxAt(0.6, 0.25, 0.2, steel, { y: 2.0, z: 0.16, radius: 0.1 }));
}

function sensorTemp(g) {
  legs(g, 3, { spacing: PITCH * 0.5, length: 0.45, radius: 0.018 });
  const body = mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.5, 20, 1, false, 0, Math.PI), std(0x121212, { roughness: 0.5 }));
  body.position.y = 0.45 + 0.25;
  body.rotation.y = Math.PI / 2;
  g.add(body);
  g.add(boxAt(0.48, 0.5, 0.02, std(0x161616, { roughness: 0.5 }), { y: 0.45, z: 0 }));
}

function sensorButton(g) {
  legs(g, 2, { spacing: PITCH * 2, length: 0.15 });
  g.add(boxAt(0.6, 0.35, 0.6, std(0x2b2b2b, { roughness: 0.5, metalness: 0.4 }), { y: 0.15, radius: 0.03 }));
  g.add(cylAt(0.18, 0.18, 0.2, std(PART.buttonCap, { roughness: 0.5 }), { y: 0.5, seg: 16, name: "cap" }));
}

function sensorPir(g) {
  legs(g, 3, { spacing: PITCH, length: 0.5, color: PART.gold });
  g.add(boxAt(3.2, 0.16, 2.4, std(PART.bluePcb, { roughness: 0.7 }), { y: 0.5 }));
  const ring = cylAt(1.2, 1.2, 0.15, std(0xe8e8e2, { roughness: 0.6 }), { y: 0.66, seg: 24 });
  g.add(ring);
  const dome = mesh(
    new THREE.SphereGeometry(1.15, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2),
    std(PART.pirDome, { roughness: 0.5, flatShading: true })
  );
  dome.position.y = 0.81;
  g.add(dome);
}

const SENSOR_BUILDERS = {
  LDR: sensorLdr,
  POT: sensorPot,
  ULTRASONIC: sensorUltrasonic,
  TEMP: sensorTemp,
  BUTTON: sensorButton,
  PIR: sensorPir,
};

export function createSensor(type = "LDR") {
  const key = String(type).toUpperCase();
  const build = SENSOR_BUILDERS[key] || SENSOR_BUILDERS.LDR;
  if (!SENSOR_BUILDERS[key]) console.warn(`createSensor: unknown type "${type}", using LDR`);
  const g = new THREE.Group();
  g.name = `sensor_${SENSOR_BUILDERS[key] ? key.toLowerCase() : "ldr"}`;
  build(g);
  g.add(marker("anchor_leg", 0, 0.05, 0));
  return finalize(g);
}

// ---------- servo (SG90) ----------

export function createServo() {
  const g = new THREE.Group();
  g.name = "servo";
  const bodyMat = std(0x1f4fa8, { roughness: 0.35, transparent: true, opacity: 0.9 });
  const white = std(0xf1f1ec, { roughness: 0.55 });

  // Case, mounting ears with screw holes, gear tower and output spline.
  g.add(boxAt(2.3, 2.2, 1.2, bodyMat, { radius: 0.06 }));
  g.add(boxAt(3.2, 0.22, 1.2, bodyMat, { y: 1.5, radius: 0.04 }));
  const holeMat = std(0x0b1220, { roughness: 1 });
  for (const x of [-1.38, 1.38]) g.add(cylAt(0.1, 0.1, 0.24, holeMat, { x, y: 1.5, seg: 10 }));
  g.add(cylAt(0.62, 0.62, 0.3, bodyMat, { x: 0.5, y: 2.2, seg: 24 }));
  g.add(cylAt(0.32, 0.32, 0.18, bodyMat, { x: -0.25, y: 2.2, seg: 16 }));
  g.add(cylAt(0.2, 0.2, 0.28, white, { x: 0.5, y: 2.5, seg: 14 }));

  // Horn: pivot on the spline, angle 0 points along +X (board.js rotates it about Y).
  const horn = new THREE.Group();
  horn.name = "horn";
  horn.position.set(0.5, 2.78, 0);
  horn.add(cylAt(0.32, 0.32, 0.14, white, { seg: 18 }));
  horn.add(boxAt(1.75, 0.12, 0.42, white, { x: 0.78, radius: 0.05 }));
  const hornHoleMat = std(0xb9bcc0, { roughness: 0.8 });
  for (let i = 0; i < 4; i++) horn.add(cylAt(0.05, 0.05, 0.13, hornHoleMat, { x: 0.55 + i * 0.32, y: 0.005, seg: 8 }));
  g.add(horn);

  // Three-wire lead (brown GND, red 5V, orange signal) leaving the -X side.
  const leadColors = [0x6b3e1f, 0xc8322b, 0xe8892b];
  leadColors.forEach((color, i) => {
    const z = (i - 1) * 0.09;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.1, 0.45, z),
      new THREE.Vector3(-1.6, 0.35, z),
      new THREE.Vector3(-2.1, 0.08, z + 0.15),
      new THREE.Vector3(-2.5, 0.05, z + 0.3),
    ]);
    g.add(mesh(new THREE.TubeGeometry(curve, 10, 0.045, 6), std(color, { roughness: 0.6 })));
  });
  g.add(boxAt(0.32, 0.16, 0.36, std(0x151515, { roughness: 0.6 }), { x: -2.6, y: 0, z: 0.3 }));
  g.add(marker("anchor_leg", -2.6, 0.1, 0.3));
  return finalize(g);
}

// ---------- fan (DC motor + driver module) ----------

export function createFan() {
  const g = new THREE.Group();
  g.name = "fan";
  const dark = std(0x24282c, { roughness: 0.7 });
  const metal = std(0xa9aeb4, { roughness: 0.35, metalness: 0.85 });
  const blade = std(new THREE.Color(readToken("--accent")), { roughness: 0.55 });

  // Stand and DC motor (type 130) facing +Z.
  g.add(boxAt(2.4, 0.3, 1.8, dark, { radius: 0.08 }));
  g.add(boxAt(0.35, 2.1, 0.5, dark, { y: 0.3, z: -0.2, radius: 0.05 }));
  const motor = mesh(new THREE.CylinderGeometry(0.6, 0.6, 1.5, 22), metal);
  motor.rotation.x = Math.PI / 2;
  motor.position.set(0, 2.55, -0.1);
  g.add(motor);
  const shaft = mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.4, 8), metal);
  shaft.rotation.x = Math.PI / 2;
  shaft.position.set(0, 2.55, 0.8);
  g.add(shaft);

  // Blades: spin about their local Z (board.js animates rotation.z).
  const blades = new THREE.Group();
  blades.name = "blades";
  blades.position.set(0, 2.55, 0.98);
  const hub = mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.26, 16), blade);
  hub.rotation.x = Math.PI / 2;
  blades.add(hub);
  for (let i = 0; i < 3; i++) {
    const arm = new THREE.Group();
    arm.rotation.z = (i / 3) * Math.PI * 2;
    const b = mesh(new RoundedBoxGeometry(0.7, 1.9, 0.06, 2, 0.03), blade);
    b.position.y = 1.1;
    b.rotation.y = 0.35; // pitch
    arm.add(b);
    blades.add(arm);
  }
  g.add(blades);

  // Driver module on the desk in front, with motor leads.
  g.add(boxAt(1.6, 0.12, 1.2, std(0xa3262b, { roughness: 0.7 }), { y: 0, z: 1.9, radius: 0.03 }));
  g.add(boxAt(0.55, 0.12, 0.45, std(0x111111, { roughness: 0.5 }), { y: 0.12, z: 1.85 }));
  g.add(boxAt(0.7, 0.35, 0.22, std(0x1a1a1a, { roughness: 0.6 }), { x: -0.35, y: 0.12, z: 2.4 }));
  for (const [x, color] of [[0.25, 0xc8322b], [0.4, 0x151515]]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x - 0.1, 2.2, -0.5),
      new THREE.Vector3(x, 1.0, -0.6),
      new THREE.Vector3(x + 0.2, 0.15, 0.9),
      new THREE.Vector3(x + 0.1, 0.15, 1.5),
    ]);
    g.add(mesh(new THREE.TubeGeometry(curve, 12, 0.04, 6), std(color, { roughness: 0.6 })));
  }
  g.add(marker("anchor_leg", -0.35, 0.3, 2.45));
  return finalize(g);
}

// ---------- multimeter ----------

export function createMultimeter() {
  const p = getPalette();
  const g = new THREE.Group();
  g.name = "multimeter";
  const W = 7;
  const H = 2.4;
  const D = 12.6;

  // Lean back on its stand so the LCD faces a camera above and in front.
  const body = new THREE.Group();
  body.name = "multimeter_body";
  body.rotation.x = -0.18;
  body.position.y = 1.25;
  g.add(body);

  body.add(boxAt(W, H, D, std(p.meterBody, { roughness: 0.9 }), { radius: 0.6, name: "holster" }));
  body.add(boxAt(W - 1.0, 0.1, D - 1.2, std(PART.rubberDark, { roughness: 0.7 }), { y: H - 0.02, radius: 0.04, name: "face" }));

  // LCD window: unlit material so the readout stays legible under any lighting.
  body.add(boxAt(5.2, 0.06, 2.6, std(0x111111, { roughness: 0.6 }), { y: H + 0.08, z: -D / 2 + 2.3 }));
  const lcd = mesh(new THREE.PlaneGeometry(4.8, 2.2), new THREE.MeshBasicMaterial({ color: p.meterLcd }), "lcd_screen");
  lcd.rotation.x = -Math.PI / 2;
  lcd.position.set(0, H + 0.15, -D / 2 + 2.3);
  body.add(lcd);

  // Rotary range knob with pointer.
  const knob = cylAt(1.45, 1.55, 0.35, std(0x1b1b1b, { roughness: 0.5 }), { y: H + 0.08, z: 0.6, seg: 28, name: "knob" });
  body.add(knob);
  body.add(boxAt(0.18, 0.06, 1.3, std(0xf2f2ee), { y: H + 0.43, z: 0.6 - 0.55 }));

  // Probe jacks along the bottom edge.
  const jackMat = std(0x0a0a0a, { roughness: 1 });
  const jackRim = [std(PART.probeRed, { roughness: 0.6 }), std(PART.probeBlack, { roughness: 0.6 }), std(PART.probeRed, { roughness: 0.6 })];
  [-1.8, 0, 1.8].forEach((x, i) => {
    body.add(cylAt(0.32, 0.32, 0.06, jackRim[i], { x, y: H + 0.08, z: D / 2 - 1.4, seg: 16 }));
    body.add(cylAt(0.16, 0.16, 0.07, jackMat, { x, y: H + 0.09, z: D / 2 - 1.4, seg: 12 }));
  });

  // Face labels.
  const tex = canvasTexture(600, 1000, (ctx, w, h) => {
    const s = w / (W - 1.0);
    const mono = readToken("--font-mono");
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#e9e6dc";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `700 ${Math.round(0.32 * s)}px ${mono}`;
    const cx = w / 2;
    const cy = (0.6 + (D - 1.2) / 2) * s;
    const labels = ["OFF", "V⎓", "V~", "Ω", "A", "hFE"];
    labels.forEach((t, i) => {
      const a = -Math.PI / 2 + (i - (labels.length - 1) / 2) * 0.5;
      ctx.fillText(t, cx + Math.cos(a) * 2.2 * s, cy + Math.sin(a) * 2.2 * s);
    });
    ctx.font = `600 ${Math.round(0.26 * s)}px ${mono}`;
    ctx.fillText("COM", cx, (D - 1.2 - 0.75) * s);
    ctx.fillText("VΩ", cx + 1.8 * s, (D - 1.2 - 0.75) * s);
    ctx.fillText("10A", cx - 1.8 * s, (D - 1.2 - 0.75) * s);
  });
  if (tex) body.add(decal(W - 1.0, D - 1.2, tex, { y: H + 0.085, name: "face_labels" }));

  // Short probe leads curling out of the jacks.
  const lead = (x, color, bend) => {
    const pts = [
      new THREE.Vector3(x, H + 0.1, D / 2 - 1.4),
      new THREE.Vector3(x, H + 1.0, D / 2 - 0.6),
      new THREE.Vector3(x + bend, 0.6, D / 2 + 1.5),
      new THREE.Vector3(x + bend * 2.2, -0.95, D / 2 + 2.8),
    ];
    const curve = new THREE.CatmullRomCurve3(pts);
    return mesh(new THREE.TubeGeometry(curve, 24, 0.12, 8), std(color, { roughness: 0.6 }));
  };
  body.add(lead(1.8, PART.probeRed, 1.2));
  body.add(lead(0, PART.probeBlack, -1.0));

  // Stand behind so it does not look like it floats.
  g.add(boxAt(W - 1.5, 1.5, 0.4, std(PART.rubberDark, { roughness: 0.9 }), { z: -D / 2 + 1.2 }));

  return finalize(g);
}

// ---------- contact shadow ----------

// Soft blob shadow on the desk (a transparent radial gradient), a cheap stand-in for real
// shadow maps. Origin at the centre, flat on y = 0; add it as a child of the object it grounds.
export function createContactShadow(width, depth, opacity = 0.55) {
  const tex = canvasTexture(256, 256, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, w * 0.18, w / 2, h / 2, w / 2);
    g.addColorStop(0, "rgba(0,0,0,1)");
    g.addColorStop(0.55, "rgba(0,0,0,0.55)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    color: 0x000000,
    transparent: true,
    opacity,
    depthWrite: false,
    alphaMap: tex,
  });
  const m = mesh(new THREE.PlaneGeometry(width, depth), mat, "contact_shadow");
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.012;
  m.renderOrder = -1;
  return m;
}

// ---------- desk mat ----------

export function createDeskMat() {
  const p = getPalette();
  const W = 60;
  const D = 40;
  const tex = canvasTexture(2400, 1600, (ctx, w, h) => {
    const s = w / W;
    ctx.fillStyle = hex(p.bg);
    ctx.fillRect(0, 0, w, h);
    const grid = hex(p.bgGrid);
    ctx.strokeStyle = grid;
    for (let cm = 0; cm <= W; cm++) {
      ctx.lineWidth = cm % 5 === 0 ? 3 : 1;
      ctx.beginPath();
      ctx.moveTo(cm * s, 0);
      ctx.lineTo(cm * s, h);
      ctx.stroke();
    }
    for (let cm = 0; cm <= D; cm++) {
      ctx.lineWidth = cm % 5 === 0 ? 3 : 1;
      ctx.beginPath();
      ctx.moveTo(0, cm * s);
      ctx.lineTo(w, cm * s);
      ctx.stroke();
    }
    // Ruler along the front and left edges.
    const tick = "rgba(232,238,242,0.55)";
    ctx.strokeStyle = tick;
    ctx.fillStyle = tick;
    ctx.font = `600 ${Math.round(0.55 * s)}px ${readToken("--font-mono")}`;
    ctx.textAlign = "center";
    for (let mm = 0; mm <= W * 10; mm++) {
      const x = (mm / 10) * s;
      const len = mm % 10 === 0 ? 0.9 : mm % 5 === 0 ? 0.6 : 0.35;
      ctx.lineWidth = mm % 10 === 0 ? 3 : 1.5;
      ctx.beginPath();
      ctx.moveTo(x, h);
      ctx.lineTo(x, h - len * s);
      ctx.stroke();
      if (mm % 50 === 0 && mm > 0 && mm < W * 10) ctx.fillText(String(mm / 10), x, h - 1.4 * s);
    }
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    for (let mm = 0; mm <= D * 10; mm++) {
      const y = h - (mm / 10) * s;
      const len = mm % 10 === 0 ? 0.9 : mm % 5 === 0 ? 0.6 : 0.35;
      ctx.lineWidth = mm % 10 === 0 ? 3 : 1.5;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(len * s, y);
      ctx.stroke();
      if (mm % 50 === 0 && mm > 0 && mm < D * 10) ctx.fillText(String(mm / 10), 1.2 * s, y);
    }
    // Baked lighting: the mat is unlit (it covers most of the screen, and per-pixel PBR + shadow
    // sampling on it cost ~half the frame on an Intel iGPU), so the desk-lamp falloff is painted in.
    const lamp = ctx.createRadialGradient(w * 0.38, h * 0.42, h * 0.1, w * 0.45, h * 0.5, w * 0.75);
    lamp.addColorStop(0, "rgba(255,240,214,0.10)");
    lamp.addColorStop(0.55, "rgba(0,0,0,0)");
    lamp.addColorStop(1, "rgba(0,0,0,0.35)");
    ctx.fillStyle = lamp;
    ctx.fillRect(0, 0, w, h);
    // ESD mat corner print.
    ctx.font = `700 ${Math.round(0.7 * s)}px ${readToken("--font-mono")}`;
    ctx.fillStyle = "rgba(232,238,242,0.35)";
    ctx.textAlign = "right";
    ctx.fillText("ESD SAFE · 10⁶–10⁹ Ω", w - 1.5 * s, 1.5 * s);
  });
  const mat = tex ? new THREE.MeshBasicMaterial({ map: tex }) : new THREE.MeshBasicMaterial({ color: p.bg });
  const m = mesh(new THREE.PlaneGeometry(W, D), mat, "desk_mat_surface");
  m.rotation.x = -Math.PI / 2;
  m.receiveShadow = false;
  const g = new THREE.Group();
  g.name = "desk_mat";
  g.add(m);
  return g;
}
