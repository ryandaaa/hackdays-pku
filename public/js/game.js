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
  session: 0,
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

const bgm = new Audio('assets/sfx/bgm.mp3');
bgm.loop = true;
bgm.preload = 'auto';
bgm.volume = 0.28;

function syncBgm() {
  bgm.muted = game.muted;
  if (game.muted) {
    bgm.pause();
    return;
  }
  if (bgm.paused) {
    try {
      const p = bgm.play();
      if (p && p.catch) p.catch(() => {});
    } catch {
      /* autoplay blocked until gesture */
    }
  }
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
    img.src = ok ? 'assets/ui/heart-ok.svg' : 'assets/ui/heart-lost.svg';
    img.alt = ok ? 'Nyawa utuh' : 'Nyawa hilang';
    img.width = 20;
    img.height = 20;
    img.className = 'fuse' + (ok ? '' : ' fuse--blown') + (i === lostIndex ? ' fuse--pop' : '');
    img.dataset.fallback = ok ? '♥' : '♡';
    wrap.appendChild(img);
  }
  const label = `Nyawa ${game.lives} dari ${MAX_LIVES}`;
  wrap.setAttribute('aria-label', label);
  wrap.title = `${label} (salah 3x = Game Over)`;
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
  syncBgm();
  game.session += 1;
  game.difficulty = document.querySelector('input[name="difficulty"]:checked')?.value || 'easy';
  game.score = 0;
  game.streak = 0;
  game.bestStreak = 0;
  game.round = 1;
  game.lives = MAX_LIVES;
  game.previousTitles = [];
  game.currentCase = null;
  setBusy(false);
  renderHud();
  renderLives();
  showScreen('game');
  if (!game.board) {
    game.board = await mountBoard();
    game.board.setMuted(game.muted);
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

  const sid = game.session;
  try {
    const c = await getCase({
      difficulty: game.difficulty,
      round: game.round,
      previousTitles: game.previousTitles,
    });
    if (sid !== game.session) return;
    game.currentCase = c;
    game.previousTitles = [...game.previousTitles, c.title].slice(-10);
    $('case-title').textContent = c.title;
    $('case-story').textContent = c.story;
    $('case-difficulty').textContent = DIFF_LABEL[c.difficulty] || DIFF_LABEL[game.difficulty];
    $('case-source').textContent = c.source === 'fallback' ? '· kasus cadangan' : '· dibuat Gemini';
    renderCode(c.code);
    game.board.setLoading(false);
    game.board.setState(c.board);
    setBoardTone('fault');
    play('newcase');
    setBusy(false);
    $('answer-input').focus();
  } catch (err) {
    if (sid !== game.session) return;
    game.board.setLoading(false);
    $('case-title').textContent = 'Pelanggan tertahan di jalan';
    setBusy(false);
    game.lastAction = loadCase;
    showFeedback({ tone: 'error', main: err.message, retry: true });
  } finally {
    if (sid === game.session) $('loading-msg').hidden = true;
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
  const sid = game.session;
  try {
    const res = await evaluate({ caseId: game.currentCase.id, answer, attempt: game.attempt });
    if (sid !== game.session) return;
    if (res.is_correct) onCorrect(res);
    else onWrong(res);
  } catch (err) {
    if (sid !== game.session) return;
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
    const sid = game.session;
    game.solved = true; // lock input until Game Over shows
    setBusy(false);
    showFeedback({ tone: 'fault', main: res.feedback, hint: res.hint });
    setTimeout(() => {
      if (sid === game.session) gameOver();
    }, 1200);
    return;
  }
  setBusy(false);
  showFeedback({ tone: 'fault', main: res.feedback, hint: res.hint });
  $('answer-input').value = '';
  updateCharCount();
  $('answer-input').focus();
}

async function giveUp() {
  if (game.busy || game.solved || !game.currentCase) return;
  play('click');
  setBusy(true);
  const sid = game.session;
  try {
    const res = await reveal({ caseId: game.currentCase.id });
    if (sid !== game.session) return;
    game.streak = 0;
    game.solved = true;
    renderHud();
    game.board.setState(res.board);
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
    if (sid !== game.session) return;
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
  syncBgm();
}

function backToStart() {
  showScreen('start');
  const best = loadBest();
  $('best-score').textContent = best ? `Skor tertinggi: ${best}` : '';
  $('btn-start').focus();
}

function exitToStart() {
  play('click');
  game.session += 1;
  const best = loadBest();
  if (game.score > best) saveBest(game.score);
  setBusy(false);
  $('loading-msg').hidden = true;
  if (game.board) game.board.setLoading(false);
  backToStart();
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
  $('btn-mute').addEventListener('click', toggleMute);
  $('btn-exit')?.addEventListener('click', exitToStart);

  const unlockBgm = (e) => {
    if (e.target && e.target.closest?.('#btn-mute')) return;
    if (!game.muted) syncBgm();
    if (!bgm.paused) {
      document.removeEventListener('pointerdown', unlockBgm);
      document.removeEventListener('keydown', unlockBgm);
    }
  };
  document.addEventListener('pointerdown', unlockBgm);
  document.addEventListener('keydown', unlockBgm);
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
