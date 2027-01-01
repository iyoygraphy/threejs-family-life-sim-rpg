# Rumah Aizah — Prototipe Game RPG 3D Simulasi Kehidupan Keluarga

[![Android APK Build](https://github.com/iyoygraphy/threejs-family-life-sim-rpg/actions/workflows/build-android-apk.yml/badge.svg)](https://github.com/iyoygraphy/threejs-family-life-sim-rpg/actions/workflows/build-android-apk.yml)
[![Three.js](https://img.shields.io/badge/Three.js-WebGL2-000000?style=flat-square&logo=threedotjs&logoColor=white)](https://threejs.org)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5+-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Capacitor](https://img.shields.io/badge/Android-Capacitor_APK-119EFF?style=flat-square&logo=capacitor&logoColor=white)](https://capacitorjs.com)
[![PWA](https://img.shields.io/badge/PWA-Offline_Ready-5A0FC8?style=flat-square&logo=pwa&logoColor=white)](https://web.dev/progressive-web-apps/)

Prototipe game RPG 3D offline bergaya simulasi kehidupan keluarga dalam orientasi **landscape** yang dirancang khusus untuk **Aizah**.

---

## 1. Pilihan Engine & Asumsi Teknis

- **Engine yang Dipilih**: **Three.js (WebGL2) + React + TypeScript + Web Audio API + PWA Offline + Capacitor Android Wrapper**.
  - **Alasan**: Proyek awal telah menggunakan stack Vite + React + TypeScript tanpa engine native (Unity/Godot/Android SDK tidak tersedia di lingkungan build saat ini). Three.js memungkinkan prototipe 3D interaktif yang langsung dapat dijalankan, diuji di layar sentuh landscape, berjalan **100% offline** via Service Worker (PWA) maupun dibungkus langsung ke **APK Android offline** menggunakan Capacitor tanpa ketergantungan server, login, iklan, atau API eksternal.
- **Asumsi Awal**:
  - Seluruh aset (tekstur PBR prosedural, model 3D blokout-berdetail karakter/rumah/kendaraan, efek suara Web Audio, dan penyimpanan lokal `localStorage`) dipaketkan lokal di dalam aplikasi.
  - Durasi 1 hari game disetel secara default ke **24 menit nyata** agar pergantian siang/malam dan jadwal NPC mudah diamati saat playtest, dan dapat diubah langsung di menu **Pengaturan** (`12`, `24`, atau `60` menit per hari).
  - Jadwal sholat Ayah (5 waktu) dan ajakan Ibu (makan, mandi, tidur) sepenuhnya menggunakan **jam internal game**, tanpa mengakses jam nyata maupun izin lokasi perangkat.

---

## 2. Status & Cara Build APK Android (`output/android/Rumah_Aizah.apk`)

> **Catatan Jujur Toolchain**: Di lingkungan sandbox Linux tempat prototipe ini berjalan, **Java JDK (`java`/`javac`), Android SDK (`ANDROID_HOME`/`sdkmanager`), dan Gradle tidak terpasang**. Oleh karena itu, file biner `output/android/Rumah_Aizah.apk` **tidak bisa dikompilasi di dalam kontainer ini** (kami tidak membuat file `.apk` palsu).

Sebagai gantinya, proyek sudah dilengkapi **skrip build 1-perintah** (`scripts/build-apk.sh`) dan **GitHub Actions CI otomatis** (`.github/workflows/build-android-apk.yml`) yang langsung menghasilkan `output/android/Rumah_Aizah.apk`.

### Opsi A — Build 1 Perintah di Komputer Lokal (membutuhkan Node 20+, JDK 17, Android SDK)

```bash
npm install
npm run build:apk
# Output APK: output/android/Rumah_Aizah.apk
# Pasang ke ponsel Android (USB Debugging aktif):
adb install -r output/android/Rumah_Aizah.apk
```

### Opsi B — Build Otomatis via GitHub Actions (tanpa instal Android Studio lokal)
1. Push repositori ini ke GitHub.
2. Buka tab **Actions → Build Rumah Aizah Android APK → Run workflow**.
3. Unduh artefak **`Rumah_Aizah-APK`** yang berisi file `Rumah_Aizah.apk` siap pasang di Android.

### Menjalankan Prototipe Secara Lokal (Web / PWA + Suara Natural)

```bash
npm install
npm run dev       # Jalankan server Express + Vite di http://localhost:3000
npm run build     # Bangun produksi offline + Service Worker PWA
npx tsx --test src/game/simulation.test.ts  # Jalankan unit test logika game
```

---

## 3. Fitur yang Sudah Berfungsi di Prototipe

- **Desain Karakter Bergaya Disney/Pixar (Non-Kotak)**: Seluruh karakter (**Aizah**, **Ayah**, **Ibu**, **Kucing Oren**, **Kucing Putih Betina**) dipahat menggunakan geometri organik halus (`LatheGeometry`, `SphereGeometry`, `CapsuleGeometry`, `TubeGeometry` — nol blok kotak), mata ekspresif bergaya film animasi keluarga, rambut berlapis, tiara/gaun princess Aizah, kemeja kotak-kotak Ayah, kacamata bundar & daster/gamis baby blue Ibu, serta kucing gemuk lengkap dengan kalung lonceng.
- **Gerak Tubuh & Langkah Halus**: Pathfinding A* dengan *string-pulling* (jalur mulus tanpa zig-zag), interpolasi sudut terpendek (`dampAngle`), serta animasi sendi multi-segmen (pinggul, bahu, siku, lutut, napas, langkah kaki teratur, gerakan menyuap makanan, dan gaya lari 4 kaki + ekor bergelombang untuk kucing).
- **Meja Makan Keluarga di Ruang Tamu Sambil Menonton TV**: Area makan bersama di ruang tamu dilengkapi meja rendah, hidangan keluarga, bantal duduk, dan interaksi **Makan Bersama Sambil Nonton TV** yang mengajak Ayah dan Ibu ikut duduk makan bersama Aizah.
- **Suara Natural Bahasa Indonesia & Cache Offline**: Dialog Aizah, Ibu, dan Ayah menggunakan sintesis suara natural Bahasa Indonesia (`gemini-3.8-flash-tts` via `/api/tts` dengan profil suara anak perempuan 4 thn, ibu hangat 28 thn, dan ayah ramah 30 thn) yang otomatis disimpan di `IndexedDB` agar tetap dapat diputar offline, ditambah fallback `speechSynthesis` natural serta suara meong & dengkuran kucing multi-forman Web Audio.
- **Rumah 6 m × 10 m, Halaman Depan v2, Kontrol Sentuh Landscape & Rutinitas Keluarga**: Proporsi rumah tepat 6:10, taman bermain + mobil polisi & ambulans, kontrol tap-to-move + kamera 360° kanan tanpa analog stick, siklus waktu/cuaca, jadwal Ayah/Ibu/kucing, ajakan Ibu, serta personalisasi `"Game ini dibuat khusus untuk Aizah"`.

---

## 4. Daftar Aset yang Masih Perlu Disiapkan untuk Produksi Final

1. **Model 3D Rigged Final (`.glb`/`.gltf`)**:
   - Seluruh karakter dan kendaraan sudah dipahat organik bergaya Disney/Pixar secara prosedural agar ringan dan offline-ready, namun belum berupa model rigged Blender/Maya dengan tekstur hand-painted final.
2. **Desain Outfit Kerja Ayah**:
   - Masih menggunakan placeholder kemeja kantor biru muda + dasi + celana abu-abu hingga character sheet final tersedia.
3. **File Biner APK Release Signed**:
   - Jalankan `npm run build:apk` (atau workflow GitHub Actions) pada mesin ber-JDK 17 & Android SDK, lalu lakukan penandatanganan *keystore* release bila hendak didistribusikan luas.
