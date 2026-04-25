# Worker Schedule Section Redesign

**Date:** 2026-03-14
**Status:** Approved
**Approach:** #1 — Minimal in-place changes, existing patterns

---

## Overview

A Worker scheduling mód (HeaderCard alatti `WorkerScheduleSection`) worker kártyáinak átdolgozása: drag-to-reorder, vizuális módosítások, mini calendar pill redesign paging-gel.

## Érintett fájlok

| Fájl | Változás |
|------|----------|
| `lib/presentation/screens/worker_schedule_section.dart` | Worker card UI, drag-to-reorder, pill redesign, separator törlés |
| `lib/core/database/app_database.dart` | `_workerScheduleOrder` mező + API |
| `lib/core/utils/column_color_resolver.dart` | Csak import — `resolveColumnName()` és `resolveColumnPrimaryColor()` használata (nem módosul) |

---

## 1. Worker kártya módosítások

### Avatar
- Squircle (`borderRadius: 10`) → **kör** (`BoxShape.circle`)
- Méret marad: 36×36

### Bal szín sáv
- **Törlés**: A 4px gradient `Positioned` bar eltávolítása
- A `Stack` + `Positioned` struktúra egyszerűsödik sima `Column`-ra
- `EdgeInsets.only(left: 4)` content padding → `EdgeInsets.zero`

### Chevron
- `Icons.keyboard_arrow_down_rounded` → szöveges `›` (U+203A) karakter
- Font: Outfit (implicit, azonos a MonthNavBar `‹`/`›` karaktereivel)
- `AnimatedRotation` turns-ben: csukott = **0.25** (90° → lefelé mutat), nyitott = **0.75** (270° → felfelé mutat)
- A 26×26 szürke box megmarad (`Color(0xFFF4F4F4)`, `borderRadius: 8`)
- Font méret/weight: vizuálisan illeszkedő (pl. 15px, w700)

### Változatlan elemek
- Count badge (kerek pill, műszak szám)
- Név, műszak szám szöveg
- AnimatedSize expand/collapse

---

## 2. Drag-to-Reorder

### Mechanizmus
1. **LongPress** → drag indul
2. **Eredeti eltűnik** (`Opacity(opacity: 0)`)
3. **Ghost** követi az ujjat — lásd Ghost specifikáció lent
4. **Gap animáció** — többi kártya elhúzódik, helyet csinál (team box minta)
5. **Elengedés** → lista reorder célpozícióba → persist
6. **Csukott és nyitott** kártya egyaránt draggelhető

Nincs DragTarget, nincs teal border — tiszta lista reorder.

### Ghost specifikáció
- **Méret**: szélesség `0.5 × képernyőszélesség`, magasság auto (tartalom által)
- **Tartalom**: kör avatar (28×28) + név (fontSize 11, w600), vízszintesen elrendezve
- **Háttér**: `Colors.white`, `borderRadius: 12`
- **Árnyék**: `BoxShadow(color: Color(0x33000000), offset: Offset(0, 4), blurRadius: 12)`
- **Opacity**: 0.85
- **Wrap**: `Material(color: Colors.transparent)` — szöveg stílus örökléshez

### Sort order tárolás

A schedule nézet **saját független sorrendet** kap — nem a fő `_workers` listát módosítja.
Indok: a bottom card worker section grid-je és a schedule nézet lista más kontextus, más rendezés.

> **Meglévő minta**: `persistWorkerOrder(List<Worker>)` a fő worker listát rendezi.
> Az új `_workerScheduleOrder` ettől független, de azonos persist mintát követ.

- **Mező**: `List<String> _workerScheduleOrder` (worker id-k)
- **Hive kulcs**: `_kWorkerScheduleOrder`
- **Inicializálás**: Ha üres → `workers` lista sorrendjét veszi
- **Új worker**: lista végére
- **Törölt worker**: automatikusan eltávolítva (`deleteWorker()`-ben)

### API
```dart
List<Worker> get workersInScheduleOrder
Future<void> persistWorkerScheduleOrder(List<String> orderedIds) async
```

Az API `List<String> orderedIds`-t fogad (nem fromId+newIndex) — konzisztens a meglévő `persistWorkerOrder`, `persistSkillOrder`, `persistTeamOrder` mintákkal.

### Optimistic update & _suppressReload minta

> **Ismert bug pattern** (lásd: `feedback_shift_drag.md`): ha `_save()` triggereli a `notifyListeners()`-t, a `ListenableBuilder` újraépít stale adattal, mielőtt a persist befejeződne.

A `WorkerScheduleSection` közvetlenül `ListenableBuilder(listenable: AppDatabase.instance)`-t használ, ezért:

1. A widget-ben `_suppressRebuild` flag kell
2. A reorder szekvencia:
```dart
_suppressRebuild = true;
try {
  // Optimistic: lokálisan átrendez
  final ids = _currentOrder.toList();
  ids.remove(fromId);
  ids.insert(newIndex, fromId);
  _currentOrder = ids;
  setState(() {}); // optimistic UI update
  await AppDatabase.instance.persistWorkerScheduleOrder(ids);
} finally {
  _suppressRebuild = false;
}
```
3. A `ListenableBuilder` builder-jében: `if (_suppressRebuild) return _cachedChild;`

### ListView
A meglévő `ListView.builder` marad, de `workers` helyett `workersInScheduleOrder`-t használ.

---

## 3. Mini Calendar Pill Redesign

### _DayCell → StatefulWidget konverzió

A `_DayCell` jelenleg `StatelessWidget`. A paging feature `int _page` state-et igényel → **StatefulWidget**-re konvertálás.

**Page reset**: `_page` visszaáll 0-ra, ha:
- A hónap változik (widget újraépül új `dateKey`-jel)
- A worker card összecsukódik (widget eltávolítódik a tree-ből → state eldobva)

### Pill méretezés

```
Cella minHeight:        72px
Header (napszám):      ~12px
Body terület:           60px

Layout (3 pill, margin-only spacing):
  pill × 3:             18px each, margin top 2px
  3 × (2 + 18) =        60px  ✓  (exact fit)

Pill magasság:          18px
Font méret:             10px (height: 1.2 → 12px, marad 6px vert padding)
Pill horizontal padding: 4px (EdgeInsets.symmetric(horizontal: 4))
```

### Paging logika
- **≤ 3 pill**: Nincs paging, minden pill látszik
- **> 3 pill**: 3 pill per oldal, tap cellán (nem pill-en) → következő oldal
- **Wrap-around**: Utolsó oldalról → vissza a 0. oldalra (ciklikus)
- **Page indicator**: `1/2` szöveg a cella header **jobb felső sarkában**
  - Font: ~7px, `AppColors.textSecondary`
  - Header `Stack`-ké alakul: napszám bal oldalon, indicator jobb felsőben
  - Csak akkor jelenik meg, ha `totalPages > 1`

### Pill megjelenés

| Állapot | Háttér | Szöveg szín | Border |
|---------|--------|-------------|--------|
| Aktív (worker assigned) | Solid `columnColor` | Fehér | Nincs |
| Inaktív (not assigned) | `columnColor.withOpacity(0.18)` | `columnColor` (full opacity) | `columnColor.withOpacity(0.40)`, 0.5px |

- **Szöveg**: `resolveColumnName(col)` — oszlopnév
- **Font**: Outfit, 10px, `FontWeight.w600`
- **Horizontal padding**: `EdgeInsets.symmetric(horizontal: 4)`
- **BorderRadius**: 99 (pill shape)
- **Overflow**: `TextOverflow.ellipsis`, `maxLines: 1`
- **Alignment**: `Center` child, szöveg vertikálisan középen

### Tap viselkedés
- **Pill tap**: assign/unassign toggle (változatlan logika)
- **Cella tap** (nem pill-en): oldalváltás (ciklikus wrap-around)
- Pill `GestureDetector.onTap` elnyeli az eventet → nem jut el a cella handler-hez

---

## 4. Separator eltávolítás

A `_WorkerMiniCalendar`-ban a DayCardStrip és a naptár grid közötti szürke vonal törlése:
```dart
// TÖRLÉS:
Container(
  height: 1,
  margin: const EdgeInsets.only(left: 4),
  color: const Color(0xFFF0F2F4),
)
```
