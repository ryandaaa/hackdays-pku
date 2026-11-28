import { validateAndNormalizeCase } from "./gemini.js";

const RAW_FALLBACK_CASES = [
  {
    difficulty: "easy",
    title: "Lampu Teras Tidak Mau Nyala",
    story:
      "Pak Budi pasang lampu merah di teras untuk tanda gerbang terkunci, tapi lampunya redup sekali dan tidak mau terang saat dinyalakan.",
    code: [
      "const int LED_PIN = 13;",
      "",
      "void setup() {",
      "  Serial.begin(9600);",
      "}",
      "",
      "void loop() {",
      "  digitalWrite(LED_PIN, HIGH);",
      '  Serial.println("Lampu ON");',
      "  delay(1000);",
      "}"
    ].join("\n"),
    bug_line: 3,
    board_fault: {
      status: "fault",
      wiring: { led_red: "13", led_green: null, buzzer: null, sensor: null },
      leds: { red: "off", green: "off" },
      buzzer: "off",
      sensor: null,
      serial: ["Lampu ON", "Lampu ON"],
      fault_pins: ["13"]
    },
    board_fixed: {
      status: "fixed",
      wiring: { led_red: "13", led_green: null, buzzer: null, sensor: null },
      leds: { red: "on", green: "off" },
      buzzer: "off",
      sensor: null,
      serial: ["Lampu ON", "Lampu ON"],
      fault_pins: []
    },
    solution: "Tambahkan pinMode(LED_PIN, OUTPUT); di dalam fungsi setup().",
    explanation:
      "Secara default pin Arduino berada di mode INPUT sehingga tidak bisa mengalirkan arus cukup untuk menyalakan LED. Menambahkan pinMode(LED_PIN, OUTPUT) di setup() mengaktifkan pin sebagai keluaran.",
    hints: [
      "Cek bagian setup(), ada pengaturan awal pin yang terlewat sebelum dipakai.",
      "Pin 13 belum diatur sebagai OUTPUT dengan fungsi pinMode."
    ],
    accepted_fixes: [
      "pinMode(LED_PIN, OUTPUT) belum dipanggil di setup()",
      "lupa set pin 13 jadi OUTPUT",
      "tambahkan pinMode(13, OUTPUT);",
      "pin LED masih mode INPUT belum OUTPUT"
    ],
    keywords: ["pinmode", "output"]
  },
  {
    difficulty: "easy",
    title: "Bel Pintu Kak Sari Bisu",
    story:
      "Kak Sari merakit bel pintu pakai buzzer di pin 9, tapi waktu kodenya dijalankan buzzer malah diam saja.",
    code: [
      "const int BUZZER_PIN = 8;",
      "",
      "void setup() {",
      "  pinMode(BUZZER_PIN, OUTPUT);",
      "  Serial.begin(9600);",
      "}",
      "",
      "void loop() {",
      "  digitalWrite(BUZZER_PIN, HIGH);",
      '  Serial.println("Bel bunyi!");',
      "  delay(500);",
      "}"
    ].join("\n"),
    bug_line: 1,
    board_fault: {
      status: "fault",
      wiring: { led_red: null, led_green: null, buzzer: "9", sensor: null },
      leds: { red: "off", green: "off" },
      buzzer: "off",
      sensor: null,
      serial: ["Bel bunyi!", "Bel bunyi!"],
      fault_pins: ["9"]
    },
    board_fixed: {
      status: "fixed",
      wiring: { led_red: null, led_green: null, buzzer: "9", sensor: null },
      leds: { red: "off", green: "off" },
      buzzer: "on",
      sensor: null,
      serial: ["Bel bunyi!", "Bel bunyi!"],
      fault_pins: []
    },
    solution: "Ubah BUZZER_PIN dari 8 menjadi 9 agar sesuai dengan kabel buzzer.",
    explanation:
      "Kabel buzzer terpasang di pin 9 pada papan, sedangkan kode mengirim sinyal ke pin 8. Mengubah konstanta BUZZER_PIN menjadi 9 membuat sinyal sampai ke buzzer.",
    hints: [
      "Bandingkan nomor pin di baris pertama kode dengan kabel buzzer di papan.",
      "Buzzer tercolok ke pin 9, tapi kode menulis ke pin yang berbeda."
    ],
    accepted_fixes: [
      "ganti BUZZER_PIN jadi 9",
      "salah pin, buzzer ada di pin 9 bukan 8",
      "const int BUZZER_PIN = 9;",
      "ubah pin 8 menjadi pin 9"
    ],
    keywords: ["pin 9", "= 9", "jadi 9", "ke 9", "bukan 8", "buzzer_pin = 9", "salah pin"]
  },
  {
    difficulty: "medium",
    title: "Lampu Teras Nyala Siang",
    story:
      "Bu Rina bikin lampu teras otomatis memakai sensor cahaya LDR. Harusnya nyala kalau gelap, tapi siang bolong malah nyala terus.",
    code: [
      "const int LED = 13;",
      "const int LDR = A0;",
      "",
      "void setup() {",
      "  pinMode(LED, OUTPUT);",
      "  Serial.begin(9600);",
      "}",
      "",
      "void loop() {",
      "  int light = analogRead(LDR);",
      "  Serial.println(light);",
      "  if (light > 500) {",
      "    digitalWrite(LED, HIGH);",
      "  } else {",
      "    digitalWrite(LED, LOW);",
      "  }",
      "  delay(200);",
      "}"
    ].join("\n"),
    bug_line: 12,
    board_fault: {
      status: "fault",
      wiring: { led_red: "13", led_green: null, buzzer: null, sensor: "A0" },
      leds: { red: "on", green: "off" },
      buzzer: "off",
      sensor: { type: "LDR", label: "Cahaya", value: 812, unit: "" },
      serial: ["812", "815", "810"],
      fault_pins: ["13", "A0"]
    },
    board_fixed: {
      status: "fixed",
      wiring: { led_red: "13", led_green: null, buzzer: null, sensor: "A0" },
      leds: { red: "off", green: "off" },
      buzzer: "off",
      sensor: { type: "LDR", label: "Cahaya", value: 812, unit: "" },
      serial: ["812", "815", "810"],
      fault_pins: []
    },
    solution: "Ganti kondisi if (light > 500) menjadi if (light < 500).",
    explanation:
      "Nilai LDR pada rangkaian ini tinggi saat terang (812) dan rendah saat gelap. Karena memakai tanda >, lampu justru menyala saat nilai cahaya di atas 500.",
    hints: [
      "Lihat angka di Serial Monitor saat kondisi terang dan bandingkan dengan syarat if.",
      "Operator perbandingan pada baris if terbalik arahnya."
    ],
    accepted_fixes: [
      "tanda > kebalik harusnya <",
      "ubah light > 500 jadi light < 500",
      "if (light < 500)",
      "operator perbandingan terbalik"
    ],
    keywords: ["< 500", "light <", "kebalik", "terbalik", "kurang dari", "lebih kecil"]
  },
  {
    difficulty: "medium",
    title: "Sensor Suhu Kulkas Selalu Dingin",
    story:
      "Bang Anton bikin alarm kulkas di pin A1, tapi walau suhu ruangan panas angkanya di Serial Monitor cuma 0 atau 1 saja.",
    code: [
      "const int TEMP_PIN = A1;",
      "const int BUZZER = 8;",
      "",
      "void setup() {",
      "  pinMode(BUZZER, OUTPUT);",
      "  Serial.begin(9600);",
      "}",
      "",
      "void loop() {",
      "  int raw = digitalRead(TEMP_PIN);",
      "  Serial.println(raw);",
      "  if (raw > 600) {",
      "    digitalWrite(BUZZER, HIGH);",
      "  } else {",
      "    digitalWrite(BUZZER, LOW);",
      "  }",
      "  delay(300);",
      "}"
    ].join("\n"),
    bug_line: 10,
    board_fault: {
      status: "fault",
      wiring: { led_red: null, led_green: null, buzzer: "8", sensor: "A1" },
      leds: { red: "off", green: "off" },
      buzzer: "off",
      sensor: { type: "TEMP", label: "Suhu", value: 32, unit: "°C" },
      serial: ["1", "1", "0"],
      fault_pins: ["A1"]
    },
    board_fixed: {
      status: "fixed",
      wiring: { led_red: null, led_green: null, buzzer: "8", sensor: "A1" },
      leds: { red: "off", green: "off" },
      buzzer: "beep",
      sensor: { type: "TEMP", label: "Suhu", value: 32, unit: "°C" },
      serial: ["645", "648", "650"],
      fault_pins: []
    },
    solution: "Ganti digitalRead(TEMP_PIN) menjadi analogRead(TEMP_PIN).",
    explanation:
      "Sensor suhu analog menghasilkan nilai 0 sampai 1023 pada pin A1, bukan sekadar 0 atau 1. Memakai digitalRead membuat nilai raw tidak pernah mencapai batas 600.",
    hints: [
      "Perhatikan angka yang tercetak di Serial Monitor hanya 0 dan 1.",
      "Fungsi pembacaan pin analog di baris 10 bukan digitalRead."
    ],
    accepted_fixes: [
      "pakai analogRead bukan digitalRead",
      "ganti digitalRead(TEMP_PIN) jadi analogRead(TEMP_PIN)",
      "analogRead(TEMP_PIN)",
      "harus pakai analogRead untuk pin A1"
    ],
    keywords: ["analogread", "analog read"]
  },
  {
    difficulty: "hard",
    title: "Alarm Pintu Selalu Bunyi",
    story:
      "Pak Hendra pasang tombol sensor pintu di pin 2. Anehnya walau tombol tidak ditekan, lampu merah dan buzzer selalu menyala terus.",
    code: [
      "const int BTN = 2;",
      "const int LED_RED = 13;",
      "const int BUZZER = 8;",
      "",
      "void setup() {",
      "  pinMode(BTN, INPUT);",
      "  pinMode(LED_RED, OUTPUT);",
      "  pinMode(BUZZER, OUTPUT);",
      "  Serial.begin(9600);",
      "}",
      "",
      "void loop() {",
      "  int door = digitalRead(BTN);",
      "  if (door = 1) {",
      "    digitalWrite(LED_RED, HIGH);",
      "    digitalWrite(BUZZER, HIGH);",
      "  } else {",
      "    digitalWrite(LED_RED, LOW);",
      "    digitalWrite(BUZZER, LOW);",
      "  }",
      "  Serial.println(door);",
      "  delay(100);",
      "}"
    ].join("\n"),
    bug_line: 14,
    board_fault: {
      status: "fault",
      wiring: { led_red: "13", led_green: null, buzzer: "8", sensor: "2" },
      leds: { red: "on", green: "off" },
      buzzer: "on",
      sensor: { type: "BUTTON", label: "Pintu", value: 0, unit: "" },
      serial: ["1", "1", "1"],
      fault_pins: ["13", "8"]
    },
    board_fixed: {
      status: "fixed",
      wiring: { led_red: "13", led_green: null, buzzer: "8", sensor: "2" },
      leds: { red: "off", green: "off" },
      buzzer: "off",
      sensor: { type: "BUTTON", label: "Pintu", value: 0, unit: "" },
      serial: ["0", "0", "0"],
      fault_pins: []
    },
    solution: "Ubah if (door = 1) menjadi if (door == 1).",
    explanation:
      "Tanda = tunggal adalah operator assignment yang mengisi nilai 1 ke variabel door sekaligus bernilai benar (true). Untuk membandingkan nilai di dalam if harus memakai ==.",
    hints: [
      "Lihat di Serial Monitor: nilai door selalu berubah jadi 1 walau tombol bernilai 0.",
      "Periksa operator di dalam kondisi if (door = 1), itu bukan perbandingan."
    ],
    accepted_fixes: [
      "pakai == bukan = di if",
      "if (door == 1)",
      "operator assignment = harusnya perbandingan ==",
      "kurang satu tanda sama dengan di if"
    ],
    keywords: ["==", "sama dengan dua", "assignment", "perbandingan"]
  },
  {
    difficulty: "hard",
    title: "Serial Monitor Bahasa Alien",
    story:
      "Kak Dina bikin sensor parkir motor di garasi. Lampu indikator bekerja normal, tapi tulisan di Serial Monitor malah keluar simbol acak.",
    code: [
      "const int TRIG_ECHO = 5;",
      "const int LED_GREEN = 12;",
      "",
      "void setup() {",
      "  pinMode(LED_GREEN, OUTPUT);",
      "  Serial.begin(4800);",
      "}",
      "",
      "void loop() {",
      "  int dist = pulseIn(TRIG_ECHO, HIGH) / 58;",
      "  Serial.print(\"Jarak: \");",
      "  Serial.println(dist);",
      "  if (dist > 30) {",
      "    digitalWrite(LED_GREEN, HIGH);",
      "  } else {",
      "    digitalWrite(LED_GREEN, LOW);",
      "  }",
      "  delay(250);",
      "}"
    ].join("\n"),
    bug_line: 6,
    board_fault: {
      status: "fault",
      wiring: { led_red: null, led_green: "12", buzzer: null, sensor: "5" },
      leds: { red: "off", green: "on" },
      buzzer: "off",
      sensor: { type: "ULTRASONIC", label: "Jarak", value: 45, unit: "cm" },
      serial: ["x?#@9!~", "q$%7&*", "m!@^4#"],
      fault_pins: ["5"]
    },
    board_fixed: {
      status: "fixed",
      wiring: { led_red: null, led_green: "12", buzzer: null, sensor: "5" },
      leds: { red: "off", green: "on" },
      buzzer: "off",
      sensor: { type: "ULTRASONIC", label: "Jarak", value: 45, unit: "cm" },
      serial: ["Jarak: 45", "Jarak: 45", "Jarak: 45"],
      fault_pins: []
    },
    solution: "Ubah Serial.begin(4800); menjadi Serial.begin(9600); agar baud rate cocok.",
    explanation:
      "Serial Monitor di komputer membaca data pada kecepatan standar 9600 bps, sedangkan sketch mengirim di 4800 bps. Ketidakcocokan baud rate ini membuat karakter yang terbaca menjadi acak.",
    hints: [
      "Lampu dan sensor baik-baik saja, masalahnya hanya pada komunikasi teks ke komputer.",
      "Cek kecepatan baud rate di Serial.begin() pada fungsi setup()."
    ],
    accepted_fixes: [
      "ganti Serial.begin(4800) ke Serial.begin(9600)",
      "baud rate harus 9600",
      "Serial.begin(9600);",
      "baud rate salah bukan 4800"
    ],
    keywords: ["9600", "baud", "serial.begin"]
  }
];

const FALLBACK_CASES = RAW_FALLBACK_CASES.map((raw) => ({
  ...validateAndNormalizeCase(raw),
  difficulty: raw.difficulty,
  keywords: raw.keywords
}));

/**
 * Picks a fallback case matching the requested difficulty, avoiding previousTitles when possible.
 * @param {"easy"|"medium"|"hard"} difficulty
 * @param {string[]} previousTitles
 * @returns {object}
 */
export function pickFallbackCase(difficulty, previousTitles = []) {
  const pool = FALLBACK_CASES.filter((c) => c.difficulty === difficulty);
  const candidates = pool.length > 0 ? pool : FALLBACK_CASES;

  const previousSet = new Set(previousTitles.map((t) => t.trim().toLowerCase()));
  const unseen = candidates.filter((c) => !previousSet.has(c.title.toLowerCase()));
  const finalPool = unseen.length > 0 ? unseen : candidates;

  const picked = finalPool[Math.floor(Math.random() * finalPool.length)];
  return {
    ...picked,
    board_fault: structuredClone(picked.board_fault),
    board_fixed: structuredClone(picked.board_fixed),
    hints: [...picked.hints],
    accepted_fixes: [...picked.accepted_fixes],
    keywords: [...picked.keywords]
  };
}

/**
 * Evaluates a player's answer offline using normalized keyword matching.
 * @param {object} caseData
 * @param {string} answer
 * @returns {{ is_correct: boolean, feedback: string }}
 */
export function evaluateFallbackAnswer(caseData, answer) {
  const normalized = String(answer)
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

  const keywords = Array.isArray(caseData.keywords)
    ? caseData.keywords
    : caseData.accepted_fixes.map((fix) => fix.toLowerCase());

  const matched = keywords.some((kw) => {
    const cleanKw = String(kw).toLowerCase().replace(/\s+/g, " ").trim();
    return cleanKw.length > 0 && normalized.includes(cleanKw);
  });

  if (matched) {
    return {
      is_correct: true,
      feedback: "Mantap! Jawaban kamu tepat mengarah ke akar masalahnya."
    };
  }

  return {
    is_correct: false,
    feedback:
      "Belum tepat nih. Coba perhatikan lagi baris kode dan perilaku komponen di papan."
  };
}
