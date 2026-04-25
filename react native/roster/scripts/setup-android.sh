#!/bin/bash
# Helyi prebuild + Gradle 8.0.2 patch
# Ezt EGYSZER kell futtatni, utána az android/ mappa megmarad és
# az EAS bare workflow-ként kezeli (nem fut saját prebuildet)

set -e

cd "$(dirname "$0")/.."

echo "Expo prebuild futtatása (android platform)..."
npx expo prebuild --clean --platform android

echo "Gradle wrapper patchelése 8.0.2-re..."
WRAPPER="android/gradle/wrapper/gradle-wrapper.properties"
sed -i 's/gradle-8\.[0-9]\+\.[0-9]\+-all/gradle-8.0.2-all/g' "$WRAPPER"

echo "Gradle wrapper tartalom:"
cat "$WRAPPER"

echo ""
echo "Kész! Az android/ mappa létrejött és patchelve van."
echo "Ezután futtathatod: bash ~/androidapps/roster/build-dev.sh"
