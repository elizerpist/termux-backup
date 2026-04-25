# Onion App - Critical Rules

## Architecture
- **Manual navigation** via `currentScreen`/`currentModal` in App.js — NO React Navigation
- **Menu screens**: `position: 'absolute', top:0, left:0, right:0, bottom:0` — never `flex: 1`
- **Render order** = z-order: MainScreen → HeaderCard → BottomCard → Menus → Modals → DragOverlay
- **refreshKey**: increments on back → remounts menus via `key={`screen-${refreshKey}`}`; MainScreen uses useEffect to re-fetch (never remounts)

## Database (expo-sqlite v13)
- `result[0].rows` — NEVER `result[0].rows._array` (undefined)
- `initDB.js` handles schema migrations automatically

## Reanimated / Gesture Handler
- Only primitives via `runOnJS` — pass `skillId`, not `skill` object
- Never access `Set`, `Map`, `Date`, refs from worklet thread

## Skia Canvas
- **Overlay Canvas**: main Canvas static, overlay handles animations
- No Reanimated SharedValues in Skia transforms — crashes
- Precompute all values before JSX — IIFE inside Canvas breaks reconciliation

## Carousel (CalendarCarousel.js + useCarousel.js)
- **5 physical slots**, each with own `slotBase[i]` SharedValue + shared `dragOffset`
- Spring `dragOffset` only — never snap it back (causes flash on Old Architecture + Skia)
- On swipe: recycle off-screen slot → shift all bases → `runOnJS` updates only recycled slot's month
- `calendarDropCallbackRef` passed only to active slot (`index === centerSlotIndex`)
- `isItemSelectedSV` disables carousel swipe when skill/worker selected

## File Structure
```
src/components/SkiaCalendarGrid.js  - calendar grid (Skia + gestures)
src/components/SkiaListView.js      - list view (Skia + gestures)
src/components/CalendarCarousel.js  - 5-slot carousel
src/components/BottomCard.js        - skill/worker selector + drag
src/components/HeaderCard.js        - top bar
src/screens/MainScreen.js           - always-mounted screen
src/hooks/useSchedule.js            - schedule state + DB
src/hooks/useCarousel.js            - carousel state
src/database/ScheduleDB.js          - schedule CRUD
src/database/initDB.js              - DB init + migrations
```

## Key Patterns
- **Pill highlight**: tap pill (no skill selected) → `highlightedPill` in App.js → 1.3x overlay
- **Skill painting**: skill selected → tap/drag cell → `onCellTouch(dateStr, shouldRemove)`
- **Worker assign**: tap worker in BottomCard while pill highlighted → `ScheduleDB.assignWorkerToEntry`
- **Drag-drop**: BottomCard pan → `onSkillDrop(x,y,skill)` → `calendarDropCallbackRef` → `addSkillToDate`
- **Pill opacity**: `hasWorker ? 1.0 : 0.5`
- **Console Viewer**: DO NOT remove — no Metro logs on Android/Termux
