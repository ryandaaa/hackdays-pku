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

export function getCase({ difficulty, previous_titles = [] }) {
  const pool = CASES.filter((c) => !previous_titles.includes(c.title));
  const src = (pool.length ? pool : CASES)[Math.floor(Math.random() * (pool.length || CASES.length))];
  const id = `m_${++counter}`;
  store.set(id, { ...src, difficulty });
  return {
    id,
    title: src.title,
    story: src.story,
    difficulty,
    code: src.code,
    board: clone(src.board_fault),
    source: 'fallback',
  };
}

function notFound() {
  const err = new Error('Kasus sudah kedaluwarsa, ambil kasus baru.');
  err.status = 404;
  throw err;
}

export function evaluate({ case_id, answer, attempt }) {
  const c = store.get(case_id);
  if (!c) notFound();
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
