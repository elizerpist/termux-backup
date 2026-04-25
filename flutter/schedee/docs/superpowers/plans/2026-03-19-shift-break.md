# Shift Break (Ebédszünet) Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add optional break (szünet) support to ShiftGroup with visual representation in the daily breakdown.

**Architecture:** Two new nullable fields on ShiftGroup (`breakStartMins`, `breakDurationMins`). Database CRUD updated to persist/pass these fields. Daily breakdown renders a dashed horizontal band across shift columns at the break time. Shift create/edit dialogs gain a break toggle + time/duration pickers.

**Tech Stack:** Flutter/Dart, Hive persistence, existing ShiftGroup model + AppDatabase + DailyBreakdownOverlay

**Spec:** `docs/superpowers/specs/2026-03-19-shift-break-design.md`

**IMPORTANT:** NE futtass `flutter` parancsokat (analyze, run, build stb.) — a user futtatja egy külön Termux ablakban. NE lépj be ubuntu-ba. A fájlok közvetlenül elérhetők a Termux gyökérből az abszolút útvonalon.

---

## File Map

| Action | File | Responsibility |
|--------|------|---------------|
| Modify | `lib/core/models/shift_group.dart` | Add `breakStartMins`, `breakDurationMins` fields |
| Modify | `lib/core/database/app_database.dart` | Update `createShift`, `updateShift` to accept/persist break fields |
| Modify | `lib/presentation/screens/role_section.dart` | Add break UI to `_showAddShiftDialog` and `_editShift` |
| Modify | `lib/presentation/screens/daily_breakdown_overlay.dart` | Render break band in `_buildShiftBoxes` |

---

## Chunk 1: Model + Database

### Task 1: Add break fields to ShiftGroup model

**Files:**
- Modify: `lib/core/models/shift_group.dart`

- [ ] **Step 1: Add fields to ShiftGroup**

```dart
class ShiftGroup {
  final String id;
  final String name;
  final int colorSlot;
  final int sortOrder;
  final int? breakStartMins;    // e.g. 720 = 12:00, null = no break
  final int? breakDurationMins; // e.g. 30 (minutes)

  const ShiftGroup({
    required this.id,
    required this.name,
    required this.colorSlot,
    required this.sortOrder,
    this.breakStartMins,
    this.breakDurationMins,
  });
```

- [ ] **Step 2: Update copyWith**

Add `breakStartMins` and `breakDurationMins` parameters using the existing sentinel pattern from Skill model:

```dart
  ShiftGroup copyWith({
    String? name,
    int? colorSlot,
    int? sortOrder,
    Object? breakStartMins = _shiftSentinel,
    Object? breakDurationMins = _shiftSentinel,
  }) {
    return ShiftGroup(
      id: id,
      name: name ?? this.name,
      colorSlot: colorSlot ?? this.colorSlot,
      sortOrder: sortOrder ?? this.sortOrder,
      breakStartMins: breakStartMins == _shiftSentinel
          ? this.breakStartMins
          : breakStartMins as int?,
      breakDurationMins: breakDurationMins == _shiftSentinel
          ? this.breakDurationMins
          : breakDurationMins as int?,
    );
  }
```

Add sentinel at the bottom of the file:

```dart
const Object _shiftSentinel = Object();
```

- [ ] **Step 3: Update toJson / fromJson**

toJson — add the two fields:
```dart
  Map<String, dynamic> toJson() => {
    'id': id,
    'name': name,
    'colorSlot': colorSlot,
    'sortOrder': sortOrder,
    'breakStartMins': breakStartMins,
    'breakDurationMins': breakDurationMins,
  };
```

fromJson — parse them with null fallback:
```dart
  factory ShiftGroup.fromJson(Map<String, dynamic> json) => ShiftGroup(
    id: json['id'] as String,
    name: json['name'] as String? ?? '',
    colorSlot: (json['colorSlot'] as num?)?.toInt() ?? 0,
    sortOrder: (json['sortOrder'] as num?)?.toInt() ?? 0,
    breakStartMins: (json['breakStartMins'] as num?)?.toInt(),
    breakDurationMins: (json['breakDurationMins'] as num?)?.toInt(),
  );
```

---

### Task 2: Update AppDatabase shift methods

**Files:**
- Modify: `lib/core/database/app_database.dart`

- [ ] **Step 1: Update `createShift`**

At line ~766, add optional break parameters:

```dart
  Future<ShiftGroup> createShift({
    required String name,
    required int colorSlot,
    int? breakStartMins,
    int? breakDurationMins,
  }) async {
    final shift = ShiftGroup(
      id: generateId(),
      name: name,
      colorSlot: colorSlot,
      sortOrder: DateTime.now().millisecondsSinceEpoch,
      breakStartMins: breakStartMins,
      breakDurationMins: breakDurationMins,
    );
    _shifts = [..._shifts, shift];
    await _save();
    return shift;
  }
```

- [ ] **Step 2: Update `updateShift`**

At line ~789, add optional break parameters using the sentinel pattern:

```dart
  static const Object _shiftBreakSentinel = Object();

  Future<ShiftGroup> updateShift(String id, {
    String? name,
    int? colorSlot,
    Object? breakStartMins = _shiftBreakSentinel,
    Object? breakDurationMins = _shiftBreakSentinel,
  }) async {
    final idx = _shifts.indexWhere((s) => s.id == id);
    if (idx < 0) throw Exception('Shift not found: $id');
    final updated = _shifts[idx].copyWith(
      name: name,
      colorSlot: colorSlot,
      breakStartMins: breakStartMins == _shiftBreakSentinel
          ? _shiftSentinel   // pass through sentinel → keep existing
          : breakStartMins,
      breakDurationMins: breakDurationMins == _shiftBreakSentinel
          ? _shiftSentinel
          : breakDurationMins,
    );
    final list = List<ShiftGroup>.from(_shifts);
    list[idx] = updated;
    _shifts = list;
    await _save();
    return updated;
  }
```

**Note:** Since the sentinel objects are different (`_shiftBreakSentinel` in AppDatabase vs `_shiftSentinel` in ShiftGroup), we need a simpler approach. Instead, use the ShiftGroup's own sentinel:

```dart
  Future<ShiftGroup> updateShift(String id, {
    String? name,
    int? colorSlot,
    Object? breakStartMins = _updateSentinel,
    Object? breakDurationMins = _updateSentinel,
  }) async {
    final idx = _shifts.indexWhere((s) => s.id == id);
    if (idx < 0) throw Exception('Shift not found: $id');

    final old = _shifts[idx];
    final updated = ShiftGroup(
      id: old.id,
      name: name ?? old.name,
      colorSlot: colorSlot ?? old.colorSlot,
      sortOrder: old.sortOrder,
      breakStartMins: breakStartMins == _updateSentinel
          ? old.breakStartMins
          : breakStartMins as int?,
      breakDurationMins: breakDurationMins == _updateSentinel
          ? old.breakDurationMins
          : breakDurationMins as int?,
    );

    final list = List<ShiftGroup>.from(_shifts);
    list[idx] = updated;
    _shifts = list;
    await _save();
    return updated;
  }

  static const Object _updateSentinel = Object();
```

This replaces the existing `updateShift` method entirely (line 789-798).

---

## Chunk 2: Shift Edit/Create UI

### Task 3: Add break section to shift create dialog

**Files:**
- Modify: `lib/presentation/screens/role_section.dart`

- [ ] **Step 1: Add break UI to `_showAddShiftDialog`**

Location: the `_showAddShiftDialog` function starting at line 182. Add break toggle + pickers after the color picker `Wrap` widget (after line 221), inside the `Column(mainAxisSize: MainAxisSize.min, children: [...])`'s children list.

Add two state variables at the top of the `StatefulBuilder` (alongside `colorSlot`):

```dart
  int colorSlot = 0;
  bool breakEnabled = false;
  int breakStartMins = 720;   // 12:00 default
  int breakDurationMins = 30; // 30 min default
```

After the color Wrap widget (line 221), add:

```dart
            const SizedBox(height: 16),
            // ── Break section ──
            Row(
              children: [
                const Text('Szünet', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600)),
                const Spacer(),
                Switch(
                  value: breakEnabled,
                  onChanged: (v) => setState(() => breakEnabled = v),
                ),
              ],
            ),
            if (breakEnabled) ...[
              const SizedBox(height: 8),
              Row(
                children: [
                  const Text('Kezdés:', style: TextStyle(fontSize: 12)),
                  const SizedBox(width: 8),
                  GestureDetector(
                    onTap: () async {
                      final picked = await showTimePicker(
                        context: ctx,
                        initialTime: TimeOfDay(
                          hour: breakStartMins ~/ 60,
                          minute: breakStartMins % 60,
                        ),
                      );
                      if (picked != null) {
                        setState(() => breakStartMins = picked.hour * 60 + picked.minute);
                      }
                    },
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                      decoration: BoxDecoration(
                        border: Border.all(color: Colors.grey.shade400),
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: Text(
                        '${(breakStartMins ~/ 60).toString().padLeft(2, '0')}:${(breakStartMins % 60).toString().padLeft(2, '0')}',
                        style: const TextStyle(fontSize: 14),
                      ),
                    ),
                  ),
                  const SizedBox(width: 16),
                  const Text('Időtartam:', style: TextStyle(fontSize: 12)),
                  const SizedBox(width: 8),
                  DropdownButton<int>(
                    value: breakDurationMins,
                    underline: const SizedBox(),
                    items: const [
                      DropdownMenuItem(value: 15, child: Text('15p')),
                      DropdownMenuItem(value: 20, child: Text('20p')),
                      DropdownMenuItem(value: 30, child: Text('30p')),
                      DropdownMenuItem(value: 45, child: Text('45p')),
                      DropdownMenuItem(value: 60, child: Text('60p')),
                    ],
                    onChanged: (v) => setState(() => breakDurationMins = v!),
                  ),
                ],
              ),
            ],
```

Update the `createShift` call (line 228) to pass break params:

```dart
              await AppDatabase.instance.createShift(
                name: nameCtrl.text.trim(),
                colorSlot: colorSlot,
                breakStartMins: breakEnabled ? breakStartMins : null,
                breakDurationMins: breakEnabled ? breakDurationMins : null,
              );
```

---

### Task 4: Add break section to shift edit dialog

**Files:**
- Modify: `lib/presentation/screens/role_section.dart`

- [ ] **Step 1: Add break UI to `_editShift`**

Location: the `_editShift` method starting at line 3169. Add state variables after line 3171:

```dart
    final nameCtrl = TextEditingController(text: shift.name);
    int colorSlot = shift.colorSlot;
    bool breakEnabled = shift.breakStartMins != null;
    int breakStartMins = shift.breakStartMins ?? 720;
    int breakDurationMins = shift.breakDurationMins ?? 30;
```

After the color `Wrap` widget (after line 3199), add the same break section UI as Task 3 (Switch + time picker + duration dropdown). Copy the identical widget tree from Task 3 Step 1.

Update the `updateShift` call (line 3205-3206) to pass break params:

```dart
                await AppDatabase.instance.updateShift(shift.id,
                    name: nameCtrl.text.trim(),
                    colorSlot: colorSlot,
                    breakStartMins: breakEnabled ? breakStartMins : null,
                    breakDurationMins: breakEnabled ? breakDurationMins : null,
                );
```

---

## Chunk 3: Daily Breakdown Visual

### Task 5: Render break band in daily breakdown

**Files:**
- Modify: `lib/presentation/screens/daily_breakdown_overlay.dart`

- [ ] **Step 1: Add `_buildBreakBands` method**

Add a new method after `_buildShiftBoxes()` (after line ~1350). This method iterates shift groups (same logic as `_buildShiftBoxes`) and renders a dashed horizontal band at the break time.

```dart
  /// Renders horizontal break bands across shift columns.
  List<Widget> _buildBreakBands() {
    final widgets = <Widget>[];
    final cols = _cols;
    if (cols.isEmpty) return widgets;

    final db = AppDatabase.instance;
    // Track processed shift+drop combos to avoid duplicates
    final seen = <String>{};

    int i = 0;
    while (i < cols.length) {
      final shiftId = cols[i].parentShiftId;
      if (shiftId == null) { i++; continue; }

      final dropIdx = cols[i].sourceDropIndex;
      final key = '$shiftId:$dropIdx';
      int j = i;
      while (j < cols.length && cols[j].parentShiftId == shiftId && cols[j].sourceDropIndex == dropIdx) j++;

      if (seen.contains(key)) { i = j; continue; }
      seen.add(key);

      final shift = db.shifts.where((s) => s.id == shiftId).firstOrNull;
      if (shift == null || shift.breakStartMins == null || shift.breakDurationMins == null) {
        i = j;
        continue;
      }

      final shiftColor = getShiftColor(shift.colorSlot);
      final breakStart = shift.breakStartMins!;
      final breakEnd = breakStart + shift.breakDurationMins!;

      // Position: same left/width as shift box columns
      final leftPx = i * (_kColW + _kColGap);
      final width = (j - i) * (_kColW + _kColGap) - _kColGap;

      final topPx = (breakStart - _dynamicDayStart) * _kPxPerMin;
      final height = shift.breakDurationMins! * _kPxPerMin;

      widgets.add(Positioned(
        left: leftPx,
        top: topPx,
        child: Container(
          width: width,
          height: height,
          decoration: BoxDecoration(
            color: shiftColor.withOpacity(0.12),
            border: Border.symmetric(
              horizontal: BorderSide(
                color: shiftColor.withOpacity(0.5),
                width: 1.0,
                strokeAlign: BorderSide.strokeAlignCenter,
              ),
            ),
          ),
          child: CustomPaint(
            painter: _DashedLinePainter(color: shiftColor.withOpacity(0.3)),
            size: Size(width, height),
          ),
        ),
      ));

      i = j;
    }
    return widgets;
  }
```

- [ ] **Step 2: Add `_DashedLinePainter`**

Add at the bottom of the file (before the last closing brace or after other painters):

```dart
class _DashedLinePainter extends CustomPainter {
  final Color color;
  const _DashedLinePainter({required this.color});

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = color
      ..strokeWidth = 0.8;

    // Horizontal dashed lines across the band
    const dashW = 4.0;
    const gapW = 3.0;
    final midY = size.height / 2;

    double x = 0;
    while (x < size.width) {
      canvas.drawLine(Offset(x, midY), Offset(min(x + dashW, size.width), midY), paint);
      x += dashW + gapW;
    }
  }

  @override
  bool shouldRepaint(covariant _DashedLinePainter old) => color != old.color;
}
```

- [ ] **Step 3: Insert break bands into the Stack**

Find where `_buildShiftBoxes()` is called in the widget tree. It's inside the scrollable content Stack. Add `..._buildBreakBands(),` right after `..._buildShiftBoxes(),` so break bands render on top of shift boxes but below skill blocks.

Search for `_buildShiftBoxes()` usage in the `build` method and add the break bands call right after it:

```dart
              ..._buildShiftBoxes(),
              ..._buildBreakBands(),
```

---

## Summary

| Task | What | Files |
|------|------|-------|
| 1 | ShiftGroup model: add `breakStartMins`, `breakDurationMins` | `shift_group.dart` |
| 2 | AppDatabase: update `createShift`, `updateShift` | `app_database.dart` |
| 3 | Add shift dialog: break toggle + pickers | `role_section.dart` |
| 4 | Edit shift dialog: break toggle + pickers | `role_section.dart` |
| 5 | Daily breakdown: render dashed break band | `daily_breakdown_overlay.dart` |
