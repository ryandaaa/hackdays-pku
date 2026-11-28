# Prompt D — Aset 3D, token warna, ikon, suara

Salin seluruh isi file ini ke AI coding agent kamu yang dibuka di root repo.

---

Kamu mengerjakan bagian **aset** untuk game hackathon "Fix the Circuit!". Baca `PRD.md` di root repo sampai habis dulu. Yang paling penting: bagian 6 (import map), 7 (kontrak aset dan nama child model), dan 8 (arah visual).

Semua aset dibuat lewat kode: model 3D procedural dengan three.js, SVG tulis tangan, dan suara dari script Python. Tidak perlu Blender, aplikasi desain, atau generator gambar.

Urutan dan batas waktu (B dan C menunggu dua hal pertama):
1. `public/css/tokens.css` → push paling lambat 12:15 WIB.
2. `public/assets/models/index.js` versi kasar (semua fungsi dan nama child sudah benar, bentuk masih sederhana) → push paling lambat 12:45 WIB.
3. Model dirapikan, ikon, suara, `preview.html` → paling lambat 13:45 WIB.

## File milikmu

Semua di `public/assets/`, ditambah `public/css/tokens.css` dan `tools/`. Jangan ubah file lain.

## Arah visual (ringkasan PRD 8)

Meja servis teknisi elektronik, dilihat dari atas dengan sudut 3/4.
- Alas meja anti-statis biru-abu doff dengan grid halus dan tanda penggaris.
- PCB hitam doff dengan silkscreen putih.
- LED merah/hijau dan lampu STATUS harus jadi hal paling terang.
- Multimeter kuning dengan LCD 7-segment kehijauan.
- Low-poly tapi rapi, tepi sedikit dibulatkan.

Hindari: hijau PCB neon, glow di mana-mana, gaya cyberpunk, warna teal brand Arduino, logo atau tulisan Arduino, latar krem/kertas, dan font Inter, Roboto, Orbitron, atau Press Start 2P.

## Yang harus dibuat

### 1. `public/css/tokens.css`

Semua variabel di PRD 7.2, di `:root`.
- Font dari Google Fonts lewat `@import` di file ini: satu font UI yang tegas dan mudah dibaca, satu font mono untuk kode/serial/LCD, dan `--font-display` untuk judul. Tulis alasan pemilihan dalam satu baris komentar per font.
- Kontras `--ink` di atas `--panel` dan `--serial-ink` di atas `--serial-bg` minimal 4.5:1.
- `--led-red` dan `--led-green` harus beda kecerahannya juga, bukan hanya warnanya, supaya pemain buta warna merah-hijau tetap bisa membedakan.

### 2. Model 3D: `public/assets/models/`

- `palette.js`: export `getPalette()` yang membaca CSS variables dari `tokens.css` lewat `getComputedStyle(document.documentElement)` dan mengembalikan `THREE.Color`, dengan nilai cadangan kalau variabelnya kosong.
- `index.js`: export `createDevBoard`, `createBreadboard`, `createLed`, `createBuzzer`, `createSensor`, `createMultimeter`, `createDeskMat`. Nama child yang wajib ada dan aturan satuan ada di PRD 7.1. Ikuti persis, karena B mencarinya dengan `getObjectByName`.
- Boleh dipecah ke file lain di folder yang sama (misalnya `devBoard.js`, `sensors.js`), asal semuanya diekspor ulang dari `index.js`.
- Import three dengan `import * as THREE from "three"`. Bentuk bulat atau tumpul pakai `RoundedBoxGeometry` dari `three/addons/geometries/RoundedBoxGeometry.js`, `CylinderGeometry`, `SphereGeometry`, `LatheGeometry` (kubah LED), dan `ExtrudeGeometry` kalau perlu.
- Detail yang membuat benda terbaca, dikerjakan sesuai urutan prioritas:
  1. **Dev board**: PCB tipis, dua baris header pin hitam dengan pin emas, port USB, colokan DC, chip utama, kristal, tombol reset, dan `status_led` besar di dekat tepi. Silkscreen nomor pin digambar di `CanvasTexture` di atas PCB (font mono, putih).
  2. **LED**: kubah transparan (`MeshPhysicalMaterial` dengan `transmission` atau opacity) di atas silinder pendek, dua kaki, kaki panjang dan pendek dibedakan.
  3. **Breadboard mini**: badan putih keabuan, lubang dari tekstur canvas (bukan ratusan mesh), garis merah-biru jalur power.
  4. **Multimeter**: badan kuning karet, `lcd_screen` (PlaneGeometry), kenop putar, dua lubang probe, kabel probe merah-hitam pendek.
  5. **Buzzer**: silinder hitam dengan lubang kecil di atas.
  6. **Sensor** (`LDR`, `POT`, `ULTRASONIC`, `TEMP`, `BUTTON`, `PIR`): bentuk khas masing-masing, misalnya ULTRASONIC dua "mata" silinder perak di PCB biru gelap, PIR kubah putih berfaset, POT kenop di atas badan kotak, BUTTON `cap` kotak di atas badan 6×6 mm, LDR piringan kecil dengan pola zig-zag oranye dari tekstur canvas, TEMP kepala hitam berbentuk D dengan tiga kaki.
  7. **Desk mat**: PlaneGeometry ± 60 × 40 cm dengan tekstur canvas grid + angka penggaris di pinggir, warna `--bg` / `--bg-grid`.
- Total < 30.000 segitiga. `castShadow` untuk benda, `receiveShadow` untuk desk mat dan PCB.

### 3. Ikon dan logo (SVG tulis tangan)

- `assets/logo.svg`: wordmark "Fix the Circuit!" dengan satu detail elektronik di hurufnya (misalnya jalur solder yang putus lalu tersambung). Harus terbaca di lebar 240 px.
- `assets/icons/fuse-ok.svg`, `fuse-blown.svg` (sekring kaca; versi putus kawatnya terputus dan kacanya menghitam), `streak.svg`, `round.svg`, `score.svg`: 24×24, warna lewat `currentColor`.
- `assets/favicon.svg`: versi mini lampu STATUS atau sekring.

### 4. Suara: `tools/make_sfx.py`

Python standard library saja (`wave`, `math`, `struct`), mono 22050 Hz, masing-masing < 50 KB, fade in/out 5 ms, hasil ke `public/assets/sfx/`:
- `correct.wav`: dua nada naik pendek, seperti alat yang menyala normal.
- `wrong.wav`: "pop" kecil seperti sekring putus.
- `click.wav`: klik saklar.
- `newcase.wav`: bel pintu toko yang pendek.
- `gameover.wav`: dengung listrik yang mati turun nadanya.

### 5. `public/assets/preview.html`

Halaman pratinjau dengan import map dari PRD 6 (salin persis, path diawali `/vendor/three/`, jadi tetap benar walaupun file ini ada di dalam `assets/`):
- Adegan three.js dengan OrbitControls yang menampilkan semua model berjajar di atas desk mat, dengan label nama tiap model. Ada dropdown untuk ganti tipe sensor dan tombol nyala/mati `status_led` dan LED.
- Tombol "Cek nama child": memeriksa semua nama wajib di PRD 7.1 dan mencetak yang hilang dengan tanda ✗.
- Jumlah segitiga total (`renderer.info.render.triangles`).
- Semua ikon dan logo, swatch warna dengan nama variabelnya, contoh teks setiap font, dan tombol pemutar setiap suara.

Tulis `tools/README.md` berisi satu baris per script: cara menjalankan dan file yang dihasilkan.

## Cara mengetes

```bash
python3 tools/make_sfx.py
cd public && python3 -m http.server 8080
# buka http://localhost:8080/assets/preview.html
```

Selesai kalau:
- [ ] Tombol "Cek nama child" menampilkan semua ✓.
- [ ] Setiap model langsung dikenali bendanya oleh orang yang lihat sekilas (minta teman satu tim menebak tanpa membaca label).
- [ ] Total segitiga < 30.000 dan rotasi kamera tetap lancar.
- [ ] Semua nama file persis seperti PRD 7.2.
- [ ] `tokens.css` memuat semua variabel, tidak ada yang kosong.
- [ ] Ikon tajam di 24 px dan berubah warna mengikuti `color` dari CSS.
- [ ] Semua suara terdengar pendek, dan tidak ada yang lebih keras dari `correct.wav`.
- [ ] Setiap checkpoint (12:15, 12:45, 13:45) di-push dan dikabarkan ke B dan C.
