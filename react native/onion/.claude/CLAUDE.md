# Onion App - Critical Rules

## Architecture
- **Manual navigation** via `currentScreen`/`currentModal` state in App.js — NO React Navigation
- **Menu screens** MUST use `position: 'absolute', top: 0, left: 0, right: 0, bottom: 0` — never `flex: 1`
- **Render order** = z-order: MainScreen → HeaderCard → BottomCard → Menus → Modals → DragOverlay
- **refreshKey** increments on `navigation.goBack()` → forces menu remount via `key={`screen-${refreshKey}`}`
- MainScreen watches `refreshKey` via useEffect to call `refreshEntries()` (stays mounted, never remounts)

## Database (expo-sqlite v13)
- Use `result[0].rows` — NEVER `result[0].rows._array` (returns undefined)
- Schema migration in `initDB.js` removes old `hourly_rate` column automatically

## Reanimated / Gesture Handler
- Only primitives cross worklet→JS thread: pass `skillId` (string), not `skill` object via `runOnJS`
- Look up full object on JS thread: `const skill = skills.find(s => s.id === skillId)`
- Never access `Set`, `Map`, `Date`, refs from worklet thread

## Skia Canvas
- **Overlay Canvas pattern**: main Canvas is static (no animation state), overlay Canvas handles animations
- State-based RAF is fine for small overlay surfaces (one cell), not for full grid
- No Reanimated SharedValues in Skia transforms — causes crashes
- Precompute all values BEFORE JSX (outside Canvas children) — IIFE inside Canvas breaks reconciliation

## Carousel — Infinite-Track Architecture (FINAL SOLUTION)

### Problem
Old Architecture (Hermes+Bridge): JSI writes (SharedValue) arrive at native faster than bridge (React state).
Any carousel that snaps `translateY` back after a spring will flash old content for 1-2 frames. With Skia
async rasterization this becomes 500ms–1s of blank/wrong content. No opacity trick can fix this
(useEffect=too late, useLayoutEffect+rAF=500ms delayed, useLayoutEffect+withTiming=Skia not ready,
makeImageSnapshot=unreliable off-screen on Android).

### Solution: Per-Slot SharedValue Base Positions
Each physical slot has its own `slotBase[i]` SharedValue. Shared `dragOffset` adds to each for visual Y.
**The slot sliding into center NEVER has its content changed during motion — zero flash.**

- At rest: `bases=[0, SH, 2SH, 3SH, 4SH]`, `dragOffset=-2SH` → slot2 visual Y=0 (center)
- Gesture: spring `dragOffset` (never snap it back)
- Spring callback (worklet, UI thread): find min-base slot → recycle to max+SH → shift ALL bases ±SH → normalize dragOffset → `runOnJS(onSwipeForward)` updates ONLY the recycled (off-screen) slot's month
- `SlotView`: `position: 'absolute'`, `useAnimatedStyle(() => ({ top: slotBase.value + dragOffset.value }))`

### useCarousel API
```
{ slotMonths, centerSlotIndex, slotBases[5], dragOffset, onSwipeForward, onSwipeBackward, resetToToday }
```
`calendarDropCallbackRef` pass only to active slot: `index === centerSlotIndex ? ref : null`

### React.memo + per-month slices
SlotView bails out if date count + entry count unchanged → prevents 5x Skia re-rasterization.
`gestureStartDrag` SharedValue captured in `onBegin` → `onUpdate: gestureStartDrag.value + e.translationY`

## File Structure
```
src/components/SkiaCalendarGrid.js  - Main calendar (Skia Canvas + gestures)
src/components/CalendarCarousel.js  - 5-slot vertical carousel
src/components/BottomCard.js        - Skills/workers selector with drag support
src/components/HeaderCard.js        - Top bar
src/screens/MainScreen.js           - Always-mounted calendar screen
src/hooks/useSchedule.js            - Schedule state + DB operations
src/hooks/useCarousel.js            - Month carousel state
src/database/ScheduleDB.js          - Schedule CRUD
src/database/initDB.js              - DB init + migrations
```

## Key Patterns
- **Pill highlight**: tap pill (no skill selected) → `highlightedPill` state in App.js → 1.3x overlay
- **Skill painting**: tap/drag cell (skill selected in BottomCard) → `onCellTouch(dateStr, shouldRemove)`
- **Worker assignment**: tap worker in BottomCard while pill highlighted → `ScheduleDB.assignWorkerToEntry`
- **Drag-drop**: BottomCard panGesture → `onSkillDrop(x,y,skill)` → `onSkillDropRef` → `calendarDropCallbackRef` → `onSkillDrop(dateStr, skillId)` → `addSkillToDate`
- **Pill opacity**: `hasWorker ? 1.0 : 0.5` (incomplete entries are dim)

## Console Viewer
- DO NOT remove — developer can't see Metro logs on Android/Termux
