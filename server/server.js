import "dotenv/config";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { getCase, saveCase } from "./caseStore.js";
import {
  buildFallbackWiringFeedback,
  evaluateFallbackAnswer,
  pickFallbackCase,
  pickWiringFallbackCase
} from "./fallbackCases.js";
import {
  evaluateAnswer,
  generateCase,
  generateWiringCase,
  generateWiringFeedback,
  getGeminiModel,
  isGeminiConfigured,
  normalizePin
} from "./gemini.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.resolve(__dirname, "..", "public");

const PORT = Number.parseInt(process.env.PORT ?? "3000", 10) || 3000;
const VALID_DIFFICULTIES = new Set(["easy", "medium", "hard"]);
const WIRING_KEYS = ["led_red", "led_green", "buzzer", "sensor"];
const VALID_LED_POLARITIES = new Set(["normal", "reversed"]);
const SCORE_BY_DIFFICULTY = {
  easy: 100,
  medium: 150,
  hard: 200
};
const COMPONENT_LABELS = {
  led_red: "LED merah",
  led_green: "LED hijau",
  buzzer: "Buzzer",
  sensor: "Sensor"
};

/**
 * Returns the active game mode from GAME_MODE env ("wiring" | "text", default "wiring").
 * @returns {"wiring"|"text"}
 */
function getGameMode() {
  return process.env.GAME_MODE?.trim().toLowerCase() === "text" ? "text" : "wiring";
}

const lastResult = {
  state: "idle",
  seq: 0,
  lives: 3,
  at: Date.now()
};

/**
 * Updates the in-memory board status tracker for UNO Q polling.
 * @param {"idle"|"loading"|"fault"|"wrong"|"gameover"|"fixed"} nextState
 */
function setLastResult(nextState) {
  lastResult.state = nextState;
  lastResult.seq += 1;
  lastResult.at = Date.now();
}

/**
 * Logs a compact one-line summary for an API request without leaking secrets.
 * @param {string} method
 * @param {string} endpoint
 * @param {string} source
 * @param {number} startMs
 */
function logRequest(method, endpoint, source, startMs) {
  const durationMs = Math.round(performance.now() - startMs);
  console.log(`[${method} ${endpoint}] source=${source} duration=${durationMs}ms`);
}

/**
 * Validates and normalizes player wiring and led_polarity input against a wiring case.
 * Returns `{ error }` with an Indonesian message on invalid input, or `{ wiring, led_polarity }`.
 * @param {object} body
 * @param {object} caseData
 */
function validateWiringSubmission(body, caseData) {
  const rawWiring = body.wiring;
  if (!rawWiring || typeof rawWiring !== "object" || Array.isArray(rawWiring)) {
    return { error: "Field wiring wajib berupa objek." };
  }

  for (const key of WIRING_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(rawWiring, key)) {
      return { error: `Field wiring.${key} wajib ada.` };
    }
  }

  const normalizedWiring = {};
  const usedPins = new Set();

  for (const key of WIRING_KEYS) {
    const expectedPin = caseData.board_fixed.wiring[key];
    const submitted = rawWiring[key];

    if (expectedPin === null) {
      if (submitted !== null) {
        return {
          error: `Komponen ${COMPONENT_LABELS[key]} tidak dipakai di kasus ini dan harus tetap null.`
        };
      }
      normalizedWiring[key] = null;
      continue;
    }

    if (submitted === null || submitted === undefined || submitted === "") {
      return { error: `Kabel ${COMPONENT_LABELS[key]} harus terpasang ke pin.` };
    }

    let pin;
    try {
      pin = normalizePin(submitted);
    } catch {
      return {
        error: `Nomor pin untuk ${COMPONENT_LABELS[key]} tidak valid. Gunakan pin 2-13 atau A0-A5.`
      };
    }

    if (!pin) {
      return { error: `Kabel ${COMPONENT_LABELS[key]} harus terpasang ke pin.` };
    }

    if (usedPins.has(pin)) {
      return { error: `Pin ${pin} dipakai lebih dari satu komponen.` };
    }
    usedPins.add(pin);
    normalizedWiring[key] = pin;
  }

  let normalizedPolarity = { red: "normal", green: "normal" };
  if (body.led_polarity !== undefined) {
    const rawPol = body.led_polarity;
    if (!rawPol || typeof rawPol !== "object" || Array.isArray(rawPol)) {
      return { error: "Field led_polarity harus berupa objek." };
    }
    const red = String(rawPol.red ?? "").trim().toLowerCase();
    const green = String(rawPol.green ?? "").trim().toLowerCase();
    if (!VALID_LED_POLARITIES.has(red) || !VALID_LED_POLARITIES.has(green)) {
      return { error: "Nilai led_polarity.red dan led_polarity.green harus normal atau reversed." };
    }
    normalizedPolarity = { red, green };
  }

  return { wiring: normalizedWiring, led_polarity: normalizedPolarity };
}

/**
 * Evaluates player wiring and LED polarity deterministically against board_fixed.
 * @param {object} caseData
 * @param {Record<string, string | null>} playerWiring
 * @param {{ red: string, green: string }} playerPolarity
 */
function compareWiring(caseData, playerWiring, playerPolarity) {
  const fixedWiring = caseData.board_fixed.wiring;
  const fixedPolarity = caseData.board_fixed.led_polarity;

  let correct = 0;
  let total = 0;
  const wrongPinSet = new Set();
  const diffs = [];

  for (const key of WIRING_KEYS) {
    const expectedPin = fixedWiring[key];
    if (expectedPin === null) continue;

    total += 1;
    const actualPin = playerWiring[key];
    if (actualPin === expectedPin) {
      correct += 1;
    } else {
      wrongPinSet.add(actualPin);
      diffs.push(
        `${COMPONENT_LABELS[key]} saat ini di pin ${actualPin} (harusnya pin ${expectedPin})`
      );
    }
  }

  for (const [key, color] of [
    ["led_red", "red"],
    ["led_green", "green"]
  ]) {
    if (fixedWiring[key] === null) continue;

    total += 1;
    const actualPol = playerPolarity[color];
    const expectedPol = fixedPolarity[color];
    if (actualPol === expectedPol) {
      correct += 1;
    } else {
      wrongPinSet.add(playerWiring[key]);
      diffs.push(
        `Polaritas ${COMPONENT_LABELS[key]} masih terbalik (reversed, harusnya normal)`
      );
    }
  }

  return {
    isCorrect: correct === total,
    progress: { correct, total },
    wrongPins: Array.from(wrongPinSet),
    diffs
  };
}

const app = express();

app.use(express.json({ limit: "10kb" }));
app.use((err, _req, res, next) => {
  if (err && err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Format JSON tidak valid." });
  }
  if (err && err.type === "entity.too.large") {
    return res.status(413).json({ error: "Ukuran permintaan terlalu besar." });
  }
  return next(err);
});

app.use(express.static(PUBLIC_DIR));

app.get("/api/health", (_req, res) => {
  const startMs = performance.now();
  const payload = {
    ok: true,
    model: getGeminiModel(),
    gemini: isGeminiConfigured(),
    mode: getGameMode()
  };
  logRequest("GET", "/api/health", "server", startMs);
  return res.json(payload);
});

app.get("/api/last-result", (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  return res.json({
    state: lastResult.state,
    seq: lastResult.seq,
    lives: lastResult.lives,
    at: lastResult.at
  });
});

app.post("/api/case", async (req, res) => {
  const startMs = performance.now();
  const body = req.body ?? {};
  const { difficulty, round, previous_titles: previousTitles = [] } = body;

  if (typeof difficulty !== "string" || !VALID_DIFFICULTIES.has(difficulty)) {
    logRequest("POST", "/api/case", "validation", startMs);
    return res
      .status(400)
      .json({ error: "Tingkat kesulitan harus easy, medium, atau hard." });
  }

  if (typeof round !== "number" || !Number.isInteger(round) || round < 1) {
    logRequest("POST", "/api/case", "validation", startMs);
    return res.status(400).json({ error: "Nomor ronde harus angka minimal 1." });
  }

  if (!Array.isArray(previousTitles) || previousTitles.length > 10) {
    logRequest("POST", "/api/case", "validation", startMs);
    return res
      .status(400)
      .json({ error: "previous_titles maksimal berisi 10 judul." });
  }

  for (const item of previousTitles) {
    if (typeof item !== "string" || item.length > 80) {
      logRequest("POST", "/api/case", "validation", startMs);
      return res.status(400).json({
        error: "Setiap judul di previous_titles harus teks maksimal 80 karakter."
      });
    }
  }

  if (round === 1) {
    lastResult.lives = 3;
  }
  setLastResult("loading");

  const mode = getGameMode();
  let caseData;
  let source = "fallback";

  if (isGeminiConfigured()) {
    try {
      caseData =
        mode === "wiring"
          ? await generateWiringCase(difficulty, previousTitles)
          : await generateCase(difficulty, previousTitles);
      source = "gemini";
    } catch (err) {
      console.warn(
        `[POST /api/case] Gemini (${mode}) gagal (${err?.message || "unknown error"}), memakai fallback.`
      );
    }
  }

  if (!caseData) {
    caseData =
      mode === "wiring"
        ? pickWiringFallbackCase(difficulty, previousTitles)
        : pickFallbackCase(difficulty, previousTitles);
    source = "fallback";
  }

  const id = saveCase(caseData);
  setLastResult("fault");
  logRequest("POST", "/api/case", source, startMs);

  return res.json({
    id,
    kind: caseData.kind,
    title: caseData.title,
    story: caseData.story,
    difficulty: caseData.difficulty,
    code: caseData.code,
    board: caseData.board_fault,
    source
  });
});

app.post("/api/evaluate", async (req, res) => {
  const startMs = performance.now();
  const body = req.body ?? {};
  const { case_id: caseId, attempt } = body;

  if (typeof caseId !== "string" || !caseId.trim()) {
    logRequest("POST", "/api/evaluate", "validation", startMs);
    return res.status(400).json({ error: "case_id wajib diisi." });
  }

  if (
    typeof attempt !== "number" ||
    !Number.isInteger(attempt) ||
    attempt < 1 ||
    attempt > 10
  ) {
    logRequest("POST", "/api/evaluate", "validation", startMs);
    return res
      .status(400)
      .json({ error: "Nomor percobaan harus angka 1 sampai 10." });
  }

  const caseData = getCase(caseId.trim());
  if (!caseData) {
    logRequest("POST", "/api/evaluate", "not_found", startMs);
    return res
      .status(404)
      .json({ error: "Kasus sudah kedaluwarsa, ambil kasus baru." });
  }

  // Wiring mode evaluation (PRD 12.5)
  if (caseData.kind === "wiring") {
    const validated = validateWiringSubmission(body, caseData);
    if (validated.error) {
      logRequest("POST", "/api/evaluate", "validation", startMs);
      return res.status(400).json({ error: validated.error });
    }

    const { wiring: playerWiring, led_polarity: playerPolarity } = validated;
    const { isCorrect, progress, wrongPins, diffs } = compareWiring(
      caseData,
      playerWiring,
      playerPolarity
    );

    let feedback;
    let source = "fallback";

    if (isGeminiConfigured()) {
      try {
        feedback = await generateWiringFeedback({
          caseData,
          isCorrect,
          progress,
          attempt,
          diffs
        });
        source = "gemini";
      } catch (err) {
        console.warn(
          `[POST /api/evaluate] Gemini feedback gagal (${err?.message || "unknown error"}), memakai template.`
        );
      }
    }

    if (!feedback) {
      feedback = buildFallbackWiringFeedback({ isCorrect, progress });
      source = "fallback";
    }

    if (isCorrect) {
      setLastResult("fixed");
      logRequest("POST", "/api/evaluate", source, startMs);
      return res.json({
        is_correct: true,
        score_delta: SCORE_BY_DIFFICULTY[caseData.difficulty] ?? 100,
        feedback,
        hint: null,
        explanation: caseData.explanation,
        progress,
        board: caseData.board_fixed,
        source
      });
    }

    lastResult.lives = Math.max(0, lastResult.lives - 1);
    setLastResult(lastResult.lives === 0 ? "gameover" : "wrong");

    const playerBoard = structuredClone(caseData.board_fault);
    playerBoard.status = "fault";
    playerBoard.wiring = playerWiring;
    playerBoard.led_polarity = playerPolarity;
    if (playerPolarity.red === "reversed") {
      playerBoard.leds.red = "off";
    }
    if (playerPolarity.green === "reversed") {
      playerBoard.leds.green = "off";
    }
    playerBoard.fault_pins = attempt >= 2 ? wrongPins : [];

    const hintIndex = Math.min(attempt - 1, caseData.hints.length - 1);
    logRequest("POST", "/api/evaluate", source, startMs);

    return res.json({
      is_correct: false,
      score_delta: 0,
      feedback,
      hint: caseData.hints[hintIndex],
      explanation: null,
      progress,
      board: playerBoard,
      source
    });
  }

  // Classic text mode evaluation (PRD 5.2)
  const { answer } = body;
  if (typeof answer !== "string") {
    logRequest("POST", "/api/evaluate", "validation", startMs);
    return res.status(400).json({ error: "Jawaban harus berupa teks." });
  }

  const trimmedAnswer = answer.trim();
  if (trimmedAnswer.length < 3 || trimmedAnswer.length > 300) {
    logRequest("POST", "/api/evaluate", "validation", startMs);
    return res
      .status(400)
      .json({ error: "Jawaban harus berisi 3 sampai 300 karakter." });
  }

  let evaluation;
  let source = "fallback";

  if (isGeminiConfigured()) {
    try {
      evaluation = await evaluateAnswer(caseData, trimmedAnswer);
      source = "gemini";
    } catch (err) {
      console.warn(
        `[POST /api/evaluate] Gemini gagal (${err?.message || "unknown error"}), memakai fallback.`
      );
    }
  }

  if (!evaluation) {
    evaluation = evaluateFallbackAnswer(caseData, trimmedAnswer);
    source = "fallback";
  }

  const isCorrect = evaluation.is_correct;
  if (isCorrect) {
    setLastResult("fixed");
    logRequest("POST", "/api/evaluate", source, startMs);
    return res.json({
      is_correct: true,
      score_delta: SCORE_BY_DIFFICULTY[caseData.difficulty] ?? 100,
      feedback: evaluation.feedback,
      hint: null,
      explanation: caseData.explanation,
      board: caseData.board_fixed,
      source
    });
  }

  lastResult.lives = Math.max(0, lastResult.lives - 1);
  setLastResult(lastResult.lives === 0 ? "gameover" : "wrong");
  const hintIndex = Math.min(attempt - 1, caseData.hints.length - 1);
  logRequest("POST", "/api/evaluate", source, startMs);

  return res.json({
    is_correct: false,
    score_delta: 0,
    feedback: evaluation.feedback,
    hint: caseData.hints[hintIndex],
    explanation: null,
    board: caseData.board_fault,
    source
  });
});

app.post("/api/reveal", (req, res) => {
  const startMs = performance.now();
  const body = req.body ?? {};
  const { case_id: caseId } = body;

  if (typeof caseId !== "string" || !caseId.trim()) {
    logRequest("POST", "/api/reveal", "validation", startMs);
    return res.status(400).json({ error: "case_id wajib diisi." });
  }

  const caseData = getCase(caseId.trim());
  if (!caseData) {
    logRequest("POST", "/api/reveal", "not_found", startMs);
    return res
      .status(404)
      .json({ error: "Kasus sudah kedaluwarsa, ambil kasus baru." });
  }

  setLastResult("fixed");
  logRequest("POST", "/api/reveal", "server", startMs);

  return res.json({
    solution: caseData.solution,
    explanation: caseData.explanation,
    board: caseData.board_fixed
  });
});

app.use("/api", (_req, res) => {
  return res.status(404).json({ error: "Endpoint tidak ditemukan." });
});

app.listen(PORT, () => {
  console.log(
    `Fix the Circuit! server listening on http://localhost:${PORT} (mode=${getGameMode()}, model=${getGeminiModel()}, gemini=${isGeminiConfigured()})`
  );
});
