# Onion App - Quick Start Guide

## 🚀 Get Started in 5 Minutes

### Step 1: Navigate to Project

```bash
cd /data/data/com.termux/files/home/androidapps/onion
```

### Step 2: Install Dependencies

```bash
npm install
```

This will install all required packages including:
- React Native & Expo
- React Navigation
- Reanimated & Gesture Handler
- Skia for canvas rendering
- SQLite for database
- And more...

### Step 3: Handle Asset Placeholders

**Option A: Quick Test (Recommended)**

Comment out asset references in `app.json`:

```json
{
  "expo": {
    "name": "Onion",
    // "icon": "./assets/icon.png",  // Comment this out
    // ... comment out splash and adaptiveIcon too
  }
}
```

**Option B: Add Placeholders**

Create simple placeholder images in the `assets/` folder or see `assets/ASSETS_README.md`.

### Step 4: Start Development Server

```bash
npm start
```

or

```bash
npx expo start
```

### Step 5: Run on Device

**Using Expo Go (Easiest):**
1. Install "Expo Go" from Google Play Store
2. Scan the QR code from the terminal
3. App will load on your phone

**Using Emulator:**
```bash
npm run android  # For Android emulator
npm run ios      # For iOS simulator (Mac only)
```

## 🎯 First Actions in the App

### 1. Explore the Calendar
- You'll see the main screen with a calendar
- Swipe left/right to navigate between months
- Current day is highlighted in blue

### 2. Open the Menu
- Tap the onion icon (🧅) in the top-right corner
- Select "Skillek" to create your first skill

### 3. Create a Skill
- Tap the blue + button
- Enter skill details:
  - Name: e.g., "Főszakács"
  - Start time: e.g., 08:00
  - End time: e.g., 16:00
  - Hourly rate: e.g., 3000
  - Choose a color (tap the colored circle)
  - Choose an icon (tap an icon)
- Tap "OK" to save

### 4. Create a Worker
- Go back and tap the onion icon again
- Select "Munkavállalók"
- Tap the blue + button
- Enter worker details:
  - Name: e.g., "Kiss János"
  - Choose a color
  - Choose an icon
  - Select skills (check the skills you created)
- Tap "OK" to save

### 5. View and Edit
- Workers appear as colored circles
- Skills appear as colored pills
- **Long press** any worker or skill to edit
- In edit mode, tap the trash icon to delete

## 📱 App Navigation

```
Main Screen (Calendar)
    ↓ [Tap 🧅 Icon]
    ├─ Munkavállalók (Workers Menu)
    │   ├─ [Tap +] → Add New Worker
    │   └─ [Long Press Worker] → Edit Worker
    └─ Skillek (Skills Menu)
        ├─ [Tap +] → Add New Skill
        └─ [Long Press Skill] → Edit Skill
```

## 🔍 Testing the Database

All data is automatically saved to SQLite. To verify:

1. Create a worker and a skill
2. Close the app completely
3. Reopen the app
4. Navigate to Workers/Skills menu
5. Your data should still be there! ✅

## ⚙️ Key Features to Test

- ✅ Calendar swipe navigation
- ✅ Create workers with multiple skills
- ✅ Create skills with time ranges
- ✅ Edit existing items (long press)
- ✅ Delete items (trash icon in edit mode)
- ✅ Data persistence (close/reopen app)
- ✅ Dropdown menu (onion icon)

## 🐛 Common Issues

### "Module not found" errors
```bash
npm install
npx expo install
```

### Metro bundler issues
```bash
npm start -- --clear
```

### Reanimated not working
```bash
rm -rf node_modules/.cache
npm start -- --reset-cache
```

### App crashes on startup
Check console for errors, usually related to:
- Missing dependencies → run `npm install`
- Asset loading → comment out assets in app.json

## 📚 Next Steps

After getting the app running:

1. **Read SETUP.md** for detailed build instructions
2. **Read IMPLEMENTATION_SUMMARY.md** for architecture overview
3. **Experiment** with creating workers and skills
4. **Test** the calendar carousel
5. **Plan** the next features (shift assignment, etc.)

## 🎨 Customization Ideas

Want to customize the app? Start here:

1. **Colors:** Edit `src/constants/colorSlots.js`
2. **Icons:** Edit `src/constants/iconSlots.js`
3. **UI Colors:** Edit `src/constants/colors.js`
4. **Language:** Search for Hungarian text and replace

## 💡 Pro Tips

- **Long press** is your friend for editing
- **Swipe** on the calendar to change months
- **Colors and icons** are slot-based (1, 2, 3)
- All changes **auto-save** to SQLite
- The **onion icon** is always accessible

## 🆘 Need Help?

1. Check the console logs for errors
2. Read SETUP.md for troubleshooting
3. Verify all dependencies are installed
4. Make sure you're using Node.js v18+

---

**Ready to build?** See SETUP.md for production build instructions!
