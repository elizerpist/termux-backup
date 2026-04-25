# Event Mode Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Event rendszer: adatmodell + database CRUD, Event Mode lista nézet (Google Calendar-szerű), Add/Edit Event menü, event integráció a sum/tagolt/calendar/breakdown nézetekbe.

**Architecture:** 3 fázis: (A) Event modell + DB + slot manager, (B) Event Mode lista nézet + Add/Edit menük, (C) Event integráció a meglévő nézetekbe. Minták: Worker CRUD, AddWorkerScreen, slot_manager gradients.

**Tech Stack:** Flutter/Dart, Hive (local persistence), existing AppDatabase pattern

**Spec:** `docs/superpowers/specs/2026-03-14-event-mode-design.md`

---

## File Structure

### New files
| File | Responsibility |
|------|---------------|
| `lib/core/models/event.dart` | Event + WorkerScope modellek |
| `lib/presentation/screens/event_mode_view.dart` | Event Mode lista nézet (Google Calendar-szerű) |
| `lib/presentation/screens/add_event_screen.dart` | Új event létrehozó form |
| `lib/presentation/screens/edit_event_screen.dart` | Event szerkesztő form |

### Modified files
| File | Changes |
|------|---------|
| `lib/core/utils/slot_manager.dart` | `getEventGradient()`, `getAllEventColorSlots()` |
| `lib/core/database/app_database.dart` | Event CRUD, Hive persistence, worker-event assign/remove |
| `lib/main.dart` | 'event' headerMode → EventModeView widget |
| `lib/presentation/widgets/calendar_grid.dart` | Event pill a napcellán |
| `lib/presentation/widgets/fast_column_card.dart` | Event pages a fast card-ban |
| `lib/presentation/screens/daily_breakdown_overlay.dart` | Event hasábok a sum view bal oldalán |
| `lib/presentation/screens/daily_breakdown_tagolt.dart` | Event blokkok |

---

## Chunk 1: Event Model + Database

### Task 1: Event modell

**Files:**
- Create: `lib/core/models/event.dart`

- [ ] **Step 1: Event + WorkerScope modellek**

```dart
import '../utils/id_generator.dart';

class WorkerScope {
  final bool everyone;
  final List<String> workerIds;
  final List<String> teamIds;

  const WorkerScope({
    this.everyone = true,
    this.workerIds = const [],
    this.teamIds = const [],
  });

  WorkerScope copyWith({
    bool? everyone,
    List<String>? workerIds,
    List<String>? teamIds,
  }) => WorkerScope(
    everyone: everyone ?? this.everyone,
    workerIds: workerIds ?? this.workerIds,
    teamIds: teamIds ?? this.teamIds,
  );

  Map<String, dynamic> toJson() => {
    'everyone': everyone,
    'workerIds': workerIds,
    'teamIds': teamIds,
  };

  factory WorkerScope.fromJson(Map<String, dynamic> j) => WorkerScope(
    everyone: j['everyone'] as bool? ?? true,
    workerIds: (j['workerIds'] as List?)?.map((e) => e as String).toList() ?? [],
    teamIds: (j['teamIds'] as List?)?.map((e) => e as String).toList() ?? [],
  );
}

class Event {
  final String id;
  String name;
  int colorSlot;
  DateTime startDateTime;
  DateTime endDateTime;
  bool countsAsWorkTime;
  List<String> assignedWorkerIds;
  WorkerScope workerScope;

  Event({
    required this.id,
    required this.name,
    required this.colorSlot,
    required this.startDateTime,
    required this.endDateTime,
    this.countsAsWorkTime = false,
    this.assignedWorkerIds = const [],
    this.workerScope = const WorkerScope(),
  });

  static final _sentinel = Object();

  Event copyWith({
    String? name,
    int? colorSlot,
    DateTime? startDateTime,
    DateTime? endDateTime,
    bool? countsAsWorkTime,
    List<String>? assignedWorkerIds,
    WorkerScope? workerScope,
  }) => Event(
    id: id,
    name: name ?? this.name,
    colorSlot: colorSlot ?? this.colorSlot,
    startDateTime: startDateTime ?? this.startDateTime,
    endDateTime: endDateTime ?? this.endDateTime,
    countsAsWorkTime: countsAsWorkTime ?? this.countsAsWorkTime,
    assignedWorkerIds: assignedWorkerIds ?? this.assignedWorkerIds,
    workerScope: workerScope ?? this.workerScope,
  );

  /// dateKey for a given date: "yyyy-MM-dd"
  bool occursOnDate(String dateKey) {
    final d = DateTime.parse(dateKey);
    final startDate = DateTime(startDateTime.year, startDateTime.month, startDateTime.day);
    final endDate = DateTime(endDateTime.year, endDateTime.month, endDateTime.day);
    return !d.isBefore(startDate) && !d.isAfter(endDate);
  }

  /// Start minutes from midnight (for Gantt positioning)
  int get startMins => startDateTime.hour * 60 + startDateTime.minute;

  /// End minutes from midnight
  int get endMins => endDateTime.hour * 60 + endDateTime.minute;

  Map<String, dynamic> toJson() => {
    'id': id,
    'name': name,
    'colorSlot': colorSlot,
    'startDateTime': startDateTime.toIso8601String(),
    'endDateTime': endDateTime.toIso8601String(),
    'countsAsWorkTime': countsAsWorkTime,
    'assignedWorkerIds': assignedWorkerIds,
    'workerScope': workerScope.toJson(),
  };

  factory Event.fromJson(Map<String, dynamic> j) => Event(
    id: j['id'] as String? ?? generateId(),
    name: j['name'] as String? ?? '',
    colorSlot: (j['colorSlot'] as num?)?.toInt() ?? 0,
    startDateTime: DateTime.tryParse(j['startDateTime'] as String? ?? '') ?? DateTime.now(),
    endDateTime: DateTime.tryParse(j['endDateTime'] as String? ?? '') ?? DateTime.now(),
    countsAsWorkTime: j['countsAsWorkTime'] as bool? ?? false,
    assignedWorkerIds: (j['assignedWorkerIds'] as List?)?.map((e) => e as String).toList() ?? [],
    workerScope: j['workerScope'] != null
        ? WorkerScope.fromJson(j['workerScope'] as Map<String, dynamic>)
        : const WorkerScope(),
  );
}
```

- [ ] **Step 2:** Commit

---

### Task 2: Slot manager — getEventGradient

**Files:**
- Modify: `lib/core/utils/slot_manager.dart`

- [ ] **Step 1:** Hozzáadni (a getColumnGradient után):

```dart
List<Color> getEventGradient(int slot) {
  final s = kWorkerColorSlots.firstWhere(
    (e) => e['slot'] == slot,
    orElse: () => kWorkerColorSlots[0],
  );
  return [Color(s['colorA'] as int), Color(s['colorB'] as int)];
}

Color getEventColorA(int slot) => getEventGradient(slot)[0];
List<Map<String, dynamic>> getAllEventColorSlots() => kWorkerColorSlots;
```

Megjegyzés: `kWorkerColorSlots`-ot használja — ugyanaz a 21 szín mint a workereknél.

- [ ] **Step 2:** Commit

---

### Task 3: AppDatabase — Event CRUD

**Files:**
- Modify: `lib/core/database/app_database.dart`

- [ ] **Step 1:** Import + Hive key + field

```dart
// Import (top of file):
import '../models/event.dart';

// Hive key (near other _k constants):
static const _kEvents = 'db_events';

// Field (near other lists):
List<Event> _events = [];
```

- [ ] **Step 2:** Getter + query methods

```dart
List<Event> get events => List.unmodifiable(_events);

Event? getEventById(String id) {
  try { return _events.firstWhere((e) => e.id == id); } catch (_) { return null; }
}

List<Event> getEventsForDate(String dateKey) {
  return _events.where((e) => e.occursOnDate(dateKey)).toList();
}

List<Event> getEventsForMonth(int year, int month) {
  return _events.where((e) {
    final s = e.startDateTime;
    final ed = e.endDateTime;
    return (s.year == year && s.month == month) ||
           (ed.year == year && ed.month == month) ||
           (s.isBefore(DateTime(year, month, 1)) && ed.isAfter(DateTime(year, month + 1, 0)));
  }).toList();
}
```

- [ ] **Step 3:** CRUD methods

```dart
Future<Event> createEvent({
  required String name,
  required int colorSlot,
  required DateTime startDateTime,
  required DateTime endDateTime,
  bool countsAsWorkTime = false,
  List<String> assignedWorkerIds = const [],
  WorkerScope workerScope = const WorkerScope(),
}) async {
  final event = Event(
    id: generateId(),
    name: name,
    colorSlot: colorSlot,
    startDateTime: startDateTime,
    endDateTime: endDateTime,
    countsAsWorkTime: countsAsWorkTime,
    assignedWorkerIds: assignedWorkerIds,
    workerScope: workerScope,
  );
  _events = [..._events, event];
  await _save();
  return event;
}

Future<Event> updateEvent(
  String id, {
  String? name,
  int? colorSlot,
  DateTime? startDateTime,
  DateTime? endDateTime,
  bool? countsAsWorkTime,
  List<String>? assignedWorkerIds,
  WorkerScope? workerScope,
}) async {
  final idx = _events.indexWhere((e) => e.id == id);
  if (idx < 0) throw Exception('Event not found: $id');
  final updated = _events[idx].copyWith(
    name: name,
    colorSlot: colorSlot,
    startDateTime: startDateTime,
    endDateTime: endDateTime,
    countsAsWorkTime: countsAsWorkTime,
    assignedWorkerIds: assignedWorkerIds,
    workerScope: workerScope,
  );
  final list = List<Event>.from(_events);
  list[idx] = updated;
  _events = list;
  await _save();
  return updated;
}

Future<void> deleteEvent(String id) async {
  _events = _events.where((e) => e.id != id).toList();
  await _save();
}

Future<void> assignWorkerToEvent(String eventId, String workerId) async {
  final idx = _events.indexWhere((e) => e.id == eventId);
  if (idx < 0) return;
  final event = _events[idx];
  if (event.assignedWorkerIds.contains(workerId)) return;
  final updated = event.copyWith(
    assignedWorkerIds: [...event.assignedWorkerIds, workerId],
  );
  final list = List<Event>.from(_events);
  list[idx] = updated;
  _events = list;
  await _save();
}

Future<void> removeWorkerFromEvent(String eventId, String workerId) async {
  final idx = _events.indexWhere((e) => e.id == eventId);
  if (idx < 0) return;
  final event = _events[idx];
  final updated = event.copyWith(
    assignedWorkerIds: event.assignedWorkerIds.where((id) => id != workerId).toList(),
  );
  final list = List<Event>.from(_events);
  list[idx] = updated;
  _events = list;
  await _save();
}

Future<void> assignAllScopeWorkersToEvent(String eventId) async {
  final idx = _events.indexWhere((e) => e.id == eventId);
  if (idx < 0) return;
  final event = _events[idx];
  final scopeWorkerIds = _resolveScopeWorkerIds(event.workerScope);
  final updated = event.copyWith(assignedWorkerIds: scopeWorkerIds);
  final list = List<Event>.from(_events);
  list[idx] = updated;
  _events = list;
  await _save();
}

List<String> _resolveScopeWorkerIds(WorkerScope scope) {
  if (scope.everyone) return _workers.map((w) => w.id).toList();
  final ids = <String>{};
  ids.addAll(scope.workerIds);
  for (final teamId in scope.teamIds) {
    for (final entry in _workerTeamMap.entries) {
      if (entry.value == teamId) ids.add(entry.key);
    }
  }
  return ids.toList();
}
```

- [ ] **Step 4:** _save() bővítés — add `box.put(_kEvents, jsonEncode(_events.map((e) => e.toJson()).toList()))` to the `Future.wait` list

- [ ] **Step 5:** init() bővítés — add `_events = _parseEvents(box.get(_kEvents));`

- [ ] **Step 6:** Parser — add:

```dart
static List<Event> _parseEvents(String? json) {
  if (json == null) return [];
  try { return (jsonDecode(json) as List).map((e) => Event.fromJson(e as Map<String, dynamic>)).toList(); }
  catch (_) { return []; }
}
```

- [ ] **Step 7:** Commit

---

## Chunk 2: Event Mode Lista Nézet + Add/Edit Menük

### Task 4: Add Event Screen

**Files:**
- Create: `lib/presentation/screens/add_event_screen.dart`

- [ ] **Step 1:** Teljes form az AddWorkerScreen mintájára:

State: `_nameCtrl`, `_colorSlot`, `_startDateTime`, `_endDateTime`, `_countsAsWorkTime`, `_workerScope`, `_submitting`

Form elemek:
- Név TextField
- Szín picker (7 oszlopos grid, `getAllEventColorSlots()`, `getEventGradient()`)
- Kezdés: dátum + idő pickerek (showDatePicker + showTimePicker)
- Vég: dátum + idő pickerek
- Worker scope szekció:
  - "Mindenki" Switch
  - Ha nem mindenki: worker multi-select lista + team multi-select lista
- "Beleszámít munkaidőbe?" Switch
- Mentés gomb → `AppDatabase.instance.createEvent(...)`

A fejlesztő az AddWorkerScreen-t (add_worker_screen.dart) mintának használja. Scaffold + body + save pattern azonos.

- [ ] **Step 2:** Commit

---

### Task 5: Edit Event Screen

**Files:**
- Create: `lib/presentation/screens/edit_event_screen.dart`

- [ ] **Step 1:** Az EditWorkerScreen mintájára:

- `eventId` param
- `_loadEvent()` init-ben
- Ugyanazok a form elemek mint AddEventScreen
- Update → `AppDatabase.instance.updateEvent(eventId, ...)`
- Delete → confirmation dialog → `AppDatabase.instance.deleteEvent(eventId)`
- "Hozzáadás mindenkihez" gomb → `AppDatabase.instance.assignAllScopeWorkersToEvent(eventId)`

- [ ] **Step 2:** Commit

---

### Task 6: Event Mode View (Google Calendar lista)

**Files:**
- Create: `lib/presentation/screens/event_mode_view.dart`

- [ ] **Step 1:** A teljes lista nézet:

```dart
class EventModeView extends StatefulWidget {
  final int refreshToken;
  const EventModeView({super.key, this.refreshToken = 0});
  @override
  State<EventModeView> createState() => _EventModeViewState();
}
```

**Layout struktúra:**
- ListView.builder a hónapokra (infinite scroll, mint MonthCarousel)
- Minden hónapra:
  1. **Hónap header** — placeholder Container (teljes szélesség, ~150px, szín gradiens + hónap neve)
  2. **Heti sorok** — az adott hónap hetei ("2026. már. 1–7.")
  3. Ha van event az adott héten → dátumszám + event card(ok) egymás alatt
  4. Ha nincs event → csak a dátumtartomány szöveg

**Event card:**
- Háttér: `getEventGradient(event.colorSlot)` gradient
- Tartalom: event.name + időpont formatted
- Tap → Edit Event Screen navigáció (Navigator.push)
- Avatarok: nem a kártyán, csak tap → edit-ben

**FAB gomb:**
- FloatingActionButton a jobb alsó sarokban
- Tap → Add Event Screen navigáció

**Évszak header:**
- Placeholder gradiens (tavasz: zöld, nyár: sárga, ősz: narancs, tél: kék)
- Hónap neve fehér bold text
- Később PNG-re cserélhető

- [ ] **Step 2:** Commit

---

### Task 7: main.dart — Event mode bekötés

**Files:**
- Modify: `lib/main.dart`

- [ ] **Step 1:** Import `event_mode_view.dart`
- [ ] **Step 2:** A headerMode switch-ben (kb. line 297-362) hozzáadni:

```dart
else if (_headerMode == 'event')
  Expanded(child: EventModeView(refreshToken: _calRefreshToken))
```

- [ ] **Step 3:** Commit

---

## Chunk 3: Event Integráció

### Task 8: Calendar grid — event pill a napcellán

**Files:**
- Modify: `lib/presentation/widgets/calendar_grid.dart`

- [ ] **Step 1:** A napcellákon (ahol jelenleg shift/skill pillek vannak) hozzáadni event pilleket is:

- `AppDatabase.instance.getEventsForDate(dateKey)` lekérés
- Minden event → kis pill (event szín + event név, mint a shift pillek)
- Ha nem fér el mind → "+N" jelzés

A fejlesztő olvassa el a calendar_grid.dart jelenlegi pill renderelését és ugyanazt a mintát kövesse.

- [ ] **Step 2:** Commit

---

### Task 9: Fast Assignment Card — event pages

**Files:**
- Modify: `lib/presentation/widgets/fast_column_card.dart`

- [ ] **Step 1:** A `_buildPages()` metódusban a shift oldalak UTÁN hozzáadni event oldalakat:

```dart
// After shift pages...
final events = AppDatabase.instance.getEventsForDate(widget.dateKey);
for (final event in events) {
  pages.add(_CardPage(
    name: event.name,
    shiftId: null,
    columns: [], // Events don't have schedule columns
    event: event, // Add Event? field to _CardPage
  ));
}
```

- [ ] **Step 2:** Új `_EventPageContent` widget az event oldalakhoz:
- Event hasáb (szín + név + idő)
- Worker avatarok (horizontális sor)
- DragTarget<String> worker hozzárendeléshez
- Ha sok avatar → oldalra scrollozható

- [ ] **Step 3:** A `FastColumnCard.build()`-ben ellenőrizni: ha a page event-es → `_EventPageContent`, egyébként a meglévő `_ColumnBarsArea` + `_WorkerSlotsRow`.

- [ ] **Step 4:** Commit

---

### Task 10: Daily Breakdown Sum View — event hasábok bal oldalon

**Files:**
- Modify: `lib/presentation/screens/daily_breakdown_overlay.dart`

- [ ] **Step 1:** A `_buildBody()` metódusban a meglévő InteractiveViewer (shift oszlopok) ELOTT hozzáadni egy event szekciót bal oldalra:

Struktúra:
```
[Chevron<] [EventCols] [Separator|] [TimAxis] [ShiftCols...]
```

- Event szekció: `getEventsForDate(dateKey)` → event hasábok
- Átfedő eventek → külön oszlop (greedy placement, mint a skilleknél)
- Separator vonal (vertikális, szaggatott sárga)
- Chevron gomb: `<` bezár / `>` megnyit

State: `bool _eventSectionOpen = true;`

- [ ] **Step 2:** Event hasáb widget:
- Szín: `getEventGradient(event.colorSlot)`
- Idő: `_minToY(event.startMins)` → `_minToY(event.endMins)` pozícionálás
- Worker avatarok: max amennyi elfér + "..." ha több
- DragTarget<String>: worker hozzárendelés
- Tap: Edit Event Screen
- X gomb avataron: worker eltávolítás

- [ ] **Step 3:** Commit

---

### Task 11: Daily Breakdown Tagolt View — event blokkok

**Files:**
- Modify: `lib/presentation/screens/daily_breakdown_tagolt.dart`

- [ ] **Step 1:** A `_DailyBreakdownTagoltState._ensurePages()` és `_buildPages()` (vagy a groups építés) bővítése:

Event-ek mint külön blokk-csoport (mint a shift-ek és standalone-ok). Az event-eknek saját szekció keret (event szín border).

```dart
// After shift/standalone groups in build():
final events = AppDatabase.instance.getEventsForDate(widget.dateKey);
for (final event in events) {
  // Add event as a block section
  // ... _EventBlock widget with event details, worker avatars, drag targets
}
```

- [ ] **Step 2:** `_EventBlock` widget:
- Event szín keret
- Név + időpont header
- Worker avatarok sor (DragTarget + X eltávolítás)
- Oldalra scrollozható ha sok avatar

- [ ] **Step 3:** Commit

---

## Összefoglaló — implementációs sorrend

| Task | Chunk | Leírás | Függőség |
|------|-------|--------|----------|
| 1 | Model | Event + WorkerScope modellek | — |
| 2 | Model | getEventGradient() slot manager | — |
| 3 | Model | AppDatabase Event CRUD | 1, 2 |
| 4 | UI | Add Event Screen | 3 |
| 5 | UI | Edit Event Screen | 3 |
| 6 | UI | Event Mode lista nézet | 3 |
| 7 | UI | main.dart event mode bekötés | 6 |
| 8 | Integráció | Calendar grid event pill | 3 |
| 9 | Integráció | Fast card event pages | 3 |
| 10 | Integráció | Daily breakdown sum event hasábok | 3 |
| 11 | Integráció | Daily breakdown tagolt event blokkok | 3 |
