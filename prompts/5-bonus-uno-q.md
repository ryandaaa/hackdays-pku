# Prompt E — Bonus: Arduino UNO Q ikut bereaksi

Salin seluruh isi file ini ke AI coding agent kamu yang dibuka di root repo.

---

Kamu mengerjakan bagian **bonus UNO Q** untuk game hackathon "Fix the Circuit!". Baca `PRD.md` sampai habis dulu, terutama bagian 5.2 (`GET /api/last-result`) dan 11.

Ini bonus. Game utama jangan pernah menunggu bagian ini. Batas keras: kalau pukul 14:30 WIB matriks LED belum bereaksi terhadap game, berhenti dan laporkan apa yang sudah dicoba.

## File milikmu

Semua di folder `uno-q/`. Jangan ubah file lain. Kalau endpoint server bermasalah, laporkan ke A.

## Langkah 0 — cek board (boleh dikerjakan sekarang juga, maksimal 15 menit)

1. Install Arduino App Lab di laptop dari situs resmi Arduino. Colok UNO Q ke laptop pakai kabel USB-C.
2. Ikuti setup pertama App Lab (nama board, Wi-Fi, update kalau diminta).
3. Jalankan salah satu contoh bawaan App Lab yang memakai matriks LED. Pastikan matriksnya menyala.
4. Di terminal laptop: `adb devices`. Kalau perintahnya belum ada, install dulu (Debian/Ubuntu: `sudo apt install adb`). Catat apakah board muncul di daftar.

Tulis hasilnya di `uno-q/NOTES.md`: versi App Lab, board terdeteksi atau tidak, `adb devices` muncul atau tidak. Kalau langkah 3 gagal setelah 15 menit, berhenti dan kabari tim.

## Langkah 1 — App untuk board (mulai 13:30)

Sebelum menulis kode, buka dokumentasi resmi UNO Q dan App Lab (https://docs.arduino.cc, cari "UNO Q" dan "App Lab"), lalu salin pola dari contoh bawaan yang tadi jalan. Jangan menebak nama library atau fungsi. Yang perlu dicek di dokumentasi:
- struktur folder sebuah App (bagian Python dan bagian sketch);
- cara Python memanggil fungsi di sketch lewat Bridge;
- cara sketch menggambar di matriks LED 8×13.

Buat App di `uno-q/fix-the-circuit-app/` dengan struktur yang diminta App Lab:

Sketch (sisi mikrokontroler):
- Fungsi `show(state)` yang bisa dipanggil dari Python, untuk menggambar di matriks:
  - `fixed`: tanda centang ✓
  - `wrong`: tanda silang ✗, kedip 3×
  - `loading`: titik berjalan dari kiri ke kanan sampai state berikutnya datang
  - `fault`: wajah datar (dua mata, mulut garis lurus)
  - `idle`: kosong, atau satu titik redup di tengah
- Gambar-gambar itu ditulis sebagai array 8×13 di kode, dengan komentar ASCII art di atasnya supaya mudah diperiksa.

Python (sisi Linux):
- Satu variabel di bagian paling atas: `SERVER_URL = "http://localhost:3000"`.
- Setiap 0,5 detik, baca `SERVER_URL + "/api/last-result"` dengan `urllib.request` (standard library, tanpa install apa pun), timeout 2 detik.
- Kalau `seq` berbeda dari sebelumnya, panggil `show(state)` di sketch lewat Bridge.
- Kalau server tidak bisa dihubungi, tampilkan `idle` dan coba lagi, jangan crash. Cetak status koneksi hanya saat berubah, supaya log tidak penuh.

## Langkah 2 — sambungkan ke laptop

Coba urutan ini, berhenti di yang pertama berhasil:
1. Kabel USB-C: di laptop jalankan `adb reverse tcp:3000 tcp:3000`. `SERVER_URL` tetap `http://localhost:3000`. Tes dari board: `adb shell`, lalu `curl -s localhost:3000/api/last-result` (atau pakai Python kalau `curl` tidak ada).
2. Wi-Fi: laptop dan board di jaringan yang sama (pakai hotspot HP kalau Wi-Fi venue memblokir). Cari IP laptop (`ip -4 addr`), set `SERVER_URL = "http://<IP laptop>:3000"`, dan pastikan firewall laptop tidak memblokir port 3000.

Tulis jalur yang berhasil beserta perintah persisnya di `uno-q/NOTES.md`, supaya saat demo tinggal diulang.

## Cara mengetes

1. `npm start` di laptop, lalu jalankan App di board lewat App Lab.
2. Buka game di `localhost:3000`, mulai satu kasus → matriks menampilkan titik berjalan, lalu wajah datar.
3. Jawab salah → ✗ kedip. Jawab salah lagi → ✗ kedip lagi (karena `seq` naik).
4. Jawab benar → ✓.
5. Matikan server → matriks kembali `idle` dalam beberapa detik. Nyalakan lagi → board tersambung sendiri tanpa di-restart.

Selesai kalau kelima langkah di atas berhasil dan `uno-q/NOTES.md` berisi langkah demo yang bisa diulang dari nol dalam 2 menit.
