#!/usr/bin/env node
// Patches expo-modules-core ExpoModulesCorePlugin.gradle for AGP 8.x compatibility
const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, '..', 'node_modules', 'expo-modules-core', 'android', 'ExpoModulesCorePlugin.gradle');

if (!fs.existsSync(file)) {
  console.log('[patch-expo-modules-core] File not found, skipping');
  process.exit(0);
}

let content = fs.readFileSync(file, 'utf8');
let changed = false;

// Fix 1: Only call project.android{} if AGP (com.android.library/application) is also applied.
// Without this, modules like react-native-rich-vibration (which apply kotlin-android but not AGP)
// crash with "Could not find method android()".
const oldAndroidCheck = "    if (project.plugins.hasPlugin('kotlin-android')) {\n      project.android {";
const newAndroidCheck = "    if (project.plugins.hasPlugin('kotlin-android') && (project.plugins.hasPlugin('com.android.library') || project.plugins.hasPlugin('com.android.application'))) {\n      project.android {";
if (content.includes(oldAndroidCheck)) {
  content = content.replace(oldAndroidCheck, newAndroidCheck);
  changed = true;
  console.log('[patch-expo-modules-core] Fix 1 applied: android() guard added');
}

// Fix 2: Null-safe components.release access.
// In AGP 8.x, components.release may not be available in afterEvaluate timing.
const oldRelease = '          from components.release';
const newRelease = '          def __rc = project.components.findByName(\'release\'); if (__rc != null) { from __rc }';
if (content.includes(oldRelease)) {
  content = content.replace(oldRelease, newRelease);
  changed = true;
  console.log('[patch-expo-modules-core] Fix 2 applied: components.release null-safe');
}

if (changed) {
  fs.writeFileSync(file, content);
  console.log('[patch-expo-modules-core] Patch complete');
} else {
  console.log('[patch-expo-modules-core] Nothing to patch (already patched or different version)');
}
