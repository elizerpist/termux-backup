// Backend API configuration
// Auto-detects development environment and uses appropriate URL

import { Platform } from 'react-native';
import Constants from 'expo-constants';

// Development URLs - update these IPs for your environment  
const LOCALHOST_URL = 'http://localhost:3001'; // Use localhost for device connectivity
const NETWORK_URL = 'http://localhost:3001';

// Get the host IP address for React Native
function getApiBaseUrl() {
  if (__DEV__) {
    // For React Native apps, check if we're on an actual device
    const { manifest } = Constants;
    
    // If we have a manifest with debuggerHost, extract the IP
    if (manifest?.debuggerHost) {
      const debuggerHost = manifest.debuggerHost.split(':')[0];
      // Only use extracted IP if it's not localhost/127.0.0.1
      if (debuggerHost && debuggerHost !== 'localhost' && debuggerHost !== '127.0.0.1') {
        return `http://${debuggerHost}:3001`;
      }
    }
    
    // Check manifest2 for newer Expo SDK versions
    if (Constants.manifest2?.extra?.expoGo?.debuggerHost) {
      const debuggerHost = Constants.manifest2.extra.expoGo.debuggerHost.split(':')[0];
      if (debuggerHost && debuggerHost !== 'localhost' && debuggerHost !== '127.0.0.1') {
        return `http://${debuggerHost}:3001`;
      }
    }
    
    // For web or simulator, use localhost
    if (Platform.OS === 'web' || Constants.isDevice === false) {
      return LOCALHOST_URL;
    }
    
    // For physical device without proper host detection, use LAN IP
    return NETWORK_URL;
  } else {
    // Production mode
    return 'https://your-api-domain.com';
  }
}

// Auto-detect API URL based on environment
const API_BASE_URL = getApiBaseUrl();

console.log('📡 API configuration loaded:', API_BASE_URL);
console.log('📱 Platform:', Platform.OS);
console.log('🔧 Development mode:', __DEV__);
console.log('📱 Is device:', Constants.isDevice);
console.log('🔍 Debugger host:', Constants.manifest?.debuggerHost || 'not available');

export { API_BASE_URL };