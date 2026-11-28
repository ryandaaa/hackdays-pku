import crypto from "node:crypto";

const MAX_CASES = 200;
const ID_CHARS = "0123456789abcdefghijklmnopqrstuvwxyz";
const cases = new Map();

/**
 * Generates a short random case ID formatted as `c_` + 5 alphanumeric characters.
 * @returns {string}
 */
function generateId() {
  let suffix = "";
  const bytes = crypto.randomBytes(5);
  for (let i = 0; i < 5; i++) {
    suffix += ID_CHARS[bytes[i] % ID_CHARS.length];
  }
  return `c_${suffix}`;
}

/**
 * Stores a case in memory and evicts the oldest entry if the limit is exceeded.
 * @param {object} caseData
 * @returns {string} Generated case ID
 */
export function saveCase(caseData) {
  let id = generateId();
  while (cases.has(id)) {
    id = generateId();
  }

  cases.set(id, caseData);

  if (cases.size > MAX_CASES) {
    const oldestKey = cases.keys().next().value;
    cases.delete(oldestKey);
  }

  return id;
}

/**
 * Retrieves a stored case by ID.
 * @param {string} id
 * @returns {object | null}
 */
export function getCase(id) {
  return cases.get(id) ?? null;
}
