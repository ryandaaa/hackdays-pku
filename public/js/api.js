// API client for the Fix the Circuit! backend (PRD 5.2).
// With ?mock=1 in the URL every call is served by mock.js with a fake delay.

import * as mock from './mock.js';

export const IS_MOCK = new URLSearchParams(location.search).get('mock') === '1';

function fakeDelay() {
  const ms = 800 + Math.random() * 700;
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function request(method, path, body) {
  let res;
  try {
    res = await fetch(path, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error('Tidak bisa terhubung ke server. Coba lagi sebentar.');
  }

  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    const err = new Error((data && data.error) || `Server error (${res.status}).`);
    err.status = res.status;
    throw err;
  }
  return data;
}

async function viaMock(fn, ...args) {
  await fakeDelay();
  return fn(...args);
}

export async function getHealth() {
  if (IS_MOCK) return { ok: true, model: 'mock', gemini: false };
  return request('GET', '/api/health');
}

export async function getCase({ difficulty, round, previousTitles = [] }) {
  const body = {
    difficulty,
    round,
    previous_titles: previousTitles.slice(-10).map((t) => String(t).slice(0, 80)),
  };
  if (IS_MOCK) return viaMock(mock.getCase, body);
  return request('POST', '/api/case', body);
}

// Text cases send `answer`; wiring cases send `wiring` + `led_polarity` (PRD 12.5).
export async function evaluate({ caseId, attempt, answer, wiring, ledPolarity }) {
  const body = wiring
    ? { case_id: caseId, attempt, wiring, led_polarity: ledPolarity }
    : { case_id: caseId, answer, attempt };
  if (IS_MOCK) return viaMock(mock.evaluate, body);
  return request('POST', '/api/evaluate', body);
}

// Learning hints for wiring cases (PRD 13.4). Sends the player's current circuit when known.
export async function hint({ caseId, level, wiring, ledPolarity }) {
  const body = { case_id: caseId, level };
  if (wiring) body.wiring = wiring;
  if (ledPolarity) body.led_polarity = ledPolarity;
  if (IS_MOCK) return viaMock(mock.hint, body);
  return request('POST', '/api/hint', body);
}

export async function reveal({ caseId }) {
  const body = { case_id: caseId };
  if (IS_MOCK) return viaMock(mock.reveal, body);
  return request('POST', '/api/reveal', body);
}
