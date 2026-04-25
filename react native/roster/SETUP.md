# Onion App - Setup & Build Guide

## Prerequisites

1. **Node.js** (v18 or later)
2. **npm** or **yarn**
3. **Expo CLI** (optional, but recommended)
4. **EAS CLI** (for building)

## Initial Setup

### 1. Install Dependencies

```bash
cd androidapps/onion
npm install
```

### 2. Install Expo CLI (if not already installed)

```bash
npm install -g expo-cli
npm install -g eas-cli
```

### 3. Setup Assets

Before running, you need to add placeholder images or use Expo defaults:

**Option A: Use Expo defaults (recommended for testing)**

Temporarily remove or comment out the asset references in `app.json`:
```json
{
  "expo": {
    // Comment out or remove these:
    // "icon": "./assets/icon.png",
    // "splash": {...},
    // "adaptiveIcon": {...}
  }
}
```

**Option B: Create placeholder images**

See `assets/ASSETS_README.md` for instructions.

## Development

### Start Development Server

```bash
npm start
# or
npx expo start
```

This will open the Expo Developer Tools. From there you can:
- Press `a` to run on Android emulator
- Press `i` to run on iOS simulator
- Scan QR code with Expo Go app on physical device

### Run on Android

```bash
npm run android
# or
npx expo start --android
```

### Run on iOS

```bash
npm run ios
# or
npx expo start --ios
```

## Building for Production

### 1. Login to EAS

```bash
eas login
```

### 2. Configure EAS Project

```bash
eas build:configure
```

### 3. Build APK (Android)

**Development Build:**
```bash
eas build --platform android --profile development
```

**Production Build:**
```bash
eas build --platform android --profile production
```

### 4. Download & Install

After the build completes, EAS will provide a download link. Download the APK and install it on your Android device.

## Troubleshooting

### SQLite Not Working

Make sure `expo-sqlite` is properly installed:
```bash
npx expo install expo-sqlite
```

### Reanimated Not Working

Ensure Babel config is correct and restart Metro:
```bash
rm -rf node_modules/.cache
npm start -- --reset-cache
```

### Gesture Handler Issues

Make sure the App.js wraps everything in GestureHandlerRootView (already done).

### Navigation Issues

Clear Metro cache:
```bash
npm start -- --clear
```

## Project Structure Verification

Run this to verify all files are in place:

```bash
find src -type f -name "*.js" | sort
```

Expected output should include all screens, components, modals, database files, hooks, utils, and constants.

## Database Initialization

The database is automatically initialized when the app first runs (see `MainScreen.js`).

To manually test database operations:
1. Open React Native Debugger
2. Check console logs for "Database initialized successfully"
3. Create a worker or skill
4. Check console for SQL query logs

## Testing Workflow

1. ✅ Start app → MainScreen with calendar should appear
2. ✅ Tap onion logo (🧅) → WorkersMenu should open
3. ✅ Tap + button → AddNewWorkerModal should appear
4. ✅ Fill in worker details → Worker should be created and saved to SQLite
5. ✅ Long press worker → EditWorkerModal should appear
6. ✅ Navigate to SkillsMenu (add navigation in OnionLogoButton dropdown)
7. ✅ Create and edit skills
8. ✅ Swipe on calendar → Should navigate between months

## Next Steps

After basic setup works:

1. **Add dropdown menu to OnionLogoButton**
   - Currently it only navigates to WorkersMenu
   - Should show a dropdown with "Munkavállalók" and "Skillek" options

2. **Implement calendar shift management**
   - Currently only displays the calendar grid
   - Need to add shift assignment functionality
   - Drag & drop workers to calendar days

3. **Add data persistence across app restarts**
   - Database already handles this
   - Just verify data persists after closing/reopening app

4. **Polish UI/UX**
   - Add more animations
   - Improve carousel swipe gestures
   - Add haptic feedback

## Support

For issues, check:
- Expo documentation: https://docs.expo.dev
- React Navigation: https://reactnavigation.org
- Reanimated: https://docs.swmansion.com/react-native-reanimated

## Notes

- The app uses Hungarian language for UI text
- Database uses Hungarian field names where appropriate
- All times are in 24-hour format
- Currency is Hungarian Forint (Ft)
