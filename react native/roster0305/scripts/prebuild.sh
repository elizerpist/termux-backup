#!/bin/bash
set -e

echo "Running expo prebuild..."
npx expo prebuild --clean --platform android

echo "Patching Gradle wrapper to 8.0.2 (fix expo-modules-core + Gradle 8.3 incompatibility)..."
sed -i 's/gradle-8\.3-all/gradle-8.0.2-all/g' android/gradle/wrapper/gradle-wrapper.properties

echo "Gradle wrapper after patch:"
cat android/gradle/wrapper/gradle-wrapper.properties
