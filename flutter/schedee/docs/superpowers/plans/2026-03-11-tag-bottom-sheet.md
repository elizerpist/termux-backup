# Tag Bottom Sheet Filter — Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans to implement this plan.

**Goal:** Replace the inline tag picker inside the search pill with a persistent bottom sheet opened by a mini FAB button above the main FAB, supporting multi-tag filtering.

**Architecture:** Custom `AnimatedPositioned` bottom sheet inside the existing `Stack` in `_RoleSectionState.build()`. The sheet is always in the widget tree but slides in/out. ListView bottom padding animates with the sheet. `_activeTagId: String?` → `_activeTagIds: Set<String>` for multi-select.

**Tech Stack:** Flutter, Dart, `role_section.dart` (single file change)

---

## Chunk 1: State + filter logic migration

### Task 1: Replace single-tag state with multi-tag set

**Files:**
- Modify: `lib/presentation/screens/role_section.dart`

- [ ] Find `bool _tagPickerOpen = false;` and `String? _activeTagId;` in `_RoleSectionState` (~line 1459–1461). Replace with:

```dart
bool _tagSheetOpen = false;
Set<String> _activeTagIds = {};
static const double _tagSheetHeight = 68.0;
```

- [ ] Find all `_activeTagId` references and update:
  - `_activeTagId = tag.id` → `_activeTagIds.add(tag.id)` / toggle logic
  - `_activeTagId == null` → `_activeTagIds.isEmpty`
  - `_activeTagId != null` → `_activeTagIds.isNotEmpty`
  - `getSkillTagId(s.id) == _activeTagId` → `_activeTagIds.contains(AppDatabase.instance.getSkillTagId(s.id))`

- [ ] Update `displaySkills` in `build()` (~line 1949):
```dart
final displaySkills = _activeTagIds.isEmpty
    ? noRole
    : noRole.where((s) {
        final tid = AppDatabase.instance.getSkillTagId(s.id);
        return tid != null && _activeTagIds.contains(tid);
      }).toList();
```

- [ ] Update search filter inside `if (_hasSearch)` block (~line 1988):
```dart
final tagMatch = _activeTagIds.isEmpty ||
    _activeTagIds.contains(AppDatabase.instance.getSkillTagId(s.id));
```

- [ ] Remove all `_tagPickerOpen` references (replaced by `_tagSheetOpen`). Also remove the `debugPrint('[TAG] backdrop tapped...')` and other temporary debug prints.

---

## Chunk 2: Search pill cleanup

### Task 2: Simplify `_buildSearchRow()` — remove inline tag picker

**Files:**
- Modify: `lib/presentation/screens/role_section.dart`

- [ ] Remove the `if (_tagPickerOpen)` branch entirely from `_buildSearchRow()`.

- [ ] Remove the `tagIconButton` widget (no more tag icon in the search pill).

- [ ] Update the `content` widget to show active tag pills from `_activeTagIds`:

```dart
final Widget content = SingleChildScrollView(
  scrollDirection: Axis.horizontal,
  child: Row(children: [
    ..._activeTagIds.map((tid) {
      final tag = AppDatabase.instance.getTagById(tid);
      if (tag == null) return const SizedBox.shrink();
      final grad = getTagGradient(tag.colorSlot);
      return Padding(
        padding: const EdgeInsets.only(right: 6),
        child: Container(
          padding: const EdgeInsets.fromLTRB(8, 4, 4, 4),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(20),
            gradient: LinearGradient(colors: grad, begin: Alignment.topLeft, end: Alignment.bottomRight),
          ),
          child: Row(mainAxisSize: MainAxisSize.min, children: [
            const Icon(Icons.local_offer, size: 11, color: Colors.white),
            const SizedBox(width: 4),
            Text(tag.name, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: Colors.white)),
            const SizedBox(width: 4),
            GestureDetector(
              onTap: () => setState(() => _activeTagIds.remove(tid)),
              child: const Icon(Icons.close, size: 12, color: Colors.white70),
            ),
          ]),
        ),
      );
    }),
    IntrinsicWidth(
      child: TextField(
        controller: _searchCtrl,
        style: const TextStyle(fontSize: 13),
        cursorOpacityAnimates: false,
        decoration: InputDecoration(
          hintText: _activeTagIds.isEmpty ? 'Keresés...' : '',
          hintStyle: const TextStyle(fontSize: 13, color: AppColors.textSecondary),
          border: InputBorder.none,
          isDense: true,
          contentPadding: EdgeInsets.zero,
        ),
        onChanged: (v) => setState(() => _searchText = v),
      ),
    ),
  ]),
);
```

- [ ] Update `hasFilter` and border logic:
```dart
final hasFilter = hasSearch || _activeTagIds.isNotEmpty;
```

- [ ] Update the clear-all `onTap`:
```dart
_activeTagIds.clear();
```

- [ ] Remove the `if (hasTags)` block that added `tagIconButton` to the search pill Row.

- [ ] Remove the old backdrop `Positioned.fill` for `_tagPickerOpen` from the Stack in `build()`.

---

## Chunk 3: Bottom sheet

### Task 3: Add bottom sheet to Stack

**Files:**
- Modify: `lib/presentation/screens/role_section.dart`

- [ ] Add the bottom sheet as `AnimatedPositioned` in the Stack, **before** the FAB and before the bottom fade. Place it after the top/bottom fades but before the FAB:

```dart
// Tag filter bottom sheet
AnimatedPositioned(
  duration: const Duration(milliseconds: 250),
  curve: Curves.easeInOut,
  left: 0, right: 0,
  bottom: _tagSheetOpen ? 0 : -_tagSheetHeight,
  height: _tagSheetHeight,
  child: Container(
    decoration: const BoxDecoration(
      color: Colors.white,
      borderRadius: BorderRadius.vertical(top: Radius.circular(16)),
      boxShadow: [BoxShadow(color: Color(0x22000000), blurRadius: 12, offset: Offset(0, -3))],
    ),
    child: SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 16),
      child: Row(
        children: AppDatabase.instance.tags.map((tag) {
          final grad = getTagGradient(tag.colorSlot);
          final isSelected = _activeTagIds.contains(tag.id);
          return Padding(
            padding: const EdgeInsets.only(right: 8),
            child: GestureDetector(
              onTap: () => setState(() {
                if (isSelected) {
                  _activeTagIds.remove(tag.id);
                } else {
                  _activeTagIds.add(tag.id);
                }
              }),
              onLongPress: () => _showEditTagDialog(context, tag, _reload),
              child: Opacity(
                opacity: isSelected ? 1.0 : 0.5,
                child: Container(
                  padding: const EdgeInsets.fromLTRB(8, 4, 8, 4),
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(20),
                    gradient: LinearGradient(colors: grad, begin: Alignment.topLeft, end: Alignment.bottomRight),
                    border: isSelected
                        ? Border.all(color: Colors.white.withOpacity(0.6), width: 1.5)
                        : null,
                  ),
                  child: Row(mainAxisSize: MainAxisSize.min, children: [
                    const Icon(Icons.local_offer, size: 11, color: Colors.white),
                    const SizedBox(width: 4),
                    Text(tag.name,
                        style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: Colors.white)),
                  ]),
                ),
              ),
            ),
          );
        }).toList(),
      ),
    ),
  ),
),
```

- [ ] Add backdrop for closing the sheet, **before** the sheet in the Stack:

```dart
if (_tagSheetOpen)
  Positioned.fill(
    child: GestureDetector(
      behavior: HitTestBehavior.translucent,
      onTap: _closeTagSheet,
      child: const SizedBox.expand(),
    ),
  ),
```

- [ ] Add `_closeTagSheet()` helper method:

```dart
void _closeTagSheet() {
  setState(() => _tagSheetOpen = false);
  // After animation completes, clamp scroll if there's empty space at bottom
  Future.delayed(const Duration(milliseconds: 260), () {
    if (!mounted) return;
    final sc = _scrollController;
    if (sc.hasClients && sc.offset > sc.position.maxScrollExtent) {
      sc.animateTo(
        sc.position.maxScrollExtent,
        duration: const Duration(milliseconds: 200),
        curve: Curves.easeOut,
      );
    }
  });
}
```

---

## Chunk 4: Tag filter mini-FAB + ListView padding

### Task 4: Tag filter button above main FAB

**Files:**
- Modify: `lib/presentation/screens/role_section.dart`

- [ ] In the Split FAB `Column` (inside `Positioned(right: 16, bottom: 16)`), add the tag filter button **at the top** of the Column, before all `AnimatedBuilder` sub-buttons:

```dart
// Tag filter button — always visible, above FAB sub-buttons
Padding(
  padding: const EdgeInsets.only(bottom: 8),
  child: GestureDetector(
    onTap: () => setState(() => _tagSheetOpen = !_tagSheetOpen),
    child: AnimatedContainer(
      duration: const Duration(milliseconds: 200),
      width: 40, height: 40,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: (_tagSheetOpen || _activeTagIds.isNotEmpty)
            ? const Color(0xFF2ECDC4)
            : Colors.white,
        boxShadow: const [BoxShadow(color: Color(0x33000000), blurRadius: 6, offset: Offset(0, 2))],
      ),
      child: Center(
        child: Icon(
          Icons.local_offer,
          size: 18,
          color: (_tagSheetOpen || _activeTagIds.isNotEmpty)
              ? Colors.white
              : AppColors.textSecondary,
        ),
      ),
    ),
  ),
),
```

### Task 5: Animate ListView bottom padding

**Files:**
- Modify: `lib/presentation/screens/role_section.dart`

- [ ] Find the `ListView` `padding` (~line 1981). Change from `const EdgeInsets.fromLTRB(12, 68, 12, 100)` to:

```dart
padding: EdgeInsets.fromLTRB(12, 68, 12, _tagSheetOpen ? 100 + _tagSheetHeight : 100),
```

(Remove `const` since it's now dynamic.)

---

## Final check

- [ ] Hot restart, open Role menu
- [ ] Tap tag mini-FAB → sheet slides up, pills visible
- [ ] Tap tag pill → opacity 1.0, tag filter pill appears in search pill
- [ ] Tap same tag again → deselects
- [ ] Tap outside sheet → sheet slides down, scroll clamps if needed
- [ ] Multiple tags selected → all show in search pill, filter applies (AND logic)
- [ ] X on tag pill in search pill → removes that filter
- [ ] Long press tag pill in sheet → edit dialog opens
