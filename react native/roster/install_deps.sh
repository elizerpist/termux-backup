#!/bin/bash
cd /data/data/com.termux/files/home/androidapps/roster

echo ""
echo "=== [1/3] Expo csomagok ==="
npx expo install expo-file-system
npx expo install expo-sharing
npx expo install expo-image-picker
npx expo install expo-image-manipulator
npx expo install expo-splash-screen
npx expo install expo-print

echo ""
echo "=== [2/3] NPM csomagok ==="
npm install react-native-circular-progress
npm install react-native-image-picker
npm install react-native-push-notification
npm install lottie-react-native
npm install react-native-skeleton-placeholder
npm install react-native-bootsplash

echo ""
echo "=== [3/3] Konflikt csomagok (kompatibilitási flagekkel) ==="
npm install react-native-svg-charts --legacy-peer-deps
npm install "victory-native@^36"

echo ""
echo "=== Kész! ==="
