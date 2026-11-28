import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

// Load D's 3D asset builders if available; fall back to local placeholders otherwise.
const assetModels = await import("../assets/models/index.js").catch(() => null);

const VALID_STATUS = new Set(["fault", "fixed"]);
const VALID_LED_STATES = new Set(["on", "off", "blink"]);
const VALID_BUZZER_STATES = new Set(["off", "on", "beep"]);
const VALID_SENSOR_TYPES = new Set(["LDR", "POT", "ULTRASONIC", "TEMP", "BUTTON", "PIR"]);

const SLOT_ORDER = [
  ["led_red", "slot_0"],
  ["led_green", "slot_1"],
  ["buzzer", "slot_2"],
  ["sensor", "slot_3"],
  // PRD 13: servo and fan sit on the desk in front of the breadboard, not in a slot.
  ["servo", null],
  ["fan", null],
];
const PWM_PINS = new Set(["3", "5", "6", "9", "10", "11"]);
const pinLabel = (pin) => (PWM_PINS.has(pin) ? `~${pin}` : pin);

const DIGITAL_PINS = ["13", "12", "11", "10", "9", "8", "7", "6", "5", "4", "3", "2"];
const ANALOG_PINS = ["A0", "A1", "A2", "A3", "A4", "A5"];

const FALLBACK_TOKENS = {
  "--bg": "#34495a",
  "--bg-grid": "#405869",
  "--panel": "#1c252d",
  "--panel-edge": "#2c3a46",
  "--ink": "#e8eef2",
  "--ink-dim": "#9db0be",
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
  "--serial-bg": "#0d1114",
  "--serial-ink": "#b6f0c6",
  "--accent": "#f0c02e",
  "--font-mono": '"Martian Mono", ui-monospace, "DejaVu Sans Mono", monospace',
};

function readTokens() {
  const styles = getComputedStyle(document.documentElement);
  const tokens = {};
  for (const [key, fallback] of Object.entries(FALLBACK_TOKENS)) {
    const val = styles.getPropertyValue(key).trim();
    tokens[key] = val || fallback;
  }
  return tokens;
}

function makeColor(hex) {
  return new THREE.Color(hex);
}

function getPrimaryMaterial(mesh) {
  if (!mesh?.material) return null;
  return Array.isArray(mesh.material) ? mesh.material[0] ?? null : mesh.material;
}

function disposeObjectTree(root) {
  root.traverse((obj) => {
    if (obj.geometry) {
      obj.geometry.dispose();
    }
    if (obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (mat.map) mat.map.dispose();
        if (mat.emissiveMap) mat.emissiveMap.dispose();
        mat.dispose();
      }
    }
  });
}

function createGlowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
  grad.addColorStop(0, "rgba(255, 255, 255, 0.95)");
  grad.addColorStop(0.28, "rgba(255, 255, 255, 0.45)");
  grad.addColorStop(0.65, "rgba(255, 255, 255, 0.12)");
  grad.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ---------------------------------------------------------------------------
// Placeholder model builders (used when public/assets/models/index.js is absent)
// ---------------------------------------------------------------------------

function createDeskMatTexture(tokens) {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 682;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = tokens["--bg"];
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = tokens["--bg-grid"];
  ctx.lineWidth = 1;
  const step = 32;
  for (let x = 0; x <= canvas.width; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, canvas.height);
    ctx.stroke();
  }
  for (let y = 0; y <= canvas.height; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(canvas.width, y);
    ctx.stroke();
  }

  ctx.strokeStyle = "rgba(232, 238, 242, 0.35)";
  ctx.fillStyle = "rgba(232, 238, 242, 0.45)";
  ctx.font = "12px monospace";
  for (let i = 0; i <= 60; i++) {
    const x = (i / 60) * (canvas.width - 64) + 32;
    const h = i % 5 === 0 ? 14 : 7;
    ctx.beginPath();
    ctx.moveTo(x, canvas.height - 8);
    ctx.lineTo(x, canvas.height - 8 - h);
    ctx.stroke();
    if (i % 10 === 0) {
      ctx.fillText(String(i), x - 6, canvas.height - 26);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function fallbackCreateDeskMat() {
  const tokens = readTokens();
  const group = new THREE.Group();
  const tex = createDeskMatTexture(tokens);
  const geo = new THREE.PlaneGeometry(56, 38);
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.92,
    metalness: 0.02,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.receiveShadow = true;
  group.add(mesh);
  return group;
}

function createDevBoardTexture(tokens) {
  const canvas = document.createElement("canvas");
  canvas.width = 700;
  canvas.height = 530;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = tokens["--pcb"];
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = tokens["--pcb-edge"];
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);

  ctx.strokeStyle = "rgba(242, 242, 238, 0.08)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 12; i++) {
    const x = 140 + i * 38;
    ctx.beginPath();
    ctx.moveTo(x, 60);
    ctx.lineTo(x, 180);
    ctx.lineTo(350, 265);
    ctx.stroke();
  }

  ctx.fillStyle = tokens["--silk"];
  ctx.font = "bold 18px monospace";
  ctx.fillText("DEV-BOARD v2", 260, 200);
  ctx.font = "bold 14px monospace";
  ctx.fillText("STATUS", 565, 130);

  ctx.font = "bold 13px monospace";
  ctx.textAlign = "center";
  DIGITAL_PINS.forEach((pin, idx) => {
    const x = 145 + idx * 38;
    ctx.fillText(pin, x, 64);
  });
  ctx.fillText("GND", 601, 64);

  ctx.fillText("5V", 183, 476);
  ctx.fillText("GND", 221, 476);
  ANALOG_PINS.forEach((pin, idx) => {
    const x = 355 + idx * 38;
    ctx.fillText(pin, x, 476);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function fallbackCreateDevBoard() {
  const tokens = readTokens();
  const group = new THREE.Group();

  const pcbGeo = new THREE.BoxGeometry(7.0, 0.16, 5.3);
  const pcbTex = createDevBoardTexture(tokens);
  const pcbEdgeMat = new THREE.MeshStandardMaterial({ color: tokens["--pcb-edge"], roughness: 0.75 });
  const pcbTopMat = new THREE.MeshStandardMaterial({ map: pcbTex, roughness: 0.7, metalness: 0.08 });
  const pcbMesh = new THREE.Mesh(pcbGeo, [
    pcbEdgeMat,
    pcbEdgeMat,
    pcbTopMat,
    pcbEdgeMat,
    pcbEdgeMat,
    pcbEdgeMat,
  ]);
  pcbMesh.position.y = 0.08;
  pcbMesh.castShadow = true;
  pcbMesh.receiveShadow = true;
  group.add(pcbMesh);

  const usbMat = new THREE.MeshStandardMaterial({ color: "#b8c0c8", metalness: 0.75, roughness: 0.3 });
  const usb = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.42, 1.2), usbMat);
  usb.position.set(-3.2, 0.37, -0.5);
  usb.castShadow = true;
  group.add(usb);

  const jackMat = new THREE.MeshStandardMaterial({ color: "#141618", roughness: 0.65 });
  const jack = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.52, 0.9), jackMat);
  jack.position.set(-3.0, 0.42, 1.55);
  jack.castShadow = true;
  group.add(jack);

  const chipMat = new THREE.MeshStandardMaterial({ color: "#1b1e22", roughness: 0.5, metalness: 0.15 });
  const chip = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.16, 1.5), chipMat);
  chip.position.set(0.3, 0.24, 0.1);
  chip.castShadow = true;
  group.add(chip);

  const headerMat = new THREE.MeshStandardMaterial({ color: "#151719", roughness: 0.65 });
  const padMat = new THREE.MeshStandardMaterial({ color: tokens["--pad"], metalness: 0.8, roughness: 0.25 });

  const topHeader = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.42, 0.32), headerMat);
  topHeader.position.set(0.25, 0.37, -2.35);
  topHeader.castShadow = true;
  group.add(topHeader);

  const bottomHeader = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.42, 0.32), headerMat);
  bottomHeader.position.set(0.2, 0.37, 2.35);
  bottomHeader.castShadow = true;
  group.add(bottomHeader);

  const addPinMarker = (name, x, z) => {
    const hole = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.14), padMat);
    hole.position.set(x, 0.59, z);
    group.add(hole);

    const marker = new THREE.Object3D();
    marker.name = name;
    marker.position.set(x, 0.6, z);
    group.add(marker);
  };

  DIGITAL_PINS.forEach((pin, idx) => {
    const x = -2.05 + idx * 0.38;
    addPinMarker(`pin_${pin}`, x, -2.35);
  });
  addPinMarker("pin_GND", -2.05 + DIGITAL_PINS.length * 0.38, -2.35);

  addPinMarker("pin_5V", -1.67, 2.35);
  addPinMarker("pin_GND_2", -1.29, 2.35);
  ANALOG_PINS.forEach((pin, idx) => {
    const x = 0.05 + idx * 0.38;
    addPinMarker(`pin_${pin}`, x, 2.35);
  });

  const bezel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.36, 0.12, 16),
    new THREE.MeshStandardMaterial({ color: "#2b3036", roughness: 0.5, metalness: 0.2 })
  );
  bezel.position.set(2.55, 0.22, -0.75);
  group.add(bezel);

  const statusLed = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 16, 12),
    new THREE.MeshStandardMaterial({
      color: tokens["--fault"],
      emissive: tokens["--fault"],
      emissiveIntensity: 2.0,
      roughness: 0.2,
    })
  );
  statusLed.name = "status_led";
  statusLed.position.set(2.55, 0.32, -0.75);
  statusLed.castShadow = true;
  group.add(statusLed);

  return group;
}

function createBreadboardTexture(tokens) {
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 440;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#e6e8ea";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = tokens["--fault"];
  ctx.fillRect(28, 22, canvas.width - 56, 5);
  ctx.fillRect(28, canvas.height - 27, canvas.width - 56, 5);

  ctx.fillStyle = "#3a78c9";
  ctx.fillRect(28, 56, canvas.width - 56, 5);
  ctx.fillRect(28, canvas.height - 61, canvas.width - 56, 5);

  ctx.fillStyle = "#c8cdd2";
  ctx.fillRect(0, canvas.height / 2 - 14, canvas.width, 28);

  ctx.fillStyle = "#22262a";
  const cols = 24;
  const startX = 48;
  const dx = (canvas.width - 96) / (cols - 1);
  const rows = [105, 130, 155, 180, 260, 285, 310, 335];
  for (let c = 0; c < cols; c++) {
    const x = startX + c * dx;
    for (const y of rows) {
      ctx.fillRect(x - 3, y - 3, 6, 6);
    }
    if (c % 5 !== 4) {
      ctx.fillRect(x - 3, 36, 6, 6);
      ctx.fillRect(x - 3, canvas.height - 42, 6, 6);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function fallbackCreateBreadboard() {
  const tokens = readTokens();
  const group = new THREE.Group();

  const tex = createBreadboardTexture(tokens);
  const sideMat = new THREE.MeshStandardMaterial({ color: "#d5d9dd", roughness: 0.6 });
  const topMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.82, 5.5), [
    sideMat,
    sideMat,
    topMat,
    sideMat,
    sideMat,
    sideMat,
  ]);
  body.position.y = 0.41;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const slotXs = [-2.7, -0.9, 0.9, 2.7];
  slotXs.forEach((x, idx) => {
    const slot = new THREE.Object3D();
    slot.name = `slot_${idx}`;
    slot.position.set(x, 0.82, -0.2);
    group.add(slot);
  });

  return group;
}

function fallbackCreateLed(color = "red") {
  const tokens = readTokens();
  const isGreen = color === "green";
  const activeHex = isGreen ? tokens["--led-green"] : tokens["--led-red"];
  const dimHex = isGreen ? tokens["--led-green-dim"] : tokens["--led-red-dim"];

  const group = new THREE.Group();
  const legMat = new THREE.MeshStandardMaterial({ color: "#cfd6dc", metalness: 0.85, roughness: 0.25 });

  const leg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.45, 8), legMat);
  leg1.position.set(-0.12, 0.22, 0);
  group.add(leg1);

  const leg2 = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.45, 8), legMat);
  leg2.position.set(0.12, 0.22, 0);
  group.add(leg2);

  const anchor = new THREE.Object3D();
  anchor.name = "anchor_leg";
  anchor.position.set(0.12, 0.35, 0);
  group.add(anchor);

  const lensMat = new THREE.MeshStandardMaterial({
    color: dimHex,
    emissive: activeHex,
    emissiveIntensity: 0.08,
    roughness: 0.18,
    transparent: true,
    opacity: 0.92,
  });

  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.1, 16), lensMat);
  rim.position.y = 0.48;
  rim.castShadow = true;
  group.add(rim);

  const lens = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.22, 8, 16), lensMat);
  lens.name = "lens";
  lens.position.y = 0.66;
  lens.castShadow = true;
  group.add(lens);

  return group;
}

function fallbackCreateBuzzer() {
  const group = new THREE.Group();
  const legMat = new THREE.MeshStandardMaterial({ color: "#cfd6dc", metalness: 0.85, roughness: 0.25 });

  const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.3, 8), legMat);
  leg.position.set(0.25, 0.15, 0);
  group.add(leg);

  const anchor = new THREE.Object3D();
  anchor.name = "anchor_leg";
  anchor.position.set(0.25, 0.25, 0);
  group.add(anchor);

  const body = new THREE.Group();
  body.name = "body";

  const casing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.56, 0.56, 0.72, 20),
    new THREE.MeshStandardMaterial({ color: "#191c20", roughness: 0.55 })
  );
  casing.position.y = 0.56;
  casing.castShadow = true;
  body.add(casing);

  const hole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.14, 0.04, 14),
    new THREE.MeshStandardMaterial({ color: "#b6bec6", metalness: 0.6, roughness: 0.35 })
  );
  hole.position.y = 0.92;
  body.add(hole);

  group.add(body);
  return group;
}

function fallbackCreateSensor(type = "LDR") {
  const group = new THREE.Group();
  const legMat = new THREE.MeshStandardMaterial({ color: "#cfd6dc", metalness: 0.85, roughness: 0.25 });

  const anchor = new THREE.Object3D();
  anchor.name = "anchor_leg";
  anchor.position.set(0.2, 0.32, 0.2);
  group.add(anchor);

  const addLegs = (xs) => {
    for (const x of xs) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.45, 8), legMat);
      leg.position.set(x, 0.22, 0);
      group.add(leg);
    }
  };

  switch (type) {
    case "POT": {
      const base = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.45, 1.1),
        new THREE.MeshStandardMaterial({ color: "#2d68a8", roughness: 0.5 })
      );
      base.position.y = 0.23;
      base.castShadow = true;
      group.add(base);

      const knob = new THREE.Group();
      knob.name = "knob";
      knob.position.y = 0.75;

      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.36, 0.65, 16),
        new THREE.MeshStandardMaterial({ color: "#23282e", roughness: 0.45 })
      );
      shaft.castShadow = true;
      knob.add(shaft);

      const notch = new THREE.Mesh(
        new THREE.BoxGeometry(0.07, 0.06, 0.28),
        new THREE.MeshStandardMaterial({ color: "#f2f2ee", roughness: 0.35 })
      );
      notch.position.set(0, 0.33, -0.13);
      knob.add(notch);

      group.add(knob);
      anchor.position.set(0.35, 0.3, 0.4);
      break;
    }
    case "ULTRASONIC": {
      const pcb = new THREE.Mesh(
        new THREE.BoxGeometry(1.9, 0.9, 0.16),
        new THREE.MeshStandardMaterial({ color: "#1c4b82", roughness: 0.55 })
      );
      pcb.position.y = 0.7;
      pcb.castShadow = true;
      group.add(pcb);

      const eyeMat = new THREE.MeshStandardMaterial({ color: "#c4ccd4", metalness: 0.75, roughness: 0.28 });
      for (const x of [-0.46, 0.46]) {
        const eye = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.55, 16), eyeMat);
        eye.rotation.x = Math.PI / 2;
        eye.position.set(x, 0.72, 0.26);
        eye.castShadow = true;
        group.add(eye);
      }
      addLegs([-0.3, -0.1, 0.1, 0.3]);
      anchor.position.set(0.3, 0.28, 0.1);
      break;
    }
    case "TEMP": {
      addLegs([-0.16, 0, 0.16]);
      const head = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.24, 0.46, 12, 1, false, 0, Math.PI),
        new THREE.MeshStandardMaterial({ color: "#1c1f24", roughness: 0.5 })
      );
      head.position.y = 0.64;
      head.castShadow = true;
      group.add(head);
      anchor.position.set(0.16, 0.3, 0.1);
      break;
    }
    case "BUTTON": {
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.75, 0.36, 0.75),
        new THREE.MeshStandardMaterial({ color: "#2b3036", roughness: 0.55 })
      );
      body.position.y = 0.18;
      body.castShadow = true;
      group.add(body);

      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.26, 0.24, 16),
        new THREE.MeshStandardMaterial({ color: "#d6453a", roughness: 0.4 })
      );
      cap.name = "cap";
      cap.position.y = 0.46;
      cap.castShadow = true;
      group.add(cap);
      anchor.position.set(0.28, 0.2, 0.28);
      break;
    }
    case "PIR": {
      const pcb = new THREE.Mesh(
        new THREE.BoxGeometry(1.4, 0.18, 1.4),
        new THREE.MeshStandardMaterial({ color: "#205a42", roughness: 0.6 })
      );
      pcb.position.y = 0.25;
      pcb.castShadow = true;
      group.add(pcb);

      const dome = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.55, 1),
        new THREE.MeshStandardMaterial({
          color: "#f0f3f5",
          emissive: "#000000",
          emissiveIntensity: 0,
          roughness: 0.35,
        })
      );
      dome.name = "dome";
      dome.position.y = 0.45;
      dome.castShadow = true;
      group.add(dome);
      anchor.position.set(0.4, 0.25, 0.4);
      break;
    }
    case "LDR":
    default: {
      addLegs([-0.14, 0.14]);
      const head = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.28, 0.12, 16),
        new THREE.MeshStandardMaterial({ color: "#c97938", roughness: 0.45 })
      );
      head.rotation.x = Math.PI / 2 - 0.35;
      head.position.y = 0.64;
      head.castShadow = true;
      group.add(head);
      anchor.position.set(0.14, 0.3, 0.1);
      break;
    }
  }

  return group;
}

function fallbackCreateMultimeter() {
  const tokens = readTokens();
  const group = new THREE.Group();

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(4.8, 1.45, 6.8),
    new THREE.MeshStandardMaterial({ color: tokens["--meter-body"], roughness: 0.48, metalness: 0.05 })
  );
  body.position.y = 0.725;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const bezel = new THREE.Mesh(
    new THREE.BoxGeometry(4.0, 0.2, 2.35),
    new THREE.MeshStandardMaterial({ color: "#22262a", roughness: 0.55 })
  );
  bezel.position.set(0, 1.48, -1.65);
  bezel.rotation.x = 0.16;
  group.add(bezel);

  const lcd = new THREE.Mesh(
    new THREE.PlaneGeometry(3.6, 1.9),
    new THREE.MeshStandardMaterial({
      color: "#ffffff",
      roughness: 0.35,
    })
  );
  lcd.name = "lcd_screen";
  lcd.rotation.x = -Math.PI / 2 + 0.16;
  lcd.position.set(0, 1.59, -1.63);
  group.add(lcd);

  const dial = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 1.05, 0.28, 24),
    new THREE.MeshStandardMaterial({ color: "#24282c", roughness: 0.5 })
  );
  dial.position.set(0, 1.55, 0.85);
  dial.castShadow = true;
  group.add(dial);

  const pointer = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.14, 1.45),
    new THREE.MeshStandardMaterial({ color: "#e8eef2", roughness: 0.4 })
  );
  pointer.position.set(0, 1.72, 0.85);
  pointer.rotation.y = 0.45;
  group.add(pointer);

  // Two probe sockets + short coiled bench probe leads toward breadboard
  const socketSpecs = [
    { x: -1.05, color: "#d93829", target: new THREE.Vector3(-2.4, 0.45, -3.5) },
    { x: 1.05, color: "#1e2226", target: new THREE.Vector3(1.1, 0.45, -3.6) },
  ];
  for (const spec of socketSpecs) {
    const jack = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.24, 0.14, 16),
      new THREE.MeshStandardMaterial({ color: spec.color, roughness: 0.45 })
    );
    jack.position.set(spec.x, 1.48, 2.55);
    group.add(jack);

    const leadCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(spec.x, 1.54, 2.55),
      new THREE.Vector3(spec.x * 1.35, 0.9, 3.7),
      new THREE.Vector3(spec.x * 1.75, 0.22, 1.3),
      new THREE.Vector3(spec.target.x, 0.5, spec.target.z + 1.1),
      spec.target,
    ]);
    const leadGeo = new THREE.TubeGeometry(leadCurve, 22, 0.055, 8, false);
    const leadMat = new THREE.MeshStandardMaterial({ color: spec.color, roughness: 0.6 });
    const leadMesh = new THREE.Mesh(leadGeo, leadMat);
    leadMesh.castShadow = true;
    group.add(leadMesh);
  }

  return group;
}

// ---------------------------------------------------------------------------
// 7-Segment & LCD Display Helper (with decimal point support)
// ---------------------------------------------------------------------------

const SEGMENT_MAP = {
  "0": [1, 1, 1, 1, 1, 1, 0],
  "1": [0, 1, 1, 0, 0, 0, 0],
  "2": [1, 1, 0, 1, 1, 0, 1],
  "3": [1, 1, 1, 1, 0, 0, 1],
  "4": [0, 1, 1, 0, 0, 1, 1],
  "5": [1, 0, 1, 1, 0, 1, 1],
  "6": [1, 0, 1, 1, 1, 1, 1],
  "7": [1, 1, 1, 0, 0, 0, 0],
  "8": [1, 1, 1, 1, 1, 1, 1],
  "9": [1, 1, 1, 1, 0, 1, 1],
  "-": [0, 0, 0, 0, 0, 0, 1],
  "P": [1, 1, 0, 0, 1, 1, 1],
  "R": [0, 0, 0, 0, 1, 0, 1],
  "E": [1, 0, 0, 1, 1, 1, 1],
  "S": [1, 0, 1, 1, 0, 1, 1],
  "F": [1, 0, 0, 0, 1, 1, 1],
  "M": [1, 1, 1, 0, 1, 1, 0],
  "O": [1, 1, 1, 1, 1, 1, 0],
  "T": [0, 0, 0, 1, 1, 1, 1],
  "N": [0, 0, 1, 0, 1, 0, 1],
  " ": [0, 0, 0, 0, 0, 0, 0],
};

function drawSevenSegChar(ctx, ch, hasDot, x, y, w, h, activeColor, ghostColor) {
  const segs = SEGMENT_MAP[ch] ?? SEGMENT_MAP[" "];
  const t = Math.max(4, Math.round(w * 0.18));
  const halfH = h / 2;

  const rects = [
    [x + t, y, w - t * 2, t],
    [x + w - t, y + t, t, halfH - t * 1.5],
    [x + w - t, y + halfH + t * 0.5, t, halfH - t * 1.5],
    [x + t, y + h - t, w - t * 2, t],
    [x, y + halfH + t * 0.5, t, halfH - t * 1.5],
    [x, y + t, t, halfH - t * 1.5],
    [x + t, y + halfH - t / 2, w - t * 2, t],
  ];

  rects.forEach(([rx, ry, rw, rh], idx) => {
    ctx.fillStyle = segs[idx] ? activeColor : ghostColor;
    ctx.fillRect(rx, ry, rw, rh);
  });

  // Decimal point after digit
  ctx.fillStyle = hasDot ? activeColor : ghostColor;
  ctx.fillRect(x + w + 3, y + h - t, Math.max(6, t * 0.7), t);
}

function tokenizeSevenSeg(text) {
  const raw = String(text).toUpperCase();
  const tokens = [];
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === ".") {
      if (tokens.length > 0) {
        tokens[tokens.length - 1].dot = true;
      } else {
        tokens.push({ ch: " ", dot: true });
      }
      continue;
    }
    tokens.push({ ch, dot: false });
  }
  const clipped = tokens.slice(-5);
  while (clipped.length < 4) {
    clipped.unshift({ ch: " ", dot: false });
  }
  return clipped;
}

function createMultimeterLcdController(lcdMesh, tokens) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 268;
  const ctx = canvas.getContext("2d");

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;

  const mat = getPrimaryMaterial(lcdMesh);
  if (mat) {
    mat.map = texture;
    if ("emissive" in mat) {
      mat.emissiveMap = texture;
      mat.emissive = new THREE.Color("#ffffff");
      mat.emissiveIntensity = 0.24;
    }
    mat.needsUpdate = true;
  }

  let lastSignature = "";

  function render(labelText, mainText, unitText) {
    const sig = `${labelText}|${mainText}|${unitText}`;
    if (sig === lastSignature) return;
    lastSignature = sig;

    const bg = tokens["--meter-lcd"];
    const ink = tokens["--meter-ink"];
    const ghost = "rgba(30, 38, 24, 0.09)";

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = "rgba(30, 38, 24, 0.25)";
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, canvas.width - 6, canvas.height - 6);

    ctx.fillStyle = ink;
    ctx.font = `700 32px ${tokens["--font-mono"]}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText((labelText || "SENSOR").toUpperCase().slice(0, 14), 24, 20);

    if (unitText) {
      ctx.font = `700 34px ${tokens["--font-mono"]}`;
      ctx.textAlign = "right";
      ctx.fillText(unitText, canvas.width - 24, 20);
    }

    const cells = tokenizeSevenSeg(mainText);
    const count = cells.length;
    const marginX = 28;
    const gap = 20;
    const totalW = canvas.width - marginX * 2;
    const charW = Math.min(70, (totalW - gap * (count - 1)) / count);
    const charH = 148;
    const startX = canvas.width - marginX - (charW * count + gap * (count - 1));
    const startY = 86;

    for (let i = 0; i < count; i++) {
      const cell = cells[i];
      const cellX = startX + i * (charW + gap);
      if (SEGMENT_MAP[cell.ch]) {
        drawSevenSegChar(ctx, cell.ch, cell.dot, cellX, startY, charW, charH, ink, ghost);
      } else {
        ctx.fillStyle = ink;
        ctx.font = `700 116px ${tokens["--font-mono"]}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText(cell.ch, cellX + charW / 2, startY + 12);
      }
    }

    texture.needsUpdate = true;
  }

  render("STANDBY", "----", "");
  return { render, texture };
}

// ---------------------------------------------------------------------------
// Buzzer Web Audio Controller (filtered piezo + pause-aware)
// ---------------------------------------------------------------------------

function createBuzzerAudio() {
  let ctx = null;
  let osc = null;
  let filter = null;
  let gain = null;
  let unlocked = false;
  let muted = false;
  let mode = "off";

  function ensureGraph() {
    if (ctx || !unlocked) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    ctx = new AudioCtx();
    osc = ctx.createOscillator();
    filter = ctx.createBiquadFilter();
    gain = ctx.createGain();

    osc.type = "square";
    osc.frequency.value = 2050;

    filter.type = "lowpass";
    filter.frequency.value = 3100;
    filter.Q.value = 0.7;

    gain.gain.value = 0;
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
  }

  function unlock() {
    if (!unlocked) unlocked = true;
    ensureGraph();
    if (ctx && ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
  }

  function setMode(nextMode) {
    mode = nextMode;
  }

  function setMuted(nextMuted) {
    muted = Boolean(nextMuted);
    if (muted && gain && ctx) {
      gain.gain.setTargetAtTime(0, ctx.currentTime, 0.01);
    }
  }

  function update(nowMs, isPaused = false) {
    if (!gain || !ctx || ctx.state !== "running") return;
    let active = false;
    if (!muted && !isPaused) {
      if (mode === "on") active = true;
      else if (mode === "beep") active = nowMs % 500 < 200;
    }
    const targetGain = active ? 0.025 : 0;
    gain.gain.setTargetAtTime(targetGain, ctx.currentTime, 0.01);
  }

  function dispose() {
    if (osc) {
      try {
        osc.stop();
      } catch {
        // ignore if already stopped
      }
    }
    if (ctx) {
      ctx.close().catch(() => {});
    }
    ctx = null;
    osc = null;
    filter = null;
    gain = null;
  }

  return { unlock, setMode, setMuted, update, dispose };
}

// ---------------------------------------------------------------------------
// Serial Monitor Controller (HTML below 3D canvas + TX indicator)
// ---------------------------------------------------------------------------

function createSerialMonitor(container) {
  container.innerHTML = "";
  const header = document.createElement("div");
  header.className = "board-serial-header";

  const titleSpan = document.createElement("span");
  titleSpan.textContent = "SERIAL MONITOR · 9600 baud";

  const txIndicator = document.createElement("span");
  txIndicator.className = "board-serial-tx";
  txIndicator.textContent = "TX";

  header.append(titleSpan, txIndicator);

  const output = document.createElement("div");
  output.className = "board-serial-lines";
  output.setAttribute("role", "log");
  output.setAttribute("aria-live", "polite");

  container.append(header, output);

  let currentLines = [];
  let timerId = null;

  function setTxActive(active) {
    txIndicator.classList.toggle("is-tx", Boolean(active));
  }

  function renderInstant(lines) {
    output.innerHTML = "";
    for (const text of lines) {
      const lineEl = document.createElement("div");
      lineEl.className = "board-serial-line";
      lineEl.textContent = text;
      output.appendChild(lineEl);
    }
    output.scrollTop = output.scrollHeight;
  }

  function setLines(rawLines) {
    const nextLines = Array.isArray(rawLines)
      ? rawLines.slice(-6).map((line) => String(line ?? "").slice(0, 40))
      : [];

    if (
      nextLines.length === currentLines.length &&
      nextLines.every((l, i) => l === currentLines[i])
    ) {
      return;
    }

    if (timerId !== null) {
      clearInterval(timerId);
      timerId = null;
      setTxActive(false);
    }

    let samePrefix = 0;
    while (
      samePrefix < currentLines.length &&
      samePrefix < nextLines.length &&
      currentLines[samePrefix] === nextLines[samePrefix]
    ) {
      samePrefix++;
    }

    let shiftedPrefix = 0;
    if (samePrefix === 0 && currentLines.length > 0 && nextLines.length > 0) {
      for (let shift = 1; shift < currentLines.length; shift++) {
        const tail = currentLines.slice(shift);
        if (tail.every((l, i) => nextLines[i] === l)) {
          shiftedPrefix = tail.length;
          break;
        }
      }
    }

    const startLineIdx = Math.max(samePrefix, shiftedPrefix);
    currentLines = nextLines;

    if (nextLines.length === 0) {
      output.innerHTML = "";
      const emptyEl = document.createElement("div");
      emptyEl.className = "board-serial-line board-serial-empty";
      emptyEl.textContent = "(menunggu output serial...)";
      output.appendChild(emptyEl);
      setTxActive(false);
      return;
    }

    const committed = nextLines.slice(0, startLineIdx);
    renderInstant(committed);

    if (startLineIdx >= nextLines.length) {
      setTxActive(false);
      return;
    }

    setTxActive(true);
    let lineIdx = startLineIdx;
    let charIdx = 0;
    let activeEl = document.createElement("div");
    activeEl.className = "board-serial-line";
    output.appendChild(activeEl);

    timerId = setInterval(() => {
      const targetLine = nextLines[lineIdx];
      if (charIdx < targetLine.length) {
        charIdx++;
        activeEl.textContent = targetLine.slice(0, charIdx);
        output.scrollTop = output.scrollHeight;
      } else {
        lineIdx++;
        if (lineIdx >= nextLines.length) {
          clearInterval(timerId);
          timerId = null;
          setTxActive(false);
          return;
        }
        charIdx = 0;
        activeEl = document.createElement("div");
        activeEl.className = "board-serial-line";
        output.appendChild(activeEl);
      }
    }, 20);
  }

  setLines([]);

  function dispose() {
    if (timerId !== null) {
      clearInterval(timerId);
      timerId = null;
    }
    setTxActive(false);
  }

  return { setLines, dispose };
}

// ---------------------------------------------------------------------------
// Main createBoard Export
// ---------------------------------------------------------------------------

export function createBoard(rootElement) {
  if (!rootElement) {
    throw new Error("createBoard requires a valid rootElement");
  }

  const tokens = readTokens();
  const reducedMotionQuery = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  const isReducedMotion = () => Boolean(reducedMotionQuery?.matches);

  rootElement.innerHTML = "";
  const wrapper = document.createElement("div");
  wrapper.className = "board-wrapper";

  const viewport = document.createElement("div");
  viewport.className = "board-viewport";

  const labelsLayer = document.createElement("div");
  labelsLayer.className = "board-labels";
  viewport.appendChild(labelsLayer);

  const serialContainer = document.createElement("div");
  serialContainer.className = "board-serial";

  wrapper.append(viewport, serialContainer);
  rootElement.appendChild(wrapper);

  const serial = createSerialMonitor(serialContainer);
  const buzzerAudio = createBuzzerAudio();

  const handleUserGesture = () => buzzerAudio.unlock();
  window.addEventListener("pointerdown", handleUserGesture, { passive: true });
  window.addEventListener("keydown", handleUserGesture, { passive: true });

  let renderer = null;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  } catch (err) {
    console.warn("WebGL unavailable:", err);
  }

  if (!renderer) {
    const fallbackBox = document.createElement("div");
    fallbackBox.className = "board-webgl-fallback";
    const title = document.createElement("strong");
    title.textContent = "Papan 3D tidak tersedia (WebGL tidak aktif)";
    const detail = document.createElement("p");
    detail.className = "board-webgl-summary";
    detail.textContent = "Aktifkan akselerasi grafis browser untuk melihat papan virtual.";
    fallbackBox.append(title, detail);
    viewport.appendChild(fallbackBox);

    return {
      setState(state) {
        if (!state || typeof state !== "object") return;
        serial.setLines(state.serial);
        const statusText = state.status === "fixed" ? "FIXED" : "FAULT";
        const sensorText = state.sensor
          ? `${state.sensor.label || state.sensor.type}: ${state.sensor.value ?? "--"}${state.sensor.unit || ""}`
          : "Tanpa sensor";
        detail.textContent = `Status: ${statusText} · LED Merah: ${state.leds?.red ?? "off"} · LED Hijau: ${state.leds?.green ?? "off"} · Buzzer: ${state.buzzer ?? "off"} · ${sensorText}`;
      },
      celebrate() {},
      fail() {},
      setLoading() {},
      setMuted(muted) {
        buzzerAudio.setMuted(muted);
      },
      setPaused() {},
      getModelSource() {
        return assetModels ? "assets" : "placeholder";
      },
    };
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  // Real-time shadows are off: they cost ~40% of the frame on an Intel iGPU while orbiting.
  // Objects are grounded with cheap contact shadows instead (addContactShadow).
  renderer.shadowMap.enabled = false;
  // Perf (Intel iGPU ran at ~7 fps): plain PCF, and the shadow map is only redrawn
  // when objects on the desk move (markShadowsDirty), not on every frame.
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  viewport.insertBefore(renderer.domElement, labelsLayer);

  const resetCamBtn = document.createElement("button");
  resetCamBtn.type = "button";
  resetCamBtn.className = "board-reset-cam";
  resetCamBtn.textContent = "Reset Sudut";
  resetCamBtn.setAttribute("aria-label", "Reset sudut kamera 3D ke tampilan awal");
  viewport.appendChild(resetCamBtn);

  const scene = new THREE.Scene();
  scene.background = makeColor(tokens["--bg"]);

  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 150);
  const defaultCameraPos = new THREE.Vector3(0.6, 16.5, 15.2);
  const defaultTarget = new THREE.Vector3(0.6, 0.4, -0.4);
  camera.position.copy(defaultCameraPos);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(defaultTarget);
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minPolarAngle = 0.22;
  controls.maxPolarAngle = Math.PI / 2 - 0.14;
  controls.minDistance = 12;
  controls.maxDistance = 36;
  controls.update();

  const BASE_HEMI_INTENSITY = 0.55;
  const BASE_LAMP_INTENSITY = 1.95;

  const hemiLight = new THREE.HemisphereLight("#c8d9e6", "#25323d", BASE_HEMI_INTENSITY);
  scene.add(hemiLight);

  const deskLamp = new THREE.DirectionalLight("#fff1d6", BASE_LAMP_INTENSITY);
  deskLamp.position.set(-10, 19, 8);
  deskLamp.castShadow = true;
  deskLamp.shadow.mapSize.set(1024, 1024);
  deskLamp.shadow.camera.near = 2;
  deskLamp.shadow.camera.far = 45;
  deskLamp.shadow.camera.left = -16;
  deskLamp.shadow.camera.right = 16;
  deskLamp.shadow.camera.top = 14;
  deskLamp.shadow.camera.bottom = -14;
  deskLamp.shadow.bias = -0.0005;
  deskLamp.shadow.normalBias = 0.025;
  scene.add(deskLamp);

  const makeDeskMat = assetModels?.createDeskMat ?? fallbackCreateDeskMat;
  const makeDevBoard = assetModels?.createDevBoard ?? fallbackCreateDevBoard;
  const makeBreadboard = assetModels?.createBreadboard ?? fallbackCreateBreadboard;
  const makeLed = assetModels?.createLed ?? fallbackCreateLed;
  const makeBuzzer = assetModels?.createBuzzer ?? fallbackCreateBuzzer;
  const makeSensor = assetModels?.createSensor ?? fallbackCreateSensor;
  const makeMultimeter = assetModels?.createMultimeter ?? fallbackCreateMultimeter;

  const deskMat = makeDeskMat();
  scene.add(deskMat);

  const devBoard = makeDevBoard();
  devBoard.position.set(-5.2, 0, 0.2);
  const devBoardBasePos = devBoard.position.clone();
  scene.add(devBoard);

  const breadboard = makeBreadboard();
  breadboard.position.set(4.5, 0, -1.6);
  scene.add(breadboard);

  const multimeter = makeMultimeter();
  // Smaller and pushed to the back right so it frames the desk instead of covering it.
  multimeter.position.set(12.2, 0, -3.2);
  multimeter.rotation.y = -0.42;
  multimeter.scale.setScalar(0.72);
  scene.add(multimeter);

  // Contact shadows (children, so they follow shake animations). Sizes are in each object's
  // local units; the multimeter group is scaled, so its size is given unscaled.
  function addContactShadow(obj, width, depth, opacity) {
    if (!assetModels?.createContactShadow) return;
    obj.add(assetModels.createContactShadow(width, depth, opacity));
  }
  addContactShadow(devBoard, 8.6, 7.0, 0.6);
  addContactShadow(breadboard, 9.6, 7.0, 0.45);
  addContactShadow(multimeter, 9.5, 17.5, 0.55);

  scene.updateMatrixWorld(true);

  const lcdCtrl = createMultimeterLcdController(
    multimeter.getObjectByName("lcd_screen"),
    tokens
  );

  // Glow sprite helper (additive halo strictly on status_led & active LEDs)
  const glowTexture = createGlowTexture();
  function createLedGlowSprite(colorHex, baseScale) {
    const mat = new THREE.SpriteMaterial({
      map: glowTexture,
      color: colorHex,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(baseScale, baseScale, 1);
    sprite.visible = false;
    return sprite;
  }

  const statusLedMesh = devBoard.getObjectByName("status_led");
  const statusLight = new THREE.PointLight(tokens["--fault"], 0, 6.5, 2);
  const statusGlow = createLedGlowSprite(tokens["--fault"], 1.55);
  if (statusLedMesh) {
    const wp = new THREE.Vector3();
    statusLedMesh.getWorldPosition(wp);
    const localPos = devBoard.worldToLocal(wp.clone());
    statusLight.position.copy(localPos).add(new THREE.Vector3(0, 0.45, 0));
    statusGlow.position.copy(localPos).add(new THREE.Vector3(0, 0.12, 0));
  } else {
    statusLight.position.set(2.55, 0.8, -0.75);
    statusGlow.position.set(2.55, 0.45, -0.75);
  }
  // statusLight is kept as an object (code below still sets it) but not added to the scene:
  // each PointLight costs every lit pixel on an iGPU. The additive glow sprite carries the effect.
  devBoard.add(statusGlow);

  const slotObjects = {
    led_red: breadboard.getObjectByName("slot_0"),
    led_green: breadboard.getObjectByName("slot_1"),
    buzzer: breadboard.getObjectByName("slot_2"),
    sensor: breadboard.getObjectByName("slot_3"),
  };

  function mountInSlot(component, slotObj) {
    if (slotObj) slotObj.add(component);
    else breadboard.add(component);
  }

  const ledRedModel = makeLed("red");
  ledRedModel.visible = false;
  mountInSlot(ledRedModel, slotObjects.led_red);

  const ledGreenModel = makeLed("green");
  ledGreenModel.visible = false;
  mountInSlot(ledGreenModel, slotObjects.led_green);

  const buzzerModel = makeBuzzer();
  buzzerModel.visible = false;
  mountInSlot(buzzerModel, slotObjects.buzzer);

  // PRD 13.6 models from D; tiny placeholders keep the same child names if D's file is old.
  function placeholderWithPart(partName, axis) {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2, 1.2), new THREE.MeshStandardMaterial({ color: 0x1f4fa8 }));
    base.position.y = 1;
    const part = new THREE.Group();
    part.name = partName;
    part.position.set(0.5, 2.1, axis === "z" ? 0.8 : 0);
    part.add(new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.12, 0.4), new THREE.MeshStandardMaterial({ color: 0xf0f0f0 })));
    const anchor = new THREE.Object3D();
    anchor.name = "anchor_leg";
    anchor.position.set(-1.2, 0.1, 0);
    g.add(base, part, anchor);
    return g;
  }
  const servoModel = assetModels?.createServo ? assetModels.createServo() : placeholderWithPart("horn", "y");
  servoModel.position.set(1.6, 0, 3.4);
  servoModel.rotation.y = 0.15;
  servoModel.visible = false;
  scene.add(servoModel);
  const servoHorn = servoModel.getObjectByName("horn");

  const fanModel = assetModels?.createFan ? assetModels.createFan() : placeholderWithPart("blades", "z");
  fanModel.position.set(7.4, 0, 3.0);
  fanModel.rotation.y = -0.35;
  fanModel.visible = false;
  scene.add(fanModel);
  const fanBlades = fanModel.getObjectByName("blades");
  if (assetModels?.createContactShadow) {
    servoModel.add(assetModels.createContactShadow(4.6, 2.6, 0.5));
    fanModel.add(assetModels.createContactShadow(3.6, 4.4, 0.5));
  }

  const ledRedLens = ledRedModel.getObjectByName("lens");
  const ledGreenLens = ledGreenModel.getObjectByName("lens");

  const ledRedLight = new THREE.PointLight(tokens["--led-red"], 0, 4.5, 2);
  const ledRedGlow = createLedGlowSprite(tokens["--led-red"], 1.35);
  if (ledRedLens) {
    ledRedLight.position.copy(ledRedLens.position).add(new THREE.Vector3(0, 0.35, 0));
    ledRedGlow.position.copy(ledRedLens.position).add(new THREE.Vector3(0, 0.08, 0));
  } else {
    ledRedLight.position.set(0, 1.0, 0);
    ledRedGlow.position.set(0, 0.72, 0);
  }
  ledRedModel.add(ledRedGlow);

  const ledGreenLight = new THREE.PointLight(tokens["--led-green"], 0, 4.5, 2);
  const ledGreenGlow = createLedGlowSprite(tokens["--led-green"], 1.35);
  if (ledGreenLens) {
    ledGreenLight.position.copy(ledGreenLens.position).add(new THREE.Vector3(0, 0.35, 0));
    ledGreenGlow.position.copy(ledGreenLens.position).add(new THREE.Vector3(0, 0.08, 0));
  } else {
    ledGreenLight.position.set(0, 1.0, 0);
    ledGreenGlow.position.set(0, 0.72, 0);
  }
  ledGreenModel.add(ledGreenGlow);

  const buzzerBody = buzzerModel.getObjectByName("body");
  const buzzerRestPos = buzzerBody ? buzzerBody.position.clone() : new THREE.Vector3();

  // Sensor state references
  let sensorModel = null;
  let currentSensorType = null;
  let sensorButtonCap = null;
  let sensorButtonRestY = 0;
  let sensorPotKnob = null;
  let sensorPirDome = null;
  let sensorUltrasonicArcs = null;

  // Dynamic wires + ferrules + fault highlight
  const wiresGroup = new THREE.Group();
  scene.add(wiresGroup);

  const wireMaterial = new THREE.MeshStandardMaterial({
    color: tokens["--wire"],
    roughness: 0.5,
    metalness: 0.05,
  });
  const wireFaultMaterial = new THREE.MeshStandardMaterial({
    color: tokens["--wire"],
    emissive: tokens["--fault"],
    emissiveIntensity: 0.65,
    roughness: 0.45,
    metalness: 0.05,
  });
  const ferruleGeo = new THREE.CylinderGeometry(0.095, 0.095, 0.28, 10);
  const ferruleMat = new THREE.MeshStandardMaterial({
    color: "#1b1f24",
    roughness: 0.55,
    metalness: 0.1,
  });

  const faultRingsGroup = new THREE.Group();
  scene.add(faultRingsGroup);
  const faultRingGeo = new THREE.TorusGeometry(0.24, 0.045, 8, 20);
  faultRingGeo.rotateX(Math.PI / 2);
  const faultRingMat = new THREE.MeshStandardMaterial({
    color: tokens["--fault"],
    emissive: tokens["--fault"],
    emissiveIntensity: 1.8,
    roughness: 0.3,
  });

  // Reusable particle pool
  const sparkPool = [];
  const sparkGeo = new THREE.SphereGeometry(0.08, 8, 8);
  const sparkGroup = new THREE.Group();
  scene.add(sparkGroup);
  for (let i = 0; i < 18; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: tokens["--fixed"], transparent: true, opacity: 0 });
    const mesh = new THREE.Mesh(sparkGeo, mat);
    mesh.visible = false;
    sparkGroup.add(mesh);
    sparkPool.push({
      mesh,
      vel: new THREE.Vector3(),
      life: 0,
      maxLife: 0,
    });
  }

  function spawnSparks(origins, colorHex, count = 14) {
    if (isReducedMotion() || origins.length === 0) return;
    let idx = 0;
    for (let i = 0; i < count && idx < sparkPool.length; i++) {
      const p = sparkPool[idx++];
      const origin = origins[i % origins.length];
      p.mesh.position.copy(origin);
      p.mesh.material.color.set(colorHex);
      p.mesh.material.opacity = 1;
      p.mesh.scale.setScalar(1);
      p.mesh.visible = true;
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
      const speed = 1.6 + Math.random() * 2.2;
      p.vel.set(Math.cos(angle) * speed, 2.5 + Math.random() * 2.5, Math.sin(angle) * speed);
      p.life = 0;
      p.maxLife = 0.45 + Math.random() * 0.35;
    }
  }

  // HTML Pin label tracking with row/odd-even stagger
  const activePinLabels = [];

  function rebuildPinLabels(usedPins, faultSet) {
    // Only pin labels: role labels share this layer and are rebuilt separately.
    for (const item of activePinLabels) item.el.remove();
    activePinLabels.length = 0;

    [...usedPins].forEach((pinName, idx) => {
      const pinObj = devBoard.getObjectByName(`pin_${pinName}`);
      if (!pinObj) return;
      const el = document.createElement("div");
      el.className = "board-pin-label";
      if (faultSet.has(pinName)) {
        el.classList.add("board-pin-label--fault");
      }
      el.textContent = pinLabel(pinName);
      labelsLayer.appendChild(el);
      const isAnalogOrPower = pinName.startsWith("A") || pinName === "5V" || pinName === "GND";
      const numericPin = Number.parseInt(pinName, 10);
      const isOddDigital = Number.isFinite(numericPin) && numericPin % 2 === 1;
      activePinLabels.push({
        pinName,
        obj: pinObj,
        el,
        rowOffsetZ: isAnalogOrPower ? 0.55 : isOddDigital ? -0.75 : -0.15,
        staggerY: isAnalogOrPower ? 0.55 + (idx % 2) * 0.45 : isOddDigital ? 0.95 : 0.35,
      });
    });
    updatePinLabelPositions();
  }

  const projVec = new THREE.Vector3();
  // Viewport size cached by handleResize: reading clientWidth here after the previous label
  // writes forced a synchronous layout on every call.
  let viewW = 1;
  let viewH = 1;

  function updatePinLabelPositions() {
    if (actionTarget) positionLedAction();
    const w = viewW;
    const h = viewH;
    for (const item of roleLabels) {
      item.model.getWorldPosition(projVec);
      projVec.y += item.lift;
      projVec.project(camera);
      const visible = projVec.z < 1 && projVec.x > -1 && projVec.x < 1 && projVec.y > -1 && projVec.y < 1;
      item.el.style.display = visible ? "" : "none";
      if (visible) {
        item.el.style.transform = `translate(${((projVec.x * 0.5 + 0.5) * w).toFixed(1)}px, ${((-projVec.y * 0.5 + 0.5) * h).toFixed(1)}px) translate(-50%, -100%)`;
      }
    }
    if (w <= 0 || h <= 0) return;

    for (const item of activePinLabels) {
      item.obj.getWorldPosition(projVec);
      projVec.y += item.staggerY;
      projVec.z += item.rowOffsetZ;
      projVec.project(camera);
      if (projVec.z > 1 || projVec.z < -1) {
        item.el.style.display = "none";
        continue;
      }
      const x = (projVec.x * 0.5 + 0.5) * w;
      const y = (-projVec.y * 0.5 + 0.5) * h;
      if (x < 0 || x > w || y < 0 || y > h) {
        item.el.style.display = "none";
      } else {
        item.el.style.display = "";
        // transform only: composited, no layout
        item.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
      }
    }
  }

  // -------------------------------------------------------------------------
  // State & Smooth Animation Parameters
  // -------------------------------------------------------------------------

  const colors = {
    fault: makeColor(tokens["--fault"]),
    fixed: makeColor(tokens["--fixed"]),
    loading: makeColor(tokens["--accent"]),
    ledRedOn: makeColor(tokens["--led-red"]),
    ledRedDim: makeColor(tokens["--led-red-dim"]),
    ledGreenOn: makeColor(tokens["--led-green"]),
    ledGreenDim: makeColor(tokens["--led-green-dim"]),
  };

  let state = {
    status: "fault",
    wiring: {},
    leds: { red: "off", green: "off" },
    buzzer: "off",
    sensor: null,
    fault_pins: [],
    led_polarity: { red: "normal", green: "normal" },
  };

  // PRD 12: the player's version of the circuit. Wires and pin labels are drawn from
  // `edit`; `state` keeps what the server sent so resetEdit() can go back to it.
  let edit = { wiring: {}, led_polarity: { red: "normal", green: "normal" } };
  const cloneEdit = (e) => ({ wiring: { ...e.wiring }, led_polarity: { ...e.led_polarity } });

  let prevWiringSig = "";
  let prevFaultSig = "";
  let isLoading = false;
  let isPaused = false;

  const anim = {
    servoAngle: 90,
    servoTarget: 90,
    fanSpeed: 0, // revolutions per second
    fanTarget: 0,
    statusColor: colors.fault.clone(),
    statusIntensity: 2.4,
    ledRedIntensity: 0,
    ledGreenIntensity: 0,
    sensorValue: 0,
    targetSensorValue: 0,
    sensorIsFloat: false,
    buttonPress: 0,
    targetButtonPress: 0,
    ambientFactor: 1,
    targetAmbientFactor: 1,
  };

  let celebrateEndMs = 0;
  let celebrateStartMs = 0;
  let celebrateCamBase = null;

  let failEndMs = 0;
  let failStartMs = 0;

  let camResetStartMs = 0;
  let camResetEndMs = 0;
  let camResetFromPos = null;
  let camResetFromTarget = null;
  const camGlideToPos = defaultCameraPos.clone();
  const camGlideToTarget = defaultTarget.clone();
  let camGlideDurationMs = 360;
  let focusReturn = null; // camera to return to after a header close-up

  let rafId = null;
  let lastFrameMs = performance.now();
  let lastRenderMs = 0;
  let shadowsDirty = true;
  let ambientOnly = false;
  function markShadowsDirty() {
    shadowsDirty = true;
  }
  // Below this frame gap, frames kept alive only by ambient loops (blink, fault pulse,
  // loading pulse) are skipped: they look the same at ~30 fps and cost half as much.
  const AMBIENT_FRAME_MS = 33;
  let controlsSettled = true;

  function requestRender() {
    if (rafId === null) {
      lastFrameMs = performance.now();
      rafId = requestAnimationFrame(tick);
    }
  }

  // Smoothly moves the camera to pos/target (instant with reduced motion).
  function glideCamera(pos, target, durationMs = 360) {
    camGlideToPos.copy(pos);
    camGlideToTarget.copy(target);
    camGlideDurationMs = durationMs;
    if (isReducedMotion()) {
      camera.position.copy(pos);
      controls.target.copy(target);
      controls.update();
      updatePinLabelPositions();
      requestRender();
      return;
    }
    camResetStartMs = performance.now();
    camResetEndMs = camResetStartMs + durationMs;
    camResetFromPos = camera.position.clone();
    camResetFromTarget = controls.target.clone();
    requestRender();
  }

  function resetCameraView() {
    focusReturn = null;
    controls.minDistance = 12;
    glideCamera(defaultCameraPos, defaultTarget);
  }

  resetCamBtn.addEventListener("click", resetCameraView);
  renderer.domElement.addEventListener("dblclick", resetCameraView);

  controls.addEventListener("start", () => {
    controlsSettled = false;
    camResetEndMs = 0;
    requestRender();
  });
  // Labels are repositioned once per rendered frame (in tick), not on every pointer event:
  // OrbitControls fires "change" several times per frame while dragging.
  controls.addEventListener("change", () => {
    controlsSettled = false;
    requestRender();
  });

  function createUltrasonicArcs() {
    const group = new THREE.Group();
    group.position.set(0, 0.72, 0.55);
    const arcMat = new THREE.MeshBasicMaterial({
      color: tokens["--accent"],
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
    });
    for (let i = 0; i < 2; i++) {
      const r = 0.45 + i * 0.35;
      const geo = new THREE.RingGeometry(r, r + 0.05, 18, 1, -Math.PI * 0.28, Math.PI * 0.56);
      const mesh = new THREE.Mesh(geo, arcMat.clone());
      mesh.rotation.x = -Math.PI / 2;
      mesh.rotation.z = Math.PI / 2;
      group.add(mesh);
    }
    return group;
  }

  function ensureSensorModel(sensor) {
    markShadowsDirty();
    const nextType = sensor && state.wiring.sensor ? sensor.type : null;
    if (nextType === currentSensorType) {
      if (sensorModel) sensorModel.visible = Boolean(nextType);
      return;
    }

    if (sensorModel) {
      sensorModel.parent?.remove(sensorModel);
      disposeObjectTree(sensorModel);
      sensorModel = null;
      sensorButtonCap = null;
      sensorPotKnob = null;
      sensorPirDome = null;
      sensorUltrasonicArcs = null;
    }

    currentSensorType = nextType;
    if (!nextType) return;

    sensorModel = makeSensor(nextType);
    mountInSlot(sensorModel, slotObjects.sensor);

    sensorButtonCap = sensorModel.getObjectByName("cap") || null;
    if (sensorButtonCap) {
      sensorButtonRestY = sensorButtonCap.position.y;
    }
    sensorPotKnob = sensorModel.getObjectByName("knob") || null;
    sensorPirDome = sensorModel.getObjectByName("dome") || null;

    if (nextType === "ULTRASONIC") {
      sensorUltrasonicArcs = createUltrasonicArcs();
      sensorModel.add(sensorUltrasonicArcs);
    }
  }

  function updateWireFaultHighlight() {
    const faultSet = new Set(state.fault_pins);
    for (const child of wiresGroup.children) {
      if (!child.userData.isWireTube) continue;
      child.material =
        child.userData.key === heldKey
          ? wireHeldMaterial
          : faultSet.has(child.userData.pinName)
            ? wireFaultMaterial
            : wireMaterial;
    }
  }

  function rebuildWires() {
    markShadowsDirty();
    scene.updateMatrixWorld(true);

    // Dispose only TubeGeometries; ferrules & materials are shared and never leaked
    while (wiresGroup.children.length > 0) {
      const child = wiresGroup.children[0];
      wiresGroup.remove(child);
      if (child.userData.isWireTube && child.geometry) {
        child.geometry.dispose();
      }
    }

    const componentMap = {
      led_red: ledRedModel,
      led_green: ledGreenModel,
      buzzer: buzzerModel,
      sensor: sensorModel,
      servo: servoModel,
      fan: fanModel,
    };
    const faultSet = new Set(state.fault_pins);

    SLOT_ORDER.forEach(([key], idx) => {
      const pinName = edit.wiring[key];
      const comp = componentMap[key];
      if (!pinName || !comp || !comp.visible) return;

      const pinObj = devBoard.getObjectByName(`pin_${pinName}`);
      if (!pinObj) {
        console.warn(`[board] Unknown pin "${pinName}" in wiring.${key}; skipping wire.`);
        return;
      }

      const anchorObj = comp.getObjectByName("anchor_leg") || comp;
      const start = new THREE.Vector3();
      const end = new THREE.Vector3();
      anchorObj.getWorldPosition(start);
      pinObj.getWorldPosition(end);

      const archHeight = 2.0 + idx * 0.42;
      const lateralFan = (idx - 1.5) * 0.32;
      const mid1 = start.clone().lerp(end, 0.25);
      mid1.y = Math.max(start.y, end.y) + archHeight * 0.85;
      mid1.z += lateralFan * 0.6;
      const mid2 = start.clone().lerp(end, 0.55);
      mid2.y = Math.max(start.y, end.y) + archHeight;
      mid2.z += lateralFan;
      const mid3 = start.clone().lerp(end, 0.82);
      mid3.y = Math.max(start.y, end.y) + archHeight * 0.6;
      mid3.z += lateralFan * 0.4;

      const curve = new THREE.CatmullRomCurve3([start, mid1, mid2, mid3, end]);
      const geo = new THREE.TubeGeometry(curve, 24, 0.065, 8, false);
      const wireMesh = new THREE.Mesh(
        geo,
        key === heldKey ? wireHeldMaterial : faultSet.has(pinName) ? wireFaultMaterial : wireMaterial
      );
      wireMesh.castShadow = true;
      wireMesh.userData = { isWireTube: true, pinName, key };
      wiresGroup.add(wireMesh);

      // Crimped jumper ferrule caps at both ends (shared geometry/material)
      const capStart = new THREE.Mesh(ferruleGeo, ferruleMat);
      capStart.position.copy(start).add(new THREE.Vector3(0, 0.08, 0));
      wiresGroup.add(capStart);

      const capEnd = new THREE.Mesh(ferruleGeo, key === heldKey ? wireHeldMaterial : ferruleMat);
      capEnd.position.copy(end).add(new THREE.Vector3(0, key === heldKey ? 0.45 : 0.14, 0));
      wiresGroup.add(capEnd);
    });
    rebuildPickTargets();
  }

  function rebuildFaultRings(faultPins) {
    while (faultRingsGroup.children.length > 0) {
      faultRingsGroup.remove(faultRingsGroup.children[0]);
    }
    scene.updateMatrixWorld(true);

    const wp = new THREE.Vector3();
    for (const pinName of faultPins) {
      const pinObj = devBoard.getObjectByName(`pin_${pinName}`);
      if (!pinObj) {
        console.warn(`[board] Unknown fault pin "${pinName}"; skipping ring.`);
        continue;
      }
      pinObj.getWorldPosition(wp);
      const ring = new THREE.Mesh(faultRingGeo, faultRingMat);
      ring.position.copy(wp).add(new THREE.Vector3(0, 0.06, 0));
      faultRingsGroup.add(ring);
    }
  }

  // -------------------------------------------------------------------------
  // PRD 12: player edits — re-plug wires (click wire end → click pin) and flip LEDs
  // -------------------------------------------------------------------------

  const EDITABLE_PINS = [...DIGITAL_PINS, ...ANALOG_PINS];
  const wireHeldMaterial = new THREE.MeshStandardMaterial({
    color: tokens["--accent"],
    emissive: tokens["--accent"],
    emissiveIntensity: 0.9,
    roughness: 0.4,
  });
  const pinTargetMat = new THREE.MeshBasicMaterial({ color: tokens["--accent"], transparent: true, opacity: 0.85 });
  const pinTargetHoverMat = new THREE.MeshBasicMaterial({ color: tokens["--fixed"] });
  // Non-PWM pins while a servo/fan wire is held: still clickable (mis-plugging is part of the game).
  const pinTargetDimMat = new THREE.MeshBasicMaterial({ color: tokens["--accent"], transparent: true, opacity: 0.25 });
  const pinTargetGeo = new THREE.TorusGeometry(0.17, 0.04, 6, 18);
  pinTargetGeo.rotateX(Math.PI / 2);
  const hitGeo = new THREE.SphereGeometry(0.26, 8, 6);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });

  const pickGroup = new THREE.Group(); // invisible hit spheres
  const pinTargetsGroup = new THREE.Group(); // glowing rings on free pins while a wire is held
  pinTargetsGroup.visible = false;
  scene.add(pickGroup, pinTargetsGroup);

  let editable = false;
  let heldKey = null; // wiring key of the wire being re-plugged
  let hoverPin = null;
  const changeListeners = new Set();
  const ledRotTarget = { red: 0, green: 0 };
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();

  function editDirty() {
    for (const [key] of SLOT_ORDER) if ((edit.wiring[key] ?? null) !== (state.wiring[key] ?? null)) return true;
    return edit.led_polarity.red !== state.led_polarity.red || edit.led_polarity.green !== state.led_polarity.green;
  }

  function emitChange() {
    const payload = { ...cloneEdit(edit), dirty: editDirty() };
    for (const fn of changeListeners) {
      try {
        fn(payload);
      } catch (err) {
        console.error("[board] onChange listener failed", err);
      }
    }
  }

  function applyLedPolarityTargets() {
    ledRotTarget.red = edit.led_polarity.red === "reversed" ? Math.PI : 0;
    ledRotTarget.green = edit.led_polarity.green === "reversed" ? Math.PI : 0;
    requestRender();
  }

  function refreshPinLabels() {
    const usedPins = new Set();
    for (const [key] of SLOT_ORDER) if (edit.wiring[key]) usedPins.add(edit.wiring[key]);
    rebuildPinLabels([...usedPins], new Set(state.fault_pins));
  }

  function usedPinSet(exceptKey = null) {
    const used = new Set();
    for (const [key] of SLOT_ORDER) if (key !== exceptKey && edit.wiring[key]) used.add(edit.wiring[key]);
    return used;
  }

  // Hit spheres: one per wire end (on the header) and one per editable header pin.
  function rebuildPickTargets() {
    pickGroup.clear();
    pinTargetsGroup.clear();
    scene.updateMatrixWorld(true);
    const wp = new THREE.Vector3();
    for (const [key] of SLOT_ORDER) {
      const pinName = edit.wiring[key];
      const pinObj = pinName && devBoard.getObjectByName(`pin_${pinName}`);
      if (!pinObj) continue;
      pinObj.getWorldPosition(wp);
      const hit = new THREE.Mesh(hitGeo, hitMat);
      hit.position.copy(wp).add(new THREE.Vector3(0, 0.25, 0));
      hit.scale.setScalar(1.25);
      hit.userData = { kind: "wireEnd", key };
      pickGroup.add(hit);
    }
    const used = usedPinSet(heldKey);
    for (const pin of EDITABLE_PINS) {
      const pinObj = devBoard.getObjectByName(`pin_${pin}`);
      if (!pinObj) continue;
      pinObj.getWorldPosition(wp);
      const hit = new THREE.Mesh(hitGeo, hitMat);
      hit.position.copy(wp);
      hit.userData = { kind: "pin", pin };
      pickGroup.add(hit);
      if (!used.has(pin)) {
        const needsPwm = heldKey === "servo" || heldKey === "fan";
        const ring = new THREE.Mesh(
          pinTargetGeo,
          pin === hoverPin ? pinTargetHoverMat : needsPwm && !PWM_PINS.has(pin) ? pinTargetDimMat : pinTargetMat
        );
        ring.position.copy(wp).add(new THREE.Vector3(0, 0.05, 0));
        ring.userData = { pin };
        pinTargetsGroup.add(ring);
      }
    }
    pinTargetsGroup.visible = editable && heldKey !== null;
    // Raycasts can happen before the next render; give the new targets real world matrices now.
    pickGroup.updateMatrixWorld(true);
    pinTargetsGroup.updateMatrixWorld(true);
  }

  // Close-up of both header rows so neighbouring pins are ~25 px apart instead of ~6 px.
  function focusHeader() {
    if (!focusReturn) focusReturn = { pos: camera.position.clone(), target: controls.target.clone() };
    const center = new THREE.Vector3();
    const wp = new THREE.Vector3();
    let n = 0;
    for (const pin of ["13", "2", "A0", "A5"]) {
      const o = devBoard.getObjectByName(`pin_${pin}`);
      if (!o) continue;
      o.getWorldPosition(wp);
      center.add(wp);
      n++;
    }
    if (!n) return;
    center.divideScalar(n);
    controls.minDistance = 5;
    glideCamera(center.clone().add(new THREE.Vector3(0, 6.2, 3.6)), center, 420);
  }

  function unfocusHeader() {
    if (!focusReturn) return;
    const back = focusReturn;
    focusReturn = null;
    glideCamera(back.pos, back.target, 420);
    controls.minDistance = 12;
  }

  function setHeld(key) {
    heldKey = key;
    hoverPin = null;
    hideLedAction();
    rebuildWires(); // re-colors the held wire, lifts its plug, rebuilds pin rings
    if (key !== null) focusHeader();
    else unfocusHeader();
    requestRender();
  }

  function cancelHold() {
    if (heldKey === null) return;
    setHeld(null);
  }

  function plugHeldInto(pin) {
    const key = heldKey;
    if (!key || usedPinSet(key).has(pin)) return false;
    const changed = edit.wiring[key] !== pin;
    edit.wiring[key] = pin;
    heldKey = null;
    hoverPin = null;
    rebuildWires();
    refreshPinLabels();
    unfocusHeader();
    maybeClearGhost();
    if (changed) {
      const wp = new THREE.Vector3();
      devBoard.getObjectByName(`pin_${pin}`)?.getWorldPosition(wp);
      spawnSparks([wp.add(new THREE.Vector3(0, 0.3, 0))], tokens["--accent"], 8);
      emitChange();
    }
    requestRender();
    return true;
  }

  // --- LED "Putar" button (HTML, positioned over the LED)
  const actionLayer = document.createElement("div");
  actionLayer.className = "board-actions";
  viewport.appendChild(actionLayer);
  const ledActionBtn = document.createElement("button");
  ledActionBtn.type = "button";
  ledActionBtn.className = "board-action-btn";
  ledActionBtn.textContent = "Putar LED";
  ledActionBtn.hidden = true;
  actionLayer.appendChild(ledActionBtn);
  let actionTarget = null; // "red" | "green"

  function positionLedAction() {
    if (!actionTarget) return;
    const model = actionTarget === "red" ? ledRedModel : ledGreenModel;
    const wp = new THREE.Vector3();
    model.getWorldPosition(wp);
    wp.y += 1.6;
    wp.project(camera);
    const x = (wp.x * 0.5 + 0.5) * viewW;
    const y = (-wp.y * 0.5 + 0.5) * viewH;
    ledActionBtn.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
  }

  function showLedAction(color) {
    actionTarget = color;
    ledActionBtn.textContent = color === "red" ? "Putar LED merah" : "Putar LED hijau";
    ledActionBtn.hidden = false;
    positionLedAction();
  }

  function hideLedAction() {
    actionTarget = null;
    ledActionBtn.hidden = true;
  }

  function flipLed(color) {
    edit.led_polarity[color] = edit.led_polarity[color] === "reversed" ? "normal" : "reversed";
    applyLedPolarityTargets();
    maybeClearGhost();
    emitChange();
  }

  ledActionBtn.addEventListener("click", () => {
    if (!editable || !actionTarget) return;
    flipLed(actionTarget);
  });

  // --- Picking
  function pick(event, objects) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointerNdc.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(pointerNdc, camera);
    return raycaster.intersectObjects(objects, true);
  }

  function ledColorOf(object) {
    for (let o = object; o; o = o.parent) {
      if (o === ledRedModel) return "red";
      if (o === ledGreenModel) return "green";
    }
    return null;
  }

  function toScreen(world) {
    const v = world.clone().project(camera);
    const rect = renderer.domElement.getBoundingClientRect();
    return { x: rect.left + (v.x * 0.5 + 0.5) * rect.width, y: rect.top + (-v.y * 0.5 + 0.5) * rect.height, ok: v.z < 1 };
  }

  function pinWorld(pin, lift = 0) {
    const o = devBoard.getObjectByName(`pin_${pin}`);
    if (!o) return null;
    const wp = new THREE.Vector3();
    o.getWorldPosition(wp);
    wp.y += lift;
    return wp;
  }

  // Nearest candidate to the cursor in screen pixels; pins are too close together for 3D hit spheres.
  function nearestOnScreen(event, items, maxPx) {
    let best = null;
    let bestD = maxPx;
    for (const item of items) {
      if (!item.world) continue;
      const p = toScreen(item.world);
      if (!p.ok) continue;
      const d = Math.hypot(p.x - event.clientX, p.y - event.clientY);
      if (d < bestD) {
        bestD = d;
        best = item;
      }
    }
    return best;
  }

  function freePinUnder(event) {
    if (heldKey === null) return null;
    const used = usedPinSet(heldKey);
    const items = EDITABLE_PINS.filter((p) => !used.has(p)).map((pin) => ({ pin, world: pinWorld(pin) }));
    return nearestOnScreen(event, items, 22)?.pin ?? null;
  }

  // A wire is picked by clicking anywhere on its cable, or near its plug on the header.
  function wireUnder(event) {
    const tubes = wiresGroup.children.filter((c) => c.userData.isWireTube);
    const hit = pick(event, tubes)[0];
    if (hit) return hit.object.userData.key;
    const plugs = SLOT_ORDER.filter(([key]) => edit.wiring[key]).map(([key]) => ({ key, world: pinWorld(edit.wiring[key], 0.25) }));
    return nearestOnScreen(event, plugs, 14)?.key ?? null;
  }

  function ledUnder(event) {
    const ledTargets = [ledRedModel, ledGreenModel].filter((m) => m.visible);
    const hit = pick(event, ledTargets)[0];
    return hit ? ledColorOf(hit.object) : null;
  }

  function handleClick(event) {
    if (!editable) return;
    if (heldKey !== null) {
      const pin = freePinUnder(event);
      if (pin) {
        plugHeldInto(pin);
        return;
      }
      const other = wireUnder(event);
      if (other && other !== heldKey) setHeld(other);
      else cancelHold();
      return;
    }
    const key = wireUnder(event);
    if (key) {
      setHeld(key);
      return;
    }
    const color = ledUnder(event);
    if (color) {
      if (actionTarget === color) hideLedAction();
      else showLedAction(color);
    } else {
      hideLedAction();
    }
  }

  let downX = 0;
  let downY = 0;
  let downT = 0;
  function onPointerDown(event) {
    downX = event.clientX;
    downY = event.clientY;
    downT = performance.now();
  }
  function onPointerUp(event) {
    const moved = Math.hypot(event.clientX - downX, event.clientY - downY);
    if (moved < 6 && performance.now() - downT < 400) handleClick(event);
  }
  let hoverRaf = 0;
  function onPointerMove(event) {
    if (!editable || hoverRaf || event.buttons) return;
    hoverRaf = requestAnimationFrame(() => {
      hoverRaf = 0;
      const freePin = freePinUnder(event);
      const clickable = Boolean(freePin || wireUnder(event) || (heldKey === null && ledUnder(event)));
      renderer.domElement.style.cursor = clickable ? "pointer" : "";
      if (freePin !== hoverPin) {
        hoverPin = freePin;
        for (const ring of pinTargetsGroup.children) {
          const dim = (heldKey === "servo" || heldKey === "fan") && !PWM_PINS.has(ring.userData.pin);
          ring.material = ring.userData.pin === hoverPin ? pinTargetHoverMat : dim ? pinTargetDimMat : pinTargetMat;
          ring.scale.setScalar(ring.userData.pin === hoverPin ? 1.35 : 1);
        }
        requestRender();
      }
    });
  }
  function onKeyDown(event) {
    if (event.key === "Escape" && (heldKey !== null || actionTarget)) {
      cancelHold();
      hideLedAction();
    }
  }
  renderer.domElement.addEventListener("pointerdown", onPointerDown);
  renderer.domElement.addEventListener("pointerup", onPointerUp);
  renderer.domElement.addEventListener("pointermove", onPointerMove);
  window.addEventListener("keydown", onKeyDown);

  function setEditable(isEditable) {
    editable = Boolean(isEditable);
    if (!editable) {
      cancelHold();
      hideLedAction();
      renderer.domElement.style.cursor = "";
    }
    viewport.classList.toggle("board-viewport--editable", editable);
    pinTargetsGroup.visible = editable && heldKey !== null;
    requestRender();
  }

  function getEdit() {
    return cloneEdit(edit);
  }

  // Applies an edit coming from outside (e.g. the fallback panel). Invalid parts are ignored.
  function setEdit(next) {
    if (!next || typeof next !== "object") return;
    const candidate = cloneEdit(edit);
    if (next.wiring && typeof next.wiring === "object") {
      for (const [key] of SLOT_ORDER) {
        if (!(key in next.wiring) || !state.wiring[key]) continue; // unused components stay unused
        const pin = next.wiring[key];
        if (EDITABLE_PINS.includes(pin)) candidate.wiring[key] = pin;
        else console.warn(`[board] setEdit: invalid pin "${pin}" for ${key}; ignored.`);
      }
    }
    const pins = SLOT_ORDER.map(([key]) => candidate.wiring[key]).filter(Boolean);
    if (new Set(pins).size !== pins.length) {
      console.warn("[board] setEdit: two components on one pin; edit ignored.");
      return;
    }
    for (const color of ["red", "green"]) {
      const v = next.led_polarity?.[color];
      if (v === "normal" || v === "reversed") candidate.led_polarity[color] = v;
    }
    edit = candidate;
    heldKey = null;
    rebuildWires();
    refreshPinLabels();
    applyLedPolarityTargets();
  }

  function resetEdit() {
    clearHighlight();
    clearGhost();
    edit = cloneEdit({ wiring: state.wiring, led_polarity: state.led_polarity });
    heldKey = null;
    hideLedAction();
    rebuildWires();
    refreshPinLabels();
    applyLedPolarityTargets();
    emitChange();
  }

  function onChange(callback) {
    if (typeof callback !== "function") return () => {};
    changeListeners.add(callback);
    return () => changeListeners.delete(callback);
  }

  // -------------------------------------------------------------------------
  // PRD 13: role labels, hint highlight and ghost wire
  // -------------------------------------------------------------------------

  const COMPONENT_NAMES = {
    led_red: "LED merah",
    led_green: "LED hijau",
    buzzer: "Buzzer",
    sensor: "Sensor",
    servo: "Servo",
    fan: "Kipas",
  };

  function modelOf(key) {
    return {
      led_red: ledRedModel,
      led_green: ledGreenModel,
      buzzer: buzzerModel,
      sensor: sensorModel,
      servo: servoModel,
      fan: fanModel,
    }[key];
  }

  // Role labels ("Servo · Palang parkir") ride above each used component; positioned in
  // updatePinLabelPositions together with the pin labels.
  const roleLabels = [];
  function rebuildRoleLabels() {
    for (const item of roleLabels) item.el.remove();
    roleLabels.length = 0;
    for (const [key] of SLOT_ORDER) {
      const model = modelOf(key);
      if (!state.wiring[key] || !model || !model.visible) continue;
      const el = document.createElement("div");
      el.className = "board-role-label";
      const role = state.roles?.[key];
      el.textContent = role ? `${COMPONENT_NAMES[key]} · ${role}` : COMPONENT_NAMES[key];
      labelsLayer.appendChild(el);
      const box = new THREE.Box3().setFromObject(model);
      roleLabels.push({ key, el, model, lift: Math.max(0.6, box.max.y - model.getWorldPosition(new THREE.Vector3()).y + 0.5) });
    }
    updatePinLabelPositions();
  }

  const highlightGroup = new THREE.Group();
  const ghostGroup = new THREE.Group();
  scene.add(highlightGroup, ghostGroup);
  const highlightMat = new THREE.MeshBasicMaterial({ color: tokens["--accent"], transparent: true, opacity: 0.8, depthWrite: false });
  const ghostMat = new THREE.MeshBasicMaterial({ color: tokens["--fixed"], transparent: true, opacity: 0.4, depthWrite: false });
  const highlightRingGeo = new THREE.TorusGeometry(1, 0.06, 6, 40);
  highlightRingGeo.rotateX(Math.PI / 2);
  let ghostSpec = null;

  function clearHighlight() {
    highlightGroup.clear();
    requestRender();
  }

  // Pulsing rings around components and on pins (hint level 1).
  function highlight({ components = [], pins = [] } = {}) {
    clearHighlight();
    scene.updateMatrixWorld(true);
    const wp = new THREE.Vector3();
    for (const key of components) {
      const model = modelOf(key);
      if (!model || !model.visible) continue;
      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3());
      const ring = new THREE.Mesh(highlightRingGeo, highlightMat);
      box.getCenter(wp);
      ring.position.set(wp.x, 0.05, wp.z);
      ring.userData.baseScale = Math.max(0.5, Math.max(size.x, size.z) * 0.65);
      highlightGroup.add(ring);
    }
    for (const pin of pins) {
      const p = pinWorld(pin);
      if (!p) continue;
      const ring = new THREE.Mesh(highlightRingGeo, highlightMat);
      ring.position.copy(p).add(new THREE.Vector3(0, 0.06, 0));
      ring.userData.baseScale = 0.24;
      highlightGroup.add(ring);
    }
    requestRender();
  }

  function clearGhost() {
    for (const o of ghostGroup.children) if (o.geometry && o.geometry !== hitGeo && o.userData.ownGeometry) o.geometry.dispose();
    ghostGroup.clear();
    ghostSpec = null;
    requestRender();
  }

  // Hint level 3: translucent wire to the right pin, or a turn arrow over a reversed LED.
  function showGhost(spec) {
    clearGhost();
    if (!spec || !spec.component) return;
    const model = modelOf(spec.component);
    if (!model || !model.visible) return;
    ghostSpec = { ...spec };
    scene.updateMatrixWorld(true);
    if (spec.pin) {
      const end = pinWorld(spec.pin);
      if (!end) return;
      const start = new THREE.Vector3();
      (model.getObjectByName("anchor_leg") || model).getWorldPosition(start);
      const mid1 = start.clone().lerp(end, 0.3);
      mid1.y = Math.max(start.y, end.y) + 2.6;
      const mid2 = start.clone().lerp(end, 0.7);
      mid2.y = Math.max(start.y, end.y) + 2.2;
      const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([start, mid1, mid2, end]), 32, 0.09, 8, false), ghostMat);
      tube.userData.ownGeometry = true;
      const ring = new THREE.Mesh(highlightRingGeo, ghostMat);
      ring.position.copy(end).add(new THREE.Vector3(0, 0.06, 0));
      ring.scale.setScalar(0.3);
      ghostGroup.add(tube, ring);
    } else if (spec.polarity) {
      const wp = new THREE.Vector3();
      model.getWorldPosition(wp);
      const arc = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.06, 6, 24, Math.PI * 1.5), ghostMat);
      arc.userData.ownGeometry = true;
      arc.rotation.x = -Math.PI / 2;
      arc.position.copy(wp).add(new THREE.Vector3(0, 1.6, 0));
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.34, 10), ghostMat);
      tip.userData.ownGeometry = true;
      tip.rotation.z = Math.PI / 2;
      tip.position.copy(wp).add(new THREE.Vector3(0.6, 1.6, -0.12));
      ghostGroup.add(arc, tip);
    }
    requestRender();
  }

  // Ghost disappears once the player has done what it showed.
  function maybeClearGhost() {
    if (!ghostSpec) return;
    const { component, pin, polarity } = ghostSpec;
    const colour = component === "led_red" ? "red" : component === "led_green" ? "green" : null;
    if ((pin && edit.wiring[component] === pin) || (polarity && colour && edit.led_polarity[colour] === polarity)) clearGhost();
  }

  function normalizeState(raw) {
    if (!raw || typeof raw !== "object") {
      console.warn("[board] Invalid BoardState object passed to setState.");
      return null;
    }

    let status = raw.status;
    if (!VALID_STATUS.has(status)) {
      console.warn(`[board] Invalid status "${status}"; falling back to "fault".`);
      status = "fault";
    }

    const validateLed = (val, name) => {
      if (VALID_LED_STATES.has(val)) return val;
      console.warn(`[board] Invalid leds.${name} "${val}"; treating as "off".`);
      return "off";
    };

    const leds = {
      red: validateLed(raw.leds?.red ?? "off", "red"),
      green: validateLed(raw.leds?.green ?? "off", "green"),
    };

    let buzzer = raw.buzzer ?? "off";
    if (!VALID_BUZZER_STATES.has(buzzer)) {
      console.warn(`[board] Invalid buzzer "${buzzer}"; treating as "off".`);
      buzzer = "off";
    }

    const wiring = {};
    for (const [key] of SLOT_ORDER) {
      const v = raw.wiring?.[key];
      wiring[key] = typeof v === "string" && v.trim() ? v.trim() : null;
    }

    let sensor = null;
    if (raw.sensor && typeof raw.sensor === "object" && wiring.sensor) {
      const sType = raw.sensor.type;
      if (!VALID_SENSOR_TYPES.has(sType)) {
        console.warn(`[board] Unknown sensor.type "${sType}"; ignoring sensor.`);
      } else {
        let sVal = Number(raw.sensor.value);
        if (!Number.isFinite(sVal)) {
          console.warn(`[board] Invalid sensor.value "${raw.sensor.value}"; defaulting to 0.`);
          sVal = 0;
        }
        sensor = {
          type: sType,
          label: String(raw.sensor.label ?? sType),
          value: sVal,
          unit: String(raw.sensor.unit ?? ""),
        };
      }
    }

    const faultPins = Array.isArray(raw.fault_pins)
      ? raw.fault_pins.filter((p) => typeof p === "string" && p.trim()).map((p) => p.trim())
      : [];

    const polarity = (val, name) => {
      if (val === undefined || val === null || val === "normal") return "normal";
      if (val === "reversed") return "reversed";
      console.warn(`[board] Invalid led_polarity.${name} "${val}"; treating as "normal".`);
      return "normal";
    };

    return {
      status,
      wiring,
      leds,
      buzzer,
      sensor,
      fault_pins: faultPins,
      serial: raw.serial,
      led_polarity: {
        red: polarity(raw.led_polarity?.red, "red"),
        green: polarity(raw.led_polarity?.green, "green"),
      },
      servo:
        wiring.servo && raw.servo && Number.isFinite(Number(raw.servo.angle))
          ? { angle: THREE.MathUtils.clamp(Number(raw.servo.angle), 0, 180) }
          : wiring.servo
            ? { angle: 90 }
            : null,
      fan: wiring.fan && ["off", "slow", "fast"].includes(raw.fan) ? raw.fan : "off",
      roles: Object.fromEntries(
        SLOT_ORDER.map(([key]) => [key, raw.roles?.[key]])
          .filter(([key, v]) => wiring[key] && typeof v === "string" && v.trim())
          .map(([key, v]) => [key, v.trim().slice(0, 24)])
      ),
    };
  }

  function updateMultimeterDisplay() {
    if (isLoading || !state.sensor || !state.wiring.sensor) {
      const label = isLoading ? "LOADING" : "NO SENS";
      lcdCtrl.render(label, "----", "");
      return;
    }

    const { type, label, unit } = state.sensor;
    if (type === "BUTTON") {
      lcdCtrl.render(label, anim.targetButtonPress >= 0.5 ? "PRESS" : "FREE", "");
    } else if (type === "PIR") {
      lcdCtrl.render(label, state.sensor.value >= 1 ? "MOTN" : "NONE", "");
    } else {
      const formatted = anim.sensorIsFloat
        ? (Math.round(anim.sensorValue * 10) / 10).toFixed(1)
        : String(Math.round(anim.sensorValue));
      lcdCtrl.render(label, formatted, unit);
    }
  }

  // -------------------------------------------------------------------------
  // Public API methods
  // -------------------------------------------------------------------------

  function setState(rawState) {
    markShadowsDirty();
    const next = normalizeState(rawState);
    if (!next) return;

    const prevSensorType = state.sensor?.type ?? null;
    state = next;
    cancelHold();
    hideLedAction();
    edit = cloneEdit({ wiring: state.wiring, led_polarity: state.led_polarity });
    applyLedPolarityTargets();

    ledRedModel.visible = Boolean(state.wiring.led_red);
    ledGreenModel.visible = Boolean(state.wiring.led_green);
    buzzerModel.visible = Boolean(state.wiring.buzzer);
    servoModel.visible = Boolean(state.wiring.servo);
    fanModel.visible = Boolean(state.wiring.fan);
    if (state.servo) anim.servoTarget = state.servo.angle;
    anim.fanTarget = { off: 0, slow: 2, fast: 6 }[state.fan] ?? 0;
    clearHighlight();
    clearGhost();
    ensureSensorModel(state.sensor);

    const wiringSig = JSON.stringify({
      w: edit.wiring,
      sType: state.sensor?.type ?? null,
    });
    const wiringChanged = wiringSig !== prevWiringSig;
    if (wiringChanged) {
      prevWiringSig = wiringSig;
      rebuildWires();
    }

    const faultSig = state.fault_pins.join(",");
    const faultChanged = faultSig !== prevFaultSig;
    if (faultChanged) {
      prevFaultSig = faultSig;
      rebuildFaultRings(state.fault_pins);
      if (!wiringChanged) {
        updateWireFaultHighlight();
      }
    }

    if (wiringChanged || faultChanged) {
      refreshPinLabels();
    }

    if (state.sensor) {
      if (prevSensorType !== state.sensor.type) {
        anim.sensorValue = state.sensor.value;
      }
      anim.targetSensorValue = state.sensor.value;
      anim.sensorIsFloat = !Number.isInteger(state.sensor.value);
      anim.targetButtonPress =
        state.sensor.type === "BUTTON" && state.sensor.value >= 1 ? 1 : 0;
    } else {
      anim.targetSensorValue = 0;
      anim.sensorIsFloat = false;
      anim.targetButtonPress = 0;
    }

    buzzerAudio.setMode(state.wiring.buzzer ? state.buzzer : "off");
    serial.setLines(state.serial);

    rebuildRoleLabels();
    updateMultimeterDisplay();
    requestRender();
  }

  function celebrate() {
    const now = performance.now();
    celebrateStartMs = now;
    celebrateEndMs = now + 900;

    if (!isReducedMotion()) {
      celebrateCamBase = camera.position.clone();
      const origin = new THREE.Vector3();
      if (statusLedMesh) {
        statusLedMesh.getWorldPosition(origin);
      } else {
        origin.set(-2.6, 0.5, -0.5);
      }
      spawnSparks([origin], tokens["--fixed"], 16);
    }
    requestRender();
  }

  function fail() {
    const now = performance.now();
    failStartMs = now;
    failEndMs = now + 500;

    if (!isReducedMotion()) {
      const origins = [];
      const wp = new THREE.Vector3();
      for (const pinName of state.fault_pins) {
        const pinObj = devBoard.getObjectByName(`pin_${pinName}`);
        if (pinObj) {
          pinObj.getWorldPosition(wp);
          origins.push(wp.clone());
        }
      }
      if (origins.length === 0 && statusLedMesh) {
        statusLedMesh.getWorldPosition(wp);
        origins.push(wp.clone());
      }
      spawnSparks(origins, tokens["--fault"], 14);
    }
    requestRender();
  }

  function setLoading(loading) {
    isLoading = Boolean(loading);
    anim.targetAmbientFactor = isLoading ? 0.35 : 1.0;
    updateMultimeterDisplay();
    requestRender();
  }

  function setMuted(muted) {
    buzzerAudio.setMuted(muted);
  }

  function setPaused(paused) {
    isPaused = Boolean(paused);
    buzzerAudio.update(performance.now(), isPaused);
    requestRender();
  }

  // -------------------------------------------------------------------------
  // Animation & On-Demand Render Loop
  // -------------------------------------------------------------------------

  function applyLedVisual(lensMesh, light, glowSprite, onColor, dimColor, intensity) {
    const mat = getPrimaryMaterial(lensMesh);
    if (mat) {
      mat.color.copy(dimColor).lerp(onColor, Math.min(1, intensity / 2.0));
      if ("emissive" in mat) {
        mat.emissive.copy(onColor);
        mat.emissiveIntensity = 0.05 + intensity;
      }
    }
    light.color.copy(onColor);
    light.intensity = intensity * 1.15;

    if (glowSprite) {
      glowSprite.material.color.copy(onColor);
      const opacity = Math.min(0.75, intensity * 0.3);
      glowSprite.material.opacity = opacity;
      glowSprite.visible = opacity > 0.02;
    }
  }

  function tick(nowMs) {
    rafId = null;
    if (ambientOnly && nowMs - lastRenderMs < AMBIENT_FRAME_MS) {
      rafId = requestAnimationFrame(tick);
      return;
    }
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) / 1000));
    lastFrameMs = nowMs;

    const lerpAlpha = 1 - Math.exp(-dt * 11);
    let keepAlive = false; // something is changing now: render every frame
    let ambientAlive = false; // only looping ambience (pulse, blink, hum): ~30 fps is enough
    const calmMotion = isReducedMotion() || isPaused;

    // 0. Smooth camera reset glide
    if (nowMs < camResetEndMs && camResetFromPos && camResetFromTarget) {
      keepAlive = true;
      const t = Math.min(1, (nowMs - camResetStartMs) / camGlideDurationMs);
      const ease = 1 - Math.pow(1 - t, 3);
      camera.position.copy(camResetFromPos).lerp(camGlideToPos, ease);
      controls.target.copy(camResetFromTarget).lerp(camGlideToTarget, ease);
      controls.update();
      updatePinLabelPositions();
      if (t >= 1) {
        camResetEndMs = 0;
        camResetFromPos = null;
        camResetFromTarget = null;
      }
    } else if (controls.update()) {
      keepAlive = true;
      updatePinLabelPositions();
    } else if (!controlsSettled) {
      controlsSettled = true;
      updatePinLabelPositions();
    }

    // 2. Ambient / loading lighting
    if (Math.abs(anim.ambientFactor - anim.targetAmbientFactor) > 0.002) {
      anim.ambientFactor = THREE.MathUtils.lerp(anim.ambientFactor, anim.targetAmbientFactor, lerpAlpha);
      keepAlive = true;
    } else {
      anim.ambientFactor = anim.targetAmbientFactor;
    }
    hemiLight.intensity = BASE_HEMI_INTENSITY * anim.ambientFactor;
    deskLamp.intensity = BASE_LAMP_INTENSITY * anim.ambientFactor;

    // 3. STATUS LED + celebrate / fail / loading
    const celebrating = nowMs < celebrateEndMs;
    const failing = nowMs < failEndMs;

    let targetStatusColor = state.status === "fixed" ? colors.fixed : colors.fault;
    let targetStatusIntensity = 2.5;

    if (isLoading) {
      targetStatusColor = colors.loading;
      if (calmMotion) {
        targetStatusIntensity = 2.1;
      } else {
        const wave = 0.5 + 0.5 * Math.sin(nowMs * 0.005);
        targetStatusIntensity = 0.3 + wave * 2.4;
        ambientAlive = true;
      }
    }

    if (celebrating) {
      keepAlive = true;
      const t = (nowMs - celebrateStartMs) / 900;
      const pulse = Math.sin(t * Math.PI);
      targetStatusColor = colors.fixed;
      targetStatusIntensity = 2.5 + pulse * 3.0;

      if (!isReducedMotion() && celebrateCamBase) {
        const push = Math.sin(t * Math.PI) * 0.12;
        camera.position.copy(celebrateCamBase).lerp(controls.target, push);
        updatePinLabelPositions();
        if (nowMs + 16 >= celebrateEndMs) {
          camera.position.copy(celebrateCamBase);
          celebrateCamBase = null;
        }
      }
    } else if (celebrateCamBase) {
      camera.position.copy(celebrateCamBase);
      celebrateCamBase = null;
    }

    if (failing) {
      keepAlive = true;
      markShadowsDirty();
      const t = (nowMs - failStartMs) / 500;
      targetStatusColor = colors.fault;
      targetStatusIntensity = 2.5 + Math.sin(t * Math.PI) * 2.6;

      if (!isReducedMotion()) {
        const decay = 1 - t;
        const shake = Math.sin(t * Math.PI * 8) * 0.22 * decay;
        devBoard.position.x = devBoardBasePos.x + shake;
        devBoard.rotation.z = shake * 0.08;
      }
    } else if (devBoard.position.x !== devBoardBasePos.x || devBoard.rotation.z !== 0) {
      devBoard.position.copy(devBoardBasePos);
      devBoard.rotation.z = 0;
    }

    const dr = anim.statusColor.r - targetStatusColor.r;
    const dg = anim.statusColor.g - targetStatusColor.g;
    const db = anim.statusColor.b - targetStatusColor.b;
    const colorDistSq = dr * dr + dg * dg + db * db;

    if (
      colorDistSq > 0.0001 ||
      Math.abs(anim.statusIntensity - targetStatusIntensity) > 0.01
    ) {
      anim.statusColor.lerp(targetStatusColor, lerpAlpha);
      anim.statusIntensity = THREE.MathUtils.lerp(anim.statusIntensity, targetStatusIntensity, lerpAlpha);
      if (isLoading) ambientAlive = true; else keepAlive = true;
    } else {
      anim.statusColor.copy(targetStatusColor);
      anim.statusIntensity = targetStatusIntensity;
    }

    const statusMat = getPrimaryMaterial(statusLedMesh);
    if (statusMat) {
      statusMat.color.copy(anim.statusColor);
      if ("emissive" in statusMat) {
        statusMat.emissive.copy(anim.statusColor);
        statusMat.emissiveIntensity = anim.statusIntensity;
      }
    }
    statusLight.color.copy(anim.statusColor);
    statusLight.intensity = anim.statusIntensity * 1.35;
    statusGlow.material.color.copy(anim.statusColor);
    statusGlow.material.opacity = Math.min(0.85, anim.statusIntensity * 0.28);
    statusGlow.visible = statusGlow.material.opacity > 0.02;

    // 4. Red & Green LEDs
    const blinkOn = calmMotion ? true : nowMs % 500 < 250;
    const computeLedTarget = (mode, visible) => {
      if (!visible || mode === "off") return 0;
      if (mode === "blink") {
        if (!calmMotion) keepAlive = true;
        return blinkOn ? 2.2 : 0.05;
      }
      return 2.2;
    };

    const targetRedInt =
      edit.led_polarity.red === "reversed" ? 0 : computeLedTarget(state.leds.red, ledRedModel.visible);
    const targetGreenInt =
      edit.led_polarity.green === "reversed" ? 0 : computeLedTarget(state.leds.green, ledGreenModel.visible);

    // LED flip (PRD 12: reversed = rotated 180° about Y, so the polarity cues swap sides).
    for (const [model, key] of [[ledRedModel, "red"], [ledGreenModel, "green"]]) {
      const target = ledRotTarget[key];
      const diff = target - model.rotation.y;
      if (Math.abs(diff) > 0.002) {
        model.rotation.y = calmMotion ? target : model.rotation.y + diff * Math.min(1, dt * 12);
        keepAlive = true;
        markShadowsDirty();
        if (actionTarget === key) positionLedAction();
      } else if (model.rotation.y !== target) {
        model.rotation.y = target;
      }
    }

    const ledLerp = state.leds.red === "blink" || state.leds.green === "blink" ? Math.min(1, dt * 24) : lerpAlpha;
    if (Math.abs(anim.ledRedIntensity - targetRedInt) > 0.008) {
      anim.ledRedIntensity = THREE.MathUtils.lerp(anim.ledRedIntensity, targetRedInt, ledLerp);
      keepAlive = true;
    } else {
      anim.ledRedIntensity = targetRedInt;
    }

    if (Math.abs(anim.ledGreenIntensity - targetGreenInt) > 0.008) {
      anim.ledGreenIntensity = THREE.MathUtils.lerp(anim.ledGreenIntensity, targetGreenInt, ledLerp);
      keepAlive = true;
    } else {
      anim.ledGreenIntensity = targetGreenInt;
    }

    applyLedVisual(ledRedLens, ledRedLight, ledRedGlow, colors.ledRedOn, colors.ledRedDim, anim.ledRedIntensity);
    applyLedVisual(
      ledGreenLens,
      ledGreenLight,
      ledGreenGlow,
      colors.ledGreenOn,
      colors.ledGreenDim,
      anim.ledGreenIntensity
    );

    // 5. Buzzer vibration & audio
    const buzzerActive = buzzerModel.visible && state.wiring.buzzer && state.buzzer !== "off";
    if (buzzerActive) {
      const sounding = state.buzzer === "on" || (state.buzzer === "beep" && nowMs % 500 < 200);
      if (buzzerBody && !calmMotion) {
        ambientAlive = true;
        if (sounding) {
          buzzerBody.position.x = buzzerRestPos.x + Math.sin(nowMs * 0.25) * 0.025;
          buzzerBody.position.z = buzzerRestPos.z + Math.cos(nowMs * 0.31) * 0.025;
        } else {
          buzzerBody.position.copy(buzzerRestPos);
        }
      } else if (buzzerBody && !buzzerBody.position.equals(buzzerRestPos)) {
        buzzerBody.position.copy(buzzerRestPos);
      }
    } else if (buzzerBody && !buzzerBody.position.equals(buzzerRestPos)) {
      buzzerBody.position.copy(buzzerRestPos);
    }
    buzzerAudio.update(nowMs, isPaused);

    // 6. Sensor physical reactions + LCD value interpolation
    if (Math.abs(anim.sensorValue - anim.targetSensorValue) > 0.25) {
      anim.sensorValue = THREE.MathUtils.lerp(anim.sensorValue, anim.targetSensorValue, lerpAlpha);
      updateMultimeterDisplay();
      keepAlive = true;
    } else if (anim.sensorValue !== anim.targetSensorValue) {
      anim.sensorValue = anim.targetSensorValue;
      updateMultimeterDisplay();
    }

    if (Math.abs(anim.buttonPress - anim.targetButtonPress) > 0.01) {
      anim.buttonPress = THREE.MathUtils.lerp(anim.buttonPress, anim.targetButtonPress, lerpAlpha * 1.4);
      keepAlive = true;
      markShadowsDirty();
    } else {
      anim.buttonPress = anim.targetButtonPress;
    }
    if (sensorButtonCap) {
      sensorButtonCap.position.y = sensorButtonRestY - anim.buttonPress * 0.1;
    }
    if (sensorPotKnob && state.sensor?.type === "POT") {
      const clamped = THREE.MathUtils.clamp(anim.sensorValue / 1023, 0, 1);
      sensorPotKnob.rotation.y = THREE.MathUtils.lerp(2.35, -2.35, clamped);
    }
    if (sensorPirDome && state.sensor?.type === "PIR") {
      const domeMat = getPrimaryMaterial(sensorPirDome);
      if (domeMat && "emissive" in domeMat) {
        const motion = state.sensor.value >= 1;
        domeMat.emissive.copy(colors.fault);
        domeMat.emissiveIntensity = motion ? 0.55 : 0;
      }
    }
    if (sensorUltrasonicArcs && state.sensor?.type === "ULTRASONIC") {
      const distNorm = THREE.MathUtils.clamp(anim.sensorValue / 200, 0.25, 1.3);
      sensorUltrasonicArcs.children.forEach((arc, idx) => {
        const pulse = calmMotion ? 1 : 0.9 + 0.15 * Math.sin(nowMs * 0.006 - idx * 1.2);
        arc.scale.setScalar(distNorm * pulse);
        arc.material.opacity = calmMotion ? 0.35 : 0.2 + 0.25 * Math.sin(nowMs * 0.006 - idx * 1.2);
      });
      if (!calmMotion) ambientAlive = true;
    }

    // 7. Fault pin rings & faulty wire pulse
    if (faultRingsGroup.children.length > 0) {
      if (calmMotion) {
        faultRingMat.emissiveIntensity = 1.8;
        wireFaultMaterial.emissiveIntensity = 0.65;
        for (const ring of faultRingsGroup.children) {
          ring.scale.setScalar(1.0);
        }
      } else {
        ambientAlive = true;
        const pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.008);
        faultRingMat.emissiveIntensity = 0.8 + pulse * 2.0;
        wireFaultMaterial.emissiveIntensity = 0.35 + pulse * 0.75;
        const scale = 0.92 + pulse * 0.24;
        for (const ring of faultRingsGroup.children) {
          ring.scale.setScalar(scale);
        }
      }
    }

    // 7b. Servo horn and fan blades (PRD 13.2)
    if (servoHorn && servoModel.visible) {
      const d = anim.servoTarget - anim.servoAngle;
      if (Math.abs(d) > 0.3) {
        anim.servoAngle += calmMotion ? d : d * Math.min(1, dt * 9);
        keepAlive = true;
      } else {
        anim.servoAngle = anim.servoTarget;
      }
      servoHorn.rotation.y = THREE.MathUtils.degToRad(anim.servoAngle);
    }
    if (fanBlades && fanModel.visible) {
      const target = calmMotion ? 0 : anim.fanTarget;
      anim.fanSpeed += (target - anim.fanSpeed) * Math.min(1, dt * (target > anim.fanSpeed ? 3 : 1.2));
      if (anim.fanSpeed > 0.02) {
        fanBlades.rotation.z -= anim.fanSpeed * Math.PI * 2 * dt;
        ambientAlive = true;
      } else {
        anim.fanSpeed = 0;
      }
    }

    // 7c. Hint highlight pulse (PRD 13.5)
    if (highlightGroup.children.length > 0 || ghostGroup.children.length > 0) {
      const pulse = calmMotion ? 0.75 : 0.5 + 0.5 * Math.sin(nowMs * 0.007);
      highlightMat.opacity = 0.35 + pulse * 0.55;
      for (const ring of highlightGroup.children) ring.scale.setScalar(ring.userData.baseScale * (0.95 + pulse * 0.15));
      ghostMat.opacity = 0.25 + pulse * 0.3;
      if (!calmMotion) ambientAlive = true;
    }

    // 8. Particle sparks
    let activeSparks = false;
    for (const p of sparkPool) {
      if (!p.mesh.visible) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.mesh.visible = false;
        continue;
      }
      activeSparks = true;
      p.vel.y -= 9.5 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      const frac = 1 - p.life / p.maxLife;
      p.mesh.material.opacity = frac;
      p.mesh.scale.setScalar(0.4 + frac * 0.7);
    }
    if (activeSparks) keepAlive = true;

    if (shadowsDirty) {
      renderer.shadowMap.needsUpdate = true;
      shadowsDirty = false;
    }
    renderer.render(scene, camera);
    lastRenderMs = nowMs;

    ambientOnly = !keepAlive && ambientAlive;
    if (keepAlive || ambientAlive) {
      rafId = requestAnimationFrame(tick);
    }
  }

  // Render-resolution budget: a fullscreen canvas on an iGPU is mostly fill-rate bound,
  // so large canvases are drawn at most ~1.1 MP and upscaled by the browser.
  const MAX_RENDER_PIXELS = 1.1e6;
  let renderScale = 1; // manual multiplier (setRenderScale); 1 = budget only
  let budgetEnabled = true;

  function applyPixelRatio(w, h) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const budget = budgetEnabled ? Math.min(1, Math.sqrt(MAX_RENDER_PIXELS / (w * h * dpr * dpr))) : 1;
    renderer.setPixelRatio(dpr * budget * renderScale);
  }

  // Parts of the board covered by floating UI, from CSS custom properties on the root
  // (e.g. `#board-root { --board-inset-left: 392px; }`). The scene is centred in what is left.
  const insets = { left: 0, right: 0, top: 0, bottom: 0 };
  function readInsets() {
    const cs = getComputedStyle(rootElement);
    let changed = false;
    for (const side of ["left", "right", "top", "bottom"]) {
      const v = Number.parseFloat(cs.getPropertyValue(`--board-inset-${side}`)) || 0;
      if (v !== insets[side]) {
        insets[side] = v;
        changed = true;
      }
    }
    return changed;
  }

  function handleResize() {
    readInsets();
    const w = Math.max(1, viewport.clientWidth);
    const h = Math.max(1, viewport.clientHeight);
    viewW = w;
    viewH = h;
    const freeW = Math.max(160, w - insets.left - insets.right);
    const freeH = Math.max(120, h - insets.top - insets.bottom);
    camera.aspect = w / h;
    // Frame for the free area: widen FOV gently when it is narrow.
    const freeAspect = freeW / freeH;
    camera.fov =
      freeAspect < 1.85 ? Math.min(50, 38 * Math.pow(1.85 / Math.max(0.75, freeAspect), 0.42)) : 38;
    if (insets.left || insets.right || insets.top || insets.bottom) {
      // Shift the projection so the scene centre lands in the middle of the free area.
      camera.setViewOffset(w, h, -(insets.left - insets.right) / 2, -(insets.top - insets.bottom) / 2, w, h);
    } else {
      camera.clearViewOffset();
    }
    camera.updateProjectionMatrix();
    applyPixelRatio(w, h);
    renderer.setSize(w, h, false);
    updatePinLabelPositions();
    requestRender();
  }

  // Insets can change through CSS alone (a panel collapses), which ResizeObserver does not see.
  const insetPoll = setInterval(() => {
    if (readInsets()) handleResize();
  }, 400);

  const resizeObserver = new ResizeObserver(() => handleResize());
  resizeObserver.observe(viewport);
  handleResize();

  const api = {
    setState,
    celebrate,
    fail,
    setLoading,
    setMuted,
    setPaused,
    setEditable,
    highlight,
    clearHighlight,
    showGhost,
    clearGhost,
    // Multiplies the render resolution (0.4–1); `budget: false` turns the ~1.1 MP cap off (for A/B tests).
    setRenderScale(scale, { budget = true } = {}) {
      renderScale = Math.min(1, Math.max(0.4, Number(scale) || 1));
      budgetEnabled = budget;
      handleResize();
    },
    getEdit,
    setEdit,
    resetEdit,
    onChange,
    getModelSource() {
      return assetModels ? "assets" : "placeholder";
    },
    // Test aid: what the player is doing right now.
    getInteraction() {
      return { editable, heldKey, ledAction: actionTarget, focused: Boolean(focusReturn) };
    },
    // Test aid: client (page) coordinates of a named object, e.g. "pin_13", "led_red",
    // or "wire_led_red" (the wire's plug on the header). Null if not on screen.
    screenPointOf(name) {
      let obj = null;
      let lift = 0;
      if (name === "led_red") obj = ledRedModel;
      else if (name === "led_green") obj = ledGreenModel;
      else if (name.startsWith("wire_")) {
        const pin = edit.wiring[name.slice(5)];
        obj = pin ? devBoard.getObjectByName(`pin_${pin}`) : null;
        lift = 0.25;
      } else obj = devBoard.getObjectByName(name);
      if (!obj) return null;
      const wp = new THREE.Vector3();
      obj.getWorldPosition(wp);
      wp.y += name.startsWith("led_") ? 0.6 : lift;
      wp.project(camera);
      const rect = renderer.domElement.getBoundingClientRect();
      return { x: rect.left + (wp.x * 0.5 + 0.5) * rect.width, y: rect.top + (-wp.y * 0.5 + 0.5) * rect.height };
    },
    // Dev aid: renders N frames back to back and returns ms per frame (GPU synced).
    benchmark(frames = 60) {
      const gl = renderer.getContext();
      const px = new Uint8Array(4);
      renderer.render(scene, camera);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const t0 = performance.now();
      for (let i = 0; i < frames; i++) renderer.render(scene, camera);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      return (performance.now() - t0) / frames;
    },
    getMemoryInfo() {
      return { ...renderer.info.memory };
    },
    dispose() {
      if (rafId !== null) cancelAnimationFrame(rafId);
      resetCamBtn.removeEventListener("click", resetCameraView);
      renderer.domElement.removeEventListener("dblclick", resetCameraView);
      resizeObserver.disconnect();
      clearInterval(insetPoll);
      window.removeEventListener("pointerdown", handleUserGesture);
      window.removeEventListener("keydown", handleUserGesture);
      window.removeEventListener("keydown", onKeyDown);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      changeListeners.clear();
      wireHeldMaterial.dispose();
      pinTargetMat.dispose();
      pinTargetHoverMat.dispose();
      pinTargetGeo.dispose();
      hitGeo.dispose();
      hitMat.dispose();
      serial.dispose();
      buzzerAudio.dispose();
      controls.dispose();
      glowTexture.dispose();
      ferruleGeo.dispose();
      ferruleMat.dispose();
      wireMaterial.dispose();
      wireFaultMaterial.dispose();
      faultRingGeo.dispose();
      faultRingMat.dispose();
      sparkGeo.dispose();
      disposeObjectTree(scene);
      renderer.dispose();
    },
  };
  api._debug = { renderer, scene, camera, controls, devBoard, breadboard, multimeter, wiresGroup };
  window.__ftcBoard = api; // debugging handle for DevTools and automated checks
  return api;
}
