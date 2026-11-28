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

const TEXT_MODE = new URLSearchParams(location.search).get('mode') === 'text';

export function getCase({ difficulty, previous_titles = [] }) {
  const id = `m_${++counter}`;
  if (!TEXT_MODE) {
    const src = WIRING_CASES.find((c) => c.difficulty === difficulty) || WIRING_CASES[0];
    store.set(id, src);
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
    return {
      is_correct: true,
      score_delta: SCORE[c.difficulty] || 100,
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
