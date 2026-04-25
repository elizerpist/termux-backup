module.exports = {
  dependencies: {
    // react-native-html-to-pdf uses BaseReactPackage which doesn't exist in RN 0.73.
    // The app uses expo-print instead, so disable autolinking for this package.
    'react-native-html-to-pdf': {
      platforms: { android: null, ios: null },
    },
    // react-native-turbo-haptics requires New Architecture / TurboModules (RN 0.74+).
    // The app uses expo-haptics instead.
    'react-native-turbo-haptics': {
      platforms: { android: null, ios: null },
    },
    // react-native-haptic-patterns: preemptively excluded (uncertain RN 0.73 compatibility).
    // expo-haptics covers all haptic needs.
    'react-native-haptic-patterns': {
      platforms: { android: null, ios: null },
    },
    // react-native-bootsplash: not used (expo-splash-screen handles splash).
    // v7.x may require RN 0.74+ APIs.
    'react-native-bootsplash': {
      platforms: { android: null, ios: null },
    },
    // react-native-image-picker: not used (expo-image-picker is used instead).
    'react-native-image-picker': {
      platforms: { android: null, ios: null },
    },
    // react-native-rich-vibration: JVM target mismatch (Kotlin 11 vs Java 17).
    // expo-haptics covers vibration needs.
    'react-native-rich-vibration': {
      platforms: { android: null, ios: null },
    },
  },
};
