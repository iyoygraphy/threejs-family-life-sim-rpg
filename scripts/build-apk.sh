#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

echo "==> [Rumah Aizah] Memeriksa prasyarat build APK Android..."

if ! command -v java >/dev/null 2>&1; then
  echo "ERROR: Java JDK 17+ tidak ditemukan di PATH."
  echo "Silakan pasang Java JDK 17 (mis. Temurin/OpenJDK 17) dan atur JAVA_HOME."
  exit 1
fi

SDK_DIR="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
if [ -z "$SDK_DIR" ] || [ ! -d "$SDK_DIR" ]; then
  echo "ERROR: ANDROID_HOME / ANDROID_SDK_ROOT tidak ditemukan."
  echo "Silakan pasang Android SDK (Platform 34+, Build-Tools 34+) atau jalankan workflow GitHub Actions:"
  echo "  .github/workflows/build-android-apk.yml"
  exit 1
fi

echo "==> [1/5] Membangun bundle produksi game (dist/)..."
npm run build

echo "==> [2/5] Memastikan Capacitor Android tersedia..."
if [ ! -d "node_modules/@capacitor/android" ] || [ ! -d "node_modules/@capacitor/cli" ]; then
  npm install --no-save --legacy-peer-deps @capacitor/core@7 @capacitor/android@7 @capacitor/cli@7
fi

echo "==> [3/5] Membuat / menyinkronkan proyek Android Capacitor..."
if [ ! -d "android" ]; then
  npx cap add android
fi
npx cap sync android

echo "==> [4/5] Menerapkan orientasi landscape & izin minimal AndroidManifest..."
cp android-packaging/AndroidManifest.template.xml android/app/src/main/AndroidManifest.xml
printf 'sdk.dir=%s\n' "$SDK_DIR" > android/local.properties

echo "==> [5/5] Mengompilasi APK Android via Gradle..."
pushd android >/dev/null
chmod +x ./gradlew
./gradlew assembleDebug --no-daemon
popd >/dev/null

mkdir -p output/android
cp android/app/build/outputs/apk/debug/app-debug.apk output/android/Rumah_Aizah.apk

echo ""
echo "SUKSES! File APK siap dipasang:"
echo "  $ROOT_DIR/output/android/Rumah_Aizah.apk"
echo ""
echo "Untuk memasang langsung ke ponsel Android (USB Debugging aktif):"
echo "  adb install -r output/android/Rumah_Aizah.apk"
