import "dotenv/config";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { getCase, saveCase } from "./caseStore.js";
import { evaluateFallbackAnswer, pickFallbackCase } from "./fallbackCases.js";
import {
  evaluateAnswer,
  generateCase,
  getGeminiModel,
  isGeminiConfigured
} from "./gemini.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.resolve(__dirname, "..", "public");

const PORT = Number.parseInt(process.env.PORT ?? "3000", 10) || 3000;
const VALID_DIFFICULTIES = new Set(["easy", "medium", "hard"]);
const SCORE_BY_DIFFICULTY = {
  easy: 100,
  medium: 150,
  hard: 200
};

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
    gemini: isGeminiConfigured()
  };
  logRequest("GET", "/api/health", "server", startMs);
  return res.json(payload);
});

app.get("/api/last-result", (_req, res) => {
  const startMs = performance.now();
  res.setHeader("Cache-Control", "no-store");
  const payload = {
    state: lastResult.state,
    seq: lastResult.seq,
    lives: lastResult.lives,
    at: lastResult.at
  };
  logRequest("GET", "/api/last-result", "server", startMs);
  return res.json(payload);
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

  let caseData;
  let source = "fallback";

  if (isGeminiConfigured()) {
    try {
      caseData = await generateCase(difficulty, previousTitles);
      source = "gemini";
    } catch (err) {
      console.warn(
        `[POST /api/case] Gemini gagal (${err?.message || "unknown error"}), memakai fallback.`
      );
    }
  }

  if (!caseData) {
    caseData = pickFallbackCase(difficulty, previousTitles);
    source = "fallback";
  }

  const id = saveCase(caseData);
  setLastResult("fault");
  logRequest("POST", "/api/case", source, startMs);

  return res.json({
    id,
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
  const { case_id: caseId, answer, attempt } = body;

  if (typeof caseId !== "string" || !caseId.trim()) {
    logRequest("POST", "/api/evaluate", "validation", startMs);
    return res.status(400).json({ error: "case_id wajib diisi." });
  }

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
    `Fix the Circuit! server listening on http://localhost:${PORT} (model=${getGeminiModel()}, gemini=${isGeminiConfigured()})`
  );
});
