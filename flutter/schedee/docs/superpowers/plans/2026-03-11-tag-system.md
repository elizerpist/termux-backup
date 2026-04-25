# Tag System Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement a centralized Tag system allowing users to create tags and assign them (1 per skill) to skills, with active/inactive logic based on whether the skill is in a role folder.

**Architecture:** Tag is a new entity stored in Hive via AppDatabase alongside Workers/Teams/Skills. TagManager is a pure utility class that derives tag active/inactive state from existing AppDatabase maps. The UI designer spec drives all visual decisions.

**Tech Stack:** Flutter 3.x, Dart 3, Hive (via AppDatabase), existing slot_manager pattern, StatefulWidget, ListenableBuilder

---

## File Map

### New Files
- `lib/core/models/tag.dart` — Tag entity (id, name, colorSlot, sortOrder)
- `lib/core/utils/tag_manager.dart` — Central TagManager: isTagActive(), getSkillTag()
- `lib/presentation/widgets/tag_filter_strip.dart` — Horizontal scrollable tag chip strip

### Modified Files
- `lib/core/models/skill.dart` — Add nullable `tagId` field
- `lib/core/database/app_database.dart` — Add tags CRUD, `_skillTagMap`, Hive persistence
- `lib/core/utils/slot_manager.dart` — Add `getTagGradient`, `getTagColorA`, `getAllTagColorSlots` (reuse kTeamColorSlots)
- `lib/presentation/screens/role_section.dart` — Add `_showAddTagDialog`, new FAB sub-button, TagFilterStrip
- `lib/presentation/widgets/skill_card.dart` — Add 3px tag stripe at bottom
- `lib/presentation/screens/edit_skill_screen.dart` — Add tag picker section

---

## Chunk 1: Data Layer (Tag model + AppDatabase + Skill.tagId)

### Task 1: Tag model

**Files:**
- Create: `lib/core/models/tag.dart`

- [ ] Create `lib/core/models/tag.dart`:

```dart
class Tag {
  final String id;
  final String name;
  final int colorSlot;
  final int sortOrder;

  const Tag({
    required this.id,
    required this.name,
    required this.colorSlot,
    required this.sortOrder,
  });

  Tag copyWith({String? name, int? colorSlot, int? sortOrder}) => Tag(
    id: id,
    name: name ?? this.name,
    colorSlot: colorSlot ?? this.colorSlot,
    sortOrder: sortOrder ?? this.sortOrder,
  );

  Map<String, dynamic> toJson() => {
    'id': id,
    'name': name,
    'colorSlot': colorSlot,
    'sortOrder': sortOrder,
  };

  factory Tag.fromJson(Map<String, dynamic> json) => Tag(
    id: json['id'] as String,
    name: json['name'] as String? ?? '',
    colorSlot: (json['colorSlot'] as num?)?.toInt() ?? 0,
    sortOrder: (json['sortOrder'] as num?)?.toInt() ?? 0,
  );
}
```

### Task 2: Add tagId to Skill model

**Files:**
- Modify: `lib/core/models/skill.dart`

- [ ] Add `tagId` field to the Skill class:
  - Add `final String? tagId;` to class fields
  - Add `this.tagId,` to constructor (optional)
  - Add `Object? tagId = _skillSentinel,` to `copyWith`
  - Add `tagId: tagId == _skillSentinel ? this.tagId : tagId as String?,` in copyWith return
  - Add `'tagId': tagId,` to `toJson()`
  - Add `tagId: json['tagId'] as String?,` to `fromJson`

Full updated `lib/core/models/skill.dart`:

```dart
class Skill {
  final String id;
  final String name;
  final String startTime; // HH:mm
  final String endTime;   // HH:mm
  final int colorSlot;
  final int iconSlot;
  final String? groupTag;
  final String? tagId;     // ← NEW

  const Skill({
    required this.id,
    required this.name,
    required this.startTime,
    required this.endTime,
    required this.colorSlot,
    required this.iconSlot,
    this.groupTag,
    this.tagId,            // ← NEW
  });

  Skill copyWith({
    String? name,
    String? startTime,
    String? endTime,
    int? colorSlot,
    int? iconSlot,
    Object? groupTag = _skillSentinel,
    Object? tagId = _skillSentinel,  // ← NEW
  }) {
    return Skill(
      id: id,
      name: name ?? this.name,
      startTime: startTime ?? this.startTime,
      endTime: endTime ?? this.endTime,
      colorSlot: colorSlot ?? this.colorSlot,
      iconSlot: iconSlot ?? this.iconSlot,
      groupTag: groupTag == _skillSentinel ? this.groupTag : groupTag as String?,
      tagId: tagId == _skillSentinel ? this.tagId : tagId as String?,  // ← NEW
    );
  }

  Map<String, dynamic> toJson() => {
    'id': id,
    'name': name,
    'startTime': startTime,
    'endTime': endTime,
    'colorSlot': colorSlot,
    'iconSlot': iconSlot,
    'groupTag': groupTag,
    'tagId': tagId,  // ← NEW
  };

  factory Skill.fromJson(Map<String, dynamic> json) => Skill(
    id: json['id'] as String,
    name: json['name'] as String? ?? '',
    startTime: json['startTime'] as String? ?? '08:00',
    endTime: json['endTime'] as String? ?? '16:00',
    colorSlot: (json['colorSlot'] as num?)?.toInt() ?? 0,
    iconSlot: (json['iconSlot'] as num?)?.toInt() ?? 1,
    groupTag: json['groupTag'] as String?,
    tagId: json['tagId'] as String?,  // ← NEW
  );
}

const Object _skillSentinel = Object();
```

### Task 3: Add Tags to AppDatabase

**Files:**
- Modify: `lib/core/database/app_database.dart`

Add the following to AppDatabase:

- [ ] Add import for Tag model at the top:
```dart
import '../models/tag.dart';
```

- [ ] Add `_tags` list and `_skillTagMap` after `_shifts`:
```dart
List<Tag> _tags = [];
Map<String, String> _skillTagMap = {}; // skillId → tagId
```

- [ ] Add Hive keys:
```dart
static const _kTags       = 'db_tags';
static const _kSkillTags  = 'db_skill_tags';
```

- [ ] In `init()`, add parsing after `_shifts`:
```dart
_tags        = _parseTags(box.get(_kTags));
_skillTagMap = _parseMap(box.get(_kSkillTags));
```

- [ ] In `_save()`, add to `Future.wait([...])`:
```dart
box.put(_kTags,      jsonEncode(_tags.map((t) => t.toJson()).toList())),
box.put(_kSkillTags, jsonEncode(_skillTagMap)),
```

- [ ] Add Tags CRUD section (after `// ── ShiftGroups ───`):
```dart
// ── Tags ─────────────────────────────────────────────────────────

List<Tag> get tags => List.unmodifiable(_tags);

Tag? getTagById(String id) {
  try { return _tags.firstWhere((t) => t.id == id); } catch (_) { return null; }
}

Future<Tag> createTag({required String name, required int colorSlot}) async {
  final tag = Tag(
    id: generateId(),
    name: name,
    colorSlot: colorSlot,
    sortOrder: DateTime.now().millisecondsSinceEpoch,
  );
  _tags = [..._tags, tag];
  await _save();
  return tag;
}

Future<Tag> updateTag(String id, {String? name, int? colorSlot}) async {
  final idx = _tags.indexWhere((t) => t.id == id);
  if (idx < 0) throw Exception('Tag not found: $id');
  final updated = _tags[idx].copyWith(name: name, colorSlot: colorSlot);
  final list = List<Tag>.from(_tags);
  list[idx] = updated;
  _tags = list;
  await _save();
  return updated;
}

Future<void> deleteTag(String id) async {
  _tags = _tags.where((t) => t.id != id).toList();
  // Remove tag from all skills
  final map = Map<String, String>.from(_skillTagMap)
    ..removeWhere((_, v) => v == id);
  _skillTagMap = map;
  // Clear tagId from skill models too
  _skills = _skills.map((s) => s.tagId == id ? s.copyWith(tagId: null) : s).toList();
  await _save();
}

// ── Skill-Tag mapping ─────────────────────────────────────────────

String? getSkillTagId(String skillId) => _skillTagMap[skillId];

Tag? getSkillTag(String skillId) {
  final tid = _skillTagMap[skillId];
  if (tid == null) return null;
  return getTagById(tid);
}

Future<void> setSkillTag(String skillId, String? tagId) async {
  final map = Map<String, String>.from(_skillTagMap);
  if (tagId == null) {
    map.remove(skillId);
  } else {
    map[skillId] = tagId;
  }
  _skillTagMap = map;
  // Also update tagId on the Skill model itself
  final idx = _skills.indexWhere((s) => s.id == skillId);
  if (idx >= 0) {
    final list = List<Skill>.from(_skills);
    list[idx] = _skills[idx].copyWith(tagId: tagId);
    _skills = list;
  }
  await _save();
}

List<Skill> getTagSkills(String tagId) =>
    _skills.where((s) => _skillTagMap[s.id] == tagId).toList();
```

- [ ] Add `_parseTags` static helper at the bottom (near `_parseTeams`):
```dart
static List<Tag> _parseTags(String? json) {
  if (json == null) return [];
  try {
    return (jsonDecode(json) as List)
        .map((e) => Tag.fromJson(e as Map<String, dynamic>))
        .toList()
      ..sort((a, b) => a.sortOrder.compareTo(b.sortOrder));
  } catch (_) { return []; }
}
```

- [ ] Update `deleteSkill` to also clean up tag mapping:
In `deleteSkill(String id)`, after `_skillShiftMap.remove(id);` add:
```dart
_skillTagMap.remove(id);
```

---

## Chunk 2: Utilities (SlotManager + TagManager)

### Task 4: Tag slot functions in SlotManager

**Files:**
- Modify: `lib/core/utils/slot_manager.dart`

- [ ] Add import for team color slots (already imported) — tags reuse `kTeamColorSlots`

- [ ] Add tag functions after `// ─── Shift folder ─` section:
```dart
// ─── Tag ──────────────────────────────────────────────────────────────────────
// Tags reuse the same 21-slot gradient palette as Teams.

List<Color> getTagGradient(int slot) {
  final s = kTeamColorSlots.firstWhere(
    (e) => e['slot'] == slot,
    orElse: () => kTeamColorSlots[0],
  );
  return [Color(s['colorA'] as int), Color(s['colorB'] as int)];
}

Color getTagColorA(int slot) => getTagGradient(slot)[0];
List<Map<String, dynamic>> getAllTagColorSlots() => kTeamColorSlots;
```

### Task 5: TagManager utility

**Files:**
- Create: `lib/core/utils/tag_manager.dart`

- [ ] Create `lib/core/utils/tag_manager.dart`:

```dart
import '../database/app_database.dart';
import '../models/tag.dart';

/// Central tag logic. All tag-related business rules live here.
/// UI components must never compute tag state themselves.
class TagManager {
  TagManager._();

  /// Returns true if the skill's tag should be considered active.
  ///
  /// A tag is ACTIVE when the skill is:
  ///   - standalone (not in any role or shift), OR
  ///   - inside a shift folder (but NOT in a role)
  ///
  /// A tag is INACTIVE when the skill is inside a role folder.
  /// The system ignores inactive tags for scheduling purposes.
  static bool isTagActive(String skillId) {
    return AppDatabase.instance.getSkillRole(skillId) == null;
  }

  /// Returns the Tag assigned to the given skill, or null if none.
  static Tag? getSkillTag(String skillId) =>
      AppDatabase.instance.getSkillTag(skillId);

  /// Returns the tag ID assigned to the given skill, or null.
  static String? getSkillTagId(String skillId) =>
      AppDatabase.instance.getSkillTagId(skillId);

  /// Returns all skills that have the given tag assigned AND have it active.
  static List<String> getActiveSkillIdsForTag(String tagId) {
    final db = AppDatabase.instance;
    return db.getTagSkills(tagId)
        .where((s) => isTagActive(s.id))
        .map((s) => s.id)
        .toList();
  }

  /// Returns all skills that have the given tag assigned but it is currently inactive.
  static List<String> getInactiveSkillIdsForTag(String tagId) {
    final db = AppDatabase.instance;
    return db.getTagSkills(tagId)
        .where((s) => !isTagActive(s.id))
        .map((s) => s.id)
        .toList();
  }
}
```

---

## Chunk 3: UI — TagFilterStrip widget

### Task 6: TagFilterStrip widget

**Files:**
- Create: `lib/presentation/widgets/tag_filter_strip.dart`

- [ ] Create `lib/presentation/widgets/tag_filter_strip.dart`:

```dart
import 'package:flutter/material.dart';
import '../../core/models/tag.dart';
import '../../core/utils/slot_manager.dart';
import '../../core/theme/app_colors.dart';

/// Horizontal scrollable tag filter chip strip.
/// Sits below the search pill in RoleSection.
/// Renders as SizedBox.shrink() when no tags exist.
///
/// Design spec:
/// - Strip height: 36px
/// - Chip height: 28px, borderRadius: 14, hPad: 10px
/// - Label: 11px, FontWeight.w600
/// - Active tag: gradient background, white text, glow shadow
/// - "Minden" chip: ghost style, visible only when a filter is active
class TagFilterStrip extends StatelessWidget {
  final List<Tag> tags;
  final String? selectedTagId;
  final ValueChanged<String?> onTagSelected;

  const TagFilterStrip({
    super.key,
    required this.tags,
    required this.selectedTagId,
    required this.onTagSelected,
  });

  @override
  Widget build(BuildContext context) {
    if (tags.isEmpty) return const SizedBox.shrink();

    return SizedBox(
      height: 36,
      child: ShaderMask(
        shaderCallback: (bounds) => const LinearGradient(
          colors: [Colors.transparent, Colors.white, Colors.white, Colors.transparent],
          stops: [0.0, 0.04, 0.96, 1.0],
        ).createShader(bounds),
        blendMode: BlendMode.dstIn,
        child: ListView(
          scrollDirection: Axis.horizontal,
          physics: const BouncingScrollPhysics(),
          padding: const EdgeInsets.symmetric(horizontal: 16),
          children: [
            if (selectedTagId != null) ...[
              _AllChip(onTap: () => onTagSelected(null)),
              const SizedBox(width: 6),
            ],
            ...tags.map((tag) => Padding(
              padding: const EdgeInsets.only(right: 6),
              child: _TagChip(
                tag: tag,
                isSelected: tag.id == selectedTagId,
                onTap: () => onTagSelected(
                  tag.id == selectedTagId ? null : tag.id,
                ),
              ),
            )),
          ],
        ),
      ),
    );
  }
}

class _AllChip extends StatelessWidget {
  final VoidCallback onTap;
  const _AllChip({required this.onTap});

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        height: 28,
        alignment: Alignment.center,
        padding: const EdgeInsets.symmetric(horizontal: 10),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(14),
          border: Border.all(color: AppColors.border),
          color: AppColors.surface,
        ),
        child: const Text(
          'Minden',
          style: TextStyle(
            fontSize: 11,
            fontWeight: FontWeight.w600,
            color: AppColors.textSecondary,
          ),
        ),
      ),
    );
  }
}

class _TagChip extends StatelessWidget {
  final Tag tag;
  final bool isSelected;
  final VoidCallback onTap;
  const _TagChip({required this.tag, required this.isSelected, required this.onTap});

  @override
  Widget build(BuildContext context) {
    final gradient = getTagGradient(tag.colorSlot);
    final midColor = Color.lerp(gradient[0], gradient[1], 0.5)!;

    return GestureDetector(
      onTap: onTap,
      child: Container(
        height: 28,
        alignment: Alignment.center,
        padding: const EdgeInsets.symmetric(horizontal: 10),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(14),
          gradient: LinearGradient(
            colors: gradient,
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
          ),
          boxShadow: isSelected
              ? [BoxShadow(color: midColor.withOpacity(0.35), blurRadius: 6, offset: const Offset(0, 2))]
              : null,
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              tag.name,
              style: const TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.w600,
                color: Colors.white,
              ),
            ),
            if (isSelected) ...[
              const SizedBox(width: 4),
              const Icon(Icons.close, size: 10, color: Colors.white),
            ],
          ],
        ),
      ),
    );
  }
}
```

---

## Chunk 4: UI — SkillCard tag stripe

### Task 7: SkillCard — 3px tag stripe at bottom

**Files:**
- Modify: `lib/presentation/widgets/skill_card.dart`

Design spec:
- 3px gradient stripe, full width, rounded bottom corners (12px)
- Active (skill not in role): opacity 1.0
- Inactive (skill in role): opacity 0.30
- No tag: SizedBox.shrink()
- Card outer Container gains `clipBehavior: Clip.antiAlias`
- `SkillCard` receives `Tag? tag` and `bool isInRole` parameters

- [ ] Update `SkillCard` constructor to accept `Tag? tag` and `bool isInRole`:

```dart
import '../../core/models/tag.dart';
// ... existing imports

class SkillCard extends StatelessWidget {
  final Skill skill;
  final VoidCallback? onEditPress;
  final int? reorderIndex;
  final Tag? tag;         // ← NEW
  final bool isInRole;    // ← NEW (default false)

  const SkillCard({
    super.key,
    required this.skill,
    this.onEditPress,
    this.reorderIndex,
    this.tag,             // ← NEW
    this.isInRole = false, // ← NEW
  });
```

- [ ] Add `clipBehavior: Clip.antiAlias` to the outer Container in SkillCard.build()

- [ ] Add tag stripe as last item in the Column (after time text):
```dart
// Tag stripe (bottom of card)
if (tag != null) ...[
  const SizedBox(height: 4),
  Opacity(
    opacity: isInRole ? 0.30 : 1.0,
    child: Container(
      height: 3,
      decoration: BoxDecoration(
        gradient: LinearGradient(
          colors: getTagGradient(tag!.colorSlot),
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        ),
        borderRadius: const BorderRadius.vertical(
          bottom: Radius.circular(12),
        ),
      ),
    ),
  ),
],
```

- [ ] Update all places in `role_section.dart` where `SkillCard` is instantiated to pass `tag` and `isInRole`. Look for `SkillCard(skill:` and update. Pattern:
```dart
// Before:
SkillCard(skill: s, onEditPress: () => onEditSkill(s), reorderIndex: i)
// After:
SkillCard(
  skill: s,
  onEditPress: () => onEditSkill(s),
  reorderIndex: i,
  tag: AppDatabase.instance.getSkillTag(s.id),
  isInRole: AppDatabase.instance.getSkillRole(s.id) != null,
)
```

---

## Chunk 5: UI — RoleSection FAB + Tag dialog + TagFilterStrip integration

### Task 8: _showAddTagDialog function + FAB button

**Files:**
- Modify: `lib/presentation/screens/role_section.dart`

- [ ] Add import at top:
```dart
import '../../core/models/tag.dart';
import '../../core/utils/slot_manager.dart';
import '../widgets/tag_filter_strip.dart';
```
(slot_manager already imported, just verify tag functions are accessible)

- [ ] Add `_showAddTagDialog` function near `_showAddShiftDialog` (around line 18):
```dart
// ─── Add Tag Dialog ───────────────────────────────────────────────────────────
Future<void> _showAddTagDialog(BuildContext context, VoidCallback onCreated) async {
  final nameCtrl = TextEditingController();
  int colorSlot = 0;
  await showDialog(
    context: context,
    builder: (ctx) => StatefulBuilder(
      builder: (ctx, setState) => AlertDialog(
        title: const Text('Új tag'),
        content: Column(mainAxisSize: MainAxisSize.min, children: [
          TextField(
            controller: nameCtrl,
            decoration: InputDecoration(
              hintText: 'Tag neve',
              border: OutlineInputBorder(borderRadius: BorderRadius.circular(8)),
            ),
          ),
          const SizedBox(height: 12),
          const Align(
            alignment: Alignment.centerLeft,
            child: Text('Szín', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600)),
          ),
          const SizedBox(height: 6),
          Wrap(
            spacing: 5, runSpacing: 5,
            children: getAllTagColorSlots().map((s) {
              final slot = s['slot'] as int;
              final colors = getTagGradient(slot);
              final selected = colorSlot == slot;
              return GestureDetector(
                onTap: () => setState(() => colorSlot = slot),
                child: Container(
                  width: 30, height: 30,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    gradient: LinearGradient(colors: colors, begin: Alignment.topLeft, end: Alignment.bottomRight),
                    border: selected ? Border.all(color: Colors.black, width: 2.5) : null,
                  ),
                  child: selected ? const Icon(Icons.check, size: 14, color: Colors.white) : null,
                ),
              );
            }).toList(),
          ),
        ]),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Mégse')),
          TextButton(
            onPressed: () async {
              if (nameCtrl.text.trim().isEmpty) return;
              await AppDatabase.instance.createTag(
                name: nameCtrl.text.trim(),
                colorSlot: colorSlot,
              );
              if (ctx.mounted) Navigator.pop(ctx);
              onCreated();
            },
            child: const Text('Létrehozás'),
          ),
        ],
      ),
    ),
  );
}
```

- [ ] In `_RoleSectionState`, add `String? _activeTagId` field:
```dart
String? _activeTagId;
```

- [ ] In the FAB Column (around line 2138), add a new sub-button for Tag **above** the existing Shift sub-button. Follow the same AnimatedBuilder pattern but with `offset: Offset(0, (1 - _fabAnim.value) * 35)`:
```dart
// Sub: Add Tag  ← NEW (highest in the list = furthest from FAB = appears first on expand)
AnimatedBuilder(
  animation: _fabAnim,
  builder: (_, child) => Opacity(
    opacity: _fabAnim.value,
    child: Transform.translate(offset: Offset(0, (1 - _fabAnim.value) * 35), child: child),
  ),
  child: Padding(
    padding: const EdgeInsets.only(bottom: 8),
    child: _FabSubButton(
      label: 'Új tag', icon: Icons.label_outlined,
      color: getTagColorA(6),
      onTap: () { _toggleFab(); _showAddTagDialog(context, _reload); },
    ),
  ),
),
```

- [ ] In `_buildBody()` (the Stack/Column that contains the search pill), add `TagFilterStrip` between the search pill Positioned and the scrollable list. Find where `_buildSearchPill()` is used and add below it:

The TagFilterStrip should be placed inside the main list as a non-scrolling header item, OR as a Positioned/sticky element. Given the existing layout uses a Positioned search pill at `top: 8`, add the strip as a Positioned below it at `top: 56`:

```dart
// Tag filter strip — below search pill
Positioned(
  top: 56, left: 0, right: 0,
  child: ListenableBuilder(
    listenable: AppDatabase.instance,
    builder: (_, __) => TagFilterStrip(
      tags: AppDatabase.instance.tags,
      selectedTagId: _activeTagId,
      onTagSelected: (id) => setState(() => _activeTagId = id),
    ),
  ),
),
```

- [ ] Adjust the top padding of the scroll content to account for tag strip height. Find where `padding: EdgeInsets.fromLTRB(12, X, ...)` is set for the main list and increase the top value by 40 (36px strip + 4px gap) when tags exist. Use a `ListenableBuilder` wrapping a `ValueKey` or just check `AppDatabase.instance.tags.isNotEmpty`.

Actually simpler: adjust the existing top padding from `72` to `108` (72 + 36) in the scroll list to always reserve space. But this wastes space when no tags exist. Use:
```dart
// In the scroll ListView/Column padding:
padding: EdgeInsets.fromLTRB(12, AppDatabase.instance.tags.isEmpty ? 72 : 108, 12, 120),
```
Wrap this in a `ListenableBuilder` on `AppDatabase.instance` so it rebuilds when tags are added.

---

## Chunk 6: Edit Skill Screen — tag picker

### Task 9: Tag picker in EditSkillScreen

**Files:**
- Modify: `lib/presentation/screens/edit_skill_screen.dart`

- [ ] Read `edit_skill_screen.dart` first to understand its structure (similar to add_skill_screen.dart)

- [ ] Add imports:
```dart
import '../../core/models/tag.dart';
import '../../core/utils/slot_manager.dart';
import '../../core/utils/tag_manager.dart';
```

- [ ] Add `String? _selectedTagId` state variable, initialized from `widget.skill.tagId`:
```dart
String? _selectedTagId;

@override
void initState() {
  super.initState();
  // ... existing init
  _selectedTagId = widget.skill.tagId;
}
```

- [ ] In `_submit()`, after the existing `updateSkill` call, add:
```dart
await AppDatabase.instance.setSkillTag(widget.skill.id, _selectedTagId);
```

- [ ] Add tag picker section in `build()` — insert after the icon picker section and before the bottom buttons. Use a `ListenableBuilder` to get tags from DB:

```dart
_label('Tag'),
ListenableBuilder(
  listenable: AppDatabase.instance,
  builder: (_, __) {
    final tags = AppDatabase.instance.tags;
    if (tags.isEmpty) {
      return Container(
        height: 44,
        alignment: Alignment.centerLeft,
        padding: const EdgeInsets.symmetric(horizontal: 12),
        decoration: BoxDecoration(
          color: const Color(0xFFE8F5F3),
          borderRadius: BorderRadius.circular(8),
        ),
        child: const Row(
          children: [
            Icon(Icons.label_outline, size: 14, color: Color(0xFF2ECDC4)),
            SizedBox(width: 8),
            Text('Nincs tag — hozz létre a Role szekcióban',
                style: TextStyle(fontSize: 12, color: Color(0xFF2ECDC4))),
          ],
        ),
      );
    }
    return SizedBox(
      height: 44,
      child: ListView(
        scrollDirection: Axis.horizontal,
        physics: const BouncingScrollPhysics(),
        children: [
          // "Nincs" chip
          GestureDetector(
            onTap: () => setState(() => _selectedTagId = null),
            child: Container(
              height: 28,
              alignment: Alignment.center,
              margin: const EdgeInsets.symmetric(vertical: 8, horizontal: 0),
              padding: const EdgeInsets.symmetric(horizontal: 10),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: const Color(0xFFEEEEEE)),
                color: _selectedTagId == null ? const Color(0xFFE8F5F3) : Colors.white,
              ),
              child: Row(mainAxisSize: MainAxisSize.min, children: [
                if (_selectedTagId == null)
                  const Icon(Icons.check, size: 10, color: Color(0xFF2ECDC4)),
                if (_selectedTagId == null) const SizedBox(width: 4),
                Text('Nincs',
                  style: TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w600,
                    color: _selectedTagId == null ? const Color(0xFF2ECDC4) : const Color(0xFF999999),
                  )),
              ]),
            ),
          ),
          const SizedBox(width: 6),
          // Tag chips
          ...tags.map((tag) {
            final isSelected = _selectedTagId == tag.id;
            final gradient = getTagGradient(tag.colorSlot);
            final midColor = Color.lerp(gradient[0], gradient[1], 0.5)!;
            return Padding(
              padding: const EdgeInsets.only(right: 6),
              child: GestureDetector(
                onTap: () => setState(() =>
                  _selectedTagId = isSelected ? null : tag.id),
                child: Container(
                  height: 28,
                  alignment: Alignment.center,
                  margin: const EdgeInsets.symmetric(vertical: 8),
                  padding: const EdgeInsets.symmetric(horizontal: 10),
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(14),
                    gradient: LinearGradient(
                      colors: isSelected
                          ? gradient
                          : [gradient[0].withOpacity(0.45), gradient[1].withOpacity(0.45)],
                      begin: Alignment.topLeft,
                      end: Alignment.bottomRight,
                    ),
                    boxShadow: isSelected
                        ? [BoxShadow(color: midColor.withOpacity(0.35), blurRadius: 6, offset: const Offset(0, 2))]
                        : null,
                  ),
                  child: Row(mainAxisSize: MainAxisSize.min, children: [
                    if (isSelected) ...[
                      const Icon(Icons.check, size: 10, color: Colors.white),
                      const SizedBox(width: 4),
                    ],
                    Text(tag.name,
                      style: const TextStyle(
                        fontSize: 11, fontWeight: FontWeight.w600, color: Colors.white)),
                  ]),
                ),
              ),
            );
          }),
        ],
      ),
    );
  },
),
const SizedBox(height: 16),
```

---

## Chunk 7: AddSkillScreen — optional tag picker

### Task 10: Tag picker in AddSkillScreen

**Files:**
- Modify: `lib/presentation/screens/add_skill_screen.dart`

- [ ] Add `String? _selectedTagId` state variable (default null = no tag)

- [ ] In `_submit()`, after `createSkill(...)` returns the skill, add:
```dart
final skill = await AppDatabase.instance.createSkill(...);
if (_selectedTagId != null) {
  await AppDatabase.instance.setSkillTag(skill.id, _selectedTagId);
}
```

- [ ] Add the same tag picker UI as in EditSkillScreen (identical widget tree) after the icon section.

Note: `createSkill()` returns a `Skill` — verify the current signature returns `Future<Skill>`, which it does per app_database.dart line 374.

---

## Integration Notes

### AppColors.border
Used in TagFilterStrip — verify `AppColors.border` is defined in `app_colors.dart`. If it is `const Color(0xFFEEEEEE)`, great. If not, replace with `const Color(0xFFEEEEEE)` directly.

### Tag assignment consistency
`setSkillTag` updates both `_skillTagMap` and `skill.tagId` in one call (see Task 3). This means both `AppDatabase.instance.getSkillTag(skillId)` and `skill.tagId` will be consistent after any tag operation.

### _reload() in RoleSection
`_reload()` calls `setState((){})`  which triggers a full rebuild including `ListenableBuilder` wrappers. The tag filter strip will auto-update via `AppDatabase.instance` (ChangeNotifier) — no extra work needed.

### Role section scroll padding
When deciding the scroll top padding with tag strip, look for `ListView`/`CustomScrollView`/`SingleChildScrollView` content padding in `_RoleSectionState._buildBody()`. The search pill is `Positioned(top: 8, ...)` taking about 48px height, so current top padding is ~64px. With tag strip (36px) add 40px → new top padding ~104px.
