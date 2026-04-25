// Critical: Import expo-dev-client FIRST before anything else
import 'expo-dev-client';

// Import AppRegistry from React Native
import { AppRegistry, Platform } from 'react-native';

// Verify native module bridge is available
console.log('='.repeat(80));
console.log('Expo Native Bridge Debug:');
console.log('globalThis.expo:', typeof globalThis.expo);

if (typeof globalThis.expo !== 'undefined') {
  console.log('globalThis.expo keys:', Object.keys(globalThis.expo));

  if (typeof globalThis.expo.modules !== 'undefined') {
    console.log('globalThis.expo.modules keys:', Object.keys(globalThis.expo.modules));
    console.log('globalThis.expo.modules.NativeModulesProxy:', typeof globalThis.expo.modules.NativeModulesProxy);
  }
}

// Also check React Native's NativeModules
import { NativeModules } from 'react-native';
console.log('NativeModules.NativeUnimoduleProxy:', typeof NativeModules.NativeUnimoduleProxy);
console.log('Platform:', Platform.OS);
console.log('='.repeat(80));

// Import App component
import App from './App';

// Register the main component with the proper app name
AppRegistry.registerComponent('main', () => App);
