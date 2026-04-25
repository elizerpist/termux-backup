# Onion - Beosztáskészítő App

Egy üzletvezetők számára készülő React Native alkalmazás munkavállalói beosztások kezelésére.

## Features

- ✅ SQLite adatbázis (workers, skills, worker_skills táblák)
- ✅ Munkavállalók kezelése (hozzáadás, szerkesztés, törlés)
- ✅ Skillek kezelése (hozzáadás, szerkesztés, törlés)
- ✅ Színes slot rendszer (3 szín, 3 ikon)
- ✅ Naptár nézet carousel navigációval
- ✅ Modern UI (Reanimated 2 animációk, natív árnyékok)
- ✅ Automatikus mentés

## Tech Stack

- React Native + Expo
- React Navigation 6.x
- @shopify/react-native-skia
- react-native-reanimated 2.x
- expo-sqlite
- react-native-gesture-handler

## Installation

```bash
cd androidapps/onion
npm install
npx expo install
```

## Development

```bash
# Start development server
npm start

# Run on Android
npm run android

# Run on iOS
npm run ios
```

## Build

```bash
# Build APK for Android
eas build --platform android --profile development
```

## Project Structure

```
androidapps/onion/
├── App.js                      # Entry point
├── src/
│   ├── navigation/             # React Navigation setup
│   ├── screens/                # Main screens
│   ├── components/             # Reusable components
│   ├── modals/                 # Modal screens
│   ├── database/               # SQLite database layer
│   ├── utils/                  # Utilities
│   ├── constants/              # App constants
│   ├── hooks/                  # Custom hooks
│   └── animations/             # Animation utilities
└── assets/                     # Images, icons
```

## Database Schema

### workers
- id (TEXT PRIMARY KEY)
- name (TEXT)
- color_slot (INTEGER 1-3)
- icon_slot (INTEGER 1-3)
- created_at (TEXT)

### skills
- id (TEXT PRIMARY KEY)
- name (TEXT)
- start_time (TEXT)
- end_time (TEXT)
- hourly_rate (REAL)
- color_slot (INTEGER 1-3)
- icon_slot (INTEGER 1-3)
- created_at (TEXT)

### worker_skills (junction table)
- worker_id (TEXT)
- skill_id (TEXT)

## Usage

1. **Munkavállalók kezelése**: Kattints a hagyma logóra a jobb felső sarokban
2. **Skill hozzáadása**: Navigálj a Skills menübe, majd kattints a + gombra
3. **Szerkesztés**: Hosszan nyomva tarts egy munkavállalót vagy skillt
4. **Törlés**: Szerkesztő módban használd a kuka gombot

## License

Proprietary
