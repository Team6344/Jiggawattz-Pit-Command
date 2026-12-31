#!/usr/bin/env bash
# Build a lightweight Android APK from the bundled Vite output.
# Prerequisites: Node.js, JDK 17+, Android SDK platform 36 and build-tools 36.0.0.
set -euo pipefail
cd "$(dirname "$0")/.."
version="$(sed -n 's/.*android:versionName="\([^"]*\)".*/\1/p' android/AndroidManifest.xml)"
if [[ ! "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+(-(beta|rc|dev)\.[0-9]+)?$ ]]; then
  echo "Invalid Android release version: $version" >&2; exit 1
fi
if [[ "$version" == *-* && "${PIT_LAB_BUILD:-0}" != 1 ]]; then
  echo "Refusing to build a prerelease into the production package. Use PIT_LAB_BUILD=1." >&2; exit 1
fi
if [[ "$version" != *-* && "${PIT_LAB_BUILD:-0}" == 1 ]]; then
  echo "Lab builds must use an explicit prerelease version." >&2; exit 1
fi
if [[ "$(node -p 'require("./package.json").version')" != "$version" ]]; then
  echo "package.json and Android manifest versions differ." >&2; exit 1
fi
: "${ANDROID_JAR:?Set ANDROID_JAR to your SDK platform android.jar}"
: "${BUILD_TOOLS:?Set BUILD_TOOLS to your SDK build-tools directory}"
: "${PIT_KEYSTORE:?Set PIT_KEYSTORE to a private signing keystore}"
: "${PIT_KEYSTORE_PASS:?Set PIT_KEYSTORE_PASS}"
: "${PIT_KEY_ALIAS:=pitcommand}"
export PIT_KEYSTORE_PASS
APP_VERSION="$version" npm run build
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
mkdir -p "$work/classes" "$work/dex" "$work/assets/www" android/output
manifest=android/AndroidManifest.xml
resources=android/res
output="android/output/JiggaGrid-$version.apk"
if [[ "${PIT_LAB_BUILD:-0}" == 1 ]]; then
  # Separate package, launcher and local data for experimental device tests.
  case "$version" in
    *-rc.*) label="JiggaGrid RC Lab";;
    *-dev.*) label="JiggaGrid DEV Lab";;
    *) label="JiggaGrid Lab";;
  esac
  sed "s/package=\"org.team6344.pitcommand\"/package=\"org.team6344.pitcommand.lab.v2\"/; s/android:label=\"JiggaGrid\"/android:label=\"$label\" android:roundIcon=\"@drawable\/ic_launcher\"/; s/android:name=\".MainActivity\"/android:name=\"org.team6344.pitcommand.MainActivity\"/" "$manifest" > "$work/lab-manifest.xml"
  manifest="$work/lab-manifest.xml"
  output="android/output/JiggaGrid-Lab-$version.apk"
  # Only Lab builds overlay the conspicuous suite LAB launcher. Keep the
  # unmarked production resources intact for stable builds.
  resources="$work/lab-res"
  mkdir -p "$resources"
  cp -a android/res/. "$resources/"
  cp -a android/res-lab/. "$resources/"
fi
cp -a dist/. "$work/assets/www/"
cp LICENSE NOTICE.md THIRD_PARTY_NOTICES.txt AUDIO_PROVENANCE.md "$work/assets/www/"
"$BUILD_TOOLS/aapt2" compile --dir "$resources" -o "$work/res.zip"
"$BUILD_TOOLS/aapt2" link -I "$ANDROID_JAR" --manifest "$manifest" -A "$work/assets" -o "$work/unsigned.apk" "$work/res.zip"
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
"$BUILD_TOOLS/apksigner" sign --v2-signing-enabled true --v3-signing-enabled true --ks "$PIT_KEYSTORE" --ks-key-alias "$PIT_KEY_ALIAS" --ks-pass env:PIT_KEYSTORE_PASS --key-pass env:PIT_KEYSTORE_PASS --out "$output" "$work/aligned.apk"
"$BUILD_TOOLS/apksigner" verify --verbose --print-certs "$output"
