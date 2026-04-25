# Skill Section CustomPaint Phase 1 — Collapsed Cards

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the widget-based rendering of collapsed skill/role/shift cards with CustomPaint painters for ~89% RenderObject reduction while keeping all drag, tap, and interaction behavior identical.

**Architecture:** Each collapsed card's internal widget tree (Container/BoxDecoration/Column/Row/Icon/Text) is replaced by a single `CustomPaint` widget with a dedicated painter. The `LongPressDraggable`, `DragTarget`, `GestureDetector` wrapping remains unchanged. A shared `PainterCache` provides pre-built `TextPainter` instances.

**Tech Stack:** Flutter CustomPaint, TextPainter, Canvas API, existing slot_manager.dart color/icon system

**Spec:** `docs/superpowers/specs/2026-03-26-skill-section-custompaint-design.md`

---

## File Map

| File | Action | Responsibility |
|------|--------|----------------|
| `lib/presentation/painters/painter_cache.dart` | Create | Shared TextPainter + icon glyph cache |
| `lib/presentation/painters/skill_card_painter.dart` | Create | Skill card CustomPaint painter |
| `lib/presentation/painters/collapsed_role_card_painter.dart` | Create | Collapsed role card painter (header + avatar grid + dots) |
| `lib/presentation/painters/collapsed_shift_card_painter.dart` | Create | Collapsed shift card painter (header + member grid + dots) |
| `lib/presentation/widgets/skill_card.dart` | Modify | Replace build() widget tree with CustomPaint |
| `lib/presentation/screens/role_section.dart` | Modify | Replace _CollapsedRoleCard and _CollapsedShiftCard internals |

---

### Task 1: PainterCache — shared TextPainter + icon cache

**Files:**
- Create: `lib/presentation/painters/painter_cache.dart`

- [ ] **Step 1: Create PainterCache class**

```dart
import 'dart:ui' as ui;
import 'package:flutter/material.dart';
import '../../core/utils/slot_manager.dart';

class PainterCache {
  static final Map<String, TextPainter> _textCache = {};
  static final Map<String, TextPainter> _iconCache = {};

  /// Get or create a cached TextPainter (layout already called)
  static TextPainter text(String content, TextStyle style, {double? maxWidth, int? maxLines}) {
    final key = '${content.hashCode}_${style.hashCode}_${maxWidth?.toInt()}_$maxLines';
    return _textCache.putIfAbsent(key, () {
      return TextPainter(
        text: TextSpan(text: content, style: style),
        maxLines: maxLines,
        ellipsis: maxLines != null ? '\u2026' : null,
        textDirection: ui.TextDirection.ltr,
      )..layout(maxWidth: maxWidth ?? double.infinity);
    });
  }

  /// Get or create a cached icon glyph painter
  static TextPainter icon(IconData data, double size, Color color) {
    final key = '${data.codePoint}_${size.toInt()}_${color.value}';
    return _iconCache.putIfAbsent(key, () {
      return TextPainter(
        text: TextSpan(
          text: String.fromCharCode(data.codePoint),
          style: TextStyle(
            fontSize: size,
            fontFamily: data.fontFamily,
            package: data.fontPackage,
            color: color,
          ),
        ),
        textDirection: ui.TextDirection.ltr,
      )..layout();
    });
  }

  /// Call when skill/role/shift data changes
  static void invalidate() {
    _textCache.clear();
    _iconCache.clear();
  }
}
```

- [ ] **Step 2: Commit**

```
feat: add PainterCache for shared TextPainter and icon glyph caching
```

---

### Task 2: SkillCardPainter

**Files:**
- Create: `lib/presentation/painters/skill_card_painter.dart`

- [ ] **Step 1: Create SkillCardPainter**

```dart
import 'dart:ui' as ui;
import 'package:flutter/material.dart';
import 'painter_cache.dart';
import '../../core/utils/slot_manager.dart';
import '../../core/theme/app_colors.dart';

class SkillCardPainter extends CustomPainter {
  final Color gradA;
  final Color gradB;
  final IconData iconData;
  final String name;
  final String timeRange;
  final bool highlighted;
  final Color? highlightColor;
  final double opacity;
  // Tag badge (optional)
  final List<Color>? tagGradient;

  const SkillCardPainter({
    required this.gradA,
    required this.gradB,
    required this.iconData,
    required this.name,
    required this.timeRange,
    this.highlighted = false,
    this.highlightColor,
    this.opacity = 1.0,
    this.tagGradient,
  });

  static const _nameStyle = TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: AppColors.text);
  static const _timeStyle = TextStyle(fontSize: 9, color: AppColors.textSecondary);
  static final _shadowColor = const Color(0x14000000);
  static final _whitePaint = Paint()..color = Colors.white;

  @override
  void paint(Canvas canvas, Size size) {
    if (opacity < 1.0) {
      canvas.saveLayer(Offset.zero & size, Paint()..color = Color.fromRGBO(0, 0, 0, (opacity * 255).round()));
    }

    final rect = Offset.zero & size;
    final rrect = RRect.fromRectAndRadius(rect.deflate(0.5), const Radius.circular(10));

    // 1. Shadow
    final shadowPath = Path()..addRRect(rrect);
    canvas.drawShadow(shadowPath, _shadowColor, 3.0, false);

    // 2. White background
    canvas.drawRRect(rrect, _whitePaint);

    // 3. Icon container (gradient rounded rect)
    final iconSize = 64.0;
    final iconRect = Rect.fromCenter(
      center: Offset(size.width / 2, 10 + iconSize / 2),
      width: iconSize, height: iconSize,
    );
    final iconRRect = RRect.fromRectAndRadius(iconRect, const Radius.circular(16));
    final gradPaint = Paint()
      ..shader = ui.Gradient.linear(
        iconRect.topLeft, iconRect.bottomRight,
        [gradA, gradB],
      );
    canvas.drawRRect(iconRRect, gradPaint);

    // 4. Icon glyph (white, centered)
    final iconPainter = PainterCache.icon(iconData, 26, Colors.white);
    iconPainter.paint(canvas, Offset(
      iconRect.center.dx - iconPainter.width / 2,
      iconRect.center.dy - iconPainter.height / 2,
    ));

    // 5. Tag badge (if present)
    if (tagGradient != null) {
      final badgeR = 10.0;
      final badgeCenter = Offset(iconRect.right - 3, iconRect.bottom - 3);
      final badgePaint = Paint()
        ..shader = ui.Gradient.linear(
          Offset(badgeCenter.dx - badgeR, badgeCenter.dy - badgeR),
          Offset(badgeCenter.dx + badgeR, badgeCenter.dy + badgeR),
          tagGradient!,
        );
      canvas.drawCircle(badgeCenter, badgeR, badgePaint);
      canvas.drawCircle(badgeCenter, badgeR, Paint()..color = Colors.white..style = PaintingStyle.stroke..strokeWidth = 1.5);
      final tagIcon = PainterCache.icon(Icons.local_offer, 9, Colors.white);
      tagIcon.paint(canvas, Offset(badgeCenter.dx - tagIcon.width / 2, badgeCenter.dy - tagIcon.height / 2));
    }

    // 6. Skill name
    final namePainter = PainterCache.text(name, _nameStyle, maxWidth: size.width - 12, maxLines: 1);
    namePainter.paint(canvas, Offset((size.width - namePainter.width) / 2, 10 + iconSize + 5));

    // 7. Time range
    final timePainter = PainterCache.text(timeRange, _timeStyle);
    timePainter.paint(canvas, Offset((size.width - timePainter.width) / 2, 10 + iconSize + 5 + namePainter.height + 2));

    // 8. Drag handle (top-left)
    final dragIcon = PainterCache.icon(Icons.drag_indicator, 16, const Color(0xFFD0D0D0));
    dragIcon.paint(canvas, const Offset(6, 6));

    // 9. Edit icon (top-right)
    final editIcon = PainterCache.icon(Icons.edit_outlined, 14, const Color(0xFFBBBBBB));
    editIcon.paint(canvas, Offset(size.width - 19, 5));

    if (opacity < 1.0) canvas.restore();

    // 10. Highlighted border (drag hover)
    if (highlighted) {
      canvas.drawRRect(
        RRect.fromRectAndRadius(rect.deflate(1), const Radius.circular(12)),
        Paint()
          ..color = highlightColor ?? const Color(0xFF2ECDC4)
          ..style = PaintingStyle.stroke
          ..strokeWidth = 2,
      );
    }
  }

  @override
  bool shouldRepaint(SkillCardPainter old) =>
    highlighted != old.highlighted ||
    highlightColor != old.highlightColor ||
    opacity != old.opacity ||
    name != old.name ||
    timeRange != old.timeRange ||
    gradA != old.gradA;
}
```

- [ ] **Step 2: Commit**

```
feat: add SkillCardPainter for CustomPaint skill card rendering
```

---

### Task 3: Replace SkillCard widget tree with CustomPaint

**Files:**
- Modify: `lib/presentation/widgets/skill_card.dart`

- [ ] **Step 1: Replace SkillCard build() body**

Keep the `SkillCard` class and its parameters. Replace the build() body — the entire `Container > Stack > Positioned > Column > ...` tree becomes:

```dart
@override
Widget build(BuildContext context) {
  final skillGrad = getSkillAvatarGradient(skill.colorSlot);
  final iconD = getIconData(skill.iconSlot);
  final tagData = tag;

  return RepaintBoundary(
    child: GestureDetector(
      onTap: onEditPress,
      child: CustomPaint(
        painter: SkillCardPainter(
          gradA: skillGrad[0],
          gradB: skillGrad[1],
          iconData: iconD,
          name: skill.name,
          timeRange: skill.is24h ? '24h' : '${skill.startTime}\u2013${skill.endTime}',
          highlighted: false,
          tagGradient: tagData != null ? getTagGradient(tagData.colorSlot) : null,
        ),
      ),
    ),
  );
}
```

Add imports at top:
```dart
import '../painters/skill_card_painter.dart';
import '../painters/painter_cache.dart';
```

Remove the `reorderIndex` and `ReorderableGridDragStartListener` from SkillCard — the drag handle is now painted (visual only), and the reorder is handled by the parent `_DraggableSkillCell` wrapper.

- [ ] **Step 2: Update _DraggableSkillCell to pass highlight state**

In `role_section.dart`, the `_DraggableSkillCell` wraps SkillCard in `AnimatedContainer` for border highlight. Since SkillCardPainter now handles the highlight border, pass `highlighted` and `highlightColor` through:

In the `DragTarget<Tag>` builder (around line 1763), change the `AnimatedContainer` + SkillCard nesting to just SkillCard with highlight params. Replace the `AnimatedContainer` wrapping with a direct `CustomPaint` that has the highlight:

```dart
builder: (ctx, candidates, _) {
  final tagHovering = candidates.isNotEmpty;
  final hoverColor = (tagHovering && candidates.first != null)
      ? getTagGradient(candidates.first!.colorSlot)[0]
      : null;
  final showBorder = tagHovering || isHovered;
  final borderColor = tagHovering
      ? (hoverColor ?? const Color(0xFF2ECDC4)).withOpacity(0.85)
      : const Color(0xFF2ECDC4);
  return LongPressDraggable<Skill>(
    // ... existing params unchanged ...
    child: SkillCard(
      skill: skill,
      onEditPress: () => onEditSkill(skill),
      reorderIndex: reorderIndex,
      tag: AppDatabase.instance.getSkillTag(skill.id),
      highlighted: showBorder,
      highlightColor: showBorder ? borderColor : null,
    ),
  );
},
```

Add `highlighted` and `highlightColor` params to SkillCard and pass through to SkillCardPainter.

- [ ] **Step 3: Commit**

```
feat: replace SkillCard widget tree with SkillCardPainter CustomPaint
```

---

### Task 4: CollapsedRoleCardPainter

**Files:**
- Create: `lib/presentation/painters/collapsed_role_card_painter.dart`

- [ ] **Step 1: Create CollapsedRoleCardPainter**

This painter draws: gradient header (30px), folder + workspaces icons, role name, avatar grid (up to 9 per page), pagination dots.

```dart
import 'dart:ui' as ui;
import 'dart:math' show min;
import 'package:flutter/material.dart';
import 'painter_cache.dart';
import 'package:lucide_icons/lucide_icons.dart';
import '../../core/theme/app_colors.dart';

class CollapsedRoleCardPainter extends CustomPainter {
  final String roleName;
  final List<Color> headerGrad;
  final List<_AvatarData> avatars; // current page avatars (max 9)
  final int currentPage;
  final int totalPages;
  final bool highlighted;
  final bool hoverHighlight;

  const CollapsedRoleCardPainter({
    required this.roleName,
    required this.headerGrad,
    required this.avatars,
    required this.currentPage,
    required this.totalPages,
    this.highlighted = false,
    this.hoverHighlight = false,
  });

  @override
  void paint(Canvas canvas, Size size) {
    final rect = Offset.zero & size;
    final rrect = RRect.fromRectAndRadius(rect, const Radius.circular(12));

    // Clip for header gradient
    canvas.save();
    canvas.clipRRect(rrect);

    // 1. Shadow + white bg
    canvas.drawShadow(Path()..addRRect(rrect), const Color(0x14000000), 3.0, false);
    canvas.drawRRect(rrect, Paint()..color = Colors.white);

    // 2. Header gradient bar (30px)
    final headerRect = Rect.fromLTWH(0, 0, size.width, 30);
    canvas.drawRect(headerRect, Paint()..shader = ui.Gradient.linear(
      headerRect.topLeft, headerRect.bottomRight, headerGrad));

    // 3. Header icons + name
    final dragIcon = PainterCache.icon(Icons.drag_indicator, 13, Colors.white54);
    dragIcon.paint(canvas, const Offset(5, 8));

    final folderIcon = PainterCache.icon(LucideIcons.folder, 10, Colors.white54);
    folderIcon.paint(canvas, Offset(5 + dragIcon.width + 3, 10));

    final wsIcon = PainterCache.icon(Icons.workspaces_outlined, 11, Colors.white70);
    wsIcon.paint(canvas, Offset(5 + dragIcon.width + 3 + folderIcon.width + 3, 9));

    final nameX = 5 + dragIcon.width + 3 + folderIcon.width + 3 + wsIcon.width + 4;
    final namePainter = PainterCache.text(roleName,
      const TextStyle(fontSize: 10, fontWeight: FontWeight.w700, color: Colors.white),
      maxWidth: size.width - nameX - 4, maxLines: 1);
    namePainter.paint(canvas, Offset(nameX, 9));

    canvas.restore();

    // 4. Avatar grid
    _paintAvatarGrid(canvas, size);

    // 5. Pagination dots
    if (totalPages > 1) _paintDots(canvas, size);

    // 6. Border
    final borderColor = hoverHighlight
        ? const Color(0xFF2ECDC4)
        : const Color(0xFFEEEEEE);
    final borderWidth = hoverHighlight ? 2.0 : 1.0;
    canvas.drawRRect(rrect, Paint()
      ..color = borderColor
      ..style = PaintingStyle.stroke
      ..strokeWidth = borderWidth);
  }

  void _paintAvatarGrid(Canvas canvas, Size size) {
    if (avatars.isEmpty) return;
    final gridArea = Rect.fromLTWH(6, 36, size.width - 12, size.height - 36 - (totalPages > 1 ? 14 : 4));
    final count = avatars.length;
    final cols = count <= 2 ? count.clamp(1, 2) : count == 3 ? 3 : count == 4 ? 2 : 3;
    final rowCount = (count / cols).ceil();
    const cap = 60.0;
    final mw = ((gridArea.width - 4) / cols - 4).clamp(10.0, cap);
    final mh = rowCount > 0 ? ((gridArea.height - 4) / rowCount - 4).clamp(10.0, cap) : 30.0;
    final sz = min(mw, mh);
    final totalW = cols * (sz + 4) - 4;
    final totalH = rowCount * (sz + 4) - 4;
    final startX = gridArea.left + (gridArea.width - totalW) / 2;
    final startY = gridArea.top + (gridArea.height - totalH) / 2;

    for (int i = 0; i < count; i++) {
      final col = i % cols;
      final row = i ~/ cols;
      final x = startX + col * (sz + 4);
      final y = startY + row * (sz + 4);
      final avatar = avatars[i];
      final aRect = Rect.fromLTWH(x, y, sz, sz);
      final aRRect = RRect.fromRectAndRadius(aRect, Radius.circular(sz * 0.25));
      canvas.drawRRect(aRRect, Paint()..shader = ui.Gradient.linear(
        aRect.topLeft, aRect.bottomRight, avatar.gradient));
      final aIcon = PainterCache.icon(avatar.iconData, sz * 0.4, Colors.white);
      aIcon.paint(canvas, Offset(
        aRect.center.dx - aIcon.width / 2,
        aRect.center.dy - aIcon.height / 2));
    }
  }

  void _paintDots(Canvas canvas, Size size) {
    final dotY = size.height - 9;
    final totalW = totalPages * 5.0 + (totalPages - 1) * 4.0;
    var x = (size.width - totalW) / 2;
    for (int i = 0; i < totalPages; i++) {
      canvas.drawCircle(Offset(x + 2.5, dotY), 2.5,
        Paint()..color = i == currentPage ? const Color(0xFF2ECDC4) : const Color(0xFFCCCCCC));
      x += 9;
    }
  }

  @override
  bool shouldRepaint(CollapsedRoleCardPainter old) =>
    currentPage != old.currentPage ||
    hoverHighlight != old.hoverHighlight ||
    roleName != old.roleName ||
    avatars.length != old.avatars.length;
}

class _AvatarData {
  final List<Color> gradient;
  final IconData iconData;
  const _AvatarData({required this.gradient, required this.iconData});
}
```

- [ ] **Step 2: Commit**

```
feat: add CollapsedRoleCardPainter for CustomPaint role card rendering
```

---

### Task 5: Replace _CollapsedRoleCard internals with CustomPaint

**Files:**
- Modify: `lib/presentation/screens/role_section.dart` (_CollapsedRoleCard around line 663)

- [ ] **Step 1: Replace card() inner widget tree**

In `_CollapsedRoleCardState`, replace the `card()` method's inner widget tree. Keep: `LongPressDraggable<RoleGroup>` wrapper, `DragTarget<Skill>` wrapper, `_page` state, `GestureDetector(onTap: cycle page)` on the body area. Replace: `AnimatedContainer > Column > Container(header) > Row > Icons > Text > Expanded(_skillsPage) > _dots`.

The new `card()` method:

```dart
Widget card(bool localHovering, {bool showBorder = true, GlobalKey? wrapKey}) {
  final pageAvatars = _getPageAvatars(_page);
  return GestureDetector(
    key: wrapKey,
    onTap: () => setState(() => _page = (_page + 1) % _totalPages),
    child: RepaintBoundary(
      child: CustomPaint(
        painter: CollapsedRoleCardPainter(
          roleName: widget.role.name,
          headerGrad: getRoleAvatarGradient(widget.role.colorSlot),
          avatars: pageAvatars,
          currentPage: _page,
          totalPages: _totalPages,
          hoverHighlight: localHovering || widget.hovering,
        ),
        size: Size(cardW, cardH),
      ),
    ),
  );
}

List<_AvatarData> _getPageAvatars(int page) {
  final start = page * 9;
  final end = (start + 9).clamp(0, widget.members.length);
  return widget.members.sublist(start, end).map((s) => _AvatarData(
    gradient: getSkillAvatarGradient(s.colorSlot),
    iconData: getIconData(s.iconSlot),
  )).toList();
}
```

Remove: `_skillsPage()`, `_dots()`, `_SkillAvatar` usage from this card. The `GestureDetector(onTap: widget.onExpand)` on the header name stays — but since the header is now painted, the expand tap needs to be on the whole card or a specific zone. Simplest: tap on card cycles page, long press drags. The `widget.onExpand` is already called from the name text GestureDetector — in the painted version, a tap on the upper 30px area triggers expand:

Add hit-test for header area tap:
```dart
onTap: () {
  // If tap is in header area (top 30px), expand. Otherwise cycle page.
  // Since GestureDetector doesn't give tap position, use onTapUp:
},
onTapUp: (details) {
  if (details.localPosition.dy < 30) {
    widget.onExpand?.call();
  } else {
    setState(() => _page = (_page + 1) % _totalPages);
  }
},
```

- [ ] **Step 2: Add imports**

```dart
import '../painters/collapsed_role_card_painter.dart';
import '../painters/painter_cache.dart';
```

- [ ] **Step 3: Commit**

```
feat: replace _CollapsedRoleCard widget tree with CollapsedRoleCardPainter
```

---

### Task 6: CollapsedShiftCardPainter + replace _CollapsedShiftCard

**Files:**
- Create: `lib/presentation/painters/collapsed_shift_card_painter.dart`
- Modify: `lib/presentation/screens/role_section.dart` (_CollapsedShiftCard around line 1559)

- [ ] **Step 1: Create CollapsedShiftCardPainter**

Nearly identical to CollapsedRoleCardPainter but:
- Header icon: `Icons.schedule` instead of `Icons.workspaces_outlined`
- Avatars can be both skills and roles (`_AvatarData` supports both)
- Empty state: large shift icon in center

```dart
// Same structure as CollapsedRoleCardPainter
// Header uses shiftGrad, Icons.schedule
// _paintAvatarGrid handles empty case: draws large centered icon
```

Reuse `_AvatarData` class (export from collapsed_role_card_painter or move to painter_cache).

- [ ] **Step 2: Replace _CollapsedShiftCard internals**

Same pattern as Task 5: replace `card()` method body with `CustomPaint(painter: CollapsedShiftCardPainter(...))`. Keep `LongPressDraggable<ShiftGroup>` and `DragTarget<Object>` wrappers unchanged.

The `_membersPage` and `_dots` methods are replaced by painter logic. The `_page` state and tap-to-cycle remain in the StatefulWidget.

For shift cards, the DragTarget accepts both Skill and RoleGroup — this is a **widget-level** concern and stays unchanged (the DragTarget wrapping is preserved).

- [ ] **Step 3: Move _AvatarData to painter_cache.dart**

Since both painters use it:

```dart
// In painter_cache.dart:
class AvatarData {
  final List<Color> gradient;
  final IconData iconData;
  const AvatarData({required this.gradient, required this.iconData});
}
```

Update both painters to use `AvatarData` from painter_cache.

- [ ] **Step 4: Commit**

```
feat: replace _CollapsedShiftCard widget tree with CollapsedShiftCardPainter
```

---

### Task 7: Cache invalidation + RepaintBoundary verification

**Files:**
- Modify: `lib/presentation/screens/role_section.dart` (state management)

- [ ] **Step 1: Add PainterCache.invalidate() on data changes**

In `_SkillSectionState` (or whatever the main state class is), when `AppDatabase.notifyListeners()` fires and the listener triggers `setState`:

```dart
void _onDbChange() {
  PainterCache.invalidate(); // clear stale TextPainters
  if (mounted) setState(() {});
}
```

This ensures that when a skill is renamed or a color changes, the cached TextPainters are recreated on next paint.

- [ ] **Step 2: Verify RepaintBoundary placement**

Each CustomPaint card should be wrapped in `RepaintBoundary` to prevent unnecessary repaints of neighboring cards. Verify this is in place for:
- SkillCard
- _CollapsedRoleCard
- _CollapsedShiftCard

- [ ] **Step 3: Commit**

```
feat: add PainterCache invalidation and verify RepaintBoundary on all cards
```

---

### Task 8: Manual verification

- [ ] **Step 1: Visual comparison** — collapsed skill cards look identical (shadow, gradient icon, name, time range, edit button, drag handle, tag badge)
- [ ] **Step 2: Visual comparison** — collapsed role cards look identical (header gradient, folder/workspaces icons, name, avatar grid, pagination dots, border)
- [ ] **Step 3: Visual comparison** — collapsed shift cards look identical (header gradient, folder/schedule icons, name, member grid, dots)
- [ ] **Step 4: Drag test** — long press skill card → drag ghost appears, reorder works
- [ ] **Step 5: Tag drop test** — drag tag onto skill card → tag badge appears
- [ ] **Step 6: Role/shift expand** — tap header area → box expands
- [ ] **Step 7: Page cycle** — tap collapsed role/shift card body → avatar page cycles
- [ ] **Step 8: Hover highlight** — drag skill over role card → teal border appears
- [ ] **Step 9: Search filter** — search pill filters cards correctly
- [ ] **Step 10: Performance check** — open DevTools → count RenderObjects → verify reduction
