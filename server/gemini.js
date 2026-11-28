import { GoogleGenAI } from "@google/genai";
import { buildEvaluateAnswerPrompt, buildGenerateCasePrompt } from "./prompts.js";

const DEFAULT_MODEL = "gemini-3.6-flash";
const GEMINI_TIMEOUT_MS = 15_000;

const VALID_LED_STATES = new Set(["on", "off", "blink"]);
const VALID_BUZZER_STATES = new Set(["off", "on", "beep"]);
const VALID_SENSOR_TYPES = new Set(["LDR", "POT", "ULTRASONIC", "TEMP", "BUTTON", "PIR"]);
const VALID_UNITS = new Set(["", "cm", "°C"]);

const PIN_SCHEMA = {
  anyOf: [{ type: "string" }, { type: "null" }]
};

const BOARD_STATE_SCHEMA = {
  type: "object",
  properties: {
    status: { type: "string", enum: ["fault", "fixed"] },
    wiring: {
      type: "object",
      properties: {
        led_red: PIN_SCHEMA,
        led_green: PIN_SCHEMA,
        buzzer: PIN_SCHEMA,
        sensor: PIN_SCHEMA
      },
      required: ["led_red", "led_green", "buzzer", "sensor"]
    },
    leds: {
      type: "object",
      properties: {
        red: { type: "string", enum: ["on", "off", "blink"] },
        green: { type: "string", enum: ["on", "off", "blink"] }
      },
      required: ["red", "green"]
    },
    buzzer: { type: "string", enum: ["off", "on", "beep"] },
    sensor: {
      anyOf: [
        {
          type: "object",
          properties: {
            type: {
              type: "string",
              enum: ["LDR", "POT", "ULTRASONIC", "TEMP", "BUTTON", "PIR"]
            },
            label: { type: "string" },
            value: { type: "number" },
            unit: { type: "string", enum: ["", "cm", "°C"] }
          },
          required: ["type", "label", "value", "unit"]
        },
        { type: "null" }
      ]
    },
    serial: {
      type: "array",
      items: { type: "string" },
      maxItems: 6
    },
    fault_pins: {
      type: "array",
      items: { type: "string" }
    }
  },
  required: ["status", "wiring", "leds", "buzzer", "sensor", "serial", "fault_pins"]
};

const CASE_JSON_SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string" },
    story: { type: "string" },
    code: { type: "string" },
    bug_line: { type: "integer", minimum: 1 },
    board_fault: BOARD_STATE_SCHEMA,
    board_fixed: BOARD_STATE_SCHEMA,
    solution: { type: "string" },
    explanation: { type: "string" },
    hints: {
      type: "array",
      items: { type: "string" },
      minItems: 2,
      maxItems: 2
    },
    accepted_fixes: {
      type: "array",
      items: { type: "string" },
      minItems: 3,
      maxItems: 5
    }
  },
  required: [
    "title",
    "story",
    "code",
    "bug_line",
    "board_fault",
    "board_fixed",
    "solution",
    "explanation",
    "hints",
    "accepted_fixes"
  ]
};

const EVALUATE_JSON_SCHEMA = {
  type: "object",
  properties: {
    is_correct: { type: "boolean" },
    feedback: { type: "string" }
  },
  required: ["is_correct", "feedback"]
};

let cachedClient = null;
let cachedApiKey = null;

/**
 * Returns the configured Gemini model ID.
 * @returns {string}
 */
export function getGeminiModel() {
  const model = process.env.GEMINI_MODEL?.trim();
  return model || DEFAULT_MODEL;
}

/**
 * Checks whether a Gemini API key is configured.
 * @returns {boolean}
 */
export function isGeminiConfigured() {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

/**
 * Returns a lazily initialized GoogleGenAI client for the current API key.
 * @returns {GoogleGenAI}
 */
function getClient() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured");
  }
  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedClient = new GoogleGenAI({ apiKey });
    cachedApiKey = apiKey;
  }
  return cachedClient;
}

/**
 * Normalizes a pin identifier to `"2"`–`"13"` or `"A0"`–`"A5"`, or `null`.
 * Throws if a non-null pin is outside the supported PRD 5.1 pin list.
 * @param {unknown} rawPin
 * @returns {string | null}
 */
function normalizePin(rawPin) {
  if (rawPin === null || rawPin === undefined) {
    return null;
  }
  if (typeof rawPin === "number") {
    if (Number.isInteger(rawPin) && rawPin >= 2 && rawPin <= 13) {
      return String(rawPin);
    }
    throw new Error(`Invalid numeric pin: ${rawPin}`);
  }
  if (typeof rawPin !== "string") {
    throw new Error(`Invalid pin type: ${typeof rawPin}`);
  }

  const trimmed = rawPin.trim();
  if (!trimmed || trimmed.toLowerCase() === "null") {
    return null;
  }

  const digitalMatch = /^D?(\d+)$/i.exec(trimmed);
  if (digitalMatch) {
    const num = Number.parseInt(digitalMatch[1], 10);
    if (num >= 2 && num <= 13) {
      return String(num);
    }
    throw new Error(`Digital pin out of range (2-13): ${rawPin}`);
  }

  const analogMatch = /^A([0-5])$/i.exec(trimmed);
  if (analogMatch) {
    return `A${analogMatch[1]}`;
  }

  throw new Error(`Unsupported pin format: ${rawPin}`);
}

/**
 * Normalizes and validates a BoardState object against PRD 5.1 rules.
 * Throws an error if required fields are missing or values cannot be repaired.
 * @param {unknown} board
 * @param {"fault"|"fixed"} status
 * @returns {object}
 */
export function normalizeBoard(board, status) {
  if (status !== "fault" && status !== "fixed") {
    throw new Error(`Invalid board status: ${status}`);
  }
  if (!board || typeof board !== "object" || Array.isArray(board)) {
    throw new Error("BoardState must be an object");
  }
  if (!board.wiring || typeof board.wiring !== "object" || Array.isArray(board.wiring)) {
    throw new Error("BoardState.wiring must be an object");
  }

  const wiring = {
    led_red: normalizePin(board.wiring.led_red),
    led_green: normalizePin(board.wiring.led_green),
    buzzer: normalizePin(board.wiring.buzzer),
    sensor: normalizePin(board.wiring.sensor)
  };

  if (!board.leds || typeof board.leds !== "object") {
    throw new Error("BoardState.leds must be an object");
  }
  const red = String(board.leds.red ?? "").trim().toLowerCase();
  const green = String(board.leds.green ?? "").trim().toLowerCase();
  if (!VALID_LED_STATES.has(red) || !VALID_LED_STATES.has(green)) {
    throw new Error(`Invalid LED state: red=${red}, green=${green}`);
  }

  const buzzer = String(board.buzzer ?? "").trim().toLowerCase();
  if (!VALID_BUZZER_STATES.has(buzzer)) {
    throw new Error(`Invalid buzzer state: ${buzzer}`);
  }

  let sensor = null;
  if (wiring.sensor !== null) {
    if (!board.sensor || typeof board.sensor !== "object" || Array.isArray(board.sensor)) {
      throw new Error("BoardState.sensor must be an object when wiring.sensor is set");
    }

    const sensorType = String(board.sensor.type ?? "").trim().toUpperCase();
    if (!VALID_SENSOR_TYPES.has(sensorType)) {
      throw new Error(`Invalid sensor type: ${sensorType}`);
    }

    const label = String(board.sensor.label ?? "").trim();
    if (!label) {
      throw new Error("BoardState.sensor.label must be a non-empty string");
    }

    const value = board.sensor.value;
    if (typeof value !== "number" || !Number.isFinite(value)) {
      throw new Error(`Invalid sensor value: ${value}`);
    }
    if ((sensorType === "BUTTON" || sensorType === "PIR") && value !== 0 && value !== 1) {
      throw new Error(`Sensor ${sensorType} value must be 0 or 1, got ${value}`);
    }

    let unit = String(board.sensor.unit ?? "").trim();
    if (unit === "℃" || unit === "C" || unit === "°c") {
      unit = "°C";
    }
    if (!VALID_UNITS.has(unit)) {
      throw new Error(`Invalid sensor unit: ${unit}`);
    }

    sensor = { type: sensorType, label, value, unit };
  }

  if (!Array.isArray(board.serial)) {
    throw new Error("BoardState.serial must be an array");
  }
  const serial = board.serial.slice(0, 6).map((line) => String(line).slice(0, 40));

  let faultPins = [];
  if (status === "fault") {
    if (board.fault_pins !== undefined && !Array.isArray(board.fault_pins)) {
      throw new Error("BoardState.fault_pins must be an array");
    }
    const wiredPinSet = new Set(Object.values(wiring).filter(Boolean));
    const seen = new Set();
    for (const rawPin of board.fault_pins ?? []) {
      let pin;
      try {
        pin = normalizePin(rawPin);
      } catch {
        continue;
      }
      if (pin && wiredPinSet.has(pin) && !seen.has(pin)) {
        seen.add(pin);
        faultPins.push(pin);
      }
    }
  }

  return {
    status,
    wiring,
    leds: { red, green },
    buzzer,
    sensor,
    serial,
    fault_pins: faultPins
  };
}

/**
 * Validates and normalizes an internal case object against PRD 5.1 & 5.3.
 * @param {unknown} raw
 * @returns {object}
 */
export function validateAndNormalizeCase(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("Case payload must be an object");
  }

  const title = typeof raw.title === "string" ? raw.title.trim() : "";
  const story = typeof raw.story === "string" ? raw.story.trim() : "";
  const code = typeof raw.code === "string" ? raw.code.trimEnd() : "";
  const solution = typeof raw.solution === "string" ? raw.solution.trim() : "";
  const explanation = typeof raw.explanation === "string" ? raw.explanation.trim() : "";

  if (!title || !story || !code || !solution || !explanation) {
    throw new Error("Case is missing required text fields");
  }
  if (typeof raw.bug_line !== "number" || !Number.isInteger(raw.bug_line) || raw.bug_line < 1) {
    throw new Error(`Invalid bug_line: ${raw.bug_line}`);
  }
  if (!Array.isArray(raw.hints) || raw.hints.length < 2) {
    throw new Error("Case must include at least 2 hints");
  }
  const hints = raw.hints.slice(0, 2).map((h) => String(h ?? "").trim());
  if (hints.some((h) => !h)) {
    throw new Error("Case hints must be non-empty strings");
  }

  if (!Array.isArray(raw.accepted_fixes) || raw.accepted_fixes.length < 1) {
    throw new Error("Case must include accepted_fixes");
  }
  const acceptedFixes = raw.accepted_fixes
    .map((f) => String(f ?? "").trim())
    .filter(Boolean);
  if (acceptedFixes.length === 0) {
    throw new Error("Case accepted_fixes cannot be empty");
  }

  const boardFault = normalizeBoard(raw.board_fault, "fault");
  const boardFixed = normalizeBoard(raw.board_fixed, "fixed");

  return {
    title,
    story,
    code,
    bug_line: raw.bug_line,
    board_fault: boardFault,
    board_fixed: boardFixed,
    solution,
    explanation,
    hints,
    accepted_fixes: acceptedFixes
  };
}

/**
 * Calls Gemini generateContent with structured JSON output and a 15s timeout.
 * @param {string} prompt
 * @param {object} jsonSchema
 * @returns {Promise<any>}
 */
async function callGeminiJson(prompt, jsonSchema) {
  const ai = getClient();
  const model = getGeminiModel();
  const controller = new AbortController();
  let timeoutId;

  const timeoutPromise = new Promise((_, reject) => {
    timeoutId = setTimeout(() => {
      controller.abort();
      reject(new Error(`Gemini request timed out after ${GEMINI_TIMEOUT_MS}ms`));
    }, GEMINI_TIMEOUT_MS);
  });

  try {
    const requestPromise = ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseJsonSchema: jsonSchema,
        abortSignal: controller.signal
      }
    });

    const response = await Promise.race([requestPromise, timeoutPromise]);
    const text = response?.text;
    if (!text || typeof text !== "string") {
      throw new Error("Empty response text from Gemini");
    }
    return JSON.parse(text);
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Generates and normalizes a new troubleshooting case using Gemini.
 * @param {"easy"|"medium"|"hard"} difficulty
 * @param {string[]} previousTitles
 * @returns {Promise<object>}
 */
export async function generateCase(difficulty, previousTitles = []) {
  const prompt = buildGenerateCasePrompt(difficulty, previousTitles);
  const raw = await callGeminiJson(prompt, CASE_JSON_SCHEMA);
  const normalized = validateAndNormalizeCase(raw);
  return {
    ...normalized,
    difficulty
  };
}

/**
 * Evaluates a player's answer against a stored case using Gemini.
 * @param {object} caseData
 * @param {string} answer
 * @returns {Promise<{ is_correct: boolean, feedback: string }>}
 */
export async function evaluateAnswer(caseData, answer) {
  const prompt = buildEvaluateAnswerPrompt(caseData, answer);
  const raw = await callGeminiJson(prompt, EVALUATE_JSON_SCHEMA);

  if (
    !raw ||
    typeof raw !== "object" ||
    typeof raw.is_correct !== "boolean" ||
    typeof raw.feedback !== "string" ||
    !raw.feedback.trim()
  ) {
    throw new Error("Invalid evaluation payload from Gemini");
  }

  return {
    is_correct: raw.is_correct,
    feedback: raw.feedback.trim()
  };
}
