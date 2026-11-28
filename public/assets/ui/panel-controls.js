// Non-breaking UI enhancer for cirlearn (Owner: F)
// Adds PatternWaves (silk) shader backdrop, per-panel collapse toggles, Mode Bersih,
// and missing sound cues without modifying C's game.js or B's board.js.

import { mountPatternWavesBackdrop } from "./pattern-waves-bg.js";

const clickAudio = new Audio("assets/sfx/click.wav");
clickAudio.preload = "auto";

let audioCtx = null;

function isMuted() {
  return document.getElementById("btn-mute")?.getAttribute("aria-pressed") === "true";
}

function playClick(volume = 0.75) {
  if (isMuted()) return;
  try {
    clickAudio.volume = volume;
    clickAudio.currentTime = 0;
    const p = clickAudio.play();
    if (p && p.catch) p.catch(() => {});
  } catch {
    // ignore autoplay blocks
  }
}

function playSynthCue(notes) {
  if (isMuted()) return;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }

  const baseTime = audioCtx.currentTime;
  for (const { freq, dur, delay = 0, type = "triangle", gain = 0.055 } of notes) {
    const t = baseTime + delay;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(audioCtx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }
}

function createCollapseBtn(label, onToggle) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "ui-collapse-btn";
  btn.setAttribute("aria-expanded", "true");
  btn.setAttribute("aria-label", label);
  btn.title = label;
  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    playClick(0.45);
    onToggle(btn);
  });
  return btn;
}

function setPanelCollapsed(panel, btn, collapsed) {
  if (!panel || !btn) return;
  panel.classList.toggle("is-collapsed", collapsed);
  btn.setAttribute("aria-expanded", String(!collapsed));
}

function attachPanelControls() {
  const panels = [];

  // 1. Story panel (.case-story)
  const storyPanel = document.querySelector(".case-story");
  const caseMeta = storyPanel?.querySelector(".case-meta");
  if (storyPanel && caseMeta && !caseMeta.querySelector(".ui-collapse-btn")) {
    const btn = createCollapseBtn("Lipat panel cerita", (b) => {
      const next = !storyPanel.classList.contains("is-collapsed");
      setPanelCollapsed(storyPanel, b, next);
    });
    caseMeta.appendChild(btn);
    panels.push({ el: storyPanel, btn });
  }

  // 2. Code panel (.case-code)
  const codePanel = document.querySelector(".case-code");
  const codeHead = codePanel?.querySelector(".code-head");
  if (codePanel && codeHead && !codeHead.querySelector(".ui-collapse-btn")) {
    const btn = createCollapseBtn("Lipat panel kode", (b) => {
      const next = !codePanel.classList.contains("is-collapsed");
      setPanelCollapsed(codePanel, b, next);
    });
    codeHead.appendChild(btn);
    panels.push({ el: codePanel, btn });
  }

  // 3. Hints / Answer panel (.answer) -> titled "Petunjuk" + center pop-up toggle
  const answerPanel = document.querySelector(".answer");
  const layoutEl = document.querySelector("#screen-game .layout");
  const screenGame = document.getElementById("screen-game");
  if (answerPanel && !answerPanel.querySelector(".ui-panel-bar")) {
    const bar = document.createElement("div");
    bar.className = "ui-panel-bar";
    const title = document.createElement("span");
    title.className = "ui-panel-bar-title";
    title.textContent = "Petunjuk";

    const actions = document.createElement("div");
    actions.className = "ui-panel-bar-actions";

    const btn = createCollapseBtn("Lipat panel petunjuk", (b) => {
      const next = !answerPanel.classList.contains("is-collapsed");
      setPanelCollapsed(answerPanel, b, next);
    });

    const backdrop = document.createElement("div");
    backdrop.className = "ui-popup-backdrop";
    backdrop.hidden = true;
    layoutEl?.appendChild(backdrop);

    const expandBtn = document.createElement("button");
    expandBtn.type = "button";
    expandBtn.className = "ui-expand-btn";
    expandBtn.setAttribute("aria-pressed", "false");
    expandBtn.setAttribute("aria-label", "Perbesar petunjuk ke tengah");
    expandBtn.title = "Perbesar petunjuk ke tengah";

    function setPopup(open) {
      const next = Boolean(open);
      if (next && answerPanel.classList.contains("is-collapsed")) {
        setPanelCollapsed(answerPanel, btn, false);
      }
      answerPanel.classList.toggle("is-popup", next);
      screenGame?.classList.toggle("has-petunjuk-popup", next);
      backdrop.hidden = !next;
      expandBtn.setAttribute("aria-pressed", String(next));
      const label = next ? "Kembalikan ke posisi semula" : "Perbesar petunjuk ke tengah";
      expandBtn.setAttribute("aria-label", label);
      expandBtn.title = label;
    }

    expandBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      playClick(0.45);
      setPopup(!answerPanel.classList.contains("is-popup"));
    });

    backdrop.addEventListener("click", () => {
      playClick(0.4);
      setPopup(false);
    });

    document.getElementById("btn-exit")?.addEventListener("click", () => setPopup(false));
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && answerPanel.classList.contains("is-popup")) {
        setPopup(false);
      }
    });

    actions.append(expandBtn, btn);
    bar.append(title, actions);
    answerPanel.prepend(bar);
    panels.push({ el: answerPanel, btn });
  }

  // 4. Bottom-right Action Dock (#action-dock: Reset / Nyerah / Tes Alat + Feedback)
  const actionDock = document.getElementById("action-dock");
  const dockBar = actionDock?.querySelector(".ui-panel-bar");
  if (actionDock && dockBar && !dockBar.querySelector(".ui-collapse-btn")) {
    const btn = createCollapseBtn("Lipat panel kontrol uji", (b) => {
      const next = !actionDock.classList.contains("is-collapsed");
      setPanelCollapsed(actionDock, b, next);
    });
    dockBar.appendChild(btn);
    panels.push({ el: actionDock, btn });

    // Auto-expand action dock whenever feedback appears
    const feedback = document.getElementById("feedback");
    if (feedback) {
      const fbObs = new MutationObserver(() => {
        if (!feedback.hidden && actionDock.classList.contains("is-collapsed")) {
          setPanelCollapsed(actionDock, btn, false);
        }
      });
      fbObs.observe(feedback, { attributes: true, attributeFilter: ["hidden"] });
    }
  }

  // Serial monitor hidden per user preference (replaced by #action-dock)
  let serialEntry = null;
  function tryAttachSerialToggle() {}

  // 5. Global "Mode Bersih" button placed alongside camera tools
  let cleanMode = false;
  let focusBtn = null;

  function setCleanMode(next) {
    cleanMode = Boolean(next);
    screenGame?.classList.toggle("is-clean-mode", cleanMode);
    if (focusBtn) {
      focusBtn.setAttribute("aria-pressed", String(cleanMode));
      const label = cleanMode ? "Tampilkan semua panel (Shortcut: H)" : "Mode bersih 3D (Shortcut: H)";
      focusBtn.setAttribute("aria-label", label);
      focusBtn.title = label;
    }
    for (const item of panels) {
      setPanelCollapsed(item.el, item.btn, cleanMode);
    }
    if (serialEntry) {
      setPanelCollapsed(serialEntry.el, serialEntry.btn, cleanMode);
    }
  }

  function tryAttachFocusToggle() {
    const viewport = document.querySelector("#board-root .board-viewport");
    if (!viewport || viewport.querySelector("#ui-focus-toggle")) return;
    focusBtn = document.createElement("button");
    focusBtn.id = "ui-focus-toggle";
    focusBtn.type = "button";
    focusBtn.className = "ui-focus-btn";
    focusBtn.setAttribute("aria-pressed", "false");
    focusBtn.setAttribute("aria-label", "Mode bersih 3D (Shortcut: H)");
    focusBtn.title = "Mode bersih 3D (Shortcut: H)";
    focusBtn.addEventListener("click", () => {
      playClick(0.5);
      setCleanMode(!cleanMode);
    });
    viewport.appendChild(focusBtn);
  }

  const boardRoot = document.getElementById("board-root");
  if (boardRoot) {
    const boardObs = new MutationObserver(() => {
      tryAttachSerialToggle();
      tryAttachFocusToggle();
    });
    boardObs.observe(boardRoot, { childList: true, subtree: true });
    tryAttachSerialToggle();
    tryAttachFocusToggle();
  }

  window.addEventListener("keydown", (e) => {
    const tag = document.activeElement?.tagName;
    if (tag === "TEXTAREA" || tag === "INPUT" || e.ctrlKey || e.metaKey || e.altKey) return;
    if (screenGame?.hidden) return;
    if (e.key.toLowerCase() === "h") {
      playClick(0.5);
      setCleanMode(!cleanMode);
    }
  });
}

function attachSoundEnhancements() {
  // Difficulty selection click cue
  document.querySelectorAll('input[name="difficulty"]').forEach((radio) => {
    radio.addEventListener("change", () => playClick(0.65));
  });

  // Retry button click cue
  document.getElementById("btn-retry")?.addEventListener("click", () => {
    playClick(0.7);
  });

  // Unmute confirmation click cue + accessible label sync
  const muteBtn = document.getElementById("btn-mute");
  if (muteBtn) {
    const syncMuteLabel = () => {
      const muted = isMuted();
      const label = muted ? "Nyalakan suara" : "Matikan suara";
      muteBtn.setAttribute("aria-label", label);
      muteBtn.title = label;
    };
    syncMuteLabel();
    muteBtn.addEventListener("click", () => {
      queueMicrotask(() => {
        syncMuteLabel();
        if (!isMuted()) playClick(0.6);
      });
    });
  }

  // Soft descending reveal cue when giving up
  document.getElementById("btn-giveup")?.addEventListener("click", () => {
    playSynthCue([
      { freq: 440, dur: 0.1, delay: 0.02, type: "triangle", gain: 0.05 },
      { freq: 330, dur: 0.16, delay: 0.11, type: "triangle", gain: 0.045 },
    ]);
  });

  // Gentle validation blip when submitting empty answer
  const answerForm = document.getElementById("answer-form");
  const answerInput = document.getElementById("answer-input");
  answerForm?.addEventListener("submit", () => {
    if (answerInput && !answerInput.value.trim()) {
      playSynthCue([
        { freq: 220, dur: 0.07, delay: 0, type: "sine", gain: 0.05 },
        { freq: 175, dur: 0.09, delay: 0.06, type: "sine", gain: 0.04 },
      ]);
    }
  });

  // Pause audio if browser tab becomes hidden
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      try {
        clickAudio.pause();
      } catch {
        // ignore
      }
      if (audioCtx && audioCtx.state === "running") {
        audioCtx.suspend().catch(() => {});
      }
    }
  });
}

mountPatternWavesBackdrop();
attachPanelControls();
attachSoundEnhancements();
