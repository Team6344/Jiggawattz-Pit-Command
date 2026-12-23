#!/usr/bin/env bash
# Build a lightweight Android APK from the bundled Vite output.
# Prerequisites: Node.js, JDK 17+, Android SDK platform 36 and build-tools 36.0.0.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${ANDROID_JAR:?Set ANDROID_JAR to your SDK platform android.jar}"
: "${BUILD_TOOLS:?Set BUILD_TOOLS to your SDK build-tools directory}"
: "${PIT_KEYSTORE:?Set PIT_KEYSTORE to a private signing keystore}"
: "${PIT_KEYSTORE_PASS:?Set PIT_KEYSTORE_PASS}"
: "${PIT_KEY_ALIAS:=pitcommand}"
export PIT_KEYSTORE_PASS
APP_VERSION=0.1.6 npm run build
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
mkdir -p "$work/classes" "$work/dex" "$work/assets/www" android/output
cp -a dist/. "$work/assets/www/"
cp LICENSE NOTICE.md THIRD_PARTY_NOTICES.txt AUDIO_PROVENANCE.md "$work/assets/www/"
"$BUILD_TOOLS/aapt2" compile --dir android/res -o "$work/res.zip"
"$BUILD_TOOLS/aapt2" link -I "$ANDROID_JAR" --manifest android/AndroidManifest.xml -A "$work/assets" -o "$work/unsigned.apk" "$work/res.zip"
find android/src -name '*.java' > "$work/sources.txt"
if command -v javac >/dev/null; then
  javac -source 8 -target 8 -classpath "$ANDROID_JAR" -d "$work/classes" @"$work/sources.txt"
else
  : "${ECJ_JAR:?Install a JDK or set ECJ_JAR to an Eclipse Java Compiler jar}"
  java -jar "$ECJ_JAR" -source 8 -target 8 -classpath "$ANDROID_JAR" -d "$work/classes" @"$work/sources.txt"
fi
(cd "$work/classes" && zip -qr "$work/classes.jar" .)
"$BUILD_TOOLS/d8" --min-api 28 --lib "$ANDROID_JAR" --output "$work/dex" "$work/classes.jar"
(cd "$work/dex" && zip -q "$work/unsigned.apk" classes.dex)
"$BUILD_TOOLS/zipalign" -f -p 4 "$work/unsigned.apk" "$work/aligned.apk"
"$BUILD_TOOLS/apksigner" sign --v2-signing-enabled true --v3-signing-enabled true --ks "$PIT_KEYSTORE" --ks-key-alias "$PIT_KEY_ALIAS" --ks-pass env:PIT_KEYSTORE_PASS --key-pass env:PIT_KEYSTORE_PASS --out android/output/Jiggawattz-Pit-Command-0.1.6.apk "$work/aligned.apk"
"$BUILD_TOOLS/apksigner" verify --verbose --print-certs android/output/Jiggawattz-Pit-Command-0.1.6.apk
