#!/usr/bin/env bash
set -euo pipefail

# Build & sign Mashhad Studio Android APK using Android SDK build-tools 35.0.0
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
BUILD_TOOLS="/opt/android-sdk/build-tools/35.0.0"
PLATFORM_JAR="/opt/android-sdk/platforms/android-35/android.jar"
WORK="$SCRIPT_DIR/build"
OUT_APK="/home/antigravity/mashhad-studio.apk"
KEYSTORE="$SCRIPT_DIR/mashhad-release.jks"
KEY_ALIAS="mashhad"
KEY_PASS="mashhad2026"

echo "==> 1. Syncing web assets into android/assets/www/"
rm -rf "$SCRIPT_DIR/assets/www" "$WORK"
mkdir -p "$SCRIPT_DIR/assets/www" "$WORK/compiled_res" "$WORK/gen" "$WORK/classes" "$WORK/dex"

for f in index.html styles.css engine.js storyboard.js api-client.js app.js assets-data.js; do
  cp "$PROJECT_ROOT/$f" "$SCRIPT_DIR/assets/www/$f"
done

echo "==> 2. Compiling resources with aapt2"
"$BUILD_TOOLS/aapt2" compile --dir "$SCRIPT_DIR/res" -o "$WORK/compiled_res/res.zip"

echo "==> 3. Linking resources & generating R.java"
"$BUILD_TOOLS/aapt2" link \
  -I "$PLATFORM_JAR" \
  --manifest "$SCRIPT_DIR/AndroidManifest.xml" \
  -A "$SCRIPT_DIR/assets" \
  -o "$WORK/unsigned.apk" \
  --java "$WORK/gen" \
  --auto-add-overlay \
  "$WORK/compiled_res/res.zip"

echo "==> 4. Compiling Java sources"
javac --release 11 \
  -cp "$PLATFORM_JAR" \
  -d "$WORK/classes" \
  "$WORK/gen/com/mashhad/studio/R.java" \
  "$SCRIPT_DIR/src/com/mashhad/studio/MainActivity.java"

echo "==> 5. Converting bytecode to DEX with d8"
"$BUILD_TOOLS/d8" \
  --lib "$PLATFORM_JAR" \
  --min-api 24 \
  --output "$WORK/dex" \
  $(find "$WORK/classes" -name "*.class")

echo "==> 6. Adding classes.dex to APK"
(cd "$WORK/dex" && zip -q "$WORK/unsigned.apk" classes.dex)

echo "==> 7. Aligning APK with zipalign"
"$BUILD_TOOLS/zipalign" -p -f 4 "$WORK/unsigned.apk" "$WORK/aligned.apk"

echo "==> 8. Generating signing keystore (if missing)"
if [ ! -f "$KEYSTORE" ]; then
  keytool -genkeypair -v \
    -keystore "$KEYSTORE" \
    -alias "$KEY_ALIAS" \
    -keyalg RSA \
    -keysize 2048 \
    -validity 10000 \
    -storepass "$KEY_PASS" \
    -keypass "$KEY_PASS" \
    -dname "CN=Mashhad Studio, OU=Apps, O=Mashhad, L=Cairo, S=Cairo, C=EG"
fi

echo "==> 9. Signing APK (v1 + v2 + v3)"
"$BUILD_TOOLS/apksigner" sign \
  --ks "$KEYSTORE" \
  --ks-key-alias "$KEY_ALIAS" \
  --ks-pass "pass:$KEY_PASS" \
  --key-pass "pass:$KEY_PASS" \
  --v1-signing-enabled true \
  --v2-signing-enabled true \
  --v3-signing-enabled true \
  --out "$OUT_APK" \
  "$WORK/aligned.apk"

echo "==> 10. Verifying APK"
"$BUILD_TOOLS/apksigner" verify --verbose --print-certs "$OUT_APK" | head -n 25
ls -lh "$OUT_APK"
echo "DONE: $OUT_APK"
