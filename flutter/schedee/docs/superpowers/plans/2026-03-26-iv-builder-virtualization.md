# InteractiveViewer.builder Virtualization — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the current `InteractiveViewer(child: Stack(all 44+ columns))` with `InteractiveViewer.builder` that only builds widgets for visible columns — enabling 1000+ column support with constant memory/CPU.

**Architecture:** The builder receives a `Quad viewport` each frame, computes which columns intersect it, and returns a `Stack` with only those columns as full DragTarget widgets. Off-screen columns have zero cost (no widget exists). A `_BlocksPainter` cache per column avoids TextPainter re-allocation when columns re-enter the viewport.

**Tech Stack:** Flutter `InteractiveViewer.builder`, existing `_BlocksPainter`, `TransformationController`

**Base file:** Restore from `daily_breakdown_overlay.2026-03-26.bak` first (the optimized version with 0-setState scroll, scaleNotifier, BottomCard TickerMode pausing).

---

### Task 1: Restore backup and add `_visibleRangeFromQuad` helper

**Files:**
- Restore: `lib/presentation/screens/daily_breakdown_overlay.dart` from `.2026-03-26.bak`
- Modify: same file, add helper method near `_visibleColumnRange()`

- [ ] **Step 1: Restore the backup**

```bash
cp lib/presentation/screens/daily_breakdown_overlay.2026-03-26.bak \
   lib/presentation/screens/daily_breakdown_overlay.dart
```

- [ ] **Step 2: Add `_visibleRangeFromQuad` method**

Add after the existing `_visibleColumnRange()` method:

```dart
/// Compute visible column range from InteractiveViewer.builder's viewport Quad.
/// Returns (startCol, endCol) with buffer for smooth scrolling.
(int, int) _visibleRangeFromQuad(Quad viewport) {
  if (_cols.isEmpty) return (0, 0);
  final colStride = _kColW + _kColGap;
  // Quad point0 = topLeft, point1 = topRight in content coordinates
  final leftEdge = viewport.point0.dx - _kColGap;
  final rightEdge = viewport.point1.dx;
  const buffer = 2;
  final first = (leftEdge / colStride).floor() - buffer;
  final last = (rightEdge / colStride).ceil() + buffer;
  return (first.clamp(0, _cols.length), last.clamp(0, _cols.length));
}
```

- [ ] **Step 3: Add `dart:ui` import for `Quad`**

Ensure `import 'dart:ui' as ui;` is present (likely already there for gradients). `Quad` is in `dart:ui` — if not importable directly, use `vector_math` or the InteractiveViewer's provided Quad type.

Note: `Quad` is passed by the `InteractiveViewer.builder` callback. It's `dart:ui.Quad` or the typedef from Flutter. Check which import is needed.

---

### Task 2: Replace InteractiveViewer with InteractiveViewer.builder

**Files:**
- Modify: `lib/presentation/screens/daily_breakdown_overlay.dart` — `_buildBody()` method (~line 1008)

- [ ] **Step 1: Change InteractiveViewer to builder variant**

In `_buildBody()`, replace:

```dart
child: InteractiveViewer(
  transformationController: _txCtrl,
  constrained: false,
  minScale: 0.5,
  maxScale: 4.0,
  boundaryMargin: EdgeInsets.zero,
  child: RepaintBoundary(child: Listener(
    ...
    child: SizedBox(
      key: _contentKey,
      width: contentW,
      height: _dynTotalH + ...,
      child: Stack(
        clipBehavior: Clip.none,
        children: [
          // all layers including _buildColumnWidgets()
        ],
      ),
    ),
  )),
),
```

With:

```dart
child: InteractiveViewer.builder(
  transformationController: _txCtrl,
  minScale: 0.5,
  maxScale: 4.0,
  boundaryMargin: EdgeInsets.all(double.infinity), // _clamp() handles bounds
  builder: (context, viewport) {
    final (visStart, visEnd) = _visibleRangeFromQuad(viewport);
    return Listener(
      onPointerMove: (e) {
        if (_isDraggingBlock || _isDraggingRole) _onDragPointerMove(e.position);
        if (DragState.draggedWorkerId.value != null) _updateAutoScroll(e.position);
      },
      onPointerUp: (e) {
        if ((_isDraggingBlock || _isDraggingRole) && _insertLineIndex != null) {
          _insertDropPending = true;
          _handleInsertDrop(_insertLineIndex!);
        }
        _clearDragState();
      },
      child: SizedBox(
        key: _contentKey,
        width: contentW,
        height: _dynTotalH + MediaQuery.of(context).viewPadding.bottom + 96,
        child: Stack(
          clipBehavior: Clip.none,
          children: [
            // Static layers (unchanged)
            Positioned.fill(child: Container(color: Colors.white)),
            Positioned(
              left: _kColGap, top: 0, right: 0, height: _dynTotalH,
              child: RepaintBoundary(
                child: CustomPaint(/* _StaticLayerPainter — same as before */),
              ),
            ),
            if (_layoutMode == 'a') ...[
              ...(_cachedRoleFrames ??= _buildRoleFrames()).map((w) => _offsetWidget(w, _kColGap, 0)),
            ],
            if (_layoutMode == 'b' || _layoutMode == 'd')
              ...(_cachedShiftOverlays ??= _buildShiftOverlays()).map((w) => _offsetWidget(w, _kColGap, 0)),

            // ★ ONLY visible columns — the key change
            ..._buildVisibleColumns(visStart, visEnd).map((w) => _offsetWidget(w, _kColGap, 0)),

            // Overlays (unchanged)
            if (_breakBandPaintData.isNotEmpty) /* break bands */,
            if (_forbiddenShiftCols != null && _forbiddenShiftCols!.isNotEmpty)
              ..._buildForbiddenShiftOverlay(),
            if (_insertLineIndex != null)
              _offsetWidget(_buildInsertLine(_insertLineIndex!), _kColGap, 0),
          ],
        ),
      ),
    );
  },
),
```

- [ ] **Step 2: Remove the `RepaintBoundary` wrapper around IV content**

`InteractiveViewer.builder` manages its own caching. The explicit `RepaintBoundary` that wrapped the old `child:` is no longer needed (it was the one causing full-content re-rasterization).

---

### Task 3: Create `_buildVisibleColumns` method

**Files:**
- Modify: `lib/presentation/screens/daily_breakdown_overlay.dart`

- [ ] **Step 1: Add `_buildVisibleColumns`**

Replace `_buildColumnWidgets()` with a new method that takes the visible range:

```dart
List<Widget> _buildVisibleColumns(int visStart, int visEnd) {
  return List.generate(visEnd - visStart, (idx) {
    final i = visStart + idx;
    final col = _cols[i];
    final left = _colLeft(i);
    final visibleDuringDrag = _isColVisibleDuringWorkerDrag(col);

    return Positioned(
      key: ValueKey('col-${col.id}'),
      left: left, top: 0,
      width: _kColW, height: _dynTotalH,
      child: Opacity(
        opacity: visibleDuringDrag ? 1.0 : 0.0,
        child: IgnorePointer(
          ignoring: !visibleDuringDrag,
          child: DragTarget<Object>(
            // ... existing DragTarget logic (onWillAcceptWithDetails, onAcceptWithDetails, builder)
            // ... keep EXACTLY as current code
            builder: (_, candidates, __) {
              // ... existing builder (includes _getCachedBlocksPainter(col))
            },
          ),
        ),
      ),
    );
  });
}
```

Key: the DragTarget builder, onWillAcceptWithDetails, onAcceptWithDetails, and block hit zones stay EXACTLY the same as current `_buildColumnWidgets()`. Only the outer loop changes (range-based instead of all-columns).

- [ ] **Step 2: Keep `_getCachedBlocksPainter`**

The existing `_blocksPainterCache` + `_getCachedBlocksPainter(col)` stays. Columns that scroll out and back in reuse their cached painter (zero TextPainter re-allocation).

---

### Task 4: Remove obsolete virtualization code

**Files:**
- Modify: `lib/presentation/screens/daily_breakdown_overlay.dart`

- [ ] **Step 1: Remove `_updateVisibleRange()` and its listener**

In `initState()`, remove:
```dart
_txCtrl.addListener(_updateVisibleRange);
```

In `dispose()`, remove:
```dart
_txCtrl.removeListener(_updateVisibleRange);
_visibleRangeNotifier.dispose();
```

Delete the `_updateVisibleRange()` method entirely.
Delete `_visibleRangeNotifier` field.
Delete `_visRangeScheduled` field.

- [ ] **Step 2: Remove `_visibleColLimit` / `_progressiveLoad()`**

Delete:
- `int _visibleColLimit = 0;` field
- `_progressiveLoad()` method
- Progressive loading PostFrameCallback in `initState()`

In `initState()`, change the PostFrameCallback to:
```dart
WidgetsBinding.instance.addPostFrameCallback((_) {
  if (!mounted) return;
  setState(() => _contentReady = true);
});
```

No progressive loading needed — `InteractiveViewer.builder` only builds ~8-20 columns on first frame.

- [ ] **Step 3: Remove `_cachedColumnWidgets`**

Delete the field and all references. The builder constructs columns on demand per viewport change. The `_blocksPainterCache` handles per-column caching instead.

- [ ] **Step 4: Remove `_visibleColumnRange()`**

This method is replaced by `_visibleRangeFromQuad()`. Delete it.

- [ ] **Step 5: Simplify `_refreshCols()`**

Remove references to `_visibleColLimit` and `_visibleRangeNotifier`:
```dart
void _refreshCols() {
  _cols = AppDatabase.instance.getDayColumns(widget.dateKey);
  _recomputeBounds();
  _recomputeColPositions();
  _invalidateWidgetCaches();
  _blocksPainterCache.clear();
  setState(() {});
}
```

---

### Task 5: Handle boundary clamping for builder

**Files:**
- Modify: `lib/presentation/screens/daily_breakdown_overlay.dart` — `_clamp()` method

- [ ] **Step 1: Verify `_clamp()` still works with `.builder`**

The existing `_clamp()` listener on `_txCtrl` handles boundary clamping (preventing tx > 0 or ty > 0). This works identically with `InteractiveViewer.builder` because it operates on the `TransformationController` directly.

Also verify the max bounds: the user shouldn't be able to scroll past the last column or past the bottom of the time range. Add right/bottom clamping if not present:

```dart
void _clamp() {
  // ... existing logging code ...

  final m = _txCtrl.value;
  final sc = m.getMaxScaleOnAxis();
  if (sc != _scaleNotifier.value) _scaleNotifier.value = sc;

  final tx = m.getTranslation().x;
  final ty = m.getTranslation().y;

  // Clamp: prevent scrolling past content bounds
  final maxTx = 0.0;
  final maxTy = 0.0;
  final minTx = -(_cols.length * (_kColW + _kColGap) * sc - _cachedScreenW + _kTimeW);
  final minTy = -(_dynTotalH * sc - (/* viewport height from context */));

  if (tx > maxTx || ty > maxTy || tx < minTx || ty < minTy) {
    _txCtrl.removeListener(_clamp);
    final c = m.clone();
    c.setTranslationRaw(
      tx.clamp(minTx, maxTx),
      ty.clamp(minTy, maxTy),
      0.0,
    );
    _txCtrl.value = c;
    _txCtrl.addListener(_clamp);
  }
}
```

Note: if the existing `_clamp()` only clamps `tx > 0 || ty > 0`, the `boundaryMargin: EdgeInsets.all(double.infinity)` on the builder will allow infinite scroll. Enhance _clamp with proper max bounds.

---

### Task 6: Verify all existing functionality

**Files:** No changes — manual verification

- [ ] **Step 1: User tests horizontal scroll at zoom-out (8 cols visible)**
- Expect: smooth 60+ fps, no jank
- Column widgets appear/disappear at viewport edges

- [ ] **Step 2: User tests zoom in/out**
- Expect: columns rebuild on zoom change (scaleNotifier fires)
- Header and time axis follow correctly

- [ ] **Step 3: User tests block drag & drop between columns**
- Expect: DragTarget works for all visible columns
- Autoscroll near edges brings new columns into viewport with immediate DragTarget

- [ ] **Step 4: User tests worker assignment drag**
- Expect: worker drag works, autoscroll brings new columns with DragTarget

- [ ] **Step 5: User tests with 44 columns (current data)**
- Compare with backup's 55-80fps performance

- [ ] **Step 6: User tests double-tap to reset zoom**
- `onDoubleTap: () => _txCtrl.value = Matrix4.identity()` still works

---

## Summary

| Aspect | Before (backup) | After (builder) |
|--------|-----------------|-----------------|
| Off-screen cost | Full DragTarget widget (cached) | **0** (widget doesn't exist) |
| Visible columns | All 44 always built | Only 8-20 built |
| setState on scroll | 0 (disabled) | 0 (builder manages) |
| Memory for 1000 cols | 1000 DragTarget + 1000 painter | ~20 DragTarget + ~20 painter |
| Initial load | Progressive (6/frame) | Instant (~8-20 cols) |
| Re-enter viewport | Cached widget | Cached `_BlocksPainter` |
