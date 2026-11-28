# Prompt C — Game UI + Alur Permainan

Salin seluruh isi file ini ke AI coding agent kamu yang dibuka di root repo.

---

Kamu mengerjakan bagian **Game UI + alur permainan** untuk game hackathon "Fix the Circuit!". Baca `PRD.md` di root repo sampai habis dulu. Yang paling penting: bagian 2 (alur dan skor), 5.2 (API), 6 (kontrak frontend), 7 (aset), dan 8 (arah visual).

Kamu juga yang memimpin integrasi jam 13:30–14:15: menyambungkan papan dari B, backend dari A, dan aset dari D.

Batas waktu: game bisa dimainkan penuh dengan `?mock=1` paling lambat 13:30 WIB.

## File milikmu

`public/index.html`, `public/css/style.css`, `public/js/game.js`, `public/js/api.js`, `public/js/mock.js`. Jangan ubah file lain.

## Yang harus dibuat

`public/js/api.js`:
- Export `getHealth()`, `getCase({ difficulty, round, previousTitles })`, `evaluate({ caseId, answer, attempt })`, `reveal({ caseId })`. Ubah nama field ke snake_case sesuai PRD 5.2 saat mengirim. Response dikembalikan apa adanya (snake_case), jangan diubah bentuknya.
- `attempt` dihitung `game.js` per kasus: mulai 1, naik 1 setiap jawaban salah, kembali ke 1 di kasus baru.
- Kalau URL memuat `?mock=1`, semua fungsi memakai `mock.js` dengan jeda palsu 800–1500 ms (supaya layar loading ikut teruji).
- Error jaringan atau HTTP error → lempar `Error` dengan pesan Indonesia dari field `error`.

`public/js/mock.js`: minimal 3 kasus palsu (pakai contoh "Lampu Teras Nyala Siang" dari PRD 5.2 + 2 buatanmu) lengkap dengan BoardState fault dan fixed. Evaluasi mock: benar kalau jawaban memuat kata kunci tertentu, selain itu salah dengan hint.

`public/index.html` + `public/js/game.js` (state game di satu objek, tanpa framework):

1. Layar awal: `assets/logo.svg`, satu kalimat penjelasan, pilihan Mudah / Sedang / Sulit, tombol Mulai. Saat dibuka, panggil `getHealth()`. Kalau backend mati, tampilkan banner kecil "Server belum jalan" dan sarankan `?mock=1`.
2. Layar main:
   - HUD atas: skor, streak, ronde, 3 nyawa sebagai ikon sekring (`assets/icons/fuse-ok.svg`, `fuse-blown.svg`). Nyawa yang hilang berganti ke ikon sekring putus dengan animasi singkat.
   - Panel kasus: judul, cerita pelanggan, potongan kode dengan nomor baris (`--font-mono`), dan highlight sintaks sederhana buatan sendiri tanpa library (keyword, angka, string, komentar).
   - Papan 3D: `<div id="board-root">`, dipasang dengan `createBoard` dari `./board.js` (PRD 6). Tinggi ± 460 px di desktop, ± 320 px di HP (sudah termasuk serial monitor yang dibuat `board.js`; kamu tidak membuat serial monitor sendiri). Import map three.js dari PRD 6 wajib ada di `index.html` sebelum script module, salin persis.
   - Kalau `board.js` belum ada saat kamu mulai, buat stub sementara di dalam `game.js` (objek dengan lima method kosong yang mencetak ke console) dan pakai `import('./board.js').catch(...)`, supaya kamu tidak menunggu B.
   - Input jawaban: textarea 1–3 baris, maksimal 300 karakter dengan penghitung, `Enter` = kirim, `Shift+Enter` = baris baru. Tombol Kirim dan Nyerah.
   - Panel umpan balik: feedback, hint (kalau salah), dan penjelasan (kalau benar atau setelah nyerah), dengan warna `--fixed` / `--fault`.
3. Loading: saat menunggu `getCase`, panggil `board.setLoading(true)` dan tampilkan "Pelanggan berikutnya datang…". Tombol dimatikan supaya tidak terkirim dua kali.
4. Benar → `board.setState(res.board)` + `board.celebrate()` + suara `correct.wav`, hitung poin sesuai rumus PRD 2, tampilkan "+N" yang melayang dari skor, lalu tombol "Kasus Berikutnya".
5. Salah → `board.fail()` + `wrong.wav`, nyawa −1, streak 0, tampilkan hint, kosongkan input dan fokus lagi.
6. Nyerah → `reveal`, tampilkan solusi + penjelasan, `board.setState(res.board)`, streak 0, lalu tombol "Kasus Berikutnya".
7. Nyawa 0 → layar Game Over: skor akhir, ronde tercapai, streak terbaik, tombol Main Lagi. Simpan skor tertinggi di `localStorage` (bungkus dengan try/catch).
8. `previousTitles` berisi judul 10 kasus terakhir supaya Gemini tidak mengulang.
9. Error 404 kasus kedaluwarsa → otomatis ambil kasus baru. Error lain → pesan di panel umpan balik + tombol Coba Lagi.
10. Tombol mute di HUD (suara efek + `board.setMuted`).

`public/css/style.css`:
- Warna dan font hanya lewat variabel `tokens.css` (dengan nilai cadangan `var(--x, …)` sampai D selesai). Latar halaman `--bg`, sama dengan alas meja di adegan 3D, supaya canvas menyatu dengan halaman.
- Desktop (≥ 900 px): panel kasus kiri, papan kanan, input di bawah. HP: susun ke bawah dengan urutan cerita, papan, kode, input. Tanpa scroll horizontal, sisi kiri-kanan 16 px.
- Fokus keyboard terlihat jelas, tombol minimal 44 px tinggi, kontras teks cukup.

## Cara mengetes

```bash
cd public && python3 -m http.server 8080
# buka http://localhost:8080/?mock=1
```
Setelah backend A jalan: `npm start`, lalu buka `http://localhost:3000`.

Selesai kalau:
- [ ] Dengan `?mock=1`, bisa main dari layar awal sampai Game Over tanpa error di console.
- [ ] Jawaban benar, jawaban salah, dan nyerah semuanya mengubah papan dan HUD dengan benar.
- [ ] Klik Kirim berkali-kali dengan cepat hanya mengirim satu request.
- [ ] Tampilan rapi di lebar 360 px dan 1440 px.
- [ ] Setelah integrasi: main 3 ronde dengan Gemini asli di `localhost:3000`.
