# Prompt B — Papan Arduino Virtual (adegan 3D)

Salin seluruh isi file ini ke AI coding agent kamu yang dibuka di root repo.

---

Kamu mengerjakan bagian **Papan Arduino Virtual** untuk game hackathon "Fix the Circuit!": adegan 3D three.js yang menampilkan kondisi alat sesuai data dari server. Baca `PRD.md` di root repo sampai habis dulu. Yang paling penting: bagian 5.1 (BoardState), 6 (import map dan API `createBoard`), 7.1 (model 3D dari D), dan 8 (arah visual).

Papan ini yang paling sering dilihat juri. Setiap kali `setState` dipanggil, perubahannya harus kelihatan jelas dalam satu detik.

Batas waktu: `board-demo.html` harus bisa dimainkan paling lambat 13:30 WIB.

## File milikmu

`public/js/board.js`, `public/css/board.css`, `public/board-demo.html`. Jangan ubah file lain. Model 3D dibuat oleh D di `public/assets/models/`; kamu hanya memakainya.

## Ketergantungan ke D

Import model dari `../assets/models/index.js` (PRD 7.1). Kalau file itu belum ada atau ada fungsi yang belum ada, pakai placeholder buatanmu sendiri (box/cylinder polos dengan nama child yang sama) di dalam `board.js`, supaya kamu tidak perlu menunggu D. Caranya: `import('../assets/models/index.js').catch(() => null)`, lalu pilih fungsi D kalau tersedia, dan placeholder kalau tidak.

## Yang harus dibuat

`public/js/board.js`: ES module, `import * as THREE from "three"` dan `OrbitControls` dari `three/addons/controls/OrbitControls.js`. Export `createBoard(rootElement)` dengan method `setState`, `celebrate`, `fail`, `setLoading`, `setMuted` (PRD 6).

Adegan:
1. Renderer dengan antialias, `setPixelRatio(Math.min(devicePixelRatio, 2))`, ukuran mengikuti `rootElement` lewat `ResizeObserver`. Render hanya saat ada animasi atau kamera bergerak, bukan terus-menerus 60 fps, supaya laptop tidak panas.
2. Kamera 3/4 dari atas (PRD 8). `OrbitControls` dengan `enablePan = false`, batas `minPolarAngle`/`maxPolarAngle` supaya tidak bisa melihat ke bawah meja, batas zoom, dan damping.
3. Cahaya: satu lampu meja hangat (DirectionalLight atau SpotLight dengan bayangan lembut) + HemisphereLight redup.
4. Susunan: `createDeskMat()`, `createDevBoard()` di kiri, `createBreadboard()` di kanan, `createMultimeter()` di depan kanan. Komponen ditaruh di `slot_0`…`slot_3` breadboard sesuai `wiring` (komponen dengan nilai `null` disembunyikan).
5. Kabel: dari `anchor_leg` setiap komponen ke `pin_<nomor>` di papan sesuai `wiring`, berupa `TubeGeometry` dari `CatmullRomCurve3` yang melengkung ke atas. Warna `--wire`. Kalau `wiring` berubah, kabel dibuat ulang (dan geometry lama di-`dispose()`).
6. Label pin: elemen HTML kecil yang posisinya mengikuti titik 3D (proyeksi `Vector3.project` ke layar), cukup untuk pin yang dipakai di `wiring`.

Pemetaan BoardState ke adegan:
- `status`: `status_led` papan menyala merah (`--fault`) atau hijau (`--fixed`) lewat `emissive` + `PointLight` kecil di atasnya. Ini hal paling terang di adegan.
- `leds.red` / `leds.green`: `on` = `lens.material.emissiveIntensity` tinggi + PointLight kecil, `off` = gelap, `blink` = kedip 2× per detik.
- `buzzer`: `on` = `body` bergetar halus + bunyi terus, `beep` = putus-putus. Bunyi asli lewat Web Audio (oscillator ~2 kHz, volume kecil), hanya setelah ada interaksi pengguna, dan bisa dimatikan dengan `setMuted(true)`.
- `sensor`: model `createSensor(type)` di slot. BUTTON dengan `value: 1` → `cap` turun 1 mm. Nilai ditampilkan di `lcd_screen` multimeter lewat `CanvasTexture` bergaya 7-segment (`--meter-lcd`, `--meter-ink`, `--font-mono`) dengan `label` di atasnya. Angkanya bergerak halus menuju nilai baru. BUTTON/PIR tampil `PRESS/FREE` atau `MOTN/NONE`. `sensor: null` → multimeter menampilkan `----`.
- `fault_pins`: pin itu diberi cincin merah yang berdenyut.
- `serial`: strip HTML di bawah canvas (`--serial-bg`, `--serial-ink`, `--font-mono`), baris baru diketik satu per satu (± 20 ms per karakter), maksimal 6 baris.

Animasi:
- `setState` berpindah dengan transisi (warna dan intensitas di-lerp ± 300 ms), bukan diganti mendadak.
- `celebrate()`: lampu STATUS menyala hijau terang lalu kembali normal, percikan partikel kecil dari lampu itu, dan kamera sedikit mendekat lalu kembali (± 900 ms).
- `fail()`: papan bergoyang singkat dan muncul percikan kecil di `fault_pins` (± 500 ms).
- `setLoading(true)`: cahaya ruangan diredupkan, lampu STATUS berkedip kuning pelan, multimeter `----`.
- Hormati `prefers-reduced-motion`: ganti goyang, percikan, dan gerak kamera dengan perubahan warna saja.

Warna hanya dari CSS variables `tokens.css` (baca dengan `getComputedStyle`, dengan nilai cadangan).

Kalau WebGL tidak tersedia, tampilkan pesan singkat di `rootElement` dan tetap tampilkan serial monitor, supaya game tidak crash.

Komponen ditaruh di slot sesuai PRD 5.1 (`led_red` → `slot_0`, `led_green` → `slot_1`, `buzzer` → `slot_2`, `sensor` → `slot_3`).

`public/board-demo.html`: memuat `tokens.css`, `board.css`, import map dari PRD 6 (salin persis, path diawali `/vendor/three/`), dan `board.js`, dengan:
- 4 tombol preset BoardState: lampu teras rusak (LDR), lampu teras fixed, alarm jemuran (`POT` berlabel "Hujan") dengan buzzer `beep`, bel pintu (`BUTTON` ditekan) dengan serial berisi karakter acak.
- Tombol `celebrate`, `fail`, `loading on/off`, `mute`.
- `<textarea>` untuk menempel BoardState JSON apa pun + tombol Terapkan, untuk mengetes data asli dari Gemini.

## Cara mengetes

```bash
cd public && python3 -m http.server 8080
# buka http://localhost:8080/board-demo.html
```

Selesai kalau:
- [ ] Keempat preset terlihat berbeda jelas dan perpindahannya halus.
- [ ] Contoh BoardState di PRD 5.1 bisa ditempel dan tampil benar.
- [ ] `wiring` dengan `null` menyembunyikan komponen itu beserta kabelnya.
- [ ] Nilai di luar daftar (misalnya `leds.red: "purple"`) tidak membuat error; anggap `off` dan tulis `console.warn`.
- [ ] Ganti preset 20× berturut-turut: tidak ada kabel atau objek yang menumpuk (cek `renderer.info.memory`).
- [ ] Tetap jalan lancar di laptop biasa dan muat di lebar 360 px.
- [ ] Tidak ada error di console.
