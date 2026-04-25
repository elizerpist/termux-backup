# Event Mode Design

**Date:** 2026-03-14
**Status:** Approved

---

## Összefoglaló

Event rendszer bevezetése: Event adatmodell + database, Event Mode lista nézet (Google Calendar-szerű), event megjelenítés a sum/tagolt/calendar/daily breakdown nézetekben, Add/Edit Event menü, Fast Assignment Card event mód.

---

## 1. Event Adatmodell

### Event entity

```dart
class Event {
  final String id;
  String name;
  int colorSlot;              // 21 szín — ugyanaz mint worker (központi slot rendszer)
  DateTime startDateTime;     // kezdés (dátum + idő)
  DateTime endDateTime;       // vég (dátum + idő)
  bool countsAsWorkTime;      // beleszámít-e munkaidőbe (statisztikához)
  List<String> assignedWorkerIds;  // hozzárendelt workerek
  WorkerScope workerScope;    // ki rendelhető hozzá
}

class WorkerScope {
  bool everyone;              // mindenki pipa
  List<String> workerIds;     // egyedi workerek
  List<String> teamIds;       // teamek (→ team összes tagja)
}
```

### Szín rendszer
- Ugyanaz a 21 szín mint a worker menüben
- `getEventGradient(int slot)` → `kWorkerColorSlots` reuse (mint `getColumnGradient` a team slotokat)
- Ha user színt vagy nevet módosít → mindenhol azonnal változik (notifyListeners)

### Database
- Központi Event CRUD az `AppDatabase`-ben
- Hive persistence (`db_events` key)
- Minta: Worker CRUD pattern
- Metódusok: `createEvent()`, `updateEvent()`, `deleteEvent()`, `getEventById()`, `getEventsForDate(String dateKey)`, `getEventsForMonth(int year, int month)`, `assignWorkerToEvent()`, `removeWorkerFromEvent()`

---

## 2. Sum View — Event hasábok + separator

### Layout
```
┌──────────────────────────────────────────────────┐
│ [<]  EVENT SZEKCIÓ       │ BEOSZTÁS SZEKCIÓ      │
│                          │                        │
│ Time │ EvCol1 │ EvCol2   │ Time │ Col1 │ Col2 ... │
│ 8:00 │ ██████ │          │ 8:00 │ ████ │ ████     │
│ 9:00 │ ██████ │          │ 9:00 │ ████ │ ████     │
│ 10:00│ ██████ │ ██████   │ 10:00│ ████ │ ████     │
│ 11:00│ ██████ │ ██████   │ 11:00│ ████ │ ████     │
│ 12:00│        │ ██████   │ 12:00│      │          │
│      │        │          │      │      │          │
└──────────────────────────────────────────────────┘
```

### Szabályok
- Bal oldalt: event hasábok az időtengelyen pozícionálva
- Separator vonal (vertikális, szaggatott sárga — mint a shift határ)
- Jobb oldalt: beosztás oszlopok (jelenlegi Gantt)
- **Chevron gomb** a separator-on: `<` bezár (event szekció elrejt), `>` megnyit
- Bezárva: csak a beosztás oszlopok látszanak (teljes szélesség)
- Átfedő eventek → új oszlop (mint a skilleknél)

### Event hasáb megjelenése
- Skill-szélességű hasáb (~86px mint `_kColW`)
- Idő tengelyen pozícionálva (startMins → endMins, `_kPxPerMin` skála)
- Event színe a hasáb háttere (gradient)
- Event neve a hasáb tetején
- Worker avatarok: annyi fér amennyi → "..." / "+N" ha több van
- **Tap** hasábra → Edit Event menü
- **Worker drag-and-drop** a hasábra (DragTarget<String>)
- **Worker eltávolítás** X gombbal az avataron

---

## 3. Tagolt View — Event blokkok

- Eventek mint blokkok (mint shiftek), saját szekció kerettel
- Külön oldalra rendezhetők (mint a shiftek a page rendszerben)
- Alapból: saját "Eventek" blokk az oldalon
- Worker drag-and-drop + X törlés
- Standard oszlopszélesség, saját időtengely

---

## 4. Event Mode Lista Nézet (HeaderCard "Event" pill)

### Google Calendar-szerű layout
- Vertikális scrollozható lista
- **Hónap header**: évszak neve + placeholder kép (később beépített PNG-k)
  - Kép méret: teljes szélesség, ~150px magasság
  - Hónap neve a képen: "2026. március" fehér bold szöveg
- **Heti bontás**: "2026. már. 1–7." sorok
  - Ha nincs event azon a héten → csak a dátumtartomány szöveg
  - Ha van event → dátumszám (napszám) + event card(ok)

### Event card
- Szín: event gradient háttér
- Tartalom: event név + időpont ("10:00–12:00")
- Worker avatarok: csak avatar sor (kis körök)
- Ha nem fér el mind → "..." jelzés
- **Tap** kártyára → Edit Event menü
- **Adaptív**: több event egy napon → egymás alatt, **egy dátumszám** (az első mellett)

### FAB gomb
- Ugyanolyan mint a bottom card worker szekciójában
- Tap → Add New Event menü

---

## 5. Add/Edit Event Menü

### Dialog tartalom
- **Név** mező (TextField)
- **Szín picker** (21 kör, worker slot rendszer mintájára — `getEventGradient()`)
- **Kezdés** dátum + idő picker
- **Vég** dátum + idő picker
- **Worker scope szekció**:
  - "Mindenki" checkbox (pipa → minden worker rendelhető)
  - Egyenként: worker lista multi-select
  - Team: team lista multi-select (kiválasztott team → összes tagja rendelhető)
  - Kombinálható: egyedi workerek + team-ek együtt
- **"Beleszámít munkaidőbe?"** toggle (bool)
- **"Hozzáadás mindenkihez"** gomb — az összes scope-ban lévő workert hozzárendeli
- **Mentés** / **Törlés** gombok

---

## 6. Calendar Grid Integráció

### Napcella
- Event pill a napcellan (szín + event név, mint a shift pillek)
- Ha több event → több pill (vagy "+N" ha nem fér)

### Tap → Fast Assignment Card event mód
- A fast assignment card shift oldalai UTÁN → event oldalak
- Chevronokkal váltható: shift1, shift2, ..., event1, event2, ...
- Event oldal: event hasábok (mint a sum view-ban)
- Standard szélességű hasábok, worker avatarok alul
- Worker drag-and-drop a bottom card-ról

---

## 7. Daily Breakdown

### Sum mode
- Event hasábok a bal oldalon (separator-ral elválasztva a beosztástól)
- Ugyanaz a logika mint a fő sum view-ban
- Bezárható/nyitható chevronnal

### Tagolt mode
- Eventek mint blokkok (mint shiftek)
- Saját oldal(ak)ra rendezhetők

---

## 8. Központi szín rendszer

- `getEventGradient(int slot)` → `kWorkerColorSlots` reuse
- `getAllEventColorSlots()` → `kWorkerColorSlots`
- Ha user módosítja az event színét/nevét → `notifyListeners()` → minden nézet frissül
- A worker hozzárendelés/eltávolítás szintén → azonnali frissítés mindenhol

---

## 9. Interakciók összefoglaló

| Nézet | Event megjelenés | Worker hozzárendelés | Tap akció |
|-------|-----------------|---------------------|-----------|
| Sum view | Hasáb (bal, separator) | Drag-and-drop + X | Edit Event menü |
| Tagolt view | Blokk (mint shift) | Drag-and-drop + X | Edit Event menü |
| Event Mode lista | Card (Google Cal) | Csak avatarok, tap→edit | Edit Event menü |
| Calendar grid | Pill a cellán | Fast card-ban | Fast card event mód |
| Daily breakdown sum | Hasáb (bal, separator) | Drag-and-drop + X | Edit Event menü |
| Daily breakdown tagolt | Blokk | Drag-and-drop + X | Edit Event menü |
| Fast assignment card | Hasáb per event page | Drag-and-drop | — |
