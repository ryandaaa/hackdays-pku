# UNO Q — catatan langkah (diuji 28 Nov 2026, 12:20 WIB)

Board: Arduino UNO Q "telorgulung", Debian 13, Python 3.13, `arduino-app-cli` sudah terpasang.
App Lab desktop TIDAK diperlukan: semua lewat `adb` dari laptop.

## Yang sudah terbukti jalan
- Board terdeteksi lewat USB-C (`adb devices`) setelah ± 1 menit booting.
- App `fix-the-circuit` terkompilasi, ter-flash, dan jalan (`✓ App "fix-the-circuit" started successfully`).
- Python di board membaca `/api/last-result` dari laptop lewat Wi-Fi (`http://192.168.1.92:3000`).
- Jalur cadangan USB: container → `usb_relay.py` (port 3001 di board) → `adb reverse` → laptop.

## Penting
- Python App jalan di dalam container docker, jadi `localhost` di sana BUKAN localhost board. Karena itu jalur USB butuh `usb_relay.py`.
- `adb shell` membawa `TMPDIR=/data/local/tmp` (gaya Android) yang tidak ada di board. Selalu awali perintah `arduino-app-cli` dengan `export TMPDIR=/tmp;`.
- Kalau IP laptop berubah (ganti Wi-Fi/hotspot), ubah `SERVER_URLS` di `fix-the-circuit/python/main.py`, push, lalu restart App.

## Langkah demo dari nol (± 2 menit)
1. Colok board ke laptop pakai USB-C, tunggu ± 1 menit sampai `adb devices` menampilkan board.
2. Di laptop: `npm start` (server game di port 3000).
3. Pastikan IP laptop masih sama: `ip -4 addr | grep 192.168`. Kalau beda, lihat bagian "Penting".
4. Jalur USB (cadangan, aman dilakukan selalu):
   ```bash
   adb reverse tcp:3000 tcp:3000
   adb push uno-q/usb_relay.py /home/arduino/usb_relay.py
   adb shell 'cd /home/arduino && nohup python3 ./usb_relay.py >/tmp/usb_relay.log 2>&1 </dev/null &'
   # perintah terakhir bisa menggantung: tekan Ctrl+C, relay tetap jalan
   ```
5. Kirim versi terbaru App (hanya kalau ada perubahan) lalu jalankan:
   ```bash
   adb push uno-q/fix-the-circuit/python/main.py /home/arduino/ArduinoApps/fix-the-circuit/python/main.py
   adb push uno-q/fix-the-circuit/sketch/. /home/arduino/ArduinoApps/fix-the-circuit/sketch/
   adb shell 'export TMPDIR=/tmp; arduino-app-cli app restart user:fix-the-circuit'
   ```
6. Cek: `adb shell 'export TMPDIR=/tmp; arduino-app-cli app logs user:fix-the-circuit' | tail -3` harus berisi `game server: http://... online`.

## Gambar di matriks
| state server | matriks |
|---|---|
| `idle` | satu titik di tengah |
| `loading` | garis 3 titik berjalan |
| `fault` | wajah datar + titik sisa nyawa di baris bawah |
| `wrong` | ✗ kedip 3×, lalu tiga hati (hati yang hilang tinggal satu titik) |
| `gameover` | hati kosong kedip, ledakan cincin, lalu wajah mati (mata ×) |
| `fixed` | ✓ |

Gambar diubah di `uno-q/make_frames.py` (ASCII art), lalu `python3 uno-q/make_frames.py` untuk membuat ulang `sketch/frames.h`.
