#!/usr/bin/env bash
# Build the phone app: android/build.sh [assembleDebug]. Run `npm run build` first.
# Tools live in $ATLAS_ANDROID (default ~/atlas-android): jdk, sdk, gradle, node (nodejs-mobile, checksum below).
set -euo pipefail
cd "$(dirname "$0")"
tools="${ATLAS_ANDROID:-$HOME/atlas-android}"
export JAVA_HOME="$tools/jdk" ANDROID_HOME="$tools/sdk" GRADLE_USER_HOME="$tools/gradle-home"

node_zip="$tools/dl/node-android.zip" # capawesome-team/nodejs-mobile v24.5.0-capawesome.1
echo "1aba9dc5f9df5aed0b4fbfdb9b23252b4b5642fbc6df0e53a777669bbb5cc3b5  $node_zip" | sha256sum -c --quiet
mkdir -p app/libs/arm64-v8a app/src/main/assets
unzip -p "$node_zip" bin/arm64-v8a/libnode.so > app/libs/arm64-v8a/libnode.so # Gradle strips its symbols

files="$(mktemp -d)"
trap 'rm -rf "$files"' EXIT
(cd .. && node android/server/build.mjs "$files")
mv "$files/quotes.txt" app/src/main/assets/quotes.txt
rm -f app/src/main/assets/atlas.zip
(cd "$files" && zip -qr9 "$OLDPWD/app/src/main/assets/atlas.zip" .)
rm -rf app/src/main/assets/opening # PERSONAL=1 adds your own pictures to the opening screen. Never share that copy.
[ -z "${PERSONAL:-}" ] || ! ls opening/*.jpg >/dev/null 2>&1 || { mkdir app/src/main/assets/opening && cp opening/*.jpg app/src/main/assets/opening/; }
"$tools"/gradle/gradle-*/bin/gradle --console=plain "${1:-assembleDebug}"
