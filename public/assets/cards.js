// Component and concept cards for the "Bantu aku" hints (PRD 13.4). Hand-written, not AI:
// these must stay technically correct for an Arduino UNO.
export const CARDS = {
  LED: {
    title: "LED",
    body: "Lampu kecil yang hanya menyala kalau arusnya searah. Kaki panjang (anoda, +) ke pin Arduino, kaki pendek (katoda, sisi bibir yang datar) ke GND lewat resistor 220 Ω. Pin LED di kode diatur dengan pinMode(pin, OUTPUT).",
    tip: "Cocokkan nomor di baris const int LED = … dengan pin tempat kabelnya dicolok.",
  },
  BUZZER: {
    title: "Buzzer aktif",
    body: "Pengeras bunyi kecil: diberi HIGH langsung berbunyi, LOW diam. Kaki + ke pin digital, kaki − ke GND. Buzzer aktif juga berkutub, jadi jangan terbalik.",
    tip: "Cari baris digitalWrite(BUZZER, HIGH) untuk tahu pin mana yang dipakai kode.",
  },
  SERVO: {
    title: "Servo SG90",
    body: "Motor kecil yang bisa diputar ke sudut tertentu (0–180°). Tiga kabel: cokelat = GND, merah = 5V, oranye = sinyal. Kabel sinyal harus ke pin PWM bertanda ~. Di kode: servo.attach(pin) lalu servo.write(sudut).",
    tip: "Lihat angka di servo.attach(…): itu pin yang harus dipakai kabel oranye.",
  },
  FAN: {
    title: "Kipas (motor DC + driver)",
    body: "Motor DC butuh arus besar, jadi jangan disambung langsung ke pin Arduino. Pakai modul driver atau transistor; pin Arduino hanya mengirim sinyal ke driver. Kecepatan diatur dengan analogWrite(pin, 0–255) di pin PWM.",
    tip: "analogWrite hanya bekerja penuh di pin bertanda ~ (3, 5, 6, 9, 10, 11).",
  },
  LDR: {
    title: "Sensor cahaya (LDR)",
    body: "Hambatannya berubah sesuai terang-gelap. Dipasang bersama resistor sebagai pembagi tegangan, lalu dibaca dengan analogRead() dan menghasilkan angka 0–1023. Karena itu kabelnya harus ke pin analog A0–A5.",
    tip: "Cari analogRead(…) di kode: pin di dalam kurung harus sama dengan colokan sensornya.",
  },
  POT: {
    title: "Potensiometer",
    body: "Tombol putar yang mengubah tegangan. Kaki tengah ke pin analog A0–A5, dua kaki pinggir ke 5V dan GND. Dibaca dengan analogRead() menjadi 0–1023. Di game ini juga dipakai untuk sensor hujan.",
    tip: "Nilai analog hanya terbaca di pin berawalan A.",
  },
  TEMP: {
    title: "Sensor suhu (LM35)",
    body: "Sensor dengan tiga kaki: 5V, keluaran, GND. Keluarannya tegangan yang naik 10 mV setiap 1 °C, dibaca dengan analogRead() di pin A0–A5 lalu dihitung jadi derajat Celsius.",
    tip: "Kalau kode memakai analogRead(A1), kaki keluaran harus di A1.",
  },
  BUTTON: {
    title: "Tombol tekan",
    body: "Saklar sederhana yang dibaca dengan digitalRead(): HIGH atau LOW. Dicolok ke pin digital. Supaya tidak 'mengambang', pakai resistor atau pinMode(pin, INPUT_PULLUP), sehingga saat ditekan terbaca LOW.",
    tip: "Cocokkan pin di digitalRead(…) dengan colokan tombolnya.",
  },
  PIR: {
    title: "Sensor gerak (PIR)",
    body: "Mendeteksi gerakan orang atau hewan. Keluarannya digital: HIGH kalau ada gerakan, LOW kalau tidak. Kaki OUT ke pin digital, dibaca dengan digitalRead().",
    tip: "Sensor ini digital, jadi tidak perlu pin A0–A5.",
  },
  PWM: {
    title: "Pin PWM (~)",
    body: "Pin bertanda ~ (di UNO: 3, 5, 6, 9, 10, 11) bisa menyalakan-mematikan sangat cepat sehingga terasa 'setengah nyala'. Dipakai analogWrite() untuk kecepatan motor dan kecerahan, dan servo butuh sinyal seperti ini. Di pin biasa, servo dan kipas tidak bekerja benar.",
    tip: "Saat memegang kabel servo atau kipas, pilih pin yang labelnya diawali ~.",
  },
  ANALOG: {
    title: "Pin analog (A0–A5)",
    body: "Sensor seperti LDR, potensiometer, dan LM35 menghasilkan tegangan yang berubah-ubah, bukan sekadar nyala/mati. Tegangan itu hanya bisa dibaca analogRead() di pin A0–A5 (angka 0–1023). Pin digital 2–13 hanya mengenal HIGH dan LOW.",
    tip: "Kode memakai analogRead? Kabel sensornya harus ke pin berawalan A.",
  },
  POLARITY: {
    title: "Polaritas (+ dan −)",
    body: "Beberapa komponen punya kutub, misalnya LED dan buzzer aktif. Kalau + dan − tertukar, komponen tidak bekerja walaupun kabel dan kodenya benar. Pada LED, kaki panjang adalah +, dan sisi bibir yang datar adalah −.",
    tip: "Klik LED lalu 'Putar' untuk membalik arah pemasangannya.",
  },
};
