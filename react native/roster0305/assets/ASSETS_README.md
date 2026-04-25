# Assets Placeholders

The following placeholder images need to be added before building:

## Required Assets

1. **icon.png** (1024x1024)
   - Main app icon
   - Used for: App launcher icon

2. **splash.png** (1242x2436)
   - Splash screen image
   - Used for: App loading screen

3. **adaptive-icon.png** (1024x1024)
   - Android adaptive icon foreground
   - Used for: Android adaptive icons

4. **notification-icon.png** (96x96)
   - Notification icon (white on transparent)
   - Used for: Push notifications

## Generating Placeholders

You can use online tools or the following command to generate placeholder images:

```bash
# Using ImageMagick (if available)
convert -size 1024x1024 xc:#8B4513 icon.png
convert -size 1242x2436 xc:#8B4513 splash.png
convert -size 1024x1024 xc:#8B4513 adaptive-icon.png
convert -size 96x96 xc:#FFFFFF notification-icon.png
```

Or simply use the Expo default assets by removing the references in app.json temporarily.

## Icon Slots

Icons for workers are handled through @expo/vector-icons (Ionicons), so no additional icon assets are needed.
