// Fake backend for ?mock=1. Same request/response shapes as PRD 5.2 (snake_case).

const SCORE = { easy: 100, medium: 150, hard: 200 };

const CASES = [
  {
    title: 'Lampu Teras Nyala Siang',
    story: 'Bu Rina bikin lampu teras otomatis. Harusnya nyala kalau gelap, tapi siang bolong malah nyala terus.',
    difficulty: 'medium',
    code: 'const int LED = 13;\nconst int LDR = A0;\n\nvoid setup() {\n  pinMode(LED, OUTPUT);\n  Serial.begin(9600);\n}\n\nvoid loop() {\n  int light = analogRead(LDR);\n  Serial.println(light);\n  if (light > 500) {\n    digitalWrite(LED, HIGH);\n  } else {\n    digitalWrite(LED, LOW);\n  }\n  delay(200);\n}',
    keywords: ['<', 'kebalik', 'terbalik', 'operator', 'lebih kecil'],
    hints: [
      'Perhatikan kapan nilai LDR tinggi: saat terang atau saat gelap?',
      'Cek tanda perbandingan di dalam if.',
    ],
    solution: 'Ganti light > 500 menjadi light < 500.',
    explanation: 'LDR di rangkaian pembagi tegangan memberi nilai tinggi saat terang. Karena itu lampu harus menyala saat nilainya rendah, jadi kondisinya light < 500.',
    board_fault: {
      status: 'fault',
      wiring: { led_red: '13', led_green: null, buzzer: null, sensor: 'A0' },
      leds: { red: 'on', green: 'off' },
      buzzer: 'off',
      sensor: { type: 'LDR', label: 'Cahaya', value: 812, unit: '' },
      serial: ['812', '815', '809', '811'],
      fault_pins: ['13'],
    },
    board_fixed: {
      status: 'fixed',
      wiring: { led_red: '13', led_green: null, buzzer: null, sensor: 'A0' },
      leds: { red: 'off', green: 'off' },
      buzzer: 'off',
      sensor: { type: 'LDR', label: 'Cahaya', value: 812, unit: '' },
      serial: ['812', '815', '809', '811'],
      fault_pins: [],
    },
  },
  {
    title: 'Bel Pintu Bisu',
    story: 'Pak Joko pasang bel pintu pakai buzzer. Tombolnya ditekan berkali-kali, tapi buzzer diam saja.',
    difficulty: 'easy',
    code: 'const int BUZZER = 8;\nconst int BTN = 2;\n\nvoid setup() {\n  pinMode(BTN, INPUT);\n}\n\nvoid loop() {\n  if (digitalRead(BTN) == HIGH) {\n    digitalWrite(BUZZER, HIGH);\n  }\n}',
    keywords: ['output', 'pinmode'],
    hints: [
      'Arduino perlu diberi tahu dulu fungsi setiap pin.',
      'Lihat isi setup(): pin buzzer sudah diatur belum?',
    ],
    solution: 'Tambahkan pinMode(BUZZER, OUTPUT); di setup().',
    explanation: 'Pin yang belum di-set OUTPUT hanya mengaktifkan resistor pull-up lemah saat diberi HIGH. Arusnya tidak cukup untuk membunyikan buzzer.',
    board_fault: {
      status: 'fault',
      wiring: { led_red: null, led_green: null, buzzer: '8', sensor: '2' },
      leds: { red: 'off', green: 'off' },
      buzzer: 'off',
      sensor: { type: 'BUTTON', label: 'Tombol', value: 1, unit: '' },
      serial: [],
      fault_pins: ['8'],
    },
    board_fixed: {
      status: 'fixed',
      wiring: { led_red: null, led_green: null, buzzer: '8', sensor: '2' },
      leds: { red: 'off', green: 'off' },
      buzzer: 'on',
      sensor: { type: 'BUTTON', label: 'Tombol', value: 1, unit: '' },
      serial: [],
      fault_pins: [],
    },
  },
  {
    title: 'Sensor Parkir Selalu Teriak',
    story: 'Bang Udin pasang sensor parkir motor. Motor masih jauh, tapi buzzer bunyi terus dan LED merah nyala.',
    difficulty: 'hard',
    code: 'const int TRIG_ECHO = 7;\nconst int LED_R = 12;\nconst int BUZ = 8;\nint dist = 0;\n\nvoid setup() {\n  pinMode(LED_R, OUTPUT);\n  pinMode(BUZ, OUTPUT);\n  Serial.begin(9600);\n}\n\nvoid loop() {\n  dist = readDistance(TRIG_ECHO);\n  Serial.print("Jarak: ");\n  Serial.println(dist);\n  if (dist = 20) {\n    digitalWrite(LED_R, HIGH);\n    digitalWrite(BUZ, HIGH);\n  } else {\n    digitalWrite(LED_R, LOW);\n    digitalWrite(BUZ, LOW);\n  }\n  delay(100);\n}',
    keywords: ['==', '<', 'assign', 'sama dengan', 'perbandingan'],
    hints: [
      'Kondisi if-nya selalu bernilai benar. Kenapa?',
      'Satu tanda sama dengan dan dua tanda sama dengan punya arti berbeda.',
    ],
    solution: 'Ganti if (dist = 20) menjadi if (dist < 20).',
    explanation: 'dist = 20 adalah penugasan, bukan perbandingan, sehingga hasilnya 20 (selalu benar). Seharusnya membandingkan jarak, misalnya dist < 20.',
    board_fault: {
      status: 'fault',
      wiring: { led_red: '12', led_green: null, buzzer: '8', sensor: '7' },
      leds: { red: 'on', green: 'off' },
      buzzer: 'on',
      sensor: { type: 'ULTRASONIC', label: 'Jarak', value: 85, unit: 'cm' },
      serial: ['Jarak: 20', 'Jarak: 20', 'Jarak: 20'],
      fault_pins: ['12', '8'],
    },
    board_fixed: {
      status: 'fixed',
      wiring: { led_red: '12', led_green: null, buzzer: '8', sensor: '7' },
      leds: { red: 'off', green: 'off' },
      buzzer: 'off',
      sensor: { type: 'ULTRASONIC', label: 'Jarak', value: 85, unit: 'cm' },
      serial: ['Jarak: 85', 'Jarak: 84', 'Jarak: 86'],
      fault_pins: [],
    },
  },
];

const store = new Map();
let counter = 0;

const clone = (o) => JSON.parse(JSON.stringify(o));

// ---------- Wiring cases (PRD 12): code is right, the circuit is wrong ----------

const NORMAL = { red: 'normal', green: 'normal' };

const WIRING_CASES = [
  {
    kind: 'wiring',
    difficulty: 'easy',
    title: 'Lampu Belajar Diam Saja',
    story: 'Kak Sinta merakit lampu kedip untuk meja belajar adiknya. Kodenya dari buku, tapi LED merahnya tidak pernah berkedip.',
    code: 'const int LED = 13;\n\nvoid setup() {\n  pinMode(LED, OUTPUT);\n}\n\nvoid loop() {\n  digitalWrite(LED, HIGH);\n  delay(500);\n  digitalWrite(LED, LOW);\n  delay(500);\n}',
    hints: ['Bandingkan nomor pin di baris pertama kode dengan tempat kabel LED tercolok.', 'Kode menyalakan pin 13. Kabel LED merah ada di pin lain.'],
    solution: 'Pindahkan kabel LED merah dari pin 12 ke pin 13.',
    explanation: 'Kode hanya mengubah pin 13. LED yang dicolok ke pin 12 tidak pernah dapat tegangan, jadi diam saja.',
    board_fault: {
      status: 'fault',
      wiring: { led_red: '12', led_green: null, buzzer: null, sensor: null },
      led_polarity: { ...NORMAL },
      leds: { red: 'off', green: 'off' },
      buzzer: 'off',
      sensor: null,
      serial: [],
      fault_pins: ['12'],
    },
    board_fixed: {
      status: 'fixed',
      wiring: { led_red: '13', led_green: null, buzzer: null, sensor: null },
      led_polarity: { ...NORMAL },
      leds: { red: 'blink', green: 'off' },
      buzzer: 'off',
      sensor: null,
      serial: [],
      fault_pins: [],
    },
  },
  {
    kind: 'wiring',
    difficulty: 'medium',
    title: 'Lampu Teras Tidak Kenal Malam',
    story: 'Pak Darto pasang lampu teras otomatis pakai sensor cahaya. Sudah magrib, lampunya tetap mati dan serial cuma menulis angka nol.',
    code: 'const int LAMPU = 10;\nconst int LDR = A0;\n\nvoid setup() {\n  pinMode(LAMPU, OUTPUT);\n  Serial.begin(9600);\n}\n\nvoid loop() {\n  int cahaya = analogRead(LDR);\n  Serial.println(cahaya);\n  if (cahaya < 400) {\n    digitalWrite(LAMPU, HIGH);\n  } else {\n    digitalWrite(LAMPU, LOW);\n  }\n  delay(300);\n}',
    hints: ['Sensor cahaya dibaca dengan analogRead. Pin seperti apa yang bisa dibaca begitu?', 'Kode membaca A0, tapi kabel sensor ada di pin digital.'],
    solution: 'Pindahkan kabel sensor cahaya dari pin 7 ke A0.',
    explanation: 'analogRead(A0) hanya membaca pin analog A0. Sensor di pin digital 7 tidak terbaca, jadi nilainya 0 dan kondisi gelap tidak pernah terdeteksi dengan benar.',
    board_fault: {
      status: 'fault',
      wiring: { led_red: null, led_green: '10', buzzer: null, sensor: '7' },
      led_polarity: { ...NORMAL },
      leds: { red: 'off', green: 'off' },
      buzzer: 'off',
      sensor: { type: 'LDR', label: 'Cahaya', value: 180, unit: '' },
      serial: ['0', '0', '0', '0'],
      fault_pins: ['7'],
    },
    board_fixed: {
      status: 'fixed',
      wiring: { led_red: null, led_green: '10', buzzer: null, sensor: 'A0' },
      led_polarity: { ...NORMAL },
      leds: { red: 'off', green: 'on' },
      buzzer: 'off',
      sensor: { type: 'LDR', label: 'Cahaya', value: 180, unit: '' },
      serial: ['180', '176', '182', '179'],
      fault_pins: [],
    },
  },
  {
    kind: 'wiring',
    difficulty: 'hard',
    title: 'Alarm Gudang Salah Teriak',
    story: 'Bang Roni bikin alarm pintu gudang. Pintu masih tertutup, tapi buzzer bunyi terus dan lampu siaga merahnya mati.',
    code: 'const int TOMBOL = 2;\nconst int LED_MERAH = 13;\nconst int LED_HIJAU = 12;\nconst int BUZZER = 8;\n\nvoid setup() {\n  pinMode(TOMBOL, INPUT_PULLUP);\n  pinMode(LED_MERAH, OUTPUT);\n  pinMode(LED_HIJAU, OUTPUT);\n  pinMode(BUZZER, OUTPUT);\n}\n\nvoid loop() {\n  bool buka = digitalRead(TOMBOL) == LOW;\n  digitalWrite(LED_MERAH, !buka);\n  digitalWrite(LED_HIJAU, buka);\n  digitalWrite(BUZZER, buka);\n}',
    hints: ['Ada dua masalah. Cocokkan setiap komponen dengan baris const di atas kode.', 'Dua komponen tertukar pinnya, dan satu LED terpasang terbalik.'],
    solution: 'Tukar kabel LED merah (ke 13) dan buzzer (ke 8), lalu putar LED hijau.',
    explanation: 'Pin 13 selalu HIGH saat pintu tertutup. Karena buzzer dicolok di 13, buzzer yang bunyi, bukan lampu siaga. LED hijau juga terbalik, jadi tidak akan menyala walau pintu dibuka.',
    board_fault: {
      status: 'fault',
      wiring: { led_red: '8', led_green: '12', buzzer: '13', sensor: '2' },
      led_polarity: { red: 'normal', green: 'reversed' },
      leds: { red: 'off', green: 'off' },
      buzzer: 'on',
      sensor: { type: 'BUTTON', label: 'Pintu', value: 0, unit: '' },
      serial: [],
      fault_pins: ['8', '13', '12'],
    },
    board_fixed: {
      status: 'fixed',
      wiring: { led_red: '13', led_green: '12', buzzer: '8', sensor: '2' },
      led_polarity: { ...NORMAL },
      leds: { red: 'on', green: 'off' },
      buzzer: 'off',
      sensor: { type: 'BUTTON', label: 'Pintu', value: 0, unit: '' },
      serial: [],
      fault_pins: [],
    },
  },
];

// Code line (1-based) that declares each component's pin, used by the level 1 hint.
const LINES_2_0 = {
  'Lampu Belajar Diam Saja': { led_red: [1] },
  'Lampu Teras Tidak Kenal Malam': { led_green: [1], sensor: [2] },
  'Alarm Gudang Salah Teriak': { sensor: [1], led_red: [2], led_green: [3], buzzer: [4] },
};
for (const c of WIRING_CASES) c.lines = LINES_2_0[c.title] || {};

// ---------- 3.0 cases: servo and fan (PRD 13) ----------
// Listed first so they are picked before the 2.0 cases of the same difficulty.

const NO_PARTS = { led_red: null, led_green: null, buzzer: null, sensor: null, servo: null, fan: null };

WIRING_CASES.unshift(
  {
    kind: 'wiring',
    difficulty: 'medium',
    title: 'Palang Parkir Kos Bu Lastri',
    story: 'Bu Lastri pasang palang parkir otomatis di kos. Tombol satpam sudah ditekan, tapi palangnya diam di posisi tutup.',
    code: '#include <Servo.h>\n\nServo palang;\nconst int PIN_PALANG = 9;\nconst int TOMBOL = 2;\n\nvoid setup() {\n  palang.attach(PIN_PALANG);\n  pinMode(TOMBOL, INPUT_PULLUP);\n}\n\nvoid loop() {\n  if (digitalRead(TOMBOL) == LOW) {\n    palang.write(90);\n  } else {\n    palang.write(0);\n  }\n}',
    hints: ['Servo dikendalikan dengan sinyal pulsa. Cek pin yang dipakai palang.attach().', 'Kode memakai pin 9 (bertanda ~). Kabel servo ada di pin 7.'],
    solution: 'Pindahkan kabel servo dari pin 7 ke pin ~9.',
    explanation: 'palang.attach(PIN_PALANG) mengirim pulsa ke pin 9. Kabel servo di pin 7 tidak menerima pulsa itu, jadi palang tidak pernah bergerak walau tombol ditekan.',
    lines: { servo: [4], sensor: [5] },
    board_fault: {
      status: 'fault',
      wiring: { ...NO_PARTS, sensor: '2', servo: '7' },
      led_polarity: { ...NORMAL },
      leds: { red: 'off', green: 'off' },
      buzzer: 'off',
      sensor: { type: 'BUTTON', label: 'Tombol', value: 1, unit: '' },
      servo: { angle: 0 },
      fan: 'off',
      roles: { servo: 'Palang parkir', sensor: 'Tombol satpam' },
      serial: [],
      fault_pins: ['7'],
    },
    board_fixed: {
      status: 'fixed',
      wiring: { ...NO_PARTS, sensor: '2', servo: '9' },
      led_polarity: { ...NORMAL },
      leds: { red: 'off', green: 'off' },
      buzzer: 'off',
      sensor: { type: 'BUTTON', label: 'Tombol', value: 1, unit: '' },
      servo: { angle: 90 },
      fan: 'off',
      roles: { servo: 'Palang parkir', sensor: 'Tombol satpam' },
      serial: [],
      fault_pins: [],
    },
  },
  {
    kind: 'wiring',
    difficulty: 'hard',
    title: 'Kipas Kandang Pak Karim Diam',
    story: 'Pak Karim pasang kipas exhaust otomatis di kandang ayam. Siang ini panasnya 33 derajat, tapi kipas diam dan serial cuma menulis 0.00.',
    code: 'const int KIPAS = 5;\nconst int SUHU = A1;\n\nvoid setup() {\n  pinMode(KIPAS, OUTPUT);\n  Serial.begin(9600);\n}\n\nvoid loop() {\n  float c = analogRead(SUHU) * 0.488;\n  Serial.println(c);\n  if (c > 30) {\n    analogWrite(KIPAS, 255);\n  } else if (c > 27) {\n    analogWrite(KIPAS, 120);\n  } else {\n    analogWrite(KIPAS, 0);\n  }\n  delay(500);\n}',
    hints: ['Ada dua kabel yang tidak sesuai baris const di atas kode.', 'Kipas diatur kecepatannya lewat pin ~5, dan suhu dibaca dari A1.'],
    solution: 'Pindahkan kipas dari pin 4 ke pin ~5, dan sensor suhu dari pin 7 ke A1.',
    explanation: 'analogWrite(KIPAS, …) mengatur kecepatan lewat PWM di pin 5, jadi kipas di pin 4 tidak menerima apa-apa. Sensor suhu juga harus di A1 karena kode memakai analogRead(SUHU); di pin 7 nilainya 0, sehingga suhu terbaca 0.00.',
    lines: { fan: [1], sensor: [2] },
    board_fault: {
      status: 'fault',
      wiring: { ...NO_PARTS, sensor: '7', fan: '4' },
      led_polarity: { ...NORMAL },
      leds: { red: 'off', green: 'off' },
      buzzer: 'off',
      sensor: { type: 'TEMP', label: 'Suhu', value: 33, unit: '°C' },
      servo: null,
      fan: 'off',
      roles: { fan: 'Kipas kandang', sensor: 'Suhu kandang' },
      serial: ['0.00', '0.00', '0.00'],
      fault_pins: ['4', '7'],
    },
    board_fixed: {
      status: 'fixed',
      wiring: { ...NO_PARTS, sensor: 'A1', fan: '5' },
      led_polarity: { ...NORMAL },
      leds: { red: 'off', green: 'off' },
      buzzer: 'off',
      sensor: { type: 'TEMP', label: 'Suhu', value: 33, unit: '°C' },
      servo: null,
      fan: 'fast',
      roles: { fan: 'Kipas kandang', sensor: 'Suhu kandang' },
      serial: ['33.20', '33.35', '33.10'],
      fault_pins: [],
    },
  },
);

const TEXT_MODE = new URLSearchParams(location.search).get('mode') === 'text';

export function getCase({ difficulty, previous_titles = [] }) {
  const id = `m_${++counter}`;
  if (!TEXT_MODE) {
    const same = WIRING_CASES.filter((c) => c.difficulty === difficulty);
    const src = same.find((c) => !previous_titles.includes(c.title)) || same[0] || WIRING_CASES[0];
    store.set(id, { ...src, hintMax: 0 }); // per-case copy: remembers the highest hint level used
    return {
      id,
      kind: 'wiring',
      title: src.title,
      story: src.story,
      difficulty: src.difficulty,
      code: src.code,
      board: clone(src.board_fault),
      source: 'fallback',
    };
  }
  const pool = CASES.filter((c) => !previous_titles.includes(c.title));
  const src = (pool.length ? pool : CASES)[Math.floor(Math.random() * (pool.length || CASES.length))];
  store.set(id, { ...src, difficulty });
  return {
    id,
    kind: 'text',
    title: src.title,
    story: src.story,
    difficulty,
    code: src.code,
    board: clone(src.board_fault),
    source: 'fallback',
  };
}

function badRequest(message) {
  const err = new Error(message);
  err.status = 400;
  throw err;
}

// ---------- Mock hints (PRD 13.4) ----------

const SENSOR_CARD = { LDR: 'LDR', POT: 'POT', TEMP: 'TEMP', BUTTON: 'BUTTON', PIR: 'PIR' };
const ANALOG_TYPES = new Set(['LDR', 'POT', 'TEMP']);

// Components still wrong in the player's circuit (or in the broken one when none is sent).
function wrongParts(c, wiring, polarity) {
  const want = c.board_fixed;
  const have = wiring || c.board_fault.wiring;
  const pol = polarity || c.board_fault.led_polarity || NORMAL;
  const out = [];
  for (const k of Object.keys(want.wiring)) {
    if (want.wiring[k] === null) continue;
    if (have[k] !== want.wiring[k]) out.push({ component: k, pin: want.wiring[k] });
    else if (k.startsWith('led_')) {
      const color = k.slice(4);
      if ((pol[color] || 'normal') !== want.led_polarity[color]) out.push({ component: k, polarity: want.led_polarity[color] });
    }
  }
  return out;
}

function cardsFor(c, parts) {
  const keys = [];
  const add = (k) => !keys.includes(k) && keys.push(k);
  for (const p of parts) {
    if (p.component.startsWith('led_')) add('LED');
    if (p.polarity) add('POLARITY');
    if (p.component === 'buzzer') add('BUZZER');
    if (p.component === 'servo') { add('SERVO'); add('PWM'); }
    if (p.component === 'fan') { add('FAN'); add('PWM'); }
    if (p.component === 'sensor') {
      const type = c.board_fixed.sensor?.type;
      if (SENSOR_CARD[type]) add(SENSOR_CARD[type]);
      if (ANALOG_TYPES.has(type)) add('ANALOG');
    }
  }
  return keys;
}

export function hint({ case_id, level, wiring, led_polarity }) {
  const c = store.get(case_id);
  if (!c) notFound();
  if (c.kind !== 'wiring') badRequest('Bantuan hanya untuk kasus rakit.');
  const parts = wrongParts(c, wiring, led_polarity);
  const components = parts.map((p) => p.component);
  c.hintMax = Math.max(c.hintMax || 0, level);
  if (level === 1) {
    const lines = [...new Set(components.flatMap((k) => (c.lines && c.lines[k]) || []))];
    return { level: 1, components, lines };
  }
  if (level === 2) {
    return {
      level: 2,
      components,
      cards: cardsFor(c, parts),
      note: components.length ? `Di kasus ini, baris const di atas kode adalah daftar pin yang harus kamu ikuti.` : null,
    };
  }
  const first = parts[0] || null;
  const ghost = first ? (first.polarity ? { component: first.component, polarity: first.polarity } : { component: first.component, pin: first.pin }) : null;
  return { level: 3, ghost, penalty: 0.5 };
}

function evaluateWiring(c, { wiring, led_polarity = {}, attempt }) {
  const want = c.board_fixed;
  const used = Object.keys(want.wiring).filter((k) => want.wiring[k] !== null);
  const pins = used.map((k) => wiring[k]);
  if (used.some((k) => !wiring[k])) badRequest('Ada komponen yang belum tersambung.');
  if (new Set(pins).size !== pins.length) badRequest('Dua komponen tidak boleh di pin yang sama.');

  const wrongPins = [];
  let correct = 0;
  let total = 0;
  for (const k of used) {
    total += 1;
    if (wiring[k] === want.wiring[k]) correct += 1;
    else wrongPins.push(wiring[k]);
  }
  for (const color of ['red', 'green']) {
    if (want.wiring[`led_${color}`] === null) continue;
    total += 1;
    if ((led_polarity[color] || 'normal') === want.led_polarity[color]) correct += 1;
    else wrongPins.push(wiring[`led_${color}`]);
  }
  const progress = { correct, total };

  if (correct === total) {
    const base = SCORE[c.difficulty] || 100;
    return {
      is_correct: true,
      // PRD 13.4: level 3 hint used on this case -> half score.
      score_delta: c.hintMax >= 3 ? Math.round(base * 0.5) : base,
      feedback: 'Alat menyala sesuai kode. ' + c.solution,
      hint: null,
      explanation: c.explanation,
      progress,
      board: clone(want),
      source: 'fallback',
    };
  }
  const board = clone(c.board_fault);
  board.wiring = { ...board.wiring, ...wiring };
  board.led_polarity = { ...NORMAL, ...led_polarity };
  board.fault_pins = attempt >= 2 ? [...new Set(wrongPins)] : [];
  return {
    is_correct: false,
    score_delta: 0,
    feedback: 'Belum jalan, rangkaiannya masih salah rakit.',
    hint: c.hints[Math.min(attempt, c.hints.length) - 1],
    explanation: null,
    progress,
    board,
    source: 'fallback',
  };
}

function notFound() {
  const err = new Error('Kasus sudah kedaluwarsa, ambil kasus baru.');
  err.status = 404;
  throw err;
}

export function evaluate({ case_id, answer, attempt, wiring, led_polarity }) {
  const c = store.get(case_id);
  if (!c) notFound();
  if (c.kind === 'wiring') return evaluateWiring(c, { wiring, led_polarity, attempt });
  const text = String(answer).toLowerCase();
  const ok = c.keywords.some((k) => text.includes(k.toLowerCase()));
  if (ok) {
    return {
      is_correct: true,
      score_delta: SCORE[c.difficulty] || 100,
      feedback: 'Tepat! ' + c.solution,
      hint: null,
      explanation: c.explanation,
      board: clone(c.board_fixed),
      source: 'fallback',
    };
  }
  return {
    is_correct: false,
    score_delta: 0,
    feedback: 'Belum tepat, alatnya masih rusak.',
    hint: c.hints[Math.min(attempt, c.hints.length) - 1] || c.hints[c.hints.length - 1],
    explanation: null,
    board: clone(c.board_fault),
    source: 'fallback',
  };
}

export function reveal({ case_id }) {
  const c = store.get(case_id);
  if (!c) notFound();
  return { solution: c.solution, explanation: c.explanation, board: clone(c.board_fixed) };
}
