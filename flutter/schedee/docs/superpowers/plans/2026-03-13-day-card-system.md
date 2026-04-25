# Day Card System Implementation Plan

> **[2026-03-24 UPDATE]** Ez a terv elavult. A DayCard rendszer átírva: yellow típus törölve, 2 típus maradt (green/red). Egyedi colorSlot (7 szín/típus). Fullscreen EditDayCardScreen. Lásd: `2026-03-24-daycard-overhaul.md`

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement a user-defined day card system (red/yellow/green types) for marking worker availability and preferences on calendar days, with constraint solver integration.

**Architecture:** New `DayCard` model with 3 fixed types (red/yellow/green). Cards are created globally in the Header Card settings dropdown, assigned per-worker per-day in the worker mini calendar via a scrollable card strip + painting mode. Red cards have per-worker hour values configured in the worker edit screen. The constraint solver uses card types for scheduling decisions (H4 block, S3 reward, S4 penalty) with per-card configurable scores.

**Tech Stack:** Flutter, Hive (local DB), ChangeNotifier (state management)

**Spec:** `docs/superpowers/specs/2026-03-13-day-card-system-design.md`

---

## File Structure

### New files
| File | Responsibility |
|------|---------------|
| `lib/core/models/day_card.dart` | DayCard model + DayCardType enum |
| `lib/presentation/widgets/day_card_strip.dart` | Scrollable card strip widget for worker mini calendar |
| `lib/presentation/screens/day_card_manager_screen.dart` | DayCard CRUD dialog (create/edit/delete cards) |

### Modified files
| File | Changes |
|------|---------|
| `lib/core/database/app_database.dart` | Add DayCard storage, WorkerCardConfig, WorkerDayCard maps + CRUD methods |
| `lib/presentation/widgets/header_card.dart` | Add "Nap kártyák" menu item to settings dropdown |
| `lib/presentation/screens/worker_schedule_section.dart` | Integrate card strip, painting mode, colored day cell headers |
| `lib/presentation/screens/add_worker_screen.dart` | Add "Kártya órák" section for red cards |
| `lib/presentation/screens/edit_worker_screen.dart` | Add "Kártya órák" section for red cards |

---

## Chunk 1: Data Layer

### Task 1: DayCard model

**Files:**
- Create: `lib/core/models/day_card.dart`

- [ ] **Step 1: Create the DayCard model file**

```dart
// lib/core/models/day_card.dart

enum DayCardType { green, yellow, red }

class DayCard {
  final String id;
  final String name;
  final DayCardType type;
  final int sortOrder;

  const DayCard({
    required this.id,
    required this.name,
    required this.type,
    required this.sortOrder,
  });

  /// Auto-generated abbreviation: first 2 chars uppercased.
  /// "Szabadság" → "SZ", "Táppénz" → "TP"
  String get abbreviation {
    if (name.isEmpty) return '';
    final clean = name.trim();
    if (clean.length <= 2) return clean.toUpperCase();
    return clean.substring(0, 2).toUpperCase();
  }

  DayCard copyWith({
    String? name,
    DayCardType? type,
    int? sortOrder,
  }) {
    return DayCard(
      id: id,
      name: name ?? this.name,
      type: type ?? this.type,
      sortOrder: sortOrder ?? this.sortOrder,
    );
  }

  Map<String, dynamic> toJson() => {
    'id': id,
    'name': name,
    'type': type.name,
    'sortOrder': sortOrder,
  };

  factory DayCard.fromJson(Map<String, dynamic> json) => DayCard(
    id: json['id'] as String,
    name: json['name'] as String,
    type: DayCardType.values.firstWhere(
      (t) => t.name == json['type'],
      orElse: () => DayCardType.green,
    ),
    sortOrder: (json['sortOrder'] as num?)?.toInt() ?? 0,
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add lib/core/models/day_card.dart
git commit -m "feat: add DayCard model with DayCardType enum"
```

---

### Task 2: AppDatabase — DayCard storage + CRUD

**Files:**
- Modify: `lib/core/database/app_database.dart`

- [ ] **Step 1: Add import and Hive constants**

At the top of `app_database.dart`, add the import:
```dart
import '../models/day_card.dart';
```

Add these constants after the existing `_kRrConstraints`:
```dart
static const _kDayCards          = 'db_day_cards';
static const _kWorkerCardConfigs = 'db_worker_card_configs';
static const _kWorkerDayCards    = 'db_worker_day_cards';
```

- [ ] **Step 2: Add state fields**

After the existing `_daySchedules` field, add:
```dart
List<DayCard> _dayCards = [];
// workerId → { cardId → hours } (only red cards)
Map<String, Map<String, double>> _workerCardConfigs = {};
// workerId → { dateKey → cardId }
Map<String, Map<String, String>> _workerDayCards = {};
```

- [ ] **Step 3: Add parse helpers**

Add after existing parse methods:
```dart
List<DayCard> _parseDayCards(String? raw) {
  if (raw == null || raw.isEmpty) return [];
  final list = jsonDecode(raw) as List;
  return list.map((e) => DayCard.fromJson(e as Map<String, dynamic>)).toList();
}

Map<String, Map<String, double>> _parseWorkerCardConfigs(String? raw) {
  if (raw == null || raw.isEmpty) return {};
  final outer = jsonDecode(raw) as Map<String, dynamic>;
  return outer.map((wId, inner) => MapEntry(
    wId,
    (inner as Map<String, dynamic>).map((cId, v) => MapEntry(cId, (v as num).toDouble())),
  ));
}

Map<String, Map<String, String>> _parseWorkerDayCards(String? raw) {
  if (raw == null || raw.isEmpty) return {};
  final outer = jsonDecode(raw) as Map<String, dynamic>;
  return outer.map((wId, inner) => MapEntry(
    wId,
    (inner as Map<String, dynamic>).map((dk, cId) => MapEntry(dk, cId as String)),
  ));
}
```

- [ ] **Step 4: Load in init()**

Inside `init()`, after the last existing parse call, add:
```dart
_dayCards = _parseDayCards(box.get(_kDayCards));
_workerCardConfigs = _parseWorkerCardConfigs(box.get(_kWorkerCardConfigs));
_workerDayCards = _parseWorkerDayCards(box.get(_kWorkerDayCards));
```

- [ ] **Step 5: Add to _save()**

Inside the `Future.wait([...])` block in `_save()`, add:
```dart
box.put(_kDayCards, jsonEncode(_dayCards.map((c) => c.toJson()).toList())),
box.put(_kWorkerCardConfigs, jsonEncode(
  _workerCardConfigs.map((wId, inner) => MapEntry(wId, inner)),
)),
box.put(_kWorkerDayCards, jsonEncode(
  _workerDayCards.map((wId, inner) => MapEntry(wId, inner)),
)),
```

- [ ] **Step 6: Add DayCard CRUD methods**

```dart
// ── DayCard CRUD ──────────────────────────────────────────────────────

List<DayCard> get dayCards => List.unmodifiable(_dayCards);

List<DayCard> get greenDayCards =>
    _dayCards.where((c) => c.type == DayCardType.green).toList()
      ..sort((a, b) => a.sortOrder.compareTo(b.sortOrder));

List<DayCard> get yellowDayCards =>
    _dayCards.where((c) => c.type == DayCardType.yellow).toList()
      ..sort((a, b) => a.sortOrder.compareTo(b.sortOrder));

List<DayCard> get redDayCards =>
    _dayCards.where((c) => c.type == DayCardType.red).toList()
      ..sort((a, b) => a.sortOrder.compareTo(b.sortOrder));

/// Sorted: green → yellow → red, then by sortOrder within type.
List<DayCard> get sortedDayCards {
  final list = List<DayCard>.from(_dayCards);
  list.sort((a, b) {
    final typeOrder = a.type.index.compareTo(b.type.index);
    if (typeOrder != 0) return typeOrder;
    return a.sortOrder.compareTo(b.sortOrder);
  });
  return list;
}

DayCard? getDayCardById(String id) {
  final idx = _dayCards.indexWhere((c) => c.id == id);
  return idx < 0 ? null : _dayCards[idx];
}

Future<DayCard> createDayCard({
  required String name,
  required DayCardType type,
}) async {
  final card = DayCard(
    id: generateId(),
    name: name,
    type: type,
    sortOrder: _dayCards.where((c) => c.type == type).length,
  );
  _dayCards = [..._dayCards, card];
  await _save();
  return card;
}

Future<DayCard> updateDayCard(String id, {
  String? name,
  DayCardType? type,
  int? sortOrder,
}) async {
  final idx = _dayCards.indexWhere((c) => c.id == id);
  if (idx < 0) throw Exception('DayCard not found: $id');
  final updated = _dayCards[idx].copyWith(
    name: name,
    type: type,
    sortOrder: sortOrder,
  );
  final list = List<DayCard>.from(_dayCards);
  list[idx] = updated;
  _dayCards = list;
  await _save();
  return updated;
}

Future<void> deleteDayCard(String id) async {
  _dayCards = _dayCards.where((c) => c.id != id).toList();
  // Clean up all worker-day assignments referencing this card
  for (final wId in _workerDayCards.keys) {
    _workerDayCards[wId]!.removeWhere((_, cId) => cId == id);
  }
  // Clean up worker card configs referencing this card
  for (final wId in _workerCardConfigs.keys) {
    _workerCardConfigs[wId]!.remove(id);
  }
  await _save();
}

Future<void> reorderDayCards(List<DayCard> reordered) async {
  _dayCards = List<DayCard>.from(reordered);
  for (int i = 0; i < _dayCards.length; i++) {
    final list = List<DayCard>.from(_dayCards);
    list[i] = _dayCards[i].copyWith(sortOrder: i);
    _dayCards = list;
  }
  await _save();
}
```

- [ ] **Step 7: Add WorkerCardConfig methods**

```dart
// ── WorkerCardConfig (per-worker hours for red cards) ─────────────────

double getWorkerCardHours(String workerId, String cardId) {
  return _workerCardConfigs[workerId]?[cardId] ?? 0;
}

Map<String, double> getWorkerCardConfigs(String workerId) {
  return Map.unmodifiable(_workerCardConfigs[workerId] ?? {});
}

Future<void> setWorkerCardHours(String workerId, String cardId, double hours) async {
  final map = Map<String, double>.from(_workerCardConfigs[workerId] ?? {});
  map[cardId] = hours;
  _workerCardConfigs = Map<String, Map<String, double>>.from(_workerCardConfigs)
    ..[workerId] = map;
  await _save();
}
```

- [ ] **Step 8: Add WorkerDayCard methods**

```dart
// ── WorkerDayCard (daily card assignments) ────────────────────────────

String? getWorkerDayCardId(String workerId, String dateKey) {
  return _workerDayCards[workerId]?[dateKey];
}

DayCard? getWorkerDayCard(String workerId, String dateKey) {
  final cardId = _workerDayCards[workerId]?[dateKey];
  if (cardId == null) return null;
  return getDayCardById(cardId);
}

Map<String, String> getWorkerDayCardsForMonth(String workerId, int year, int month) {
  final prefix = '${year.toString().padLeft(4, '0')}-'
      '${month.toString().padLeft(2, '0')}-';
  final workerMap = _workerDayCards[workerId] ?? {};
  return Map.fromEntries(
    workerMap.entries.where((e) => e.key.startsWith(prefix)),
  );
}

/// Toggle: if same card already on this day, remove it. Otherwise set it.
Future<void> toggleWorkerDayCard(String workerId, String dateKey, String cardId) async {
  final map = Map<String, String>.from(_workerDayCards[workerId] ?? {});
  if (map[dateKey] == cardId) {
    map.remove(dateKey);
  } else {
    map[dateKey] = cardId;
  }
  _workerDayCards = Map<String, Map<String, String>>.from(_workerDayCards)
    ..[workerId] = map;
  await _save();
}

Future<void> removeWorkerDayCard(String workerId, String dateKey) async {
  final map = Map<String, String>.from(_workerDayCards[workerId] ?? {});
  map.remove(dateKey);
  _workerDayCards = Map<String, Map<String, String>>.from(_workerDayCards)
    ..[workerId] = map;
  await _save();
}
```

- [ ] **Step 9: Clean up worker day cards on worker delete**

In the existing `deleteWorker()` method, add before `await _save()`:
```dart
_workerDayCards.remove(id);
_workerCardConfigs.remove(id);
```

- [ ] **Step 10: Commit**

```bash
git add lib/core/database/app_database.dart
git commit -m "feat: add DayCard storage, WorkerCardConfig, WorkerDayCard to AppDatabase"
```

---

## Chunk 2: DayCard Management UI

### Task 3: DayCard manager screen

**Files:**
- Create: `lib/presentation/screens/day_card_manager_screen.dart`

- [ ] **Step 1: Create the DayCard manager dialog**

This is a bottom sheet / dialog opened from the Header Card settings dropdown. It shows the list of existing DayCards with:
- Each card: colored card shape + name + delete button (top-right)
- Tap card → edit dialog (name + type)
- "Új kártya" button → create dialog (name + type)

```dart
// lib/presentation/screens/day_card_manager_screen.dart

import 'package:flutter/material.dart';
import '../../core/database/app_database.dart';
import '../../core/models/day_card.dart';
import '../../core/theme/app_colors.dart';

class DayCardManagerScreen extends StatelessWidget {
  const DayCardManagerScreen({super.key});

  static Future<void> show(BuildContext context) {
    return showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => const DayCardManagerScreen(),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      constraints: BoxConstraints(
        maxHeight: MediaQuery.of(context).size.height * 0.7,
      ),
      decoration: const BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          // Handle bar
          Container(
            margin: const EdgeInsets.only(top: 10),
            width: 36,
            height: 4,
            decoration: BoxDecoration(
              color: const Color(0xFFD9D9D9),
              borderRadius: BorderRadius.circular(2),
            ),
          ),
          // Title
          const Padding(
            padding: EdgeInsets.fromLTRB(20, 14, 20, 10),
            child: Text(
              'Nap kártyák',
              style: TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.w700,
                color: AppColors.text,
              ),
            ),
          ),
          const Divider(height: 1),
          // Card list
          Flexible(
            child: ListenableBuilder(
              listenable: AppDatabase.instance,
              builder: (context, _) {
                final cards = AppDatabase.instance.sortedDayCards;
                if (cards.isEmpty) {
                  return const Padding(
                    padding: EdgeInsets.all(32),
                    child: Text(
                      'Nincs kártya. Hozz létre egyet!',
                      style: TextStyle(color: AppColors.textSecondary, fontSize: 13),
                    ),
                  );
                }
                return ListView.separated(
                  shrinkWrap: true,
                  padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                  itemCount: cards.length,
                  separatorBuilder: (_, __) => const SizedBox(height: 8),
                  itemBuilder: (_, i) => _DayCardTile(card: cards[i]),
                );
              },
            ),
          ),
          // Add button
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 20),
            child: SizedBox(
              width: double.infinity,
              child: ElevatedButton.icon(
                onPressed: () => _showCreateDialog(context),
                icon: const Icon(Icons.add_rounded, size: 18),
                label: const Text('Új kártya'),
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppColors.primary,
                  foregroundColor: Colors.white,
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                  padding: const EdgeInsets.symmetric(vertical: 12),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }

  void _showCreateDialog(BuildContext context) {
    _DayCardEditDialog.show(context);
  }
}

// ── Card tile ──────────────────────────────────────────────────────────

class _DayCardTile extends StatelessWidget {
  final DayCard card;
  const _DayCardTile({required this.card});

  Color get _bgColor => switch (card.type) {
    DayCardType.green  => const Color(0x1A4CAF50),
    DayCardType.yellow => const Color(0x1AFFC107),
    DayCardType.red    => const Color(0x1AF44336),
  };

  Color get _borderColor => switch (card.type) {
    DayCardType.green  => const Color(0x594CAF50),
    DayCardType.yellow => const Color(0x59FFC107),
    DayCardType.red    => const Color(0x59F44336),
  };

  Color get _textColor => switch (card.type) {
    DayCardType.green  => const Color(0xFF2E7D32),
    DayCardType.yellow => const Color(0xFFF57F17),
    DayCardType.red    => const Color(0xFFC62828),
  };

  Color get _deleteColor => switch (card.type) {
    DayCardType.green  => const Color(0xFF4CAF50),
    DayCardType.yellow => const Color(0xFFFFC107),
    DayCardType.red    => const Color(0xFFE53935),
  };

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: () => _DayCardEditDialog.show(context, existing: card),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
        decoration: BoxDecoration(
          color: _bgColor,
          border: Border.all(color: _borderColor, width: 1.5),
          borderRadius: BorderRadius.circular(10),
        ),
        child: Row(
          children: [
            Expanded(
              child: Text(
                card.name,
                style: TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w600,
                  color: _textColor,
                ),
              ),
            ),
            Text(
              card.abbreviation,
              style: TextStyle(
                fontSize: 10,
                fontWeight: FontWeight.w700,
                color: _textColor.withOpacity(0.5),
              ),
            ),
            const SizedBox(width: 8),
            // Delete button — top-right feel
            GestureDetector(
              onTap: () => _confirmDelete(context),
              child: Container(
                width: 26,
                height: 26,
                decoration: BoxDecoration(
                  color: _deleteColor.withOpacity(0.12),
                  borderRadius: BorderRadius.circular(7),
                ),
                child: Icon(Icons.close_rounded, size: 14, color: _deleteColor),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _confirmDelete(BuildContext context) async {
    final db = AppDatabase.instance;
    // Check if card is in use
    bool inUse = false;
    for (final wMap in db.dayCards.isEmpty ? <MapEntry<String, Map<String, String>>>[] : []) {
      // simplified — actual check below
    }
    // Count usages
    int usageCount = 0;
    for (final worker in db.workers) {
      final wCards = db.getWorkerDayCardsForMonth(worker.id, DateTime.now().year, DateTime.now().month);
      usageCount += wCards.values.where((cId) => cId == card.id).length;
    }

    if (usageCount > 0) {
      final confirm = await showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: const Text('Kártya törlése'),
          content: Text('Ez a kártya $usageCount naphoz van hozzárendelve. Biztosan törlöd?'),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Mégsem')),
            TextButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Törlés')),
          ],
        ),
      );
      if (confirm != true) return;
    }
    await db.deleteDayCard(card.id);
  }
}

// ── Create/Edit dialog ─────────────────────────────────────────────────

class _DayCardEditDialog extends StatefulWidget {
  final DayCard? existing;
  const _DayCardEditDialog({this.existing});

  static Future<void> show(BuildContext context, {DayCard? existing}) {
    return showDialog(
      context: context,
      builder: (_) => _DayCardEditDialog(existing: existing),
    );
  }

  @override
  State<_DayCardEditDialog> createState() => _DayCardEditDialogState();
}

class _DayCardEditDialogState extends State<_DayCardEditDialog> {
  late final TextEditingController _nameCtrl;
  late DayCardType _type;

  @override
  void initState() {
    super.initState();
    _nameCtrl = TextEditingController(text: widget.existing?.name ?? '');
    _type = widget.existing?.type ?? DayCardType.green;
  }

  @override
  void dispose() {
    _nameCtrl.dispose();
    super.dispose();
  }

  Color _typeColor(DayCardType t) => switch (t) {
    DayCardType.green  => const Color(0xFF4CAF50),
    DayCardType.yellow => const Color(0xFFFFC107),
    DayCardType.red    => const Color(0xFFE53935),
  };

  String _typeLabel(DayCardType t) => switch (t) {
    DayCardType.green  => 'Zöld',
    DayCardType.yellow => 'Sárga',
    DayCardType.red    => 'Piros',
  };

  Future<void> _save() async {
    final name = _nameCtrl.text.trim();
    if (name.isEmpty) return;
    final db = AppDatabase.instance;
    if (widget.existing != null) {
      await db.updateDayCard(widget.existing!.id, name: name, type: _type);
    } else {
      await db.createDayCard(name: name, type: _type);
    }
    if (mounted) Navigator.pop(context);
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: Text(widget.existing != null ? 'Kártya szerkesztése' : 'Új kártya'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          TextField(
            controller: _nameCtrl,
            decoration: const InputDecoration(
              labelText: 'Név',
              hintText: 'pl. Szabadság',
            ),
            autofocus: true,
          ),
          const SizedBox(height: 16),
          Row(
            children: DayCardType.values.map((t) {
              final selected = t == _type;
              return Expanded(
                child: Padding(
                  padding: EdgeInsets.only(left: t.index > 0 ? 6 : 0),
                  child: GestureDetector(
                    onTap: () => setState(() => _type = t),
                    child: Container(
                      padding: const EdgeInsets.symmetric(vertical: 10),
                      decoration: BoxDecoration(
                        color: selected ? _typeColor(t).withOpacity(0.15) : const Color(0xFFF4F4F4),
                        border: Border.all(
                          color: selected ? _typeColor(t) : const Color(0xFFE0E0E0),
                          width: selected ? 2 : 1,
                        ),
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: Center(
                        child: Text(
                          _typeLabel(t),
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: selected ? FontWeight.w700 : FontWeight.w500,
                            color: selected ? _typeColor(t) : AppColors.textSecondary,
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              );
            }).toList(),
          ),
        ],
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: const Text('Mégsem'),
        ),
        ElevatedButton(
          onPressed: _save,
          style: ElevatedButton.styleFrom(
            backgroundColor: AppColors.primary,
            foregroundColor: Colors.white,
          ),
          child: const Text('Mentés'),
        ),
      ],
    );
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add lib/presentation/screens/day_card_manager_screen.dart
git commit -m "feat: add DayCard manager bottom sheet with CRUD"
```

---

### Task 4: Header Card — add menu item

**Files:**
- Modify: `lib/presentation/widgets/header_card.dart`

- [ ] **Step 1: Add import**

```dart
import '../screens/day_card_manager_screen.dart';
```

- [ ] **Step 2: Add menu item to PopupMenuButton**

In the `_buildTopRow()` method, inside the `PopupMenuButton`'s `itemBuilder`, add a new `PopupMenuItem` before the existing items:

```dart
PopupMenuItem<String>(
  value: 'day_cards',
  child: Row(
    children: [
      Icon(Icons.style_rounded, size: 18, color: AppColors.textSecondary),
      const SizedBox(width: 10),
      const Text('Nap kártyák', style: TextStyle(fontSize: 13)),
    ],
  ),
),
```

In the `onSelected` handler, add:
```dart
if (value == 'day_cards') {
  DayCardManagerScreen.show(context);
}
```

- [ ] **Step 3: Commit**

```bash
git add lib/presentation/widgets/header_card.dart
git commit -m "feat: add 'Nap kártyák' menu item to header settings"
```

---

## Chunk 3: Worker Settings — Card Hours

### Task 5: AddWorkerScreen — red card hours section

**Files:**
- Modify: `lib/presentation/screens/add_worker_screen.dart`

- [ ] **Step 1: Add import**

```dart
import '../../core/models/day_card.dart';
```

- [ ] **Step 2: Add state for card hours**

Add to state variables:
```dart
Map<String, double> _cardHours = {};
```

In `initState()`, initialize defaults for existing red cards:
```dart
final redCards = AppDatabase.instance.redDayCards;
for (final card in redCards) {
  _cardHours[card.id] = _maxMonthlyHours / 20;
}
```

- [ ] **Step 3: Add the card hours section widget**

Add a method `_cardHoursSection()`:
```dart
Widget _cardHoursSection() {
  final redCards = AppDatabase.instance.redDayCards;
  if (redCards.isEmpty) return const SizedBox.shrink();
  return Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      const SizedBox(height: 16),
      const Text(
        'Kártya órák',
        style: TextStyle(
          fontSize: 13,
          fontWeight: FontWeight.w700,
          color: AppColors.text,
        ),
      ),
      const SizedBox(height: 8),
      ...redCards.map((card) {
        final hours = _cardHours[card.id] ?? _maxMonthlyHours / 20;
        return Padding(
          padding: const EdgeInsets.only(bottom: 6),
          child: Row(
            children: [
              Container(
                width: 8,
                height: 8,
                decoration: const BoxDecoration(
                  color: Color(0xFFE53935),
                  shape: BoxShape.circle,
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  card.name,
                  style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w500),
                ),
              ),
              SizedBox(
                width: 60,
                height: 34,
                child: TextField(
                  keyboardType: TextInputType.number,
                  textAlign: TextAlign.center,
                  style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
                  decoration: InputDecoration(
                    contentPadding: const EdgeInsets.symmetric(horizontal: 8, vertical: 6),
                    border: OutlineInputBorder(borderRadius: BorderRadius.circular(8)),
                    suffixText: 'h',
                  ),
                  controller: TextEditingController(text: hours.toStringAsFixed(0)),
                  onChanged: (val) {
                    final parsed = double.tryParse(val);
                    if (parsed != null) _cardHours[card.id] = parsed;
                  },
                ),
              ),
            ],
          ),
        );
      }),
    ],
  );
}
```

- [ ] **Step 4: Insert in build()**

Add `_cardHoursSection()` in the build method's Column, after the overtime section.

- [ ] **Step 5: Save card hours on submit**

In `_submit()`, after `createWorker()`, add:
```dart
final worker = await AppDatabase.instance.createWorker(...);
// Save card hours
for (final entry in _cardHours.entries) {
  await AppDatabase.instance.setWorkerCardHours(worker.id, entry.key, entry.value);
}
```

- [ ] **Step 6: Commit**

```bash
git add lib/presentation/screens/add_worker_screen.dart
git commit -m "feat: add card hours section to AddWorkerScreen"
```

---

### Task 6: EditWorkerScreen — red card hours section

**Files:**
- Modify: `lib/presentation/screens/edit_worker_screen.dart`

- [ ] **Step 1: Add same import, state, and section widget as Task 5**

Same pattern as AddWorkerScreen.

- [ ] **Step 2: Load existing card hours in _loadWorker()**

```dart
final configs = AppDatabase.instance.getWorkerCardConfigs(widget.workerId);
final redCards = AppDatabase.instance.redDayCards;
for (final card in redCards) {
  _cardHours[card.id] = configs[card.id] ?? (_worker?.maxMonthlyHours ?? 160) / 20;
}
```

- [ ] **Step 3: Save on submit**

In `_submit()`, after `updateWorker()`, add:
```dart
for (final entry in _cardHours.entries) {
  await AppDatabase.instance.setWorkerCardHours(widget.workerId, entry.key, entry.value);
}
```

- [ ] **Step 4: Commit**

```bash
git add lib/presentation/screens/edit_worker_screen.dart
git commit -m "feat: add card hours section to EditWorkerScreen"
```

---

## Chunk 4: Worker Mini Calendar — Card Strip + Painting

### Task 7: DayCardStrip widget

**Files:**
- Create: `lib/presentation/widgets/day_card_strip.dart`

- [ ] **Step 1: Create the scrollable card strip widget**

```dart
// lib/presentation/widgets/day_card_strip.dart

import 'package:flutter/material.dart';
import '../../core/database/app_database.dart';
import '../../core/models/day_card.dart';

class DayCardStrip extends StatelessWidget {
  final String? activeCardId;
  final ValueChanged<String?> onCardSelected;

  const DayCardStrip({
    super.key,
    required this.activeCardId,
    required this.onCardSelected,
  });

  Color _bgColor(DayCardType t, bool active) {
    final base = switch (t) {
      DayCardType.green  => const Color(0xFF4CAF50),
      DayCardType.yellow => const Color(0xFFFFC107),
      DayCardType.red    => const Color(0xFFE53935),
    };
    return active ? base.withOpacity(0.15) : base.withOpacity(0.08);
  }

  Color _borderColor(DayCardType t, bool active) => switch (t) {
    DayCardType.green  => active ? const Color(0xFF4CAF50) : const Color(0x594CAF50),
    DayCardType.yellow => active ? const Color(0xFFFFC107) : const Color(0x59FFC107),
    DayCardType.red    => active ? const Color(0xFFE53935) : const Color(0x59F44336),
  };

  Color _textColor(DayCardType t) => switch (t) {
    DayCardType.green  => const Color(0xFF2E7D32),
    DayCardType.yellow => const Color(0xFFF57F17),
    DayCardType.red    => const Color(0xFFC62828),
  };

  @override
  Widget build(BuildContext context) {
    final cards = AppDatabase.instance.sortedDayCards;
    if (cards.isEmpty) return const SizedBox.shrink();

    return SizedBox(
      height: 32,
      child: ListView.separated(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.symmetric(horizontal: 2),
        itemCount: cards.length,
        separatorBuilder: (_, __) => const SizedBox(width: 5),
        itemBuilder: (_, i) {
          final card = cards[i];
          final isActive = card.id == activeCardId;
          return GestureDetector(
            onTap: () => onCardSelected(isActive ? null : card.id),
            child: AnimatedContainer(
              duration: const Duration(milliseconds: 200),
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
              decoration: BoxDecoration(
                color: _bgColor(card.type, isActive),
                border: Border.all(
                  color: _borderColor(card.type, isActive),
                  width: isActive ? 2 : 1.5,
                ),
                borderRadius: BorderRadius.circular(8),
                boxShadow: isActive
                    ? [BoxShadow(
                        color: _borderColor(card.type, true).withOpacity(0.3),
                        blurRadius: 8,
                        offset: const Offset(0, 2),
                      )]
                    : null,
              ),
              child: AnimatedDefaultTextStyle(
                duration: const Duration(milliseconds: 200),
                style: TextStyle(
                  fontSize: 9,
                  fontWeight: isActive ? FontWeight.w700 : FontWeight.w600,
                  color: _textColor(card.type).withOpacity(isActive ? 1.0 : 0.5),
                  fontFamily: 'Outfit',
                ),
                child: Text(card.name),
              ),
            ),
          );
        },
      ),
    );
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add lib/presentation/widgets/day_card_strip.dart
git commit -m "feat: add DayCardStrip scrollable widget"
```

---

### Task 8: Integrate card strip + painting mode + colored headers into WorkerScheduleSection

**Files:**
- Modify: `lib/presentation/screens/worker_schedule_section.dart`

- [ ] **Step 1: Add imports**

```dart
import '../../core/models/day_card.dart';
import '../widgets/day_card_strip.dart';
```

- [ ] **Step 2: Add painting mode state to _WorkerScheduleCardState**

Add to `_WorkerScheduleCardState`:
```dart
String? _activeCardId;
```

- [ ] **Step 3: Insert DayCardStrip between header and calendar**

In `_WorkerScheduleCard`'s build, inside the Column after `_buildHeader(accentColor)` and before the `AnimatedSize` that wraps the calendar, add — but only visible when `_expanded` is true. The cleanest way: move it inside the `AnimatedSize` wrapper, before `_WorkerMiniCalendar`. Replace the `AnimatedSize` child:

```dart
AnimatedSize(
  duration: const Duration(milliseconds: 260),
  curve: Curves.easeInOut,
  child: _expanded
      ? Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            // Card strip
            Padding(
              padding: const EdgeInsets.fromLTRB(10, 4, 10, 0),
              child: DayCardStrip(
                activeCardId: _activeCardId,
                onCardSelected: (id) => setState(() => _activeCardId = id),
              ),
            ),
            _WorkerMiniCalendar(
              worker: widget.worker,
              year: widget.year,
              month: widget.month,
              activeCardId: _activeCardId,
            ),
          ],
        )
      : const SizedBox.shrink(),
),
```

- [ ] **Step 4: Add activeCardId parameter to _WorkerMiniCalendar**

```dart
class _WorkerMiniCalendar extends StatelessWidget {
  final Worker worker;
  final int year;
  final int month;
  final String? activeCardId;  // NEW

  const _WorkerMiniCalendar({
    required this.worker,
    required this.year,
    required this.month,
    this.activeCardId,  // NEW
  });
```

Pass it through to `_DayCell`:
```dart
child: _DayCell(
  day: day,
  dateKey: dk,
  worker: worker,
  columns: cache[dk] ?? const [],
  activeCardId: activeCardId,  // NEW
),
```

- [ ] **Step 5: Add activeCardId to _DayCell and implement painting + colored header**

Add parameter:
```dart
class _DayCell extends StatelessWidget {
  final int day;
  final String dateKey;
  final Worker worker;
  final List<ScheduleColumn> columns;
  final String? activeCardId;  // NEW

  const _DayCell({
    required this.day,
    required this.dateKey,
    required this.worker,
    required this.columns,
    this.activeCardId,  // NEW
  });
```

Replace the build method to support colored headers and painting mode:

```dart
@override
Widget build(BuildContext context) {
  final db = AppDatabase.instance;
  final isToday = dateKey == _todayKey();
  final dayCard = db.getWorkerDayCard(worker.id, dateKey);
  final isRedCard = dayCard?.type == DayCardType.red;

  // Determine header color
  Color? headerBg;
  Color? headerTextColor;
  if (dayCard != null) {
    switch (dayCard.type) {
      case DayCardType.green:
        headerBg = const Color(0x4D4CAF50); // rgba(76,175,80,0.3)
        headerTextColor = const Color(0xFF2E7D32);
        break;
      case DayCardType.yellow:
        headerBg = const Color(0x59FFC107); // rgba(255,193,7,0.35)
        headerTextColor = const Color(0xFFF57F17);
        break;
      case DayCardType.red:
        headerBg = const Color(0x4DF44336); // rgba(244,67,54,0.3)
        headerTextColor = const Color(0xFFC62828);
        break;
    }
  }

  // Build chips (only if not red card)
  final chips = <Widget>[];
  if (!isRedCard) {
    for (final col in columns) {
      if (!_isCompatible(col)) continue;
      final isAssignedToMe = col.assignedWorkerId == worker.id;
      final isTakenByOther = col.assignedWorkerId != null && !isAssignedToMe;
      if (isTakenByOther) continue;

      Color blockColor = AppColors.primary;
      if (col.blocks.isNotEmpty) {
        final b = col.blocks.first;
        final gradient = b.entityType == 'role'
            ? getRoleGradient(b.colorSlot)
            : getSkillGradient(b.colorSlot);
        blockColor = gradient[0];
      }

      final colId = col.id;
      chips.add(GestureDetector(
        onTap: activeCardId != null
            ? null  // In painting mode, chip taps are disabled
            : () async {
                if (isAssignedToMe) {
                  await db.unassignWorkerFromScheduleColumn(dateKey, colId);
                } else {
                  await db.assignWorkerToScheduleColumn(dateKey, colId, worker.id);
                }
              },
        child: Container(
          margin: const EdgeInsets.only(top: 2),
          height: 14,
          decoration: BoxDecoration(
            color: isAssignedToMe ? blockColor : blockColor.withOpacity(0.18),
            borderRadius: BorderRadius.circular(99),
            border: isAssignedToMe
                ? null
                : Border.all(color: blockColor.withOpacity(0.40), width: 0.5),
          ),
        ),
      ));
    }
  }

  // Cell tap handler
  void onCellTap() {
    if (activeCardId != null) {
      db.toggleWorkerDayCard(worker.id, dateKey, activeCardId!);
    }
    // If no active card, taps are handled by individual chips
  }

  // Has colored header?
  final hasHeader = dayCard != null;

  return GestureDetector(
    onTap: activeCardId != null ? onCellTap : null,
    child: Container(
      constraints: const BoxConstraints(minHeight: 72),
      decoration: BoxDecoration(
        color: isToday
            ? const Color(0xFFE8FAF9)
            : (chips.isNotEmpty ? const Color(0xFFF8F9FA) : const Color(0xFFF2F3F4)),
        borderRadius: BorderRadius.circular(6),
        border: isToday
            ? Border.all(color: AppColors.primary.withOpacity(0.40), width: 1)
            : null,
      ),
      clipBehavior: hasHeader ? Clip.hardEdge : Clip.none,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        mainAxisSize: MainAxisSize.min,
        children: [
          // Header (colored or plain)
          if (hasHeader)
            Container(
              color: headerBg,
              padding: const EdgeInsets.symmetric(horizontal: 3, vertical: 1),
              child: Text(
                '$day',
                style: TextStyle(
                  fontSize: 8,
                  fontWeight: FontWeight.w700,
                  color: headerTextColor,
                  height: 1.1,
                ),
              ),
            )
          else
            Padding(
              padding: const EdgeInsets.only(left: 3, top: 3),
              child: Text(
                '$day',
                style: TextStyle(
                  fontSize: 8,
                  fontWeight: isToday ? FontWeight.w800 : FontWeight.w500,
                  color: isToday ? AppColors.primary : AppColors.textSecondary,
                  height: 1.1,
                ),
              ),
            ),
          // Content area
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 3),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                if (isRedCard)
                  Padding(
                    padding: const EdgeInsets.only(top: 10),
                    child: Text(
                      dayCard!.abbreviation,
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        fontSize: 7,
                        fontWeight: FontWeight.w600,
                        color: headerTextColor,
                      ),
                    ),
                  )
                else
                  ...chips,
              ],
            ),
          ),
        ],
      ),
    ),
  );
}
```

- [ ] **Step 6: Add DayCardType import to _DayCell**

Make sure the file imports `day_card.dart`:
```dart
import '../../core/models/day_card.dart';
```

- [ ] **Step 7: Commit**

```bash
git add lib/presentation/screens/worker_schedule_section.dart
git commit -m "feat: integrate card strip, painting mode, colored headers in worker calendar"
```

---

## Chunk 5: Polish

### Task 9: Reset active card on month change and collapse

**Files:**
- Modify: `lib/presentation/screens/worker_schedule_section.dart`

- [ ] **Step 1: Reset _activeCardId when card collapses**

In `_WorkerScheduleCardState`, in the `onTap` handler for expanding:
```dart
onTap: () => setState(() {
  _expanded = !_expanded;
  if (!_expanded) _activeCardId = null;  // Reset on collapse
}),
```

- [ ] **Step 2: Commit**

```bash
git add lib/presentation/screens/worker_schedule_section.dart
git commit -m "fix: reset active card on worker card collapse"
```

---

### Task 10: List mode — card badges (minimal)

**Files:**
- Modify: `lib/presentation/widgets/list_mode_grid.dart` (if it exists and shows workers)

- [ ] **Step 1: Check if ListModeGrid shows worker names**

Read `list_mode_grid.dart` to understand if and where worker names appear. If it does:
- After the worker name text, add a small colored badge showing the card abbreviation
- If the card is red type, make the worker row slightly translucent

If ListModeGrid doesn't show worker-level data per day, skip this task — it can be added when list mode is more developed.

- [ ] **Step 2: Commit if changes were made**

```bash
git add lib/presentation/widgets/list_mode_grid.dart
git commit -m "feat: add day card badges to list mode worker rows"
```
