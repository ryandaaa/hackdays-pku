# Handoff — 28 Nov 2026, ± 14:05 WIB

Status `main`: versi 3.0 lengkap (PR #1–#12 sudah di-merge). Mode rakit 3D + Gemini + servo/kipas + bantuan 3 tingkat + board UNO Q. Fitur dibekukan 15:00, submit MLH sebelum 16:00.

## Sisa pekerjaan (urut prioritas)

1. **Submit ke MLH (wajib, sebelum 15:45)**: event "Hack Days in Pekanbaru", daftar ke kategori "Best Use of the Google Gemini API". Butuh: repo publik (ubah visibility repo di GitHub), README, screenshot, video demo 1–2 menit. Lewat DevRelay MCP (skill `devrelay-mlh-submissions`), tanyakan setiap jawaban ke pemilik akun, jangan dikarang.
2. **README** (`README.md`, milik A): tambahkan fitur 3.0, cara main, bagian "How we use Gemini" (buat kasus, nilai rangkaian/feedback, catatan hint), dan board Arduino UNO Q (`uno-q/NOTES.md`).
3. **Performa papan** (`public/js/board.js`): macet besar sudah hilang, tapi saat kamera diputar masih ada jeda ± 300 ms beberapa kali. Dugaan: sampah memori ± 14 MB/detik dari loop animasi latar (`ambientAlive`); `setPaused(true)` → 0 MB/detik. Alat ukur: `window.__ftcBoard.benchmark(n)`, `__ftcBoard._debug` (renderer/scene). Ukur hanya di tab yang aktif dan jendela di depan (tab latar belakang diperlambat browser).
4. **A** (`server/`): variasi kasus kurang (kasus sedang selalu kipas pin 7 + sensor A0) → undi campuran komponen di server; `note` hint level 2 selalu `null`.
5. **C** (`public/js/game.js`): Reset setelah jawaban salah harus kembali ke rangkaian asli kasus; progres jangan tertulis dua kali di feedback.
6. **F** (`public/css/overrides.css`): set `#board-root { --board-inset-left: <lebar panel kiri>px }` (0 saat panel dilipat/Mode Bersih) supaya meja 3D tidak tertutup panel.

## Cara menjalankan

- `npm ci && npm start` → http://localhost:3000. `.env` (tidak di-commit): `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-3.6-flash`, `GAME_MODE=wiring` (`text` = pengaman mode ketik).
- Board UNO Q: lihat `uno-q/NOTES.md` (Wi-Fi ke IP laptop 192.168.1.92:3000, cadangan USB lewat `adb reverse` + `usb_relay.py`).

## Aturan tim
- Kerja di branch sendiri, buka PR; jangan `git push --force` ke `main`.
- Commit tanpa baris `Co-Authored-By`/atribusi AI.
- Kontrak data di `PRD.md` bagian 5, 12, 13.
