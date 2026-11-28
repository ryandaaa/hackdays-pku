import { GoogleGenAI } from "@google/genai";
import {
  buildEvaluateAnswerPrompt,
  buildGenerateCasePrompt,
  buildGenerateWiringCasePrompt,
  buildHintNotePrompt,
  buildWiringFeedbackPrompt
} from "./prompts.js";

const DEFAULT_MODEL = "gemini-3.6-flash";
const GEMINI_TIMEOUT_MS = 25_000;
const WIRING_FEEDBACK_TIMEOUT_MS = 8_000;
const HINT_NOTE_TIMEOUT_MS = 6_000;

export const WIRING_KEYS = ["led_red", "led_green", "buzzer", "sensor", "servo", "fan"];
export const PWM_PINS = new Set(["3", "5", "6", "9", "10", "11"]);
export const ANALOG_SENSOR_TYPES = new Set(["LDR", "POT", "TEMP"]);

const VALID_LED_STATES = new Set(["on", "off", "blink"]);
const VALID_LED_POLARITIES = new Set(["normal", "reversed"]);
const VALID_BUZZER_STATES = new Set(["off", "on", "beep"]);
const VALID_FAN_STATES = new Set(["off", "slow", "fast"]);
const VALID_SENSOR_TYPES = new Set(["LDR", "POT", "ULTRASONIC", "TEMP", "BUTTON", "PIR"]);
const VALID_UNITS = new Set(["", "cm", "°C"]);
const VALID_FAULT_TYPES = new Set([
  "WRONG_PIN",
  "ANALOG_ON_DIGITAL",
  "SWAPPED",
  "LED_REVERSED",
  "NOT_PWM"
]);
const EASY_FAULT_TYPES = new Set(["WRONG_PIN", "LED_REVERSED"]);

const PIN_SCHEMA = {
  anyOf: [{ type: "string" }, { type: "null" }]
};

const LED_POLARITY_SCHEMA = {
  type: "object",
  properties: {
    red: { type: "string", enum: ["normal", "reversed"] },
    green: { type: "string", enum: ["normal", "reversed"] }
  },
  required: ["red", "green"]
};

const ROLES_SCHEMA = {
  type: "object",
  properties: {
    led_red: { type: "string" },
    led_green: { type: "string" },
    buzzer: { type: "string" },
    sensor: { type: "string" },
    servo: { type: "string" },
    fan: { type: "string" }
  }
};

const SERVO_SCHEMA = {
  anyOf: [
    {
      type: "object",
      properties: {
        angle: { type: "number", minimum: 0, maximum: 180 }
      },
      required: ["angle"]
    },
    { type: "null" }
  ]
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
        sensor: PIN_SCHEMA,
        servo: PIN_SCHEMA,
        fan: PIN_SCHEMA
      },
      required: ["led_red", "led_green", "buzzer", "sensor", "servo", "fan"]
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

const WIRING_BOARD_STATE_SCHEMA = {
  type: "object",
  properties: {
    ...BOARD_STATE_SCHEMA.properties,
    led_polarity: LED_POLARITY_SCHEMA,
    servo: SERVO_SCHEMA,
    fan: { type: "string", enum: ["off", "slow", "fast"] },
    roles: ROLES_SCHEMA,
    sensor: {
      anyOf: [
        {
          type: "object",
          properties: {
            type: {
              type: "string",
              enum: ["LDR", "POT", "TEMP", "BUTTON", "PIR"]
            },
            label: { type: "string" },
            value: { type: "number" },
            unit: { type: "string", enum: ["", "°C"] }
          },
          required: ["type", "label", "value", "unit"]
        },
        { type: "null" }
      ]
    }
  },
  required: [
    "status",
    "wiring",
    "leds",
    "led_polarity",
    "buzzer",
    "sensor",
    "servo",
    "fan",
    "roles",
    "serial",
    "fault_pins"
  ]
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

const WIRING_CASE_JSON_SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string" },
    story: { type: "string" },
    code: { type: "string" },
    board_fault: WIRING_BOARD_STATE_SCHEMA,
    board_fixed: WIRING_BOARD_STATE_SCHEMA,
    faults: {
      type: "array",
      items: {
        type: "object",
        properties: {
          type: {
            type: "string",
            enum: [
              "WRONG_PIN",
              "ANALOG_ON_DIGITAL",
              "SWAPPED",
              "LED_REVERSED",
              "NOT_PWM"
            ]
          },
          component: { type: "string" }
        },
        required: ["type", "component"]
      },
      minItems: 1,
      maxItems: 2
    },
    solution: { type: "string" },
    explanation: { type: "string" },
    hints: {
      type: "array",
      items: { type: "string" },
      minItems: 2,
      maxItems: 2
    }
  },
  required: [
    "title",
    "story",
    "code",
    "board_fault",
    "board_fixed",
    "faults",
    "solution",
    "explanation",
    "hints"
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

const WIRING_FEEDBACK_JSON_SCHEMA = {
  type: "object",
  properties: {
    feedback: { type: "string" }
  },
  required: ["feedback"]
};

const HINT_NOTE_JSON_SCHEMA = {
  type: "object",
  properties: {
    note: { type: "string" }
  },
  required: ["note"]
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
export function normalizePin(rawPin) {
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
 * Normalizes and validates a BoardState object against PRD 5.1, 12.3, and 13.1–13.2 rules.
 * Throws an error if required fields are missing or values cannot be repaired.
 * @param {unknown} board
 * @param {"fault"|"fixed"} status
 * @param {{ requireLedPolarity?: boolean, requireRoles?: boolean }} [options]
 * @returns {object}
 */
export function normalizeBoard(board, status, options = {}) {
  const { requireLedPolarity = false, requireRoles = false } = options;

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
    sensor: normalizePin(board.wiring.sensor),
    servo: normalizePin(board.wiring.servo),
    fan: normalizePin(board.wiring.fan)
  };

  if (!board.leds || typeof board.leds !== "object") {
    throw new Error("BoardState.leds must be an object");
  }
  let red = String(board.leds.red ?? "").trim().toLowerCase();
  let green = String(board.leds.green ?? "").trim().toLowerCase();
  if (!VALID_LED_STATES.has(red) || !VALID_LED_STATES.has(green)) {
    throw new Error(`Invalid LED state: red=${red}, green=${green}`);
  }

  let ledPolarity = { red: "normal", green: "normal" };
  if (board.led_polarity === undefined || board.led_polarity === null) {
    if (requireLedPolarity) {
      throw new Error("BoardState.led_polarity is required");
    }
  } else if (typeof board.led_polarity === "object" && !Array.isArray(board.led_polarity)) {
    const polRed = String(board.led_polarity.red ?? "").trim().toLowerCase();
    const polGreen = String(board.led_polarity.green ?? "").trim().toLowerCase();
    if (!VALID_LED_POLARITIES.has(polRed) || !VALID_LED_POLARITIES.has(polGreen)) {
      throw new Error(`Invalid led_polarity: red=${polRed}, green=${polGreen}`);
    }
    ledPolarity = { red: polRed, green: polGreen };
  } else {
    throw new Error("BoardState.led_polarity must be an object");
  }

  // Reversed LED never lights up regardless of code (PRD 12.3).
  if (ledPolarity.red === "reversed") {
    red = "off";
  }
  if (ledPolarity.green === "reversed") {
    green = "off";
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

  let servo = null;
  if (wiring.servo !== null) {
    if (!board.servo || typeof board.servo !== "object" || Array.isArray(board.servo)) {
      throw new Error("BoardState.servo must be an object when wiring.servo is set");
    }
    const rawAngle = board.servo.angle;
    if (typeof rawAngle !== "number" || !Number.isFinite(rawAngle)) {
      throw new Error(`Invalid servo angle: ${rawAngle}`);
    }
    servo = { angle: Math.round(Math.max(0, Math.min(180, rawAngle))) };
  }

  let fan = "off";
  if (wiring.fan !== null) {
    const rawFan = String(board.fan ?? "").trim().toLowerCase();
    if (!VALID_FAN_STATES.has(rawFan)) {
      throw new Error(`Invalid fan state: ${rawFan}`);
    }
    fan = rawFan;
  }

  const roles = {};
  const rawRoles =
    board.roles && typeof board.roles === "object" && !Array.isArray(board.roles)
      ? board.roles
      : {};
  for (const key of WIRING_KEYS) {
    if (wiring[key] === null) continue;
    const rawLabel = rawRoles[key];
    const label = typeof rawLabel === "string" ? rawLabel.trim().slice(0, 24) : "";
    if (requireRoles && !label) {
      throw new Error(`BoardState.roles.${key} must be a non-empty string`);
    }
    if (label) {
      roles[key] = label;
    }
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
    led_polarity: ledPolarity,
    buzzer,
    sensor,
    servo,
    fan,
    roles,
    serial,
    fault_pins: faultPins
  };
}

/**
 * Validates and normalizes a classic text-mode internal case object against PRD 5.1 & 5.3.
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
 * Checks that a wiring object has no duplicate non-null pins.
 * @param {Record<string, string | null>} wiring
 * @param {string} label
 */
function assertNoDuplicatePins(wiring, label) {
  const seen = new Set();
  for (const key of WIRING_KEYS) {
    const pin = wiring[key];
    if (pin !== null) {
      if (seen.has(pin)) {
        throw new Error(`Duplicate pin ${pin} in ${label}`);
      }
      seen.add(pin);
    }
  }
}

/**
 * Parses a single wiring component name into one of WIRING_KEYS.
 * @param {unknown} raw
 * @returns {string}
 */
function parseComponentKey(raw) {
  const norm = String(raw ?? "").trim().toLowerCase();
  if (WIRING_KEYS.includes(norm)) {
    return norm;
  }
  if (norm === "red") return "led_red";
  if (norm === "green") return "led_green";
  throw new Error(`Unknown fault component: ${raw}`);
}

/**
 * Parses two distinct component keys from a SWAPPED fault component string.
 * @param {unknown} raw
 * @returns {[string, string]}
 */
function parseSwappedComponents(raw) {
  const parts = String(raw ?? "")
    .toLowerCase()
    .split(/[,+&/\s-]+/)
    .map((p) => p.trim())
    .filter(Boolean);

  if (parts.length !== 2) {
    throw new Error(`SWAPPED fault must specify 2 components, got: ${raw}`);
  }
  const c1 = parseComponentKey(parts[0]);
  const c2 = parseComponentKey(parts[1]);
  if (c1 === c2) {
    throw new Error(`SWAPPED fault components must be distinct: ${raw}`);
  }
  return [c1, c2];
}

/**
 * Validates and normalizes a 3.0 wiring-mode case against PRD 12.3, 12.4, and 13.1–13.3 rules.
 * Throws if any rule fails so the server discards it and falls back.
 * @param {unknown} raw
 * @param {"easy"|"medium"|"hard"} difficulty
 * @returns {object}
 */
export function validateAndNormalizeWiringCase(raw, difficulty) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("Wiring case payload must be an object");
  }

  const title = typeof raw.title === "string" ? raw.title.trim() : "";
  const story = typeof raw.story === "string" ? raw.story.trim() : "";
  const code = typeof raw.code === "string" ? raw.code.trimEnd() : "";
  const solution = typeof raw.solution === "string" ? raw.solution.trim() : "";
  const explanation = typeof raw.explanation === "string" ? raw.explanation.trim() : "";

  if (!title || !story || !code || !solution || !explanation) {
    throw new Error("Wiring case is missing required text fields");
  }
  if (!Array.isArray(raw.hints) || raw.hints.length < 2) {
    throw new Error("Wiring case must include 2 hints");
  }
  const hints = raw.hints.slice(0, 2).map((h) => String(h ?? "").trim());
  if (hints.some((h) => !h)) {
    throw new Error("Wiring case hints must be non-empty strings");
  }

  const boardFault = normalizeBoard(raw.board_fault, "fault", {
    requireLedPolarity: true,
    requireRoles: true
  });
  const boardFixed = normalizeBoard(raw.board_fixed, "fixed", {
    requireLedPolarity: true,
    requireRoles: true
  });

  if (
    boardFault.sensor?.type === "ULTRASONIC" ||
    boardFixed.sensor?.type === "ULTRASONIC"
  ) {
    throw new Error("ULTRASONIC sensor is not allowed in wiring mode");
  }

  assertNoDuplicatePins(boardFault.wiring, "board_fault.wiring");
  assertNoDuplicatePins(boardFixed.wiring, "board_fixed.wiring");

  let activeCount = 0;
  for (const key of WIRING_KEYS) {
    const faultNull = boardFault.wiring[key] === null;
    const fixedNull = boardFixed.wiring[key] === null;
    if (faultNull !== fixedNull) {
      throw new Error(`Active component mismatch between fault and fixed for ${key}`);
    }
    if (!fixedNull) {
      activeCount += 1;
    }
  }
  if (activeCount < 1 || activeCount > 4) {
    throw new Error(`Active component count must be 1-4, got ${activeCount}`);
  }

  if (
    boardFixed.sensor !== null &&
    boardFault.sensor?.type !== boardFixed.sensor.type
  ) {
    throw new Error("Sensor type mismatch between board_fault and board_fixed");
  }

  // Enforce PRD 13.1 pin capabilities on board_fixed.
  for (const digitalComp of ["led_red", "led_green", "buzzer"]) {
    const pin = boardFixed.wiring[digitalComp];
    if (pin !== null && !/^\d+$/.test(pin)) {
      throw new Error(`${digitalComp} fixed pin must be digital 2-13, got ${pin}`);
    }
  }
  if (boardFixed.wiring.sensor !== null && boardFixed.sensor) {
    const isAnalog = ANALOG_SENSOR_TYPES.has(boardFixed.sensor.type);
    const pin = boardFixed.wiring.sensor;
    if (isAnalog && !/^A[0-5]$/.test(pin)) {
      throw new Error(`Analog sensor ${boardFixed.sensor.type} fixed pin must be A0-A5, got ${pin}`);
    }
    if (!isAnalog && !/^\d+$/.test(pin)) {
      throw new Error(`Digital sensor ${boardFixed.sensor.type} fixed pin must be 2-13, got ${pin}`);
    }
  }
  for (const pwmComp of ["servo", "fan"]) {
    const pin = boardFixed.wiring[pwmComp];
    if (pin !== null && !PWM_PINS.has(pin)) {
      throw new Error(`${pwmComp} fixed pin must be PWM (3,5,6,9,10,11), got ${pin}`);
    }
  }

  if (
    boardFixed.led_polarity.red !== "normal" ||
    boardFixed.led_polarity.green !== "normal"
  ) {
    throw new Error("board_fixed.led_polarity must be all normal");
  }

  // Every non-null fixed pin must appear in code with word boundaries.
  for (const key of WIRING_KEYS) {
    const pin = boardFixed.wiring[key];
    if (pin !== null) {
      const pinRegex = new RegExp(`\\b${pin}\\b`);
      if (!pinRegex.test(code)) {
        throw new Error(`Fixed pin ${pin} (${key}) is not written in code`);
      }
    }
  }

  // Validate faults count & types per difficulty.
  const expectedFaultCount = difficulty === "hard" ? 2 : 1;
  if (!Array.isArray(raw.faults) || raw.faults.length !== expectedFaultCount) {
    throw new Error(
      `Expected ${expectedFaultCount} fault(s) for ${difficulty}, got ${raw.faults?.length}`
    );
  }

  const normalizedFaults = [];
  const accountedPinComps = new Set();
  const accountedPolarityLeds = new Set();

  for (const fault of raw.faults) {
    if (!fault || typeof fault !== "object") {
      throw new Error("Invalid fault entry");
    }
    const type = String(fault.type ?? "").trim().toUpperCase();
    if (!VALID_FAULT_TYPES.has(type)) {
      throw new Error(`Invalid fault type: ${type}`);
    }
    if (difficulty === "easy" && !EASY_FAULT_TYPES.has(type)) {
      throw new Error(`Fault type ${type} is not allowed in easy difficulty`);
    }

    if (type === "LED_REVERSED") {
      const comp = parseComponentKey(fault.component);
      if (comp !== "led_red" && comp !== "led_green") {
        throw new Error(`LED_REVERSED must target led_red or led_green, got ${comp}`);
      }
      const color = comp === "led_red" ? "red" : "green";
      if (boardFixed.wiring[comp] === null) {
        throw new Error(`LED_REVERSED targets unused component ${comp}`);
      }
      if (boardFault.led_polarity[color] !== "reversed") {
        throw new Error(
          `LED_REVERSED declared for ${comp} but led_polarity.${color} is not reversed`
        );
      }
      if (accountedPolarityLeds.has(color)) {
        throw new Error(`Duplicate LED_REVERSED fault for ${comp}`);
      }
      accountedPolarityLeds.add(color);
      normalizedFaults.push({ type, component: comp });
    } else if (type === "NOT_PWM") {
      const comp = parseComponentKey(fault.component);
      if (comp !== "servo" && comp !== "fan") {
        throw new Error(`NOT_PWM must target servo or fan, got ${comp}`);
      }
      if (boardFixed.wiring[comp] === null) {
        throw new Error(`NOT_PWM targets unused component ${comp}`);
      }
      const faultPin = boardFault.wiring[comp];
      if (!/^\d+$/.test(faultPin ?? "") || PWM_PINS.has(faultPin)) {
        throw new Error(
          `NOT_PWM fault pin for ${comp} must be non-PWM digital pin, got ${faultPin}`
        );
      }
      if (accountedPinComps.has(comp)) {
        throw new Error(`Duplicate pin fault targeting ${comp}`);
      }
      accountedPinComps.add(comp);
      normalizedFaults.push({ type, component: comp });
    } else if (type === "ANALOG_ON_DIGITAL") {
      const comp = parseComponentKey(fault.component);
      if (comp !== "sensor") {
        throw new Error(`ANALOG_ON_DIGITAL must target sensor, got ${comp}`);
      }
      if (!boardFixed.sensor || !ANALOG_SENSOR_TYPES.has(boardFixed.sensor.type)) {
        throw new Error("ANALOG_ON_DIGITAL requires an analog sensor (LDR/POT/TEMP)");
      }
      if (!/^A[0-5]$/.test(boardFixed.wiring.sensor ?? "")) {
        throw new Error(
          `ANALOG_ON_DIGITAL fixed pin must be A0-A5, got ${boardFixed.wiring.sensor}`
        );
      }
      if (!/^\d+$/.test(boardFault.wiring.sensor ?? "")) {
        throw new Error(
          `ANALOG_ON_DIGITAL fault pin must be digital, got ${boardFault.wiring.sensor}`
        );
      }
      if (accountedPinComps.has("sensor")) {
        throw new Error("Duplicate pin fault targeting sensor");
      }
      accountedPinComps.add("sensor");
      normalizedFaults.push({ type, component: "sensor" });
    } else if (type === "WRONG_PIN") {
      const comp = parseComponentKey(fault.component);
      if (boardFixed.wiring[comp] === null) {
        throw new Error(`WRONG_PIN targets unused component ${comp}`);
      }
      if (boardFault.wiring[comp] === boardFixed.wiring[comp]) {
        throw new Error(`WRONG_PIN declared for ${comp} but pin did not change`);
      }
      if (accountedPinComps.has(comp)) {
        throw new Error(`Duplicate pin fault targeting ${comp}`);
      }
      accountedPinComps.add(comp);
      normalizedFaults.push({ type, component: comp });
    } else if (type === "SWAPPED") {
      const [c1, c2] = parseSwappedComponents(fault.component);
      if (boardFixed.wiring[c1] === null || boardFixed.wiring[c2] === null) {
        throw new Error(`SWAPPED targets unused component(s): ${c1}, ${c2}`);
      }
      if (
        boardFault.wiring[c1] !== boardFixed.wiring[c2] ||
        boardFault.wiring[c2] !== boardFixed.wiring[c1] ||
        boardFault.wiring[c1] === boardFixed.wiring[c1]
      ) {
        throw new Error(`SWAPPED declared for ${c1},${c2} but pins are not swapped`);
      }
      if (accountedPinComps.has(c1) || accountedPinComps.has(c2)) {
        throw new Error(`Duplicate pin fault in SWAPPED: ${c1},${c2}`);
      }
      accountedPinComps.add(c1);
      accountedPinComps.add(c2);
      normalizedFaults.push({ type, component: `${c1},${c2}` });
    }
  }

  // Ensure every actual wiring and polarity diff is accounted for by faults.
  const actualPinDiffComps = WIRING_KEYS.filter(
    (k) => boardFault.wiring[k] !== boardFixed.wiring[k]
  );
  if (
    actualPinDiffComps.length !== accountedPinComps.size ||
    actualPinDiffComps.some((k) => !accountedPinComps.has(k))
  ) {
    throw new Error(
      `Pin differences (${actualPinDiffComps.join(",")}) do not match declared faults`
    );
  }

  const actualPolarityDiffLeds = ["red", "green"].filter(
    (color) => boardFault.led_polarity[color] !== "normal"
  );
  if (
    actualPolarityDiffLeds.length !== accountedPolarityLeds.size ||
    actualPolarityDiffLeds.some((color) => !accountedPolarityLeds.has(color))
  ) {
    throw new Error(
      `Polarity differences (${actualPolarityDiffLeds.join(",")}) do not match declared faults`
    );
  }

  // Validate PRD 13.3 faulty behavior for servo/fan when they have pin faults.
  if (accountedPinComps.has("fan") && boardFault.fan !== "off") {
    throw new Error(`Faulty fan in board_fault must be "off", got ${boardFault.fan}`);
  }
  if (
    accountedPinComps.has("servo") &&
    boardFault.servo &&
    boardFault.servo.angle !== 0
  ) {
    throw new Error(
      `Faulty servo in board_fault must stay stationary at angle 0, got ${boardFault.servo.angle}`
    );
  }

  // Keep internal fault_pins accurate for reference (server strips to [] in /api/case).
  const faultyComps = new Set(actualPinDiffComps);
  for (const color of actualPolarityDiffLeds) {
    faultyComps.add(color === "red" ? "led_red" : "led_green");
  }
  const exactFaultPins = [];
  const seenPins = new Set();
  for (const comp of faultyComps) {
    const pin = boardFault.wiring[comp];
    if (pin && !seenPins.has(pin)) {
      seenPins.add(pin);
      exactFaultPins.push(pin);
    }
  }
  boardFault.fault_pins = exactFaultPins;

  return {
    kind: "wiring",
    difficulty,
    title,
    story,
    code,
    board_fault: boardFault,
    board_fixed: boardFixed,
    faults: normalizedFaults,
    solution,
    explanation,
    hints
  };
}

/**
 * Returns thinkingConfig tailored to the configured model and task complexity.
 * @param {string} model
 * @param {"low"|"minimal"} level
 * @returns {object | undefined}
 */
function getThinkingConfig(model, level) {
  if (/lite/i.test(model)) {
    return undefined;
  }
  if (/^gemini-3\.6-flash/i.test(model)) {
    return { thinkingLevel: level };
  }
  if (/^gemini-[34]/i.test(model)) {
    return { thinkingLevel: "low" };
  }
  return undefined;
}

/**
 * Calls Gemini generateContent with structured JSON output and a configurable timeout.
 * @param {string} prompt
 * @param {object} jsonSchema
 * @param {number} [timeoutMs]
 * @param {"low"|"minimal"} [thinkingLevel]
 * @returns {Promise<any>}
 */
async function callGeminiJson(
  prompt,
  jsonSchema,
  timeoutMs = GEMINI_TIMEOUT_MS,
  thinkingLevel = "low"
) {
  const ai = getClient();
  const model = getGeminiModel();
  const controller = new AbortController();
  let timeoutId;

  const timeoutPromise = new Promise((_, reject) => {
    timeoutId = setTimeout(() => {
      controller.abort();
      reject(new Error(`Gemini request timed out after ${timeoutMs}ms`));
    }, timeoutMs);
  });

  try {
    const thinkingConfig = getThinkingConfig(model, thinkingLevel);
    const config = {
      responseMimeType: "application/json",
      responseJsonSchema: jsonSchema,
      abortSignal: controller.signal,
      ...(thinkingConfig ? { thinkingConfig } : {})
    };

    const requestPromise = ai.models.generateContent({
      model,
      contents: prompt,
      config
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
 * Generates and normalizes a classic text-mode troubleshooting case using Gemini.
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
    kind: "text",
    difficulty
  };
}

/**
 * Generates, validates, and normalizes a 3.0 wiring-mode case using Gemini.
 * @param {"easy"|"medium"|"hard"} difficulty
 * @param {string[]} previousTitles
 * @returns {Promise<object>}
 */
export async function generateWiringCase(difficulty, previousTitles = []) {
  const prompt = buildGenerateWiringCasePrompt(difficulty, previousTitles);
  const raw = await callGeminiJson(prompt, WIRING_CASE_JSON_SCHEMA);
  return validateAndNormalizeWiringCase(raw, difficulty);
}

/**
 * Evaluates a player's free-text answer against a stored text-mode case using Gemini.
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

/**
 * Generates casual Indonesian feedback for a wiring-mode attempt using Gemini (8s timeout).
 * @param {object} params
 * @returns {Promise<string>}
 */
export async function generateWiringFeedback(params) {
  const prompt = buildWiringFeedbackPrompt(params);
  const raw = await callGeminiJson(
    prompt,
    WIRING_FEEDBACK_JSON_SCHEMA,
    WIRING_FEEDBACK_TIMEOUT_MS,
    "minimal"
  );

  if (!raw || typeof raw !== "object" || typeof raw.feedback !== "string" || !raw.feedback.trim()) {
    throw new Error("Invalid wiring feedback payload from Gemini");
  }

  return raw.feedback.trim();
}

/**
 * Generates a 1-sentence hint note for POST /api/hint level 2 using Gemini (6s timeout).
 * @param {object} params
 * @returns {Promise<string>}
 */
export async function generateHintNote(params) {
  const prompt = buildHintNotePrompt(params);
  const raw = await callGeminiJson(
    prompt,
    HINT_NOTE_JSON_SCHEMA,
    HINT_NOTE_TIMEOUT_MS,
    "minimal"
  );

  if (!raw || typeof raw !== "object" || typeof raw.note !== "string" || !raw.note.trim()) {
    throw new Error("Invalid hint note payload from Gemini");
  }

  return raw.note.trim();
}
