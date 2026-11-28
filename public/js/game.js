// Game state + screen flow for Fix the Circuit! (PRD 2, 6).

import { getHealth, getCase, evaluate, reveal, IS_MOCK } from './api.js';

const MAX_LIVES = 3;
const MAX_ANSWER = 300;
const BEST_KEY = 'ftc.bestScore';
const DIFF_LABEL = { easy: 'Mudah', medium: 'Sedang', hard: 'Sulit' };

const game = {
  difficulty: 'easy',
  score: 0,
  streak: 0,
  bestStreak: 0,
  round: 1,
  lives: MAX_LIVES,
  attempt: 1,
  currentCase: null,
  previousTitles: [],
  busy: false,
  solved: false, // current case finished (correct or gave up)
  muted: false,
  board: null,
  lastAction: null, // retry callback after a non-404 error
  // Wiring mode (PRD 12)
  base: null, // circuit from the last board.setState
  edit: null, // player's current circuit { wiring, led_polarity }
  dirty: false,
  faultPins: [],
};

const $ = (id) => document.getElementById(id);

// ---------- Board (falls back to a stub until board.js exists) ----------

function createStubBoard() {
  const log = (name) => (...args) => console.log(`[board stub] ${name}`, ...args);
  return {
    setState: log('setState'),
    celebrate: log('celebrate'),
    fail: log('fail'),
    setLoading: log('setLoading'),
    setMuted: log('setMuted'),
  };
}

async function mountBoard() {
  const root = $('board-root');
  try {
    const mod = await import('./board.js');
    return mod.createBoard(root);
  } catch (err) {
    console.warn('board.js not available, using stub.', err);
    root.classList.add('board-root--stub');
    return createStubBoard();
  }
}

// ---------- Sound ----------

const sfx = {};
for (const name of ['correct', 'wrong', 'click', 'gameover', 'newcase']) {
  const a = new Audio(`assets/sfx/${name}.wav`);
  a.preload = 'auto';
  sfx[name] = a;
}

function play(name) {
  if (game.muted) return;
  const a = sfx[name];
  if (!a) return;
  try {
    a.currentTime = 0;
    const p = a.play();
    if (p && p.catch) p.catch(() => {});
  } catch {
    /* missing asset or autoplay block: ignore */
  }
}

// ---------- Storage ----------

function loadBest() {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
}

function saveBest(v) {
  try {
    localStorage.setItem(BEST_KEY, String(v));
  } catch {
    /* ignore */
  }
}

// ---------- Image fallbacks (emoji until assets from D land) ----------

function applyImgFallbacks() {
  document.querySelectorAll('img[data-fallback]').forEach((img) => {
    const swap = () => {
      if (!img.dataset.fallback) {
        img.remove(); // decorative icon: nothing to show until the asset exists
        return;
      }
      const span = document.createElement('span');
      span.className = img.className + ' img-fallback';
      span.textContent = img.dataset.fallback;
      span.setAttribute('aria-hidden', img.alt ? 'false' : 'true');
      img.replaceWith(span);
    };
    if (img.complete && img.naturalWidth === 0) swap();
    else img.addEventListener('error', swap, { once: true });
  });
}

// ---------- Syntax highlight (tiny, no library) ----------

const KEYWORDS = new Set([
  'void', 'int', 'long', 'float', 'double', 'char', 'bool', 'boolean', 'byte', 'const',
  'unsigned', 'if', 'else', 'for', 'while', 'do', 'return', 'switch', 'case', 'break',
  'continue', 'true', 'false', 'HIGH', 'LOW', 'INPUT', 'OUTPUT', 'INPUT_PULLUP', 'define', 'include',
]);
const BUILTINS = new Set([
  'pinMode', 'digitalWrite', 'digitalRead', 'analogRead', 'analogWrite', 'delay', 'millis',
  'Serial', 'begin', 'println', 'print', 'tone', 'noTone', 'setup', 'loop', 'pulseIn',
]);

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

const TOKEN_RE = /(\/\/.*$|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(\b\d+(?:\.\d+)?\b)|(#?\b[A-Za-z_]\w*\b)/gm;

function highlightLine(line) {
  let out = '';
  let last = 0;
  line.replace(TOKEN_RE, (m, comment, str, num, word, offset) => {
    out += escapeHtml(line.slice(last, offset));
    let cls = null;
    if (comment) cls = 'tok-comment';
    else if (str) cls = 'tok-string';
    else if (num) cls = 'tok-number';
    else if (word) {
      const bare = word.replace(/^#/, '');
      if (word.startsWith('#') || KEYWORDS.has(bare)) cls = 'tok-keyword';
      else if (BUILTINS.has(bare)) cls = 'tok-builtin';
    }
    out += cls ? `<span class="${cls}">${escapeHtml(m)}</span>` : escapeHtml(m);
    last = offset + m.length;
    return m;
  });
  return out + escapeHtml(line.slice(last));
}

function renderCode(code) {
  const lines = String(code || '// menunggu kode dari pelanggan…').split('\n');
  $('case-code').innerHTML = lines
    .map((l, i) => `<span class="code-line"><span class="ln">${i + 1}</span><span class="lc">${highlightLine(l) || ' '}</span></span>`)
    .join('');
}

// ---------- Screens & HUD ----------

function showScreen(name) {
  for (const s of ['start', 'game', 'over']) $(`screen-${s}`).hidden = s !== name;
}

function renderLives(lostIndex = -1) {
  const wrap = $('hud-lives');
  wrap.innerHTML = '';
  for (let i = 0; i < MAX_LIVES; i++) {
    const ok = i < game.lives;
    const img = document.createElement('img');
    img.src = ok ? 'assets/icons/fuse-ok.svg' : 'assets/icons/fuse-blown.svg';
    img.alt = ok ? 'Sekring utuh' : 'Sekring putus';
    img.width = 28;
    img.height = 28;
    img.className = 'fuse' + (ok ? '' : ' fuse--blown') + (i === lostIndex ? ' fuse--pop' : '');
    img.dataset.fallback = ok ? '▮' : '╳';
    wrap.appendChild(img);
  }
  wrap.setAttribute('aria-label', `Nyawa ${game.lives} dari ${MAX_LIVES}`);
  applyImgFallbacks();
}

function renderHud() {
  $('hud-score').textContent = game.score;
  $('hud-streak').textContent = game.streak;
  $('hud-round').textContent = game.round;
}

function floatScore(points) {
  const el = $('score-float');
  el.textContent = `+${points}`;
  el.classList.remove('score-float--go');
  void el.offsetWidth; // restart animation
  el.classList.add('score-float--go');
}

// The board frame mirrors the STATUS lamp so the board stays the focal point.
function setBoardTone(tone) {
  $('board-wrap').dataset.tone = tone; // loading | fault | fixed
}

function setBusy(busy) {
  game.busy = busy;
  const locked = busy || game.solved || !game.currentCase;
  $('btn-submit').disabled = locked;
  $('btn-giveup').disabled = locked;
  $('answer-input').disabled = locked;
  $('btn-next').disabled = busy;
  $('btn-retry').disabled = busy;
  syncWiringLock();
}

// ---------- Wiring mode (PRD 12) ----------

const PINS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5'];
const COMP_ORDER = ['led_red', 'led_green', 'buzzer', 'sensor'];
// Identifier patterns used to find a component's pin declaration in the case code.
const COMP_NAMES = {
  led_red: /(RED|MERAH)/i,
  led_green: /(GREEN|HIJAU)/i,
  buzzer: /(BUZ|BEL|ALARM|SPEAKER)/i,
  sensor: /(LDR|POT|TEMP|SUHU|SENSOR|BTN|BUTTON|TOMBOL|PIR|CAHAYA|PINTU)/i,
};
const DECL_RE = /^\s*(?:const\s+)?(?:int|byte|#define)\s+([A-Za-z_]\w*)\s*=?\s*(A[0-5]|\d{1,2})\s*;?/;

const isWiring = () => game.currentCase?.kind === 'wiring';
const cloneEdit = (e) => ({ wiring: { ...e.wiring }, led_polarity: { ...e.led_polarity } });
const sameEdit = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Calls a board method only if this board.js version has it (PR B may not be merged yet).
function boardCall(name, ...args) {
  const fn = game.board && game.board[name];
  return typeof fn === 'function' ? fn.apply(game.board, args) : undefined;
}

function editFromBoard(b) {
  return {
    wiring: { ...b.wiring },
    led_polarity: { red: 'normal', green: 'normal', ...(b.led_polarity || {}) },
  };
}

function compLabel(k) {
  if (k === 'led_red') return 'LED merah';
  if (k === 'led_green') return 'LED hijau';
  if (k === 'buzzer') return 'Buzzer';
  const s = game.currentCase?.board?.sensor;
  return s ? `Sensor ${s.label || s.type}` : 'Sensor';
}

function usedComps() {
  return COMP_ORDER.filter((k) => game.base && game.base.wiring[k] !== null && game.base.wiring[k] !== undefined);
}

function syncWiringLock() {
  if (!$('wiring-panel')) return;
  const locked = game.busy || game.solved || !game.currentCase || !isWiring();
  $('btn-test').disabled = locked || !game.dirty;
  $('btn-reset').disabled = locked || !game.dirty;
  $('btn-giveup-wiring').disabled = locked;
  $('wiring-fields').querySelectorAll('select, button').forEach((el) => (el.disabled = locked));
  $('wiring-note').textContent = locked ? '' : game.dirty ? 'Siap dites' : 'Ubah rangkaian dulu';
  boardCall('setEditable', !locked);
}

function showKind() {
  const wiring = isWiring();
  $('answer-form').hidden = wiring;
  $('wiring-panel').hidden = !wiring;
}

function startWiring(c) {
  game.base = editFromBoard(c.board);
  game.edit = cloneEdit(game.base);
  game.dirty = false;
  game.faultPins = [];
  $('wiring-progress').textContent = '-';
  buildFields();
}

function buildFields() {
  const wrap = $('wiring-fields');
  wrap.innerHTML = '';
  for (const k of usedComps()) {
    const row = document.createElement('div');
    row.className = 'wiring-field';
    row.dataset.comp = k;

    const label = document.createElement('label');
    label.htmlFor = `pin-${k}`;
    label.textContent = compLabel(k);

    const select = document.createElement('select');
    select.id = `pin-${k}`;
    for (const p of PINS) select.add(new Option(`pin ${p}`, p));
    select.addEventListener('change', () => {
      game.edit.wiring[k] = select.value;
      applyFieldEdit();
    });

    row.append(label, select);

    const color = k === 'led_red' ? 'red' : k === 'led_green' ? 'green' : null;
    if (color) {
      const pol = document.createElement('button');
      pol.type = 'button';
      pol.className = 'btn btn--ghost polarity';
      pol.dataset.color = color;
      pol.addEventListener('click', () => {
        game.edit.led_polarity[color] = game.edit.led_polarity[color] === 'reversed' ? 'normal' : 'reversed';
        applyFieldEdit();
      });
      row.append(pol);
    }

    row.addEventListener('mouseenter', () => highlightCodeFor(k));
    row.addEventListener('focusin', () => highlightCodeFor(k));
    row.addEventListener('mouseleave', () => highlightCodeFor(null));
    row.addEventListener('focusout', () => highlightCodeFor(null));
    wrap.append(row);
  }
  updateFields();
}

function updateFields() {
  const taken = (k) => usedComps().filter((o) => o !== k).map((o) => game.edit.wiring[o]);
  for (const row of $('wiring-fields').children) {
    const k = row.dataset.comp;
    const select = row.querySelector('select');
    const others = taken(k);
    select.value = game.edit.wiring[k];
    for (const opt of select.options) opt.disabled = others.includes(opt.value);
    const pol = row.querySelector('.polarity');
    if (pol) {
      const reversed = game.edit.led_polarity[pol.dataset.color] === 'reversed';
      pol.textContent = reversed ? 'Terbalik' : 'Normal';
      pol.setAttribute('aria-pressed', String(reversed));
      pol.setAttribute('aria-label', `Polaritas ${compLabel(k)}: ${reversed ? 'terbalik' : 'normal'}`);
    }
    row.classList.toggle('wiring-field--fault', game.faultPins.includes(game.edit.wiring[k]));
  }
  syncWiringLock();
}

// Panel → board. setEdit does not fire onChange, so the panel stays the source here.
function applyFieldEdit() {
  game.dirty = !sameEdit(game.edit, game.base);
  boardCall('setEdit', cloneEdit(game.edit));
  updateFields();
}

// Board → panel.
function onBoardChange(e) {
  if (!isWiring() || !e) return;
  game.edit = editFromBoard(e);
  game.dirty = typeof e.dirty === 'boolean' ? e.dirty : !sameEdit(game.edit, game.base);
  updateFields();
}

// After setState (correct answer or reveal) the panel must show the same circuit as the board.
function syncPanelToBoard(b) {
  if (!isWiring() || !b || !b.wiring) return;
  game.base = editFromBoard(b);
  game.edit = cloneEdit(game.base);
  game.dirty = false;
  game.faultPins = b.fault_pins || [];
  updateFields();
}

function resetWiring() {
  if (!isWiring() || game.busy || game.solved) return;
  play('click');
  boardCall('resetEdit');
  game.edit = cloneEdit(game.base);
  game.dirty = false;
  updateFields();
}

function highlightCodeFor(k) {
  const lines = [...document.querySelectorAll('#case-code .code-line')];
  lines.forEach((l) => l.classList.remove('code-line--pin'));
  if (!k || !game.currentCase) return;
  const src = String(game.currentCase.code || '').split('\n');
  const decls = src.map((t, i) => [i, t.match(DECL_RE)]).filter(([, m]) => m);
  let hits = decls.filter(([, m]) => COMP_NAMES[k].test(m[1]));
  // A lone LED is often just called LED or LAMPU.
  if (!hits.length && k.startsWith('led_')) hits = decls.filter(([, m]) => /^(LED|LAMPU)\w*$/i.test(m[1]));
  if (!hits.length) hits = decls;
  hits.forEach(([i]) => lines[i] && lines[i].classList.add('code-line--pin'));
}

async function testCircuit() {
  if (game.busy || game.solved || !isWiring() || !game.dirty) return;
  play('click');
  const current = boardCall('getEdit') || game.edit;
  const edit = editFromBoard(current);
  setBusy(true);
  $('wiring-note').textContent = 'Mengetes alat…';
  try {
    const res = await evaluate({
      caseId: game.currentCase.id,
      attempt: game.attempt,
      wiring: edit.wiring,
      ledPolarity: edit.led_polarity,
    });
    if (res.progress) $('wiring-progress').textContent = `${res.progress.correct}/${res.progress.total}`;
    if (res.is_correct) {
      onCorrect(res);
      return;
    }
    const progressText = res.progress ? `${res.progress.correct} dari ${res.progress.total} sambungan benar.` : '';
    onWrong({ ...res, feedback: [res.feedback, progressText].filter(Boolean).join(' ') });
    // setState(res.board) replaced the circuit with the player's own; continue from it.
    game.base = res.board ? editFromBoard(res.board) : cloneEdit(edit);
    game.edit = cloneEdit(game.base);
    game.dirty = false;
    game.faultPins = (res.board && res.board.fault_pins) || [];
    updateFields();
  } catch (err) {
    if (handleExpired(err)) return;
    setBusy(false);
    game.lastAction = testCircuit;
    showFeedback({ tone: 'error', main: err.message, retry: true });
  }
}

function clearFeedback() {
  const fb = $('feedback');
  fb.hidden = true;
  fb.className = 'feedback';
  for (const id of ['fb-hint', 'fb-solution', 'fb-explanation', 'btn-retry', 'btn-next']) $(id).hidden = true;
  $('fb-main').textContent = '';
}

function showFeedback({ tone, main, hint, solution, explanation, next, retry }) {
  const fb = $('feedback');
  fb.hidden = false;
  fb.className = `feedback feedback--${tone}`;
  $('fb-main').textContent = main || '';
  const set = (id, text, prefix = '') => {
    $(id).hidden = !text;
    $(id).textContent = text ? prefix + text : '';
  };
  set('fb-hint', hint, 'Petunjuk: ');
  set('fb-solution', solution, 'Solusi: ');
  set('fb-explanation', explanation);
  $('btn-next').hidden = !next;
  $('btn-retry').hidden = !retry;
  if (next) $('btn-next').focus();
  else if (retry) $('btn-retry').focus();
}

function updateCharCount() {
  $('char-count').textContent = `${$('answer-input').value.length}/${MAX_ANSWER}`;
}

// ---------- Flow ----------

async function startGame() {
  play('click');
  game.difficulty = document.querySelector('input[name="difficulty"]:checked')?.value || 'easy';
  game.score = 0;
  game.streak = 0;
  game.bestStreak = 0;
  game.round = 1;
  game.lives = MAX_LIVES;
  game.previousTitles = [];
  game.currentCase = null;
  renderHud();
  renderLives();
  showScreen('game');
  if (!game.board) {
    game.board = await mountBoard();
    game.board.setMuted(game.muted);
    boardCall('onChange', onBoardChange);
  }
  loadCase();
}

async function loadCase() {
  if (game.busy) return;
  game.currentCase = null;
  game.solved = false;
  game.attempt = 1;
  clearFeedback();
  $('answer-input').value = '';
  updateCharCount();
  setBusy(true);
  $('loading-msg').hidden = false;
  $('case-title').textContent = 'Pelanggan berikutnya datang…';
  $('case-story').textContent = '';
  $('case-difficulty').textContent = DIFF_LABEL[game.difficulty];
  $('case-source').textContent = '';
  renderCode('');
  game.board.setLoading(true);
  setBoardTone('loading');

  try {
    const c = await getCase({
      difficulty: game.difficulty,
      round: game.round,
      previousTitles: game.previousTitles,
    });
    game.currentCase = c;
    game.previousTitles = [...game.previousTitles, c.title].slice(-10);
    $('case-title').textContent = c.title;
    $('case-story').textContent = c.story;
    $('case-difficulty').textContent = DIFF_LABEL[c.difficulty] || DIFF_LABEL[game.difficulty];
    $('case-source').textContent = c.source === 'fallback' ? '· kasus cadangan' : '· dibuat Gemini';
    renderCode(c.code);
    game.board.setLoading(false);
    game.board.setState(c.board);
    showKind();
    if (isWiring()) startWiring(c);
    setBoardTone('fault');
    play('newcase');
    setBusy(false);
    if (isWiring()) $('wiring-details').querySelector('summary').focus();
    else $('answer-input').focus();
  } catch (err) {
    game.board.setLoading(false);
    $('case-title').textContent = 'Pelanggan tertahan di jalan';
    setBusy(false);
    game.lastAction = loadCase;
    showFeedback({ tone: 'error', main: err.message, retry: true });
  } finally {
    $('loading-msg').hidden = true;
  }
}

function handleExpired(err) {
  if (err && err.status === 404) {
    setBusy(false);
    loadCase();
    return true;
  }
  return false;
}

async function submitAnswer() {
  if (game.busy || game.solved || !game.currentCase) return;
  const answer = $('answer-input').value.trim().slice(0, MAX_ANSWER);
  if (!answer) {
    $('answer-input').focus();
    return;
  }
  setBusy(true);
  try {
    const res = await evaluate({ caseId: game.currentCase.id, answer, attempt: game.attempt });
    if (res.is_correct) onCorrect(res);
    else onWrong(res);
  } catch (err) {
    if (handleExpired(err)) return;
    setBusy(false);
    game.lastAction = submitAnswer;
    showFeedback({ tone: 'error', main: err.message, retry: true });
  }
}

function onCorrect(res) {
  const points = Math.round((res.score_delta || 0) * (1 + 0.1 * Math.min(game.streak, 5)));
  game.score += points;
  game.streak += 1;
  game.bestStreak = Math.max(game.bestStreak, game.streak);
  game.solved = true;
  renderHud();
  if (points > 0) floatScore(points);
  game.board.setState(res.board);
  syncPanelToBoard(res.board);
  game.board.celebrate();
  setBoardTone('fixed');
  play('correct');
  setBusy(false);
  showFeedback({ tone: 'fixed', main: res.feedback, explanation: res.explanation, next: true });
}

function onWrong(res) {
  game.lives -= 1;
  game.streak = 0;
  game.attempt += 1;
  renderHud();
  renderLives(game.lives);
  game.board.fail();
  if (res.board) game.board.setState(res.board);
  play('wrong');

  if (game.lives <= 0) {
    game.solved = true; // lock input until Game Over shows
    setBusy(false);
    showFeedback({ tone: 'fault', main: res.feedback, hint: res.hint });
    setTimeout(gameOver, 1200);
    return;
  }
  setBusy(false);
  showFeedback({ tone: 'fault', main: res.feedback, hint: res.hint });
  if (isWiring()) return;
  $('answer-input').value = '';
  updateCharCount();
  $('answer-input').focus();
}

async function giveUp() {
  if (game.busy || game.solved || !game.currentCase) return;
  play('click');
  setBusy(true);
  try {
    const res = await reveal({ caseId: game.currentCase.id });
    game.streak = 0;
    game.solved = true;
    renderHud();
    game.board.setState(res.board);
    syncPanelToBoard(res.board);
    setBoardTone('fixed');
    setBusy(false);
    showFeedback({
      tone: 'reveal',
      main: 'Tidak apa-apa, ini jawabannya.',
      solution: res.solution,
      explanation: res.explanation,
      next: true,
    });
  } catch (err) {
    if (handleExpired(err)) return;
    setBusy(false);
    game.lastAction = giveUp;
    showFeedback({ tone: 'error', main: err.message, retry: true });
  }
}

function nextCase() {
  if (game.busy) return;
  play('click');
  game.round += 1;
  renderHud();
  loadCase();
}

function gameOver() {
  play('gameover');
  const best = loadBest();
  const isNew = game.score > best;
  if (isNew) saveBest(game.score);
  $('over-score').textContent = game.score;
  $('over-round').textContent = game.round;
  $('over-streak').textContent = game.bestStreak;
  $('over-best').textContent = Math.max(best, game.score);
  $('over-newbest').hidden = !isNew;
  showScreen('over');
  $('btn-again').focus();
}

function toggleMute() {
  game.muted = !game.muted;
  const btn = $('btn-mute');
  $('mute-state').textContent = game.muted ? 'OFF' : 'ON';
  btn.setAttribute('aria-pressed', String(game.muted));
  if (game.board) game.board.setMuted(game.muted);
}

function backToStart() {
  showScreen('start');
  const best = loadBest();
  $('best-score').textContent = best ? `Skor tertinggi: ${best}` : '';
  $('btn-start').focus();
}

// ---------- Init ----------

function init() {
  applyImgFallbacks();
  backToStart();

  $('btn-start').addEventListener('click', startGame);
  $('btn-again').addEventListener('click', () => {
    play('click');
    backToStart();
  });
  $('btn-next').addEventListener('click', nextCase);
  $('btn-giveup').addEventListener('click', giveUp);
  $('btn-giveup-wiring').addEventListener('click', giveUp);
  $('btn-test').addEventListener('click', testCircuit);
  $('btn-reset').addEventListener('click', resetWiring);
  $('btn-mute').addEventListener('click', toggleMute);
  $('btn-retry').addEventListener('click', () => {
    if (game.busy) return;
    const fn = game.lastAction || loadCase;
    clearFeedback();
    fn();
  });

  $('answer-form').addEventListener('submit', (e) => {
    e.preventDefault();
    submitAnswer();
  });
  const input = $('answer-input');
  input.addEventListener('input', updateCharCount);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      submitAnswer();
    }
  });

  if (!IS_MOCK) {
    getHealth()
      .then((h) => {
        if (!h || !h.ok) $('server-banner').hidden = false;
      })
      .catch(() => {
        $('server-banner').hidden = false;
      });
  }
}

init();
