# Permintaan UI ke pemilik file

Format: `- [pemilik] file: apa yang diminta dan kenapa`

- [C] public/index.html: pastikan `<link rel="stylesheet" href="css/overrides.css">` dimuat paling akhir setelah `css/style.css` (seperti di PRD 12.7 dan `prompts/2.0-C-ui-wiring.md` poin 1), agar layout Bento dan ikon tombol dari `overrides.css` aktif.
- [C] public/js/game.js: lengkapi sound pada skenario yang masih terlewat agar seluruh alur terasa responsif:
  - Radio tingkat kesulitan (`input[name="difficulty"]`) saat berubah: panggil `play('click')`.
  - Tombol `Coba Lagi` (`#btn-retry`) saat diklik: panggil `play('click')`.
  - Toggle `Suara` (`toggleMute`): ketika berubah kembali ke ON (`!game.muted`), panggil `play('click')` sebagai konfirmasi audio aktif.
  - Skenario `Nyerah` (`giveUp()` saat `reveal` berhasil): putar cue audio pendek 2 nada turun via Web Audio API (atau bunyi reveal lembut yang menghormati `game.muted`) agar berbeda dari bunyi klik tombol biasa.
  - Skenario input kosong saat `submitAnswer()` atau error jaringan: putar nada peringatan singkat (menghormati `game.muted`) agar pemain tahu aksi ditolak.
  - Tambahkan `document.addEventListener('visibilitychange', ...)` untuk menghentikan audio SFX jika tab berpindah.
- [C] public/index.html (khusus mode wiring 2.0): jika menambah tombol **Tes Alat** dan **Reset**, mohon beri `id="btn-test"` dan `id="btn-reset"` agar otomatis mendapat ikon instrumen dari `overrides.css` + `/assets/ui/probe.svg` dan `/assets/ui/retry.svg`.
- [B] public/js/board.js: tambahkan `document.addEventListener('visibilitychange', ...)` di `createBoard` supaya suara buzzer 2 kHz otomatis berhenti saat tab browser disembunyikan (`document.hidden`).
