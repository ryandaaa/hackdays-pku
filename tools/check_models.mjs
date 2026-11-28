// Checks that every model exports the child names PRD 7.1 requires and stays under the triangle budget.
// Run: node tools/check_models.mjs
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const vendor = pathToFileURL(path.join(root, "public/vendor/three/")).href;
const hooks = `
export async function resolve(specifier, context, next) {
  if (specifier === "three") return { url: "${vendor}three.module.js", shortCircuit: true };
  if (specifier.startsWith("three/addons/")) return { url: "${vendor}addons/" + specifier.slice(13), shortCircuit: true };
  return next(specifier, context);
}`;
register("data:text/javascript," + encodeURIComponent(hooks));

const THREE = await import("three");
const M = await import(pathToFileURL(path.join(root, "public/assets/models/index.js")).href);

const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const REQUIRED = {
  createDevBoard: [() => M.createDevBoard(), ["status_led", ...range(2, 13).map((n) => `pin_${n}`), ...range(0, 5).map((n) => `pin_A${n}`), "pin_GND", "pin_5V"]],
  createBreadboard: [() => M.createBreadboard(), range(0, 3).map((n) => `slot_${n}`)],
  "createLed(red)": [() => M.createLed("red"), ["lens", "anchor_leg"]],
  "createLed(green)": [() => M.createLed("green"), ["lens", "anchor_leg"]],
  createBuzzer: [() => M.createBuzzer(), ["body", "anchor_leg"]],
  ...Object.fromEntries(["LDR", "POT", "ULTRASONIC", "TEMP", "BUTTON", "PIR"].map((t) => [
    `createSensor(${t})`, [() => M.createSensor(t), t === "BUTTON" ? ["anchor_leg", "cap"] : ["anchor_leg"]],
  ])),
  createMultimeter: [() => M.createMultimeter(), ["lcd_screen"]],
  createServo: [() => M.createServo(), ["horn", "anchor_leg"]],
  createFan: [() => M.createFan(), ["blades", "anchor_leg"]],
  createDeskMat: [() => M.createDeskMat(), []],
};

function triangles(obj) {
  let n = 0;
  obj.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry;
    n += (g.index ? g.index.count : g.attributes.position.count) / 3;
  });
  return n;
}

let failed = 0;
let total = 0;
for (const [label, [make, names]] of Object.entries(REQUIRED)) {
  const obj = make();
  const missing = names.filter((n) => !obj.getObjectByName(n));
  const emissiveOk = !["status_led", "lens"].some((n) => {
    const o = obj.getObjectByName(n);
    return o && !(o.material && o.material.emissive);
  });
  const a = make();
  const b = make();
  const shared = [];
  a.traverse((o) => { if (o.isMesh) b.traverse((p) => { if (p.isMesh && (p.geometry === o.geometry || p.material === o.material)) shared.push(o.name); }); });
  const box = new THREE.Box3().setFromObject(obj);
  const tri = triangles(obj);
  total += tri;
  const ok = missing.length === 0 && emissiveOk && shared.length === 0;
  if (!ok) failed++;
  console.log(`${ok ? "✓" : "✗"} ${label.padEnd(22)} tris=${String(tri).padStart(5)}  minY=${box.min.y.toFixed(2)}  size=${box.getSize(new THREE.Vector3()).toArray().map((v) => v.toFixed(1)).join("×")}`
    + (missing.length ? `  missing: ${missing.join(", ")}` : "")
    + (emissiveOk ? "" : "  no emissive on status_led/lens")
    + (shared.length ? "  shares geometry/material between calls" : ""));
}
console.log(`total triangles (one of each): ${total} ${total < 30000 ? "✓" : "✗ over 30000"}`);
process.exit(failed || total >= 30000 ? 1 : 0);
