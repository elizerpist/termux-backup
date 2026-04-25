# DayCard System Overhaul Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the 3-type (green/yellow/red) DayCard system with a 2-type (green/red) system that has per-card color slots (7 shades each), a fullscreen add/edit screen, and removes yellow entirely.

**Architecture:** DayCard model gains `colorSlot` (0-6). A new `day_card_color_slots.dart` data file provides 7 green and 7 red shades. `DayCardColors` resolves color from (type + colorSlot). Yellow type is removed — the enum becomes `{green, red}`, the yellow_day_avoidance constraint is unregistered, and existing yellow cards are migrated to green. The popup dialog is replaced with a fullscreen `EditDayCardScreen` (matching AddWorkerScreen pattern).

**Tech Stack:** Flutter/Dart, Hive persistence, existing slot_manager pattern

---

## File Structure

| Action | File | Responsibility |
|--------|------|----------------|
| CREATE | `lib/core/data/day_card_color_slots.dart` | 7 green + 7 red color slot data |
| MODIFY | `lib/core/utils/slot_manager.dart` | Add `getDayCardColor(type,slot)`, `getAllDayCardColorSlots(type)` |
| MODIFY | `lib/core/models/day_card.dart` | Add `colorSlot` field, remove yellow from enum, rewrite `DayCardColors` |
| MODIFY | `lib/core/database/app_database.dart` | colorSlot persist, yellow→green migration, remove yellowDayCards getter |
| CREATE | `lib/presentation/screens/edit_day_card_screen.dart` | Fullscreen add/edit screen |
| MODIFY | `lib/presentation/screens/card_section.dart` | Use fullscreen screen instead of popup, color from slot |
| MODIFY | `lib/presentation/screens/add_worker_screen.dart` | Color from slot |
| MODIFY | `lib/presentation/screens/edit_worker_screen.dart` | Color from slot |
| MODIFY | `lib/presentation/widgets/worker_card.dart` | Color from slot |
| MODIFY | `lib/presentation/widgets/day_card_strip.dart` | Color from slot |
| MODIFY | `lib/presentation/widgets/list_mode_grid.dart` | Color from slot |
| MODIFY | `lib/presentation/screens/pattern_section.dart` | Color from slot |
| MODIFY | `lib/presentation/widgets/bottom_card.dart` | Color from slot |
| DELETE | `lib/core/solver/constraints/preference/yellow_day_avoidance.dart` | Remove entirely |
| MODIFY | `lib/core/solver/constraints/register_all.dart` | Remove yellow registration |
| MODIFY | `lib/presentation/screens/constraint_manual_screen.dart` | Remove yellow entry |
| MODIFY | `lib/core/solver/constraints/fixed/red_card_block.dart` | Remove yellow string check |

---

### Task 1: Create day_card_color_slots.dart data file

**Files:**
- Create: `lib/core/data/day_card_color_slots.dart`

- [ ] **Step 1: Create the color slot data file**

```dart
// 7 green shades (engedélyező) + 7 red shades (tiltó)
// Each slot has a solid color for avatars/indicators.

const List<Map<String, dynamic>> kDayCardGreenSlots = [
  {'slot': 0, 'color': 0xFF22C55E, 'name': 'Zöld'},         // tailwind green-500
  {'slot': 1, 'color': 0xFF16A34A, 'name': 'Közép zöld'},    // green-600
  {'slot': 2, 'color': 0xFF15803D, 'name': 'Sötét zöld'},    // green-700
  {'slot': 3, 'color': 0xFF4ADE80, 'name': 'Világos zöld'},  // green-400
  {'slot': 4, 'color': 0xFF059669, 'name': 'Smaragd'},       // emerald-600
  {'slot': 5, 'color': 0xFF0D9488, 'name': 'Teal'},          // teal-600
  {'slot': 6, 'color': 0xFF65A30D, 'name': 'Lime'},          // lime-600
];

const List<Map<String, dynamic>> kDayCardRedSlots = [
  {'slot': 0, 'color': 0xFFEF4444, 'name': 'Piros'},          // red-500
  {'slot': 1, 'color': 0xFFDC2626, 'name': 'Közép piros'},    // red-600
  {'slot': 2, 'color': 0xFFB91C1C, 'name': 'Sötét piros'},    // red-700
  {'slot': 3, 'color': 0xFFF87171, 'name': 'Világos piros'},  // red-400
  {'slot': 4, 'color': 0xFFE11D48, 'name': 'Rózsa'},          // rose-600
  {'slot': 5, 'color': 0xFFDB2777, 'name': 'Pink'},           // pink-600
  {'slot': 6, 'color': 0xFFEA580C, 'name': 'Narancs-piros'},  // orange-600
];
```

---

### Task 2: Add slot_manager functions

**Files:**
- Modify: `lib/core/utils/slot_manager.dart`

- [ ] **Step 1: Add import and resolver functions**

At the top, add import:
```dart
import '../data/day_card_color_slots.dart';
```

At the bottom (before closing), add:
```dart
// ─── DayCard color slots ─────────────────────────────────────────────────────

Color getDayCardSlotColor(String type, int slot) {
  final slots = type == 'red' ? kDayCardRedSlots : kDayCardGreenSlots;
  final s = slots.firstWhere(
    (e) => e['slot'] == slot,
    orElse: () => slots[0],
  );
  return Color(s['color'] as int);
}

List<Map<String, dynamic>> getAllDayCardColorSlots(String type) =>
    type == 'red' ? kDayCardRedSlots : kDayCardGreenSlots;
```

---

### Task 3: Update DayCard model — add colorSlot, remove yellow

**Files:**
- Modify: `lib/core/models/day_card.dart`

- [ ] **Step 1: Rewrite day_card.dart**

Replace the entire file:

```dart
import 'package:flutter/material.dart';
import '../utils/slot_manager.dart';

enum DayCardType { green, red }

/// Central day card color resolver — ALL card color usage should reference this.
class DayCardColors {
  /// Solid primary color based on type + colorSlot.
  static Color solid(DayCardType type, [int colorSlot = 0]) =>
      getDayCardSlotColor(type.name, colorSlot);

  /// Dark text color for labels/abbreviations.
  static Color text(DayCardType type, [int colorSlot = 0]) {
    final base = solid(type, colorSlot);
    // Darken by blending with black at 30%
    return Color.lerp(base, const Color(0xFF000000), 0.30)!;
  }

  /// Light background tint.
  static Color bgTint(DayCardType type, [int colorSlot = 0]) =>
      solid(type, colorSlot).withOpacity(0.10);

  /// Medium opacity for borders.
  static Color border(DayCardType type, [int colorSlot = 0]) =>
      solid(type, colorSlot).withOpacity(0.35);

  /// Veil overlay for cells.
  static Color veil(DayCardType type, [int colorSlot = 0]) =>
      solid(type, colorSlot).withOpacity(0.22);
}

class DayCard {
  final String id;
  final String name;
  final DayCardType type;
  final int colorSlot;
  final int sortOrder;

  const DayCard({
    required this.id,
    required this.name,
    required this.type,
    this.colorSlot = 0,
    required this.sortOrder,
  });

  /// Auto-generated abbreviation: first 2 chars uppercased.
  String get abbreviation {
    if (name.isEmpty) return '';
    final clean = name.trim();
    if (clean.length <= 2) return clean.toUpperCase();
    return clean.substring(0, 2).toUpperCase();
  }

  /// Convenience: resolved solid color for this card.
  Color get color => DayCardColors.solid(type, colorSlot);

  DayCard copyWith({
    String? name,
    DayCardType? type,
    int? colorSlot,
    int? sortOrder,
  }) {
    return DayCard(
      id: id,
      name: name ?? this.name,
      type: type ?? this.type,
      colorSlot: colorSlot ?? this.colorSlot,
      sortOrder: sortOrder ?? this.sortOrder,
    );
  }

  Map<String, dynamic> toJson() => {
    'id': id,
    'name': name,
    'type': type.name,
    'colorSlot': colorSlot,
    'sortOrder': sortOrder,
  };

  factory DayCard.fromJson(Map<String, dynamic> json) => DayCard(
    id: json['id'] as String,
    name: json['name'] as String,
    type: DayCardType.values.firstWhere(
      (t) => t.name == json['type'],
      orElse: () => DayCardType.green, // yellow → green migration
    ),
    colorSlot: (json['colorSlot'] as num?)?.toInt() ?? 0,
    sortOrder: (json['sortOrder'] as num?)?.toInt() ?? 0,
  );
}
```

Key changes:
- `DayCardType.yellow` removed — `fromJson` fallback maps unknown types (including 'yellow') to `green`
- `colorSlot` field added (default 0)
- `DayCardColors` methods now take optional `colorSlot` parameter
- Static caches removed (trivial cost, simpler code)
- Convenience `card.color` getter added

---

### Task 4: Update AppDatabase — colorSlot, remove yellow helpers

**Files:**
- Modify: `lib/core/database/app_database.dart`

- [ ] **Step 1: Update createDayCard to accept colorSlot**

Find `createDayCard` method and add `int colorSlot = 0` parameter. Pass it to the DayCard constructor.

- [ ] **Step 2: Update updateDayCard to accept colorSlot**

Find `updateDayCard` method and add `int? colorSlot` parameter. Pass it to `copyWith`.

Remove the yellow→non-red cleanup logic (lines that check for red type change to clean workerCardConfigs — keep that, but remove any yellow-specific logic).

- [ ] **Step 3: Remove yellowDayCards getter**

Delete the `yellowDayCards` getter. Update `sortedDayCards` to remove yellow from the sort order:
```dart
const order = [DayCardType.green, DayCardType.red];
```

- [ ] **Step 4: Verify save/load roundtrip**

The `fromJson` fallback already handles yellow→green migration. The `toJson` now includes `colorSlot`. No Hive schema change needed — JSON is flexible.

---

### Task 5: Create fullscreen EditDayCardScreen

**Files:**
- Create: `lib/presentation/screens/edit_day_card_screen.dart`

- [ ] **Step 1: Create the fullscreen screen**

Model after `add_worker_screen.dart` layout pattern. Key sections:
- AppBar with back button, title ("Új kártya" / "Kártya szerkesztése"), and delete icon (edit mode only)
- Name text field (pill style, borderRadius 100)
- Type selector: 2 toggle buttons (Engedélyező / Tiltó)
- Color palette: 7 slots, changes based on selected type
- Bottom bar: Mégse + Mentés buttons

```dart
import 'package:flutter/material.dart';
import '../../core/database/app_database.dart';
import '../../core/models/day_card.dart';
import '../../core/theme/app_colors.dart';
import '../../core/utils/slot_manager.dart';

class EditDayCardScreen extends StatefulWidget {
  final String? cardId; // null = add mode
  final VoidCallback? onSaved;
  const EditDayCardScreen({super.key, this.cardId, this.onSaved});

  @override
  State<EditDayCardScreen> createState() => _EditDayCardScreenState();
}

class _EditDayCardScreenState extends State<EditDayCardScreen> {
  late final TextEditingController _nameCtrl;
  DayCardType _type = DayCardType.green;
  int _colorSlot = 0;
  bool _submitting = false;

  bool get _isEdit => widget.cardId != null;
  DayCard? _existing;

  @override
  void initState() {
    super.initState();
    if (_isEdit) {
      _existing = AppDatabase.instance.getDayCardById(widget.cardId!);
      _nameCtrl = TextEditingController(text: _existing?.name ?? '');
      _type = _existing?.type ?? DayCardType.green;
      _colorSlot = _existing?.colorSlot ?? 0;
    } else {
      _nameCtrl = TextEditingController();
    }
  }

  @override
  void dispose() { _nameCtrl.dispose(); super.dispose(); }

  Future<void> _submit() async {
    final name = _nameCtrl.text.trim();
    if (name.isEmpty) return;
    setState(() => _submitting = true);
    try {
      if (_isEdit) {
        await AppDatabase.instance.updateDayCard(
          widget.cardId!, name: name, type: _type, colorSlot: _colorSlot);
      } else {
        await AppDatabase.instance.createDayCard(
          name: name, type: _type, colorSlot: _colorSlot);
      }
      widget.onSaved?.call();
      if (mounted) Navigator.of(context).pop();
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  Future<void> _delete() async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: Colors.white,
        title: const Text('Kártya törlése'),
        content: Text('Biztosan törlöd a(z) "${_nameCtrl.text}" kártyát?'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false),
              child: const Text('Mégse')),
          TextButton(onPressed: () => Navigator.pop(ctx, true),
              child: const Text('Törlés',
                  style: TextStyle(color: Colors.red, fontWeight: FontWeight.w600))),
        ],
      ),
    );
    if (ok == true) {
      await AppDatabase.instance.deleteDayCard(widget.cardId!);
      widget.onSaved?.call();
      if (mounted) Navigator.of(context).pop();
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.white,
      appBar: AppBar(
        backgroundColor: Colors.white, elevation: 0,
        leading: IconButton(
          icon: const Icon(Icons.arrow_back, color: AppColors.text),
          onPressed: () => Navigator.of(context).pop(),
        ),
        title: Text(_isEdit ? 'Kártya szerkesztése' : 'Új kártya',
            style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700, color: AppColors.text)),
        actions: [
          if (_isEdit)
            IconButton(
              icon: const Icon(Icons.delete_outline, color: Colors.red),
              onPressed: _delete,
            ),
        ],
      ),
      body: Column(children: [
        Expanded(child: SingleChildScrollView(
          padding: const EdgeInsets.all(20),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            // Name field
            const Text('Kártya neve', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: AppColors.text)),
            const SizedBox(height: 8),
            TextField(
              controller: _nameCtrl,
              autofocus: !_isEdit,
              textCapitalization: TextCapitalization.sentences,
              decoration: InputDecoration(
                hintText: 'Név megadása',
                hintStyle: const TextStyle(color: AppColors.textSecondary),
                border: OutlineInputBorder(borderRadius: BorderRadius.circular(100)),
                enabledBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(100),
                  borderSide: const BorderSide(color: Color(0xFFDDDDDD)),
                ),
                contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
              ),
            ),
            const SizedBox(height: 24),

            // Type selector
            const Text('Típus', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: AppColors.text)),
            const SizedBox(height: 8),
            Row(children: [
              _typeButton('Engedélyező', DayCardType.green, const Color(0xFF22C55E)),
              const SizedBox(width: 10),
              _typeButton('Tiltó', DayCardType.red, const Color(0xFFEF4444)),
            ]),
            const SizedBox(height: 24),

            // Color palette
            const Text('Szín', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: AppColors.text)),
            const SizedBox(height: 8),
            Wrap(
              spacing: 10, runSpacing: 10,
              children: getAllDayCardColorSlots(_type.name).map((s) {
                final slot = s['slot'] as int;
                final color = Color(s['color'] as int);
                final selected = _colorSlot == slot;
                return GestureDetector(
                  onTap: () => setState(() => _colorSlot = slot),
                  child: Container(
                    width: 40, height: 40,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: color,
                      border: selected ? Border.all(color: Colors.black, width: 2.5) : null,
                    ),
                    child: selected ? const Icon(Icons.check, size: 18, color: Colors.white) : null,
                  ),
                );
              }).toList(),
            ),
          ]),
        )),
        // Bottom buttons
        _bottomButtons(),
      ]),
    );
  }

  Widget _typeButton(String label, DayCardType type, Color color) {
    final selected = _type == type;
    return Expanded(child: GestureDetector(
      onTap: () => setState(() {
        _type = type;
        _colorSlot = 0; // reset slot when type changes
      }),
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 14),
        decoration: BoxDecoration(
          color: selected ? color : Colors.white,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(
            color: selected ? color : const Color(0xFFDDDDDD),
            width: selected ? 2 : 1,
          ),
        ),
        child: Center(child: Text(label,
          style: TextStyle(
            fontSize: 14, fontWeight: FontWeight.w700,
            color: selected ? Colors.white : color,
          ),
        )),
      ),
    ));
  }

  Widget _bottomButtons() {
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
      child: Row(children: [
        Expanded(child: GestureDetector(
          onTap: () => Navigator.of(context).pop(),
          child: Container(
            padding: const EdgeInsets.symmetric(vertical: 14),
            decoration: BoxDecoration(
              color: AppColors.surface,
              borderRadius: BorderRadius.circular(24),
              border: Border.all(color: const Color(0xFFDDDDDD)),
            ),
            child: const Center(child: Text('Mégse',
                style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600, color: AppColors.text))),
          ),
        )),
        const SizedBox(width: 8),
        Expanded(child: GestureDetector(
          onTap: _submitting ? null : _submit,
          child: Container(
            padding: const EdgeInsets.symmetric(vertical: 14),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(24),
              gradient: const LinearGradient(colors: [AppColors.primary, AppColors.primaryEnd]),
            ),
            child: Center(child: Text(
              _submitting ? 'Mentés...' : (_isEdit ? 'Mentés' : 'Létrehozás'),
              style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600, color: Colors.white),
            )),
          ),
        )),
      ]),
    );
  }
}
```

---

### Task 6: Update card_section.dart — use fullscreen screen, color from slot

**Files:**
- Modify: `lib/presentation/screens/card_section.dart`

- [ ] **Step 1: Replace popup with fullscreen navigation**

Replace `_showCardDialog` method and `_openAddCard`/`_openEditCard` with Navigator.push to `EditDayCardScreen`.

Remove `_buildTypeCircle`, `_CardTypeSlot` widgets (no longer needed).

- [ ] **Step 2: Update grid display**

Change `_buildGrid` to split by green/red only (remove yellows section). Update `_TypeLabel` for 'Engedélyező' and 'Tiltó'.

- [ ] **Step 3: Update card avatar color**

Change `_solidColor(card.type)` → `card.color` (uses the new convenience getter).

---

### Task 7: Update all UI consumers — color from slot

**Files:**
- Modify: `lib/presentation/screens/add_worker_screen.dart`
- Modify: `lib/presentation/screens/edit_worker_screen.dart`
- Modify: `lib/presentation/widgets/worker_card.dart`
- Modify: `lib/presentation/widgets/day_card_strip.dart`
- Modify: `lib/presentation/widgets/list_mode_grid.dart`
- Modify: `lib/presentation/screens/pattern_section.dart`
- Modify: `lib/presentation/widgets/bottom_card.dart`

- [ ] **Step 1: add_worker_screen.dart + edit_worker_screen.dart**

Replace `DayCardColors.solid(card.type)` → `card.color` in the card section checkbox rows.

- [ ] **Step 2: worker_card.dart**

Replace `DayCardColors.solid(card.type)` → `card.color` in card stats page.

- [ ] **Step 3: day_card_strip.dart**

Update `_colorsForType` helper to accept a `DayCard` object instead of just type, and use `card.color` as the base. Or change calls from `DayCardColors.solid(type)` → `DayCardColors.solid(card.type, card.colorSlot)`.

- [ ] **Step 4: list_mode_grid.dart**

Replace `DayCardColors.bgTint(dayCard.type)` → `DayCardColors.bgTint(dayCard.type, dayCard.colorSlot)` and same for `border`.

- [ ] **Step 5: pattern_section.dart + bottom_card.dart**

Update `_cardTypeColor()` helpers to pass colorSlot: `DayCardColors.solid(card.type, card.colorSlot)`.

---

### Task 8: Remove yellow constraint and cleanup

**Files:**
- Delete: `lib/core/solver/constraints/preference/yellow_day_avoidance.dart`
- Modify: `lib/core/solver/constraints/register_all.dart`
- Modify: `lib/presentation/screens/constraint_manual_screen.dart`
- Modify: `lib/core/solver/constraints/fixed/red_card_block.dart`

- [ ] **Step 1: Delete yellow_day_avoidance.dart**

- [ ] **Step 2: Remove from register_all.dart**

Remove `import 'preference/yellow_day_avoidance.dart';` and the `ConstraintRegistry.register(...)` block for `yellow_day_avoidance`.

- [ ] **Step 3: Remove from constraint_manual_screen.dart**

Remove the `_entry(name: 'Sarga nap elkerules', key: 'yellow_day_avoidance', ...)` block.

- [ ] **Step 4: Clean up red_card_block.dart**

Check if `_redCardIds` method references yellow/vacation/sick strings — remove any yellow-specific logic. The method should only check for `DayCardType.red`.

---

### Task 9: Final verification

- [ ] **Step 1: Verify no remaining yellow references**

```bash
grep -rn "yellow\|Yellow\|DayCardType\.yellow" lib/ --include="*.dart"
```

Should return zero results (except possibly comments).

- [ ] **Step 2: Verify bracket balance**

```bash
python3 -c "
for f in ['lib/core/models/day_card.dart', 'lib/presentation/screens/card_section.dart', 'lib/presentation/screens/edit_day_card_screen.dart']:
    with open(f) as fh: c = fh.read()
    print(f'{f}: parens={c.count(\"(\") - c.count(\")\")}')"
```

All should be 0.
