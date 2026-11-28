import * as THREE from "three";

const VERTEX_SHADER = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// Vanilla Three.js port matching React Bits PatternWaves (preset="silk")
const FRAGMENT_SHADER = `
  precision highp float;

  uniform float uTime;
  uniform vec2 uResolution;
  uniform vec3 uColor;
  uniform vec3 uBgColor;
  uniform vec2 uMousePx;
  uniform float uMouseActive;
  uniform float uCursorSize;
  uniform float uCursorStrength;
  varying vec2 vUv;

  void main() {
    vec2 fragPx = vUv * uResolution;

    // Silk wave height field (smooth satin-like diagonal folds)
    vec2 p = fragPx * 0.0055;
    float wave1 = sin(p.x * 1.45 + p.y * 0.95 + uTime * 0.75);
    float wave2 = cos(p.y * 1.65 - p.x * 0.65 - uTime * 0.52);
    float wave3 = sin((p.x + p.y) * 1.15 + cos(p.x * 0.9 - uTime * 0.35) + uTime * 0.42);
    float silk = (wave1 * 0.42 + wave2 * 0.33 + wave3 * 0.25);

    // Interactive cursor displacement & ripple (cursorSize=50, cursorStrength=0.6)
    vec2 toMouse = fragPx - uMousePx;
    float mouseDist = length(toMouse);
    float influenceRadius = max(24.0, uCursorSize * 3.4);
    float cursorMask = exp(-pow(mouseDist / influenceRadius, 2.0)) * uMouseActive;
    vec2 disp = normalize(toMouse + vec2(0.0001)) * cursorMask * uCursorStrength * 14.0;

    // Halftone dot pattern grid driven by silk wave crest & cursor interaction
    float cellSize = 16.0;
    vec2 gridCoord = (fragPx + disp) / cellSize;
    vec2 cellUv = fract(gridCoord) - 0.5;
    float d = length(cellUv);

    float intensity = clamp(0.46 + 0.44 * silk + cursorMask * uCursorStrength * 0.55, 0.06, 0.98);
    float dotRadius = mix(0.08, 0.36, intensity);
    float dotAlpha = 1.0 - smoothstep(dotRadius - 0.055, dotRadius + 0.055, d);

    // Subtle silk sheen underneath dots
    float sheen = clamp(0.5 + 0.5 * silk, 0.0, 1.0);
    float patternOpacity = dotAlpha * mix(0.18, 0.68, intensity) + sheen * 0.045;

    // fade="edges": smooth radial/edge falloff into backgroundColor
    vec2 edge = vUv * 2.0 - 1.0;
    float edgeDist = length(edge * vec2(0.92, 0.96));
    float edgeFade = 1.0 - smoothstep(0.48, 1.12, edgeDist);

    vec3 finalCol = mix(uBgColor, uColor, clamp(patternOpacity * edgeFade, 0.0, 1.0));
    gl_FragColor = vec4(finalCol, 1.0);
  }
`;

export function mountPatternWavesBackdrop() {
  const screenStart = document.getElementById("screen-start");
  const screenOver = document.getElementById("screen-over");
  if (!screenStart && !screenOver) return null;

  const reducedMotionQuery = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  const isReducedMotion = () => Boolean(reducedMotionQuery?.matches);

  let renderer = null;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, powerPreference: "low-power" });
  } catch {
    return null;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  const canvas = renderer.domElement;
  canvas.className = "ui-pattern-waves-canvas";
  canvas.setAttribute("aria-hidden", "true");
  document.body.prepend(canvas);
  document.body.classList.add("has-pattern-waves");

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const uniforms = {
    uTime: { value: 0.8 },
    uResolution: { value: new THREE.Vector2(1, 1) },
    uColor: { value: new THREE.Color("#ffffff") },
    uBgColor: { value: new THREE.Color("#120f17") },
    uMousePx: { value: new THREE.Vector2(-9999, -9999) },
    uMouseActive: { value: 0.0 },
    uCursorSize: { value: 50.0 },
    uCursorStrength: { value: 0.6 },
  };

  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      uniforms,
      depthTest: false,
      depthWrite: false,
    })
  );
  scene.add(mesh);

  const targetMousePx = new THREE.Vector2(-9999, -9999);
  let targetMouseActive = 0;
  let rafId = null;
  let lastMs = performance.now();

  function isBackdropVisible() {
    const startOpen = screenStart && !screenStart.hidden;
    const overOpen = screenOver && !screenOver.hidden;
    return (startOpen || overOpen) && !document.hidden;
  }

  function resize() {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    renderer.setSize(w, h, false);
    const pr = renderer.getPixelRatio();
    uniforms.uResolution.value.set(w * pr, h * pr);
    if (!isBackdropVisible()) return;
    renderer.render(scene, camera);
  }

  function tick(nowMs) {
    rafId = null;
    if (!isBackdropVisible()) return;

    const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastMs) / 1000));
    lastMs = nowMs;

    uniforms.uMousePx.value.lerp(targetMousePx, 0.14);
    uniforms.uMouseActive.value += (targetMouseActive - uniforms.uMouseActive.value) * 0.1;

    if (!isReducedMotion()) {
      uniforms.uTime.value += dt;
    }

    renderer.render(scene, camera);

    if (!isReducedMotion()) {
      rafId = requestAnimationFrame(tick);
    }
  }

  function syncVisibility() {
    const active = isBackdropVisible();
    canvas.hidden = !active;
    if (active) {
      resize();
      if (rafId === null) {
        lastMs = performance.now();
        if (isReducedMotion()) {
          renderer.render(scene, camera);
        } else {
          rafId = requestAnimationFrame(tick);
        }
      }
    } else if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  window.addEventListener(
    "pointermove",
    (e) => {
      if (!isBackdropVisible() || isReducedMotion()) return;
      const pr = renderer.getPixelRatio();
      targetMousePx.set(e.clientX * pr, (window.innerHeight - e.clientY) * pr);
      targetMouseActive = 1.0;
    },
    { passive: true }
  );

  window.addEventListener(
    "pointerleave",
    () => {
      targetMouseActive = 0.0;
    },
    { passive: true }
  );

  window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", syncVisibility);

  const screenObs = new MutationObserver(syncVisibility);
  if (screenStart) screenObs.observe(screenStart, { attributes: true, attributeFilter: ["hidden"] });
  if (screenOver) screenObs.observe(screenOver, { attributes: true, attributeFilter: ["hidden"] });

  syncVisibility();

  return {
    dispose() {
      if (rafId !== null) cancelAnimationFrame(rafId);
      screenObs.disconnect();
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", syncVisibility);
      mesh.geometry.dispose();
      mesh.material.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}
