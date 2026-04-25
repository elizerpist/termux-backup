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
src/components/SkiaCalendarGrid.js   - calendar grid (Skia + gestures)
src/components/SkiaListView.js       - list view (Skia + gestures)
src/components/CalendarCarousel.js   - 5-slot carousel
src/components/KanbanView.js         - kanban view (shifts×days 2D scroll)
src/components/WorkerCalendarView.js - worker mini-calendar view
src/components/BottomCard.js         - worker/pattern/catalogue selector + drag
src/components/HeaderCard.js         - top bar + mode strip
src/screens/MainScreen.js            - always-mounted screen (routes to view)
src/hooks/useSchedule.js             - schedule state + DB
src/hooks/useCarousel.js             - carousel state
src/database/ScheduleDB.js           - schedule CRUD
src/database/initDB.js               - DB init + migrations (PRAGMA user_version for versioning)
```

## Key Patterns
- **Pill highlight**: tap pill (no skill selected) → `highlightedPill` in App.js → 1.3x overlay
- **Worker assign**: tap worker in BottomCard while pill highlighted → `ScheduleDB.assignWorkerToEntry`
- **Drag-drop (catalogue)**: catalogue items are DRAG-ONLY — tap/longpress disabled (`dragOnly={true}` prop on `HighlightableDraggablePill`/`HighlightableSkillItem`). Drag → `onSkillDrop(x,y,item)` → `calendarDropCallbackRef` → `addItemToDate`. Same item can be dropped multiple times.
- **Catalogue hierarchy**: shifts (always shown) → skills not in any shift → roles not in any skill/shift. No duplicates. See `scrollMode === 'catalogue'` section in BottomCard.js.
- **DB versioning**: `PRAGMA user_version` used for one-time migrations. v1 = catalogue reset to empty state.
- **Pill opacity**: `hasWorker ? 1.0 : 0.5`
- **Console Viewer**: DO NOT remove — no Metro logs on Android/Termux

## View Modes
- **HeaderCard mode strip**: Shift | List | Kanban | Worker | Event
- **Bottom nav**: Calendar | Statistics | [FAB] | Event | Attendance
- List mode: `viewMode === 'list'` → SkiaListView
- Kanban mode: `calendarMode === 'kanban'` → KanbanView (shifts as columns, days as rows, worker drop)
- Worker mode: `calendarMode === 'worker'` → WorkerCalendarView (worker cards + mini calendars)

## Pinch-to-Zoom (DayBreakdownModal)
- **NEVER use RNGH Gesture.Pinch** — enters BEGAN on every touch → jumps on tap/swipe. Use `PanResponder`
- **PanResponder claim**: `onStartShouldSetPanResponderCapture: (e) => e.nativeEvent.touches.length >= 2`
- **Two Animated.Views**: inner = natural size + `transform:[translateX,translateY,scale]`; outer (`wrapperStyle`) = `W*S × H*S` real-time via `useAnimatedStyle` — ScrollView sees correct content size
- **Top-left anchor**: `translateX: (W/2)*(S-1), translateY: (H/2)*(S-1), scale: S`
- **Double-tap reset**: `onTouchStart`/`onTouchEnd` on outer View (raw events, no blocking)
- **Scroll reset**: zoom-out → `setHScrollEnabled(false)` + `scrollTo({x:0})` (Android retains stale offset)
- **SharedValues**: `zoomScale`, `fitScaleSV` (auto-fit target), `naturalContentWSV`, `naturalContentHSV`
