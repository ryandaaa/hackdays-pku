import {
  validateAndNormalizeCase,
  validateAndNormalizeWiringCase
} from "./gemini.js";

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
      '  Serial.print("Jarak: ");',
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

const RAW_WIRING_FALLBACK_CASES = [
  {
    difficulty: "easy",
    title: "Lampu Teras Bu Rina Mati Total",
    story:
      "Bu Rina baru merakit lampu indikator teras memakai LED merah, tapi waktu dinyalakan lampunya tetap mati padahal kodenya sudah benar.",
    code: [
      "const int LED_RED = 13;",
      "",
      "void setup() {",
      "  pinMode(LED_RED, OUTPUT);",
      "  Serial.begin(9600);",
      "}",
      "",
      "void loop() {",
      "  digitalWrite(LED_RED, HIGH);",
      '  Serial.println("Teras: ON");',
      "  delay(500);",
      "}"
    ].join("\n"),
    board_fault: {
      status: "fault",
      wiring: {
        led_red: "12",
        led_green: null,
        buzzer: null,
        sensor: null,
        servo: null,
        fan: null
      },
      leds: { red: "off", green: "off" },
      led_polarity: { red: "normal", green: "normal" },
      buzzer: "off",
      sensor: null,
      servo: null,
      fan: "off",
      roles: { led_red: "Lampu teras" },
      serial: ["Teras: ON", "Teras: ON"],
      fault_pins: ["12"]
    },
    board_fixed: {
      status: "fixed",
      wiring: {
        led_red: "13",
        led_green: null,
        buzzer: null,
        sensor: null,
        servo: null,
        fan: null
      },
      leds: { red: "on", green: "off" },
      led_polarity: { red: "normal", green: "normal" },
      buzzer: "off",
      sensor: null,
      servo: null,
      fan: "off",
      roles: { led_red: "Lampu teras" },
      serial: ["Teras: ON", "Teras: ON"],
      fault_pins: []
    },
    faults: [{ type: "WRONG_PIN", component: "led_red" }],
    solution: "Pindahkan kabel LED merah dari pin 12 ke pin 13 sesuai kode.",
    explanation:
      "Kode mengirim sinyal HIGH ke pin 13, tetapi kabel LED merah malah tercolok di pin 12 sehingga arus tidak pernah sampai ke LED.",
    hints: [
      "Periksa apakah kabel LED merah sudah tercolok ke pin yang ditulis di baris 1 kode.",
      "LED merah sekarang terpasang di pin yang salah; pindahkan ke nomor pin yang dipakai LED_RED."
    ]
  },
  {
    difficulty: "easy",
    title: "Lampu Garasi Pak Budi Padam",
    story:
      "Pak Budi merakit lampu tanda garasi dengan LED merah di pin 13. Kabelnya sudah rapi, tapi LED tidak mau menyala sama sekali.",
    code: [
      "const int LED_RED = 13;",
      "",
      "void setup() {",
      "  pinMode(LED_RED, OUTPUT);",
      "  Serial.begin(9600);",
      "}",
      "",
      "void loop() {",
      "  digitalWrite(LED_RED, HIGH);",
      '  Serial.println("Garasi: ON");',
      "  delay(500);",
      "}"
    ].join("\n"),
    board_fault: {
      status: "fault",
      wiring: {
        led_red: "13",
        led_green: null,
        buzzer: null,
        sensor: null,
        servo: null,
        fan: null
      },
      leds: { red: "off", green: "off" },
      led_polarity: { red: "reversed", green: "normal" },
      buzzer: "off",
      sensor: null,
      servo: null,
      fan: "off",
      roles: { led_red: "Lampu garasi" },
      serial: ["Garasi: ON", "Garasi: ON"],
      fault_pins: ["13"]
    },
    board_fixed: {
      status: "fixed",
      wiring: {
        led_red: "13",
        led_green: null,
        buzzer: null,
        sensor: null,
        servo: null,
        fan: null
      },
      leds: { red: "on", green: "off" },
      led_polarity: { red: "normal", green: "normal" },
      buzzer: "off",
      sensor: null,
      servo: null,
      fan: "off",
      roles: { led_red: "Lampu garasi" },
      serial: ["Garasi: ON", "Garasi: ON"],
      fault_pins: []
    },
    faults: [{ type: "LED_REVERSED", component: "led_red" }],
    solution: "Putar LED merah ke posisi normal agar kaki anoda dan katoda tidak terbalik.",
    explanation:
      "LED hanya menghantarkan arus satu arah dari anoda ke katoda. Karena LED merah terpasang terbalik, lampu tetap padam walau pin 13 sudah HIGH.",
    hints: [
      "Nomor pin kabel sudah cocok dengan kode, coba perhatikan arah pemasangan komponen LED-nya.",
      "LED merah terpasang terbalik — klik LED tersebut lalu putar polaritasnya."
    ]
  },
  {
    difficulty: "easy",
    title: "Pintu Kandang Ayam Kak Dedi Diam",
    story:
      "Kak Dedi membuat penggerak pintu kandang otomatis memakai motor servo dan lampu hijau, tapi saat dihidupkan lengan servo tidak bergerak membuka.",
    code: [
      "#include <Servo.h>",
      "const int SERVO_PIN = 9;",
      "const int LED_GREEN = 12;",
      "Servo pintu;",
      "",
      "void setup() {",
      "  pintu.attach(SERVO_PIN);",
      "  pinMode(LED_GREEN, OUTPUT);",
      "}",
      "",
      "void loop() {",
      "  pintu.write(90);",
      "  digitalWrite(LED_GREEN, HIGH);",
      "  delay(500);",
      "}"
    ].join("\n"),
    board_fault: {
      status: "fault",
      wiring: {
        led_red: null,
        led_green: "12",
        buzzer: null,
        sensor: null,
        servo: "10",
        fan: null
      },
      leds: { red: "off", green: "on" },
      led_polarity: { red: "normal", green: "normal" },
      buzzer: "off",
      sensor: null,
      servo: { angle: 0 },
      fan: "off",
      roles: { led_green: "Status buka", servo: "Pintu kandang" },
      serial: [],
      fault_pins: ["10"]
    },
    board_fixed: {
      status: "fixed",
      wiring: {
        led_red: null,
        led_green: "12",
        buzzer: null,
        sensor: null,
        servo: "9",
        fan: null
      },
      leds: { red: "off", green: "on" },
      led_polarity: { red: "normal", green: "normal" },
      buzzer: "off",
      sensor: null,
      servo: { angle: 90 },
      fan: "off",
      roles: { led_green: "Status buka", servo: "Pintu kandang" },
      serial: [],
      fault_pins: []
    },
    faults: [{ type: "WRONG_PIN", component: "servo" }],
    solution: "Pindahkan kabel servo dari pin 10 ke pin 9 sesuai SERVO_PIN di kode.",
    explanation:
      "Program mengirim sinyal servo ke pin 9, sedangkan kabel servo masih tertancap di pin 10. Memindahkannya ke pin 9 membuat pintu kandang bergerak ke sudut 90 derajat.",
    hints: [
      "Lampu hijau sudah menyala normal, jadi periksa sambungan kabel motor servonya.",
      "Cek nilai SERVO_PIN pada baris 2 kode dan pindahkan kabel servo ke pin tersebut."
    ]
  },
  {
    difficulty: "medium",
    title: "Lampu Taman Kak Sari Redup",
    story:
      "Kak Sari merakit lampu taman otomatis dengan sensor cahaya LDR dan LED merah. Anehnya nilai cahaya di Serial Monitor tidak berubah wajar.",
    code: [
      "const int LDR_PIN = A0;",
      "const int LED_RED = 13;",
      "",
      "void setup() {",
      "  pinMode(LED_RED, OUTPUT);",
      "  Serial.begin(9600);",
      "}",
      "",
      "void loop() {",
      "  int light = analogRead(LDR_PIN);",
      "  Serial.println(light);",
      "  if (light < 400) {",
      "    digitalWrite(LED_RED, HIGH);",
      "  } else {",
      "    digitalWrite(LED_RED, LOW);",
      "  }",
      "  delay(200);",
      "}"
    ].join("\n"),
    board_fault: {
      status: "fault",
      wiring: {
        led_red: "13",
        led_green: null,
        buzzer: null,
        sensor: "7",
        servo: null,
        fan: null
      },
      leds: { red: "off", green: "off" },
      led_polarity: { red: "normal", green: "normal" },
      buzzer: "off",
      sensor: { type: "LDR", label: "Cahaya", value: 220, unit: "" },
      servo: null,
      fan: "off",
      roles: { led_red: "Lampu taman", sensor: "Sensor cahaya" },
      serial: ["1023", "1023", "1023"],
      fault_pins: ["7"]
    },
    board_fixed: {
      status: "fixed",
      wiring: {
        led_red: "13",
        led_green: null,
        buzzer: null,
        sensor: "A0",
        servo: null,
        fan: null
      },
      leds: { red: "on", green: "off" },
      led_polarity: { red: "normal", green: "normal" },
      buzzer: "off",
      sensor: { type: "LDR", label: "Cahaya", value: 220, unit: "" },
      servo: null,
      fan: "off",
      roles: { led_red: "Lampu taman", sensor: "Sensor cahaya" },
      serial: ["220", "222", "219"],
      fault_pins: []
    },
    faults: [{ type: "ANALOG_ON_DIGITAL", component: "sensor" }],
    solution: "Pindahkan kabel sensor LDR dari pin digital 7 ke pin analog A0.",
    explanation:
      "Kode membaca sensor cahaya menggunakan analogRead(A0), sedangkan kabel sensor malah tercolok di pin digital 7. Memindahkan kabel ke A0 membuat pembacaan cahaya kembali akurat.",
    hints: [
      "Cek kabel sensor cahaya di papan — apakah sudah masuk ke deretan pin analog?",
      "Kode membaca sensor dari pin analog A0, bukan pin digital."
    ]
  },
  {
    difficulty: "medium",
    title: "Bel Pintu Bang Anton Hening",
    story:
      "Bang Anton merakit bel pintu dengan LED hijau dan buzzer. Waktu tombol ditekan, suara bel tidak muncul saat lampu harusnya menyala.",
    code: [
      "const int LED_GREEN = 12;",
      "const int BUZZER = 8;",
      "",
      "void setup() {",
      "  pinMode(LED_GREEN, OUTPUT);",
      "  pinMode(BUZZER, OUTPUT);",
      "  Serial.begin(9600);",
      "}",
      "",
      "void loop() {",
      "  digitalWrite(LED_GREEN, HIGH);",
      "  digitalWrite(BUZZER, HIGH);",
      '  Serial.println("Tamu datang!");',
      "  delay(500);",
      "}"
    ].join("\n"),
    board_fault: {
      status: "fault",
      wiring: {
        led_red: null,
        led_green: "8",
        buzzer: "12",
        sensor: null,
        servo: null,
        fan: null
      },
      leds: { red: "off", green: "blink" },
      led_polarity: { red: "normal", green: "normal" },
      buzzer: "off",
      sensor: null,
      servo: null,
      fan: "off",
      roles: { led_green: "Lampu tamu", buzzer: "Bel pintu" },
      serial: ["Tamu datang!", "Tamu datang!"],
      fault_pins: ["8", "12"]
    },
    board_fixed: {
      status: "fixed",
      wiring: {
        led_red: null,
        led_green: "12",
        buzzer: "8",
        sensor: null,
        servo: null,
        fan: null
      },
      leds: { red: "off", green: "on" },
      led_polarity: { red: "normal", green: "normal" },
      buzzer: "beep",
      sensor: null,
      servo: null,
      fan: "off",
      roles: { led_green: "Lampu tamu", buzzer: "Bel pintu" },
      serial: ["Tamu datang!", "Tamu datang!"],
      fault_pins: []
    },
    faults: [{ type: "SWAPPED", component: "led_green,buzzer" }],
    solution: "Tukar kabel LED hijau dan buzzer agar LED hijau di pin 12 dan buzzer di pin 8.",
    explanation:
      "Kabel LED hijau dan buzzer terpasang saling tertukar antara pin 8 dan pin 12. Menukar keduanya kembali sesuai definisi di kode membuat indikator dan bel bekerja normal.",
    hints: [
      "Bandingkan posisi kabel LED hijau dan buzzer dengan dua baris konstanta di atas kode.",
      "Kedua komponen itu memakai pin yang benar, tapi posisinya saling tertukar."
    ]
  },
  {
    difficulty: "medium",
    title: "Palang Parkir Otomatis Pak RT Macet",
    story:
      "Pak RT memasang palang parkir dengan servo, tombol masuk, dan lampu merah. Saat tombol ditekan, palang parkir tetap diam tidak mau terangkat.",
    code: [
      "#include <Servo.h>",
      "const int BTN_PIN = 2;",
      "const int LED_RED = 13;",
      "const int SERVO_PIN = 9;",
      "Servo palang;",
      "",
      "void setup() {",
      "  pinMode(BTN_PIN, INPUT);",
      "  pinMode(LED_RED, OUTPUT);",
      "  palang.attach(SERVO_PIN);",
      "}",
      "",
      "void loop() {",
      "  if (digitalRead(BTN_PIN) == HIGH) {",
      "    palang.write(90);",
      "    digitalWrite(LED_RED, LOW);",
      "  } else {",
      "    palang.write(0);",
      "    digitalWrite(LED_RED, HIGH);",
      "  }",
      "  delay(100);",
      "}"
    ].join("\n"),
    board_fault: {
      status: "fault",
      wiring: {
        led_red: "13",
        led_green: null,
        buzzer: null,
        sensor: "2",
        servo: "7",
        fan: null
      },
      leds: { red: "on", green: "off" },
      led_polarity: { red: "normal", green: "normal" },
      buzzer: "off",
      sensor: { type: "BUTTON", label: "Tombol masuk", value: 1, unit: "" },
      servo: { angle: 0 },
      fan: "off",
      roles: {
        led_red: "Lampu tunggu",
        sensor: "Tombol masuk",
        servo: "Palang parkir"
      },
      serial: ["Tombol: 1"],
      fault_pins: ["7"]
    },
    board_fixed: {
      status: "fixed",
      wiring: {
        led_red: "13",
        led_green: null,
        buzzer: null,
        sensor: "2",
        servo: "9",
        fan: null
      },
      leds: { red: "off", green: "off" },
      led_polarity: { red: "normal", green: "normal" },
      buzzer: "off",
      sensor: { type: "BUTTON", label: "Tombol masuk", value: 1, unit: "" },
      servo: { angle: 90 },
      fan: "off",
      roles: {
        led_red: "Lampu tunggu",
        sensor: "Tombol masuk",
        servo: "Palang parkir"
      },
      serial: ["Tombol: 1"],
      fault_pins: []
    },
    faults: [{ type: "NOT_PWM", component: "servo" }],
    solution: "Pindahkan kabel servo palang parkir dari pin 7 ke pin PWM 9.",
    explanation:
      "Servo membutuhkan sinyal pulsa PWM agar bisa bergerak ke sudut yang diinginkan, sedangkan pin 7 bukan pin PWM dan berbeda dari SERVO_PIN = 9 di kode. Memindahkan kabel ke pin PWM 9 membuat palang terangkat.",
    hints: [
      "Motor servo tidak bisa sembarang pin digital — cari pin yang bertanda ~ (PWM) dan cocok dengan kode.",
      "Pin 7 bukan pin PWM; pindahkan kabel servo ke pin PWM yang tertulis di SERVO_PIN."
    ]
  },
  {
    difficulty: "hard",
    title: "Alarm Suhu Kulkas Pak Hendra",
    story:
      "Pak Hendra merakit alarm kulkas pakai sensor suhu, LED merah, dan buzzer. Saat kulkas panas, baik lampu maupun buzzer sama-sama tidak bereaksi.",
    code: [
      "const int TEMP_PIN = A1;",
      "const int LED_RED = 13;",
      "const int BUZZER = 8;",
      "",
      "void setup() {",
      "  pinMode(LED_RED, OUTPUT);",
      "  pinMode(BUZZER, OUTPUT);",
      "  Serial.begin(9600);",
      "}",
      "",
      "void loop() {",
      "  int raw = analogRead(TEMP_PIN);",
      "  Serial.println(raw);",
      "  if (raw > 600) {",
      "    digitalWrite(LED_RED, HIGH);",
      "    digitalWrite(BUZZER, HIGH);",
      "  } else {",
      "    digitalWrite(LED_RED, LOW);",
      "    digitalWrite(BUZZER, LOW);",
      "  }",
      "  delay(300);",
      "}"
    ].join("\n"),
    board_fault: {
      status: "fault",
      wiring: {
        led_red: "13",
        led_green: null,
        buzzer: "9",
        sensor: "A1",
        servo: null,
        fan: null
      },
      leds: { red: "off", green: "off" },
      led_polarity: { red: "reversed", green: "normal" },
      buzzer: "off",
      sensor: { type: "TEMP", label: "Suhu", value: 31, unit: "°C" },
      servo: null,
      fan: "off",
      roles: { led_red: "Lampu panas", buzzer: "Alarm kulkas", sensor: "Sensor suhu" },
      serial: ["640", "642", "641"],
      fault_pins: ["9", "13"]
    },
    board_fixed: {
      status: "fixed",
      wiring: {
        led_red: "13",
        led_green: null,
        buzzer: "8",
        sensor: "A1",
        servo: null,
        fan: null
      },
      leds: { red: "on", green: "off" },
      led_polarity: { red: "normal", green: "normal" },
      buzzer: "beep",
      sensor: { type: "TEMP", label: "Suhu", value: 31, unit: "°C" },
      servo: null,
      fan: "off",
      roles: { led_red: "Lampu panas", buzzer: "Alarm kulkas", sensor: "Sensor suhu" },
      serial: ["640", "642", "641"],
      fault_pins: []
    },
    faults: [
      { type: "WRONG_PIN", component: "buzzer" },
      { type: "LED_REVERSED", component: "led_red" }
    ],
    solution: "Pindahkan kabel buzzer ke pin 8 dan putar LED merah ke posisi normal.",
    explanation:
      "Ada dua kesalahan rakit: kabel buzzer salah colok di pin 9 (harusnya pin 8) dan LED merah terpasang terbalik sehingga tidak bisa menyala walau pin 13 sudah benar.",
    hints: [
      "Sensor suhu sudah terbaca normal di Serial Monitor, jadi fokus cek buzzer dan LED merah.",
      "Buzzer tercolok di pin yang salah, sementara LED merah polaritasnya terbalik."
    ]
  },
  {
    difficulty: "hard",
    title: "Alarm Jemuran Hujan Bu Dewi",
    story:
      "Bu Dewi bikin alarm jemuran hujan memakai sensor hujan, LED merah, dan buzzer. Waktu gerimis turun, pembacaan sensor ngaco dan alarmnya juga tidak beres.",
    code: [
      "const int RAIN_PIN = A2;",
      "const int LED_RED = 13;",
      "const int BUZZER = 8;",
      "",
      "void setup() {",
      "  pinMode(LED_RED, OUTPUT);",
      "  pinMode(BUZZER, OUTPUT);",
      "  Serial.begin(9600);",
      "}",
      "",
      "void loop() {",
      "  int rain = analogRead(RAIN_PIN);",
      "  Serial.println(rain);",
      "  if (rain > 500) {",
      "    digitalWrite(LED_RED, HIGH);",
      "    digitalWrite(BUZZER, HIGH);",
      "  } else {",
      "    digitalWrite(LED_RED, LOW);",
      "    digitalWrite(BUZZER, LOW);",
      "  }",
      "  delay(250);",
      "}"
    ].join("\n"),
    board_fault: {
      status: "fault",
      wiring: {
        led_red: "8",
        led_green: null,
        buzzer: "13",
        sensor: "4",
        servo: null,
        fan: null
      },
      leds: { red: "off", green: "off" },
      led_polarity: { red: "normal", green: "normal" },
      buzzer: "off",
      sensor: { type: "POT", label: "Hujan", value: 780, unit: "" },
      servo: null,
      fan: "off",
      roles: { led_red: "Lampu hujan", buzzer: "Sirine", sensor: "Sensor hujan" },
      serial: ["0", "0", "0"],
      fault_pins: ["4", "8", "13"]
    },
    board_fixed: {
      status: "fixed",
      wiring: {
        led_red: "13",
        led_green: null,
        buzzer: "8",
        sensor: "A2",
        servo: null,
        fan: null
      },
      leds: { red: "on", green: "off" },
      led_polarity: { red: "normal", green: "normal" },
      buzzer: "beep",
      sensor: { type: "POT", label: "Hujan", value: 780, unit: "" },
      servo: null,
      fan: "off",
      roles: { led_red: "Lampu hujan", buzzer: "Sirine", sensor: "Sensor hujan" },
      serial: ["780", "784", "779"],
      fault_pins: []
    },
    faults: [
      { type: "ANALOG_ON_DIGITAL", component: "sensor" },
      { type: "SWAPPED", component: "led_red,buzzer" }
    ],
    solution:
      "Pindahkan sensor hujan ke pin analog A2, lalu tukar kabel LED merah ke pin 13 dan buzzer ke pin 8.",
    explanation:
      "Sensor hujan analog tercolok di pin digital 4 sehingga analogRead(A2) membaca 0, dan kabel LED merah serta buzzer saling tertukar antara pin 8 dan 13.",
    hints: [
      "Perhatikan ketiga komponen: ada sensor analog yang masuk pin digital, dan dua output yang tertukar.",
      "Sensor harus di pin analog A2, sedangkan LED merah dan buzzer tertukar antara pin 13 dan 8."
    ]
  },
  {
    difficulty: "hard",
    title: "Exhaust Kamar Mandi Bu Lilis Mati",
    story:
      "Bu Lilis memasang kipas exhaust otomatis dengan sensor suhu dan lampu indikator panas. Saat ruangan pengap dan panas, kipas tidak mau berputar dan pembacaan suhu pun keliru.",
    code: [
      "const int TEMP_PIN = A1;",
      "const int FAN_PIN = 6;",
      "const int LED_RED = 13;",
      "",
      "void setup() {",
      "  pinMode(FAN_PIN, OUTPUT);",
      "  pinMode(LED_RED, OUTPUT);",
      "  Serial.begin(9600);",
      "}",
      "",
      "void loop() {",
      "  int raw = analogRead(TEMP_PIN);",
      "  Serial.println(raw);",
      "  if (raw > 620) {",
      "    analogWrite(FAN_PIN, 220);",
      "    digitalWrite(LED_RED, HIGH);",
      "  } else {",
      "    analogWrite(FAN_PIN, 0);",
      "    digitalWrite(LED_RED, LOW);",
      "  }",
      "  delay(250);",
      "}"
    ].join("\n"),
    board_fault: {
      status: "fault",
      wiring: {
        led_red: "13",
        led_green: null,
        buzzer: null,
        sensor: "A3",
        servo: null,
        fan: "7"
      },
      leds: { red: "off", green: "off" },
      led_polarity: { red: "normal", green: "normal" },
      buzzer: "off",
      sensor: { type: "TEMP", label: "Suhu", value: 33, unit: "°C" },
      servo: null,
      fan: "off",
      roles: {
        led_red: "Indikator panas",
        sensor: "Sensor suhu",
        fan: "Kipas exhaust"
      },
      serial: ["120", "118", "121"],
      fault_pins: ["7", "A3"]
    },
    board_fixed: {
      status: "fixed",
      wiring: {
        led_red: "13",
        led_green: null,
        buzzer: null,
        sensor: "A1",
        servo: null,
        fan: "6"
      },
      leds: { red: "on", green: "off" },
      led_polarity: { red: "normal", green: "normal" },
      buzzer: "off",
      sensor: { type: "TEMP", label: "Suhu", value: 33, unit: "°C" },
      servo: null,
      fan: "fast",
      roles: {
        led_red: "Indikator panas",
        sensor: "Sensor suhu",
        fan: "Kipas exhaust"
      },
      serial: ["660", "663", "661"],
      fault_pins: []
    },
    faults: [
      { type: "NOT_PWM", component: "fan" },
      { type: "WRONG_PIN", component: "sensor" }
    ],
    solution: "Pindahkan kipas exhaust ke pin PWM 6 dan sensor suhu ke pin analog A1.",
    explanation:
      "Kipas dikendalikan dengan analogWrite() sehingga membutuhkan pin PWM (pin 6, bukan pin 7), dan sensor suhu seharusnya masuk ke pin A1 sesuai kode agar nilai suhu terbaca benar.",
    hints: [
      "Periksa kipas dan sensor suhu: satu masuk ke pin yang tidak mendukung PWM, satu lagi salah nomor pin analog.",
      "Pindahkan kipas ke pin PWM 6 dan sensor suhu ke pin analog A1."
    ]
  }
];

const FALLBACK_CASES = RAW_FALLBACK_CASES.map((raw) => ({
  ...validateAndNormalizeCase(raw),
  kind: "text",
  difficulty: raw.difficulty,
  keywords: raw.keywords
}));

const WIRING_FALLBACK_CASES = RAW_WIRING_FALLBACK_CASES.map((raw) =>
  validateAndNormalizeWiringCase(raw, raw.difficulty)
);

/**
 * Picks a classic text-mode fallback case matching difficulty, avoiding previousTitles.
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
 * Picks a 3.0 wiring-mode fallback case matching difficulty, avoiding previousTitles.
 * @param {"easy"|"medium"|"hard"} difficulty
 * @param {string[]} previousTitles
 * @returns {object}
 */
export function pickWiringFallbackCase(difficulty, previousTitles = []) {
  const pool = WIRING_FALLBACK_CASES.filter((c) => c.difficulty === difficulty);
  const candidates = pool.length > 0 ? pool : WIRING_FALLBACK_CASES;

  const previousSet = new Set(previousTitles.map((t) => t.trim().toLowerCase()));
  const unseen = candidates.filter((c) => !previousSet.has(c.title.toLowerCase()));
  const finalPool = unseen.length > 0 ? unseen : candidates;

  const picked = finalPool[Math.floor(Math.random() * finalPool.length)];
  return {
    ...picked,
    board_fault: structuredClone(picked.board_fault),
    board_fixed: structuredClone(picked.board_fixed),
    faults: picked.faults.map((f) => ({ ...f })),
    hints: [...picked.hints]
  };
}

/**
 * Evaluates a player's text-mode answer offline using normalized keyword matching.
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

/**
 * Builds deterministic Indonesian fallback feedback for a wiring-mode attempt when Gemini is unavailable.
 * @param {{ isCorrect: boolean, progress: { correct: number, total: number } }} params
 * @returns {string}
 */
export function buildFallbackWiringFeedback({ isCorrect, progress }) {
  if (isCorrect) {
    return "Mantap! Semua sambungan kabel dan polaritas LED sudah sesuai kode.";
  }
  return `${progress.correct} dari ${progress.total} bagian sudah benar. Cocokkan lagi nomor pin dan arah LED dengan kodenya.`;
}
