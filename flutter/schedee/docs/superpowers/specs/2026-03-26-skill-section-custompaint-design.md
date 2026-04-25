# Skill Section CustomPaint Refactor — Fázis 1: Collapsed Kártyák

## Összefoglaló

A skill section collapsed kártyáinak (skill card, collapsed role card, collapsed shift card) belső renderelését CustomPaint-re cseréljük. Minden kártya egy `CustomPaint` widget lesz `RepaintBoundary`-val, ami egyetlen canvas-ra rajzolja a hátteret, shadow-t, ikont, szöveget, avatar preview-t. A kártya továbbra is Flutter widget a tree-ben — a `LongPressDraggable`, `DragTarget`, `GestureDetector`, tap handler, expand/collapse, search, tag drag mind VÁLTOZATLAN marad.

**Fázis 1 scope:** Csak a paint réteg cseréje. Nincs gesture/drag/scroll/virtualizáció változás.

**Későbbi fázisok (NEM ebben a specben):**
- Fázis 2: Scroll virtualizáció (csak látható kártyák renderelnek)
- Fázis 3: Teljes single-canvas + kézi gesture kezelés

---

## 1. Mi változik

### Jelenlegi (widget tree per kártya)

```
Container (BoxDecoration, BoxShadow, borderRadius)
  └─ Column
      └─ Stack
          ├─ Container (circle/rounded, gradient)
          │   └─ Icon
          └─ Positioned (edit button)
              └─ Container + Icon
      └─ SizedBox
      └─ Text (name)
      └─ Text (time range)
```

~15-18 widget per skill card, ~45-60 per role/shift card.

### Új (CustomPaint per kártya)

```
RepaintBoundary
  └─ CustomPaint (painter: SkillCardPainter)
```

**2 widget per kártya.** A painter rajzolja: shadow, háttér, ikon kör (gradient), ikon glyph, név, idő tartomány.

### Mi NEM változik

- `LongPressDraggable<String>` wrapping — marad
- `DragTarget` wrapping — marad
- `GestureDetector` (tap → edit/expand) — marad
- `AnimatedContainer` border highlight drag hover-kor — **lecserélődik** `AnimatedBuilder` + painter `highlighted` flag-re
- `Wrap` layout — marad
- `ReorderableListView` (open boxes) — marad
- Expanded boxok (`_RoleBigBox`, `_ShiftBigBox`) — **maradnak widget-ek**
- Search, tag drag, FAB — mind marad
- Auto-scroll zones — marad

---

## 2. Painter osztályok

### SkillCardPainter

```dart
class SkillCardPainter extends CustomPainter {
  final Color bgColor;           // skill gradient color A
  final Color bgColorB;          // skill gradient color B
  final int iconSlot;            // icon codepoint slot
  final String name;             // skill name
  final String timeRange;        // "08:00-16:00" or "24h"
  final bool highlighted;        // drag hover border
  final double opacity;          // 0.3 when dragged away
  final TextPainter _namePainter;
  final TextPainter _timePainter;
  final TextPainter _iconPainter;

  // Pre-built in constructor, not in paint()
  SkillCardPainter({...}) {
    _namePainter = TextPainter(
      text: TextSpan(text: name, style: _nameStyle),
      maxLines: 2, ellipsis: '...', textDirection: TextDirection.ltr,
    )..layout(maxWidth: cardWidth - 8);
    _timePainter = TextPainter(
      text: TextSpan(text: timeRange, style: _timeStyle),
      textDirection: TextDirection.ltr,
    )..layout();
    _iconPainter = _buildIconPainter(iconSlot);
  }

  @override
  void paint(Canvas canvas, Size size) {
    final rect = Offset.zero & size;
    final rrect = RRect.fromRectAndRadius(rect, Radius.circular(14));

    // 1. Shadow
    canvas.drawShadow(Path()..addRRect(rrect), Color(0x14000000), 3.0, false);

    // 2. White background
    canvas.drawRRect(rrect, _whitePaint);

    // 3. Icon circle with gradient
    final iconRect = Rect.fromCenter(
      center: Offset(size.width / 2, 26), width: 44, height: 44);
    final iconRRect = RRect.fromRectAndRadius(iconRect, Radius.circular(12));
    canvas.drawRRect(iconRRect, Paint()..shader = LinearGradient(
      colors: [bgColor, bgColorB],
      begin: Alignment.topLeft, end: Alignment.bottomRight,
    ).createShader(iconRect));

    // 4. Icon glyph (white, centered)
    _iconPainter.paint(canvas, Offset(
      iconRect.center.dx - _iconPainter.width / 2,
      iconRect.center.dy - _iconPainter.height / 2));

    // 5. Skill name
    _namePainter.paint(canvas, Offset(4, 52));

    // 6. Time range
    _timePainter.paint(canvas, Offset(
      (size.width - _timePainter.width) / 2, 52 + _namePainter.height + 2));

    // 7. Highlighted border (drag hover)
    if (highlighted) {
      canvas.drawRRect(rrect, Paint()
        ..color = Color(0xFF2ECDC4)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2.5);
    }
  }

  @override
  bool shouldRepaint(SkillCardPainter old) =>
    highlighted != old.highlighted ||
    opacity != old.opacity ||
    !identical(_namePainter, old._namePainter);
}
```

### CollapsedRoleCardPainter

Ugyanaz a minta, plusz:
- Avatar preview grid (max 9 kör + overflow badge)
- Role név + skill count szöveg
- Folder ikon
- Page indicator dots (pagination state)

```dart
class CollapsedRoleCardPainter extends CustomPainter {
  final String roleName;
  final Color roleColor;
  final List<(Color, int iconSlot)> memberAvatars; // max 9 per page
  final int currentPage;
  final int totalPages;
  final bool highlighted;
  // + pre-built TextPainters

  @override
  void paint(Canvas canvas, Size size) {
    // 1. Card background + shadow
    // 2. Header row: folder icon + role name
    // 3. Avatar grid (3x3, circles with gradient + icon)
    // 4. Page dots (if totalPages > 1)
    // 5. Skill count text
    // 6. Highlight border
  }
}
```

### CollapsedShiftCardPainter

Ugyanaz mint role, de shift gradient headerrel:

```dart
class CollapsedShiftCardPainter extends CustomPainter {
  final String shiftName;
  final List<Color> shiftGradient;
  final List<(Color, int iconSlot)> memberAvatars;
  final int currentPage;
  final int totalPages;
  final String countText;         // "5 elem"
  final bool highlighted;
  // ...
}
```

---

## 3. TextPainter és ikon cache

### Globális cache

```dart
class PainterCache {
  static final Map<String, TextPainter> _textCache = {};
  static final Map<int, TextPainter> _iconCache = {};

  static TextPainter getText(String text, TextStyle style, {double? maxWidth, int? maxLines}) {
    final key = '${text}_${style.hashCode}_${maxWidth}_$maxLines';
    return _textCache.putIfAbsent(key, () {
      final tp = TextPainter(
        text: TextSpan(text: text, style: style),
        maxLines: maxLines,
        ellipsis: maxLines != null ? '...' : null,
        textDirection: TextDirection.ltr,
      )..layout(maxWidth: maxWidth ?? double.infinity);
      return tp;
    });
  }

  static TextPainter getIcon(int iconSlot, double size, Color color) {
    final data = getIconData(iconSlot);
    final key = '${data.codePoint}_${size}_${color.value}';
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
        textDirection: TextDirection.ltr,
      )..layout();
    });
  }

  /// Invalidate when data changes
  static void invalidate() {
    _textCache.clear();
    _iconCache.clear();
  }
}
```

Cache invalidáció: `AppDatabase.notifyListeners()` → `PainterCache.invalidate()`.

---

## 4. Widget integráció — hogyan cserélődik be

### Skill card (jelenlegi)

```dart
// Jelenlegi _buildSkillCard:
Container(
  width: 90, height: 80,
  decoration: BoxDecoration(shadow, border, borderRadius),
  child: Column(children: [Stack(icon), Text(name), Text(time)]),
)
```

### Skill card (új)

```dart
// Új _buildSkillCard:
RepaintBoundary(
  child: SizedBox(
    width: 90, height: 80,
    child: CustomPaint(
      painter: SkillCardPainter(
        bgColor: getSkillGradient(skill.colorSlot)[0],
        bgColorB: getSkillGradient(skill.colorSlot)[1],
        iconSlot: skill.iconSlot,
        name: skill.name,
        timeRange: skill.is24h ? '24h' : '${skill.startTime}-${skill.endTime}',
        highlighted: isHoverTarget,
        opacity: isDragged ? 0.3 : 1.0,
      ),
    ),
  ),
)
```

A `SizedBox` + `CustomPaint` bele van csomagolva a **meglévő** `LongPressDraggable` + `DragTarget` + `GestureDetector` wrapping-be. A drag és tap viselkedés VÁLTOZATLAN.

### Collapsed role/shift card (ugyanaz a minta)

A meglévő `_CollapsedRoleCard` StatefulWidget build()-je lecserélődik:
- A `Container` + `Column` + `Row` + `Text` + `Icon` tree → `CustomPaint(painter: CollapsedRoleCardPainter(...))`
- A `setState(() => _page = ...)` pagination marad — a page state a StatefulWidget-ben él, a painter kapja a `currentPage`-et

---

## 5. Hover animáció (drag highlight)

Jelenlegi: `AnimatedContainer(duration: 150ms, border: highlighted ? teal : transparent)`

Új: A painter kap egy `highlighted` bool-t. A border megjelenése/eltűnése azonnali (nem animált) — ez elfogadható mert a drag gyors. Ha animáció kell: az `AnimatedContainer`-t lecseréljük `AnimatedBuilder`-re ami egy `_highlightAnimation` controller-t hallgat és a painter-nek double-t ad (0.0-1.0 border opacity).

---

## 6. Teljesítmény nyereség (Fázis 1 becslés)

| Szcenárió | Jelenlegi RenderObject | Fázis 1 RenderObject | Csökkenés |
|-----------|----------------------|---------------------|-----------|
| 10 skill card | 180 | 30 (SizedBox+CustomPaint+RepaintBoundary × 10) | -83% |
| 3 collapsed role | 150 | 9 | -94% |
| 2 collapsed shift | 90 | 6 | -93% |
| Drag hover (1 card) | AnimatedContainer rebuild | shouldRepaint → 1 repaint | -90% |
| **Összesen (collapsed)** | **~420** | **~45** | **-89%** |

Az expanded boxok és a layout wrapper-ek (~580 RenderObject) változatlanok maradnak — ezek a Fázis 2-3-ban lesznek optimalizálva.

---

## 7. Érintett fájlok

| Fájl | Action | Felelősség |
|------|--------|------------|
| `lib/presentation/painters/skill_card_painter.dart` | Create | Skill card CustomPaint painter |
| `lib/presentation/painters/collapsed_role_card_painter.dart` | Create | Collapsed role card painter (avatar grid + pagination) |
| `lib/presentation/painters/collapsed_shift_card_painter.dart` | Create | Collapsed shift card painter |
| `lib/presentation/painters/painter_cache.dart` | Create | TextPainter + icon cache |
| `lib/presentation/screens/role_section.dart` | Modify | Widget tree → CustomPaint csere a collapsed kártyákban |

### role_section.dart módosítás scope

- `_DraggableSkillCell.build()` → a belső `Container(BoxDecoration...)` lecserélődik `CustomPaint(SkillCardPainter)`-re
- `_CollapsedRoleCard.build()` → belső widget tree lecserélődik `CustomPaint(CollapsedRoleCardPainter)`-re
- `_CollapsedShiftCard.build()` → belső widget tree lecserélődik `CustomPaint(CollapsedShiftCardPainter)`-re
- **NEM módosul:** `_RoleBigBox`, `_ShiftBigBox`, `_ShiftRoleCard`, `_ShiftRoleBox`, search, drag logic, reorder, FAB, tag handling

---

## 8. Kockázatok és mitigáció

| Kockázat | Mitigáció |
|----------|-----------|
| TextPainter stílus eltérés a Text widget-től | Explicit TextStyle konstansok, nem theme inheritance |
| Lucide ikon font package név | `getIconData()` already returns fontFamily + fontPackage |
| Cache memória növekedés | LRU limit (max 500 entry) vagy invalidate on section switch |
| Accessibility (Semantics elvész) | Fázis 1-ben nem kritikus (web app, nem screen reader target) |
