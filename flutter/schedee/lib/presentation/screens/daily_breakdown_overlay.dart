import 'dart:async';
import 'dart:math';
import 'dart:ui' as ui;
import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:lucide_icons/lucide_icons.dart';
import '../../core/database/app_database.dart';
import '../../core/models/worker.dart';
import '../../core/models/day_schedule.dart';
import '../../core/models/event.dart';
import '../../core/theme/app_colors.dart';
import '../../core/utils/slot_manager.dart';
import 'daily_breakdown_tagolt.dart';
import 'column_editor_dialog.dart';
import 'edit_event_screen.dart';
import '../../core/utils/column_color_resolver.dart';
import '../../core/utils/debug_console.dart';
import '../../core/utils/drag_state.dart';

// ── Layout constants ───────────────────────────────────────────────────────────
const double _kTopBarH  = 48.0;
const double _kTimeW    = 52.0;
const double _kHdrH     = 92.0;
const double _kColW     = 86.0;
const double _kColGap   = 5.0;
const double _kStripH   = 16.0;
const double _kPxPerMin = 1.4;
const int    _kDayStart = 6 * 60;   // 6:00
const int    _kDayEnd   = 22 * 60;  // 22:00

// ── Directional zoom limits ─────────────────────────────────────────────
const double _kMinHZoom    = 0.2;   // horizontal zoom-out floor
const double _kMaxHZoom    = 4.0;   // horizontal zoom-in ceiling
const double _kMinVZoom    = 0.12;  // vertical zoom-out floor (deep zoom-out)
const double _kMaxVZoom    = 2.0;   // vertical zoom-in ceiling
const double _k2HourVScale = 0.7;   // below this vScale → 2h grid intervals
const double _k4HourVScale = 0.35;  // below this vScale → 4h grid intervals

double _minToY(int m) => (m - _kDayStart) * _kPxPerMin;
double get _totalH     => (_kDayEnd - _kDayStart) * _kPxPerMin;

// ── Drag payload ───────────────────────────────────────────────────────────────
class _BlockDrag {
  final int colIdx;
  final String colId;
  final ScheduleBlock block;
  const _BlockDrag({required this.colIdx, required this.colId, required this.block});
}

class _RoleDrag {
  final String roleId;
  final String roleName;
  final int sourceColIdx;
  final String sourceColId;
  final List<ScheduleBlock> blocks;

  const _RoleDrag({
    required this.roleId,
    required this.roleName,
    required this.sourceColIdx,
    required this.sourceColId,
    required this.blocks,
  });
}

class _ShiftDrag {
  final String shiftId;
  final String shiftName;
  final List<int> columnIndices;

  const _ShiftDrag({
    required this.shiftId,
    required this.shiftName,
    required this.columnIndices,
  });
}

// ── Compatibility helper ───────────────────────────────────────────────────────
bool _isColumnCompatible(ScheduleColumn col, String workerId) {
  final db = AppDatabase.instance;
  final w = db.getWorkerById(workerId);
  if (w == null) return false;
  final req = <String>{};
  for (final b in col.blocks) {
    if (b.skillId != null) req.add(b.skillId!);
  }
  return req.isEmpty || req.every((id) => w.competencyIds.contains(id));
}

// ── Block color resolver ───────────────────────────────────────────────────────
Color _blockColor(ScheduleBlock block) {
  return block.entityType == 'role'
      ? getRoleColor(block.colorSlot)
      : getSkillColor(block.colorSlot);
}

// ── Main widget ────────────────────────────────────────────────────────────────
class DailyBreakdownOverlay extends StatefulWidget {
  final String dateKey;
  final VoidCallback onClose;
  final ValueNotifier<bool>? scrollLocked;

  const DailyBreakdownOverlay({
    super.key,
    required this.dateKey,
    required this.onClose,
    this.scrollLocked,
  });

  @override
  State<DailyBreakdownOverlay> createState() => _DailyBreakdownState();
}

class _DailyBreakdownState extends State<DailyBreakdownOverlay> with TickerProviderStateMixin {
  late List<ScheduleColumn> _cols;
  late String _viewMode;
  String _layoutMode = 'c'; // fixed to strip mode
  bool _builderMode = true; // A/B debug: true=builder(virtualized), false=all-columns(backup)

  // ── Slide animation ────────────────────────────────────────────────────────
  late final AnimationController _slideCtrl;
  late final Animation<Offset> _slideAnim;
  bool _contentReady = false; // defer heavy build to second frame
  // Builder cache: reuse last widget when visible range hasn't changed
  (int, int) _lastVisRange = (-1, -1);
  double _cachedScreenW = 400; // updated in build()
  double _cachedViewportH = 600; // updated in build()

  /// Cached dynamic time bounds — recomputed only in _refreshCols / _recomputeBounds.
  bool _hasBlocks = false;
  int _cachedDayStart = 0;
  int _cachedDayEnd = 0;
  int _cachedEarliestBlock = 0; // earliest block startMins (for scroll clamp)

  int get _dynamicDayStart => _cachedDayStart;
  int get _dynamicDayEnd => _cachedDayEnd;

  void _recomputeBounds() {
    _hasBlocks = _cols.any((c) => c.blocks.isNotEmpty);
    if (!_hasBlocks) {
      _cachedDayStart = 0;
      _cachedDayEnd = 0;
      return;
    }
    int earliest = _kDayEnd;
    int latest = _kDayEnd;
    for (final col in _cols) {
      for (final b in col.blocks) {
        if (b.startMins < earliest) earliest = b.startMins;
        final effectiveEnd = b.isOvernight ? b.endMins + 1440 : b.endMins;
        if (effectiveEnd > latest) latest = effectiveEnd;
      }
    }
    _cachedEarliestBlock = earliest;
    _cachedDayEnd = (((latest ~/ 60) + 1) * 60).clamp(_kDayEnd, 2880);
    _cachedDayStart = (((earliest ~/ 60) - 1) * 60).clamp(0, _cachedDayEnd - 60);
  }

  double _dynMinToY(int m) => (m - _dynamicDayStart) * _kPxPerMin;
  double get _dynTotalH => (_dynamicDayEnd - _dynamicDayStart) * _kPxPerMin;

  bool get _hasShifts => _cols.any((c) => c.parentShiftId != null);
  bool get _hasRoles => _cols.any((c) => c.blocks.any((b) => b.roleId != null));

  /// Height of the strip area below worker slots (layout C/D only)
  double get _stripAreaH {
    if (_layoutMode != 'c' && _layoutMode != 'd') return 0;
    double h = 0;
    if (_hasShifts) h += _kStripH;
    if (_hasRoles) h += _kStripH;
    return h;
  }

  /// Total fixed header height (worker slots + strips)
  double get _fixedHeaderH => _kHdrH + _stripAreaH;
  bool _eventSectionOpen = false;
  bool _tagoltShowEvents = false; // toggle: shifts vs events in tagolt mode
  final _txCtrl = TransformationController();
  // Fires only when zoom scale changes (not on every scroll frame)
  final ValueNotifier<double> _scaleNotifier = ValueNotifier(1.0);   // hScale
  final ValueNotifier<double> _vScaleNotifier = ValueNotifier(1.0);  // vScale
  final ValueNotifier<int> _hourIntervalNotifier = ValueNotifier(1); // 1 or 2 (2h grid)

  // ── Directional zoom state ──────────────────────────────────────────────
  double _hScale = 1.0;
  double _vScale = 1.0;
  double _panX = 0.0;
  double _panY = 0.0;
  // Scale gesture state (RawGestureDetector + ScaleGestureRecognizer)
  double _scaleStartH = 1.0;    // hScale at gesture start
  double _scaleStartV = 1.0;    // vScale at gesture start
  double _focalContentX = 0;    // content X under focal at gesture start
  double _focalContentY = 0;    // content Y under focal at gesture start
  Offset _lastFocalPoint = Offset.zero;

  // ── Cached widget lists (rebuilt only on data change, not on scroll/zoom) ──
  List<Widget>? _cachedGridLines;
  List<Widget>? _cachedShiftBoxes;
  List<Widget>? _cachedRoleOverlays;
  List<Widget>? _cachedShiftOverlays;
  List<Widget>? _cachedBreakBands;
  // (Column widgets built on-demand by InteractiveViewer.builder — no global cache needed)
  List<Widget>? _cachedRoleFrames;
  // Header cache: per-column header widgets (worker slot + name), rebuilt on data change only
  List<_HeaderSlotData>? _cachedHeaderSlots;
  List<_HeaderStripData>? _cachedHeaderStrips;
  // Subcol layout cache: per-column overlap assignment, rebuilt on data change only
  final Map<String, Map<String, (int, int)>> _subColCache = {};
  // BlocksPainter cache: per-column painter instances, reused across visible range changes
  final Map<String, _BlocksPainter> _blocksPainterCache = {};
  int _staticPaintVersion = 0;
  List<_RoleOverlayData> _roleOverlayData = [];

  void _rebuildRoleOverlayData() {
    final db = AppDatabase.instance;
    _roleOverlayData = [];
    for (int ci = 0; ci < _cols.length; ci++) {
      final col = _cols[ci];
      final roleId = col.blocks
          .where((b) => b.roleId != null)
          .map((b) => b.roleId!)
          .firstOrNull;
      if (roleId == null) continue;
      final role = db.roles.where((r) => r.id == roleId).firstOrNull;
      if (role == null) continue;
      _roleOverlayData.add(_RoleOverlayData(
        left: _colLeft(ci),
        color: getRoleColor(role.colorSlot),
        visible: _isColVisibleDuringWorkerDrag(col),
      ));
    }
  }

  List<_ShiftBoxPaintData> _shiftBoxPaintData = [];
  List<_BreakBandPaintData> _breakBandPaintData = [];

  void _rebuildShiftBoxPaintData() {
    _shiftBoxPaintData = [];
    final db = AppDatabase.instance;
    int i = 0;
    while (i < _cols.length) {
      final shiftId = _cols[i].parentShiftId;
      if (shiftId == null) { i++; continue; }
      final dropIdx = _cols[i].sourceDropIndex;
      int j = i;
      while (j < _cols.length && _cols[j].parentShiftId == shiftId && _cols[j].sourceDropIndex == dropIdx) j++;
      final shift = db.shifts.where((s) => s.id == shiftId).firstOrNull;
      if (shift == null) { i = j; continue; }
      final vis = List.generate(j - i, (k) => i + k)
          .where((idx) => _isColVisibleDuringWorkerDrag(_cols[idx])).toList();
      final hidden = vis.isEmpty;
      final eI = hidden ? i : vis.first;
      final eJ = hidden ? j : vis.last + 1;
      final left = _colLeft(eI) - _kColGap;
      final right = _colLeft(eJ > 0 ? eJ - 1 : 0) + _kColW + _kColGap;
      int minStart = 1440, maxEnd = 0;
      for (int k = i; k < j; k++) {
        for (final b in _cols[k].blocks) {
          if (b.startMins < minStart) minStart = b.startMins;
          final ee = b.isOvernight ? b.endMins + 1440 : b.endMins;
          if (ee > maxEnd) maxEnd = ee;
        }
      }
      if (minStart < maxEnd) {
        final hasRoles = _cols.sublist(i, j).any((c) => c.blocks.any((b) => b.roleId != null));
        final vPad = hasRoles ? 8.0 : 6.0;
        final extraTop = hasRoles ? 16.0 : 0.0;
        final top = (minStart - _dynamicDayStart) * _kPxPerMin - 16 - extraTop - vPad;
        final bottom = (maxEnd - _dynamicDayStart) * _kPxPerMin + vPad;
        _shiftBoxPaintData.add(_ShiftBoxPaintData(
          left: left, top: top, width: right - left, height: bottom - top,
          color: getShiftColor(shift.colorSlot), label: shift.name, visible: !hidden,
        ));
      }
      i = j;
    }
  }

  void _rebuildBreakBandPaintData() {
    _breakBandPaintData = [];
    final db = AppDatabase.instance;
    final seen = <String>{};
    int i = 0;
    while (i < _cols.length) {
      final shiftId = _cols[i].parentShiftId;
      if (shiftId == null) { i++; continue; }
      final dropIdx = _cols[i].sourceDropIndex;
      final key = '$shiftId:$dropIdx';
      int j = i;
      while (j < _cols.length && _cols[j].parentShiftId == shiftId && _cols[j].sourceDropIndex == dropIdx) j++;
      if (seen.contains(key)) { i = j; continue; }
      seen.add(key);
      final shift = db.shifts.where((s) => s.id == shiftId).firstOrNull;
      if (shift == null || shift.breaks.isEmpty) { i = j; continue; }
      final vis = List.generate(j - i, (k) => i + k)
          .where((idx) => _isColVisibleDuringWorkerDrag(_cols[idx])).toList();
      final hidden = vis.isEmpty;
      final eI = hidden ? i : vis.first;
      final eJ = hidden ? j : vis.last + 1;
      final left = _colLeft(eI);
      final right = _colLeft(eJ > 0 ? eJ - 1 : 0) + _kColW;
      for (final brk in shift.breaks) {
        _breakBandPaintData.add(_BreakBandPaintData(
          left: left, top: (brk.startMins - _dynamicDayStart) * _kPxPerMin,
          width: right - left, height: brk.durationMins * _kPxPerMin,
          color: getShiftColor(shift.colorSlot), visible: !hidden,
        ));
      }
      i = j;
    }
  }

  void _invalidateWidgetCaches() {
    _cachedGridLines = null;
    _cachedShiftBoxes = null;
    _cachedRoleOverlays = null;
    _cachedShiftOverlays = null;
    _cachedBreakBands = null;
    _cachedRoleFrames = null;
    _cachedHeaderSlots = null;
    // Don't reset _lastVisRange here — hysteresis needs stable range during scroll.
    // The range will be recomputed by _updateVisibleRange on next txCtrl change if needed.
    _cachedHeaderStrips = null;
    _subColCache.clear();
    _blocksPainterCache.clear();
    _staticPaintVersion++;
    _rebuildRoleOverlayData();
    _rebuildShiftBoxPaintData();
    _rebuildBreakBandPaintData();
  }

  // Snap zone state during drag (block or role)
  int? _insertLineIndex; // null = no insert line, N = line before col N
  int? _highlightColIdx; // which column to highlight for drop
  bool _canDropOnHighlight = false; // true = green, false = red
  bool _isDraggingBlock = false;
  bool _isDraggingRole = false;

  bool get _isDragActive =>
      _isDraggingBlock || _isDraggingRole || DragState.draggedWorkerId.value != null;
  int? _workerHoverColIdx; // column index hovered by worker drag
  bool _insertDropPending = false; // prevents DragTarget race condition
  Set<int>? _forbiddenShiftCols; // all column indices of a forbidden shift
  _BlockDrag? _activeDrag; // the block being dragged
  _RoleDrag? _activeRoleDrag; // the role being dragged
  final GlobalKey _contentKey = GlobalKey();

  // Autoscroll during drag
  Timer? _autoScrollTimer;
  double _autoScrollDx = 0; // pixels per tick (negative = scroll left, positive = scroll right)

  // Fling animation for smooth scrolling
  AnimationController? _flingCtrl;

  @override
  void initState() {
    super.initState();
    _cols = AppDatabase.instance.getDayColumns(widget.dateKey);
    _recomputeBounds();
    _recomputeColPositions();
    final schedule = AppDatabase.instance.getDaySchedule(widget.dateKey);
    _viewMode = schedule?.viewMode ?? 'sum';
    _txCtrl.addListener(_updateVisibleRange);
    DragState.draggedWorkerId.addListener(_onWorkerDragChanged);
    // Auto-open event section if no blocks but has events
    if (!_hasBlocks && AppDatabase.instance.getEventsForDate(widget.dateKey).isNotEmpty) {
      _eventSectionOpen = true;
    }
    // Slide-up animation — start immediately for visual feedback
    _slideCtrl = AnimationController(vsync: this, duration: const Duration(milliseconds: 250));
    _slideAnim = Tween<Offset>(begin: const Offset(0, 1), end: Offset.zero)
        .animate(CurvedAnimation(parent: _slideCtrl, curve: Curves.easeOutCubic));
    _slideCtrl.forward();
    // Initial scroll: align first block to top of viewport (hide pre-block gap)
    if (_hasBlocks) {
      _panY = -max(0.0, (_cachedEarliestBlock - _dynamicDayStart) * _kPxPerMin);
    }
    // Defer heavy build to second frame (slide animation first)
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      _lastVisRange = (0, _cols.length); // initial: all columns
      _syncTransform(); // apply initial scroll + build matrix
      setState(() => _contentReady = true);
    });
  }

  bool _visRangeScheduled = false;
  void _updateVisibleRange() {
    if (!_builderMode) return; // mode B: all columns, no virtualization
    final tx = _panX;
    final hSc = _hScale;
    if (hSc <= 0) return;
    final vpWidth = _cachedScreenW - _kTimeW;
    final colStride = _kColW + _kColGap;
    final vpStart = ((-tx / hSc) / colStride).floor();
    final vpEnd = (((vpWidth - tx) / hSc) / colStride).ceil();

    // Hysteresis: only recompute when viewport reaches edge of current range.
    // This means 0 setState for most scroll frames — only when buffer is exhausted.
    const buffer = 20;
    final (curStart, curEnd) = _lastVisRange;
    if (curStart >= 0 && vpStart >= curStart && vpEnd <= curEnd) {
      return; // viewport still within current range — no update needed
    }

    // Viewport hit the edge — recompute range centered around viewport
    final newStart = (vpStart - buffer).clamp(0, _cols.length);
    final newEnd = (vpEnd + buffer).clamp(0, _cols.length);
    final newRange = (newStart, newEnd);
    if (_lastVisRange != newRange) {
      _lastVisRange = newRange;
      if (!_visRangeScheduled) {
        _visRangeScheduled = true;
        WidgetsBinding.instance.addPostFrameCallback((_) {
          _visRangeScheduled = false;
          if (mounted) setState(() {});
        });
      }
    }
  }

  void _toggleMode() {
    _refreshCols();
    setState(() {
      _viewMode = _viewMode == 'sum' ? 'tagolt' : 'sum';
    });
  }

  @override
  void dispose() {
    DragState.draggedWorkerId.removeListener(_onWorkerDragChanged);
    _stopAutoScroll();
    _flingCtrl?.dispose();
    _txCtrl.removeListener(_updateVisibleRange);
    _scaleNotifier.dispose();
    _vScaleNotifier.dispose();
    _hourIntervalNotifier.dispose();
    _txCtrl.dispose();
    _slideCtrl.dispose();
    super.dispose();
  }

  void _animateClose() {
    _slideCtrl.reverse().then((_) {
      if (mounted) widget.onClose();
    });
  }

  void _onWorkerDragChanged() {
    if (DragState.draggedWorkerId.value == null) {
      _stopAutoScroll();
      _workerHoverColIdx = null;
    }
    _recomputeColPositions();
    _invalidateWidgetCaches();
    if (mounted) setState(() {});
  }

  /// Returns true if this column can accept the currently dragged worker.
  bool _isColVisibleDuringWorkerDrag(ScheduleColumn col) {
    final wId = DragState.draggedWorkerId.value;
    if (wId == null) return true; // no drag active
    if (col.assignedWorkerId != null) return true; // already assigned — keep visible
    return _isColumnCompatible(col, wId);
  }

  // ── Precomputed column positions (O(1) lookup instead of O(n) per call) ────
  List<double> _colLeftCache = [];
  int _cachedVisibleColCount = 0;

  /// Recompute column left positions and visible count.
  /// Call after _cols change or worker drag state change.
  void _recomputeColPositions() {
    final isDrag = DragState.draggedWorkerId.value != null;
    _colLeftCache = List<double>.filled(_cols.length, 0);
    int visCount = 0;
    for (int i = 0; i < _cols.length; i++) {
      final visible = !isDrag || _isColVisibleDuringWorkerDrag(_cols[i]);
      _colLeftCache[i] = (visCount * (_kColW + _kColGap)).toDouble();
      if (visible) visCount++;
    }
    _cachedVisibleColCount = visCount;
  }

  double _colLeft(int i) =>
      (i >= 0 && i < _colLeftCache.length) ? _colLeftCache[i] : (i * (_kColW + _kColGap)).toDouble();

  int get _visibleColCount => _cachedVisibleColCount;

  void _refreshCols() {
    _cols = AppDatabase.instance.getDayColumns(widget.dateKey);
    _recomputeBounds();
    _recomputeColPositions();
    _invalidateWidgetCaches();
    _blocksPainterCache.clear();
    // After data change: show all columns until next _updateVisibleRange recompute
    _lastVisRange = (0, _cols.length);
    setState(() {});
  }

  int _scrollFrameCount = 0;
  DateTime? _lastScrollLog;
  int _scrollFrameGaps = 0;
  DateTime? _lastScrollFrame;

  void _logScrollPerf() {
    final now = DateTime.now();
    _scrollFrameCount++;
    if (_lastScrollFrame != null) {
      final gap = now.difference(_lastScrollFrame!).inMilliseconds;
      if (gap > 20) _scrollFrameGaps++;
    }
    _lastScrollFrame = now;
    if (_lastScrollLog == null || now.difference(_lastScrollLog!).inMilliseconds > 500) {
      if (_scrollFrameCount > 0) {
        final elapsed = _lastScrollLog != null ? now.difference(_lastScrollLog!).inMilliseconds : 0;
        final fps = elapsed > 0 ? (_scrollFrameCount * 1000 / elapsed).toStringAsFixed(1) : '?';
        final mode = _builderMode ? 'A' : 'B';
        final visCount = _lastVisRange.$2 - _lastVisRange.$1;
        DebugConsole.log('[scroll] $_scrollFrameCount frames in ${elapsed}ms = ${fps}fps  gaps=$_scrollFrameGaps  mode=$mode  h=${_hScale.toStringAsFixed(2)} v=${_vScale.toStringAsFixed(2)}  vis=$visCount/${_cols.length}');
      }
      _scrollFrameCount = 0;
      _scrollFrameGaps = 0;
      _lastScrollLog = now;
    }
  }

  // ── Directional zoom: sync state → matrix → notifiers ───────────────────
  void _syncTransform() {
    _logScrollPerf();
    // Clamp scales — dynamic horizontal min: at most 10 columns fit in viewport
    final vpW = _cachedScreenW - _kTimeW;
    final dynMinH = vpW / (10 * (_kColW + _kColGap));
    _hScale = _hScale.clamp(max(_kMinHZoom, dynMinH), _kMaxHZoom);
    _vScale = _vScale.clamp(_kMinVZoom, _kMaxVZoom);
    // Clamp translation
    final viewportW = _cachedScreenW - _kTimeW;
    final viewportH = _cachedViewportH;
    final contentW = _cols.length * (_kColW + _kColGap) + _kColGap;
    final contentH = _dynTotalH + 96;
    final minTx = -(contentW * _hScale - viewportW).clamp(0.0, double.infinity);
    final minTy = -(contentH * _vScale - viewportH).clamp(0.0, double.infinity);
    _panX = _panX.clamp(minTx, 0.0);
    // Upper clamp: don't scroll above first block (keep time label visible)
    final maxTy = _hasBlocks
        ? -max(0.0, (_cachedEarliestBlock - _dynamicDayStart) * _kPxPerMin * _vScale - 14)
        : 0.0;
    _panY = _panY.clamp(minTy, maxTy);
    // Build non-uniform matrix and push to controller (triggers AnimatedBuilders)
    _txCtrl.value = Matrix4.identity()
      ..translate(_panX, _panY)
      ..scale(_hScale, _vScale, 1.0);
    // Update notifiers for painters
    if (_hScale != _scaleNotifier.value) _scaleNotifier.value = _hScale;
    if (_vScale != _vScaleNotifier.value) _vScaleNotifier.value = _vScale;
    final interval = _vScale < _k4HourVScale ? 4 : _vScale < _k2HourVScale ? 2 : 1;
    if (interval != _hourIntervalNotifier.value) _hourIntervalNotifier.value = interval;
  }

  // ── Scale gesture handlers (RawGestureDetector + ScaleGestureRecognizer) ──
  int _scaleEventCount = 0;
  void _onScaleStart(ScaleStartDetails details) {
    _flingCtrl?.stop();
    _scaleStartH = _hScale;
    _scaleStartV = _vScale;
    _lastFocalPoint = details.localFocalPoint;
    _focalContentX = (details.localFocalPoint.dx - _panX) / _hScale;
    _focalContentY = (details.localFocalPoint.dy - _panY) / _vScale;
    _scaleEventCount = 0;
    DebugConsole.log('[SCALE START] ptrs=${details.pointerCount} startH=${_scaleStartH.toStringAsFixed(2)} startV=${_scaleStartV.toStringAsFixed(2)} focal=${details.localFocalPoint}');
  }

  void _onScaleUpdate(ScaleUpdateDetails details) {
    if (_isDraggingBlock || _isDraggingRole || DragState.draggedWorkerId.value != null) return;
    _scaleEventCount++;

    if (details.pointerCount >= 2) {
      // Pinch zoom — only apply per-axis when ratio is sane (initial finger span was big enough)
      widget.scrollLocked?.value = true;
      final dH = details.horizontalScale;
      final dV = details.verticalScale;
      // Reject extreme ratios: initial finger distance on that axis was too small
      if (dH > 0.3 && dH < 3.0) {
        _hScale = (_scaleStartH * dH).clamp(_kMinHZoom, _kMaxHZoom);
      }
      if (dV > 0.3 && dV < 3.0) {
        _vScale = (_scaleStartV * dV).clamp(_kMinVZoom, _kMaxVZoom);
      }
      if (_scaleEventCount % 5 == 0) {
        DebugConsole.log('[SCALE UPD #$_scaleEventCount] ptrs=${details.pointerCount} detH=${dH.toStringAsFixed(3)} detV=${dV.toStringAsFixed(3)} → h=${_hScale.toStringAsFixed(2)} v=${_vScale.toStringAsFixed(2)}');
      }
      // Keep content under focal point (zoom-to-point)
      final focal = details.localFocalPoint;
      _panX = focal.dx - _focalContentX * _hScale;
      _panY = focal.dy - _focalContentY * _vScale;
    } else {
      // 1-finger pan
      if (_scaleEventCount % 10 == 0) {
        DebugConsole.log('[PAN #$_scaleEventCount] ptrs=${details.pointerCount} detH=${details.horizontalScale.toStringAsFixed(3)} detV=${details.verticalScale.toStringAsFixed(3)}');
      }
      final delta = details.localFocalPoint - _lastFocalPoint;
      _panX += delta.dx;
      _panY += delta.dy;
    }

    _lastFocalPoint = details.localFocalPoint;
    _syncTransform();
  }

  void _onScaleEnd(ScaleEndDetails details) {
    DebugConsole.log('[SCALE END] ptrs=${details.pointerCount} events=$_scaleEventCount finalH=${_hScale.toStringAsFixed(2)} finalV=${_vScale.toStringAsFixed(2)}');
    widget.scrollLocked?.value = false;
    // Fling only after 1-finger pan
    if (details.pointerCount <= 1) {
      final v = details.velocity.pixelsPerSecond;
      if (v.distance > 200) {
        _startFling(v);
      }
    }
  }

  void _startFling(Offset velocity) {
    _flingCtrl?.dispose();
    final ctrl = AnimationController.unbounded(vsync: this);
    _flingCtrl = ctrl;
    final startPx = _panX;
    final startPy = _panY;
    // Cap velocity to prevent overshoot on fast swipes
    const maxVel = 2000.0;
    final vx = velocity.dx.clamp(-maxVel, maxVel);
    final vy = velocity.dy.clamp(-maxVel, maxVel);

    ctrl.addListener(() {
      final t = ctrl.value;
      final ease = 1.0 - pow(1.0 - t, 3).toDouble();
      _panX = startPx + vx * 0.25 * ease;
      _panY = startPy + vy * 0.25 * ease;
      _syncTransform();
    });

    ctrl.animateTo(1.0, duration: const Duration(milliseconds: 500), curve: Curves.linear)
        .whenComplete(() { if (_flingCtrl == ctrl) _flingCtrl = null; });
  }

  bool _canDrop(_BlockDrag drag, int targetIdx) {
    if (_insertDropPending) return false;
    if (drag.colIdx == targetIdx) return false;
    if (targetIdx < 0 || targetIdx >= _cols.length) return false;
    final sourceCol = _cols[drag.colIdx];
    final targetCol = _cols[targetIdx];
    // Shift instance boundary — same parentShiftId AND same sourceDropIndex
    if (sourceCol.parentShiftId != targetCol.parentShiftId) return false;
    if (sourceCol.parentShiftId != null &&
        sourceCol.sourceDropIndex != targetCol.sourceDropIndex) return false;
    // Worker competency check — overrides tag/role exceptions
    if (targetCol.assignedWorkerId != null && drag.block.skillId != null) {
      final worker = AppDatabase.instance.getWorkerById(targetCol.assignedWorkerId!);
      if (worker != null && !worker.competencyIds.contains(drag.block.skillId!)) {
        return false;
      }
    }
    // If target column is a role column, skip overlap check — roles are freely customizable
    final targetRoleId = targetCol.blocks
        .where((b) => b.roleId != null)
        .map((b) => b.roleId)
        .firstOrNull
        ?? targetCol.placeholderRoleId;
    if (targetRoleId != null) return true;
    // Non-role column: overlap check with tag exceptions
    return !targetCol.blocks.any((b) =>
      b.id != drag.block.id &&
      b.overlapsWith(drag.block) &&
      !(b.tagId != null && b.tagId == drag.block.tagId));
  }

  void _moveBlock(_BlockDrag drag, int targetIdx) {
    if (_insertDropPending) return; // insert drop in progress — skip DragTarget move
    final targetColId = _cols[targetIdx].id;
    AppDatabase.instance
        .moveScheduleBlock(widget.dateKey, drag.colId, targetColId, drag.block.id);
    // In-memory data already mutated — just invalidate caches and rebuild.
    _invalidateWidgetCaches();
    setState(() {});
  }

  /// Determines snap zone from pointer X position within the content area.
  /// Returns (columnIndex, isInsertLine).
  /// If pointer is in the center 60% of a column → drop onto column.
  /// If pointer is in the outer 40% (gap area) → insert line between columns.
  (int, bool) _snapZone(double localX) {
    final adjusted = localX - _kColGap; // account for left content padding
    final colStride = _kColW + _kColGap;
    final colIdx = (adjusted / colStride).floor().clamp(0, _cols.length - 1);
    final posInCol = adjusted - colIdx * colStride;
    final centerStart = _kColW * 0.2;
    final centerEnd = _kColW * 0.8;

    if (posInCol < centerStart) {
      // Left edge → insert before this column
      return (colIdx, true);
    } else if (posInCol > centerEnd) {
      // Right edge → insert after this column
      return (colIdx + 1, true);
    } else {
      // Center → drop onto column
      return (colIdx, false);
    }
  }

  /// Get the drag source column (for shift instance identification).
  ScheduleColumn? get _dragSourceCol {
    if (_isDraggingBlock && _activeDrag != null) {
      final colIdx = _activeDrag!.colIdx;
      if (colIdx >= 0 && colIdx < _cols.length) return _cols[colIdx];
    }
    if (_isDraggingRole && _activeRoleDrag != null) {
      final colIdx = _activeRoleDrag!.sourceColIdx;
      if (colIdx >= 0 && colIdx < _cols.length) return _cols[colIdx];
    }
    return null;
  }

  String? get _dragSourceShiftId => _dragSourceCol?.parentShiftId;
  int get _dragSourceDropIndex => _dragSourceCol?.sourceDropIndex ?? -1;

  /// A "shift instance" = same parentShiftId + same sourceDropIndex.
  /// Each drop of the same shift is a separate closed system.
  bool _isSameShiftInstance(ScheduleColumn a, ScheduleColumn b) {
    if (a.parentShiftId == null || b.parentShiftId == null) return false;
    return a.parentShiftId == b.parentShiftId &&
        a.sourceDropIndex == b.sourceDropIndex;
  }

  /// Check if target column is NOT in the same shift instance as drag source.
  bool _isCrossInstanceTarget(int targetIdx) {
    if (targetIdx < 0 || targetIdx >= _cols.length) return false;
    final src = _dragSourceCol;
    if (src == null) return false;
    final target = _cols[targetIdx];
    // Same instance → not cross
    if (_isSameShiftInstance(src, target)) return false;
    // Both null shift → not cross (both non-shift)
    if (src.parentShiftId == null && target.parentShiftId == null) return false;
    // One is shift, other not, or different shift/instance → cross
    return true;
  }

  /// Get all column indices NOT in the same shift instance as drag source.
  Set<int> _foreignColumnIndices() {
    final src = _dragSourceCol;
    if (src == null) return {};
    final result = <int>{};
    for (int i = 0; i < _cols.length; i++) {
      if (src.parentShiftId == null) {
        // Source is non-shift: foreign = any shift column
        if (_cols[i].parentShiftId != null) result.add(i);
      } else {
        // Source is in shift: foreign = any column not in same instance
        if (!_isSameShiftInstance(src, _cols[i])) result.add(i);
      }
    }
    return result;
  }

  /// Get all column indices belonging to a specific shift instance.
  Set<int> _shiftInstanceIndices(String? shiftId, int dropIndex) {
    if (shiftId == null) return {};
    final result = <int>{};
    for (int i = 0; i < _cols.length; i++) {
      if (_cols[i].parentShiftId == shiftId &&
          _cols[i].sourceDropIndex == dropIndex) result.add(i);
    }
    return result;
  }

  void _onDragPointerMove(Offset globalPos) {
    final renderBox = _contentKey.currentContext?.findRenderObject() as RenderBox?;
    if (renderBox == null) return;
    final local = renderBox.globalToLocal(globalPos);
    final (rawIdx, rawIsInsert) = _snapZone(local.dx);
    final idx = rawIdx;
    // Insert line only meaningful if source column has >1 block
    // (otherwise source becomes empty after move → insert = regular move)
    var isInsert = rawIsInsert;
    if (isInsert) {
      final srcCol = _dragSourceCol;
      if (srcCol == null || srcCol.blocks.length <= 1) isInsert = false;
    }

    if (isInsert) {
      final leftIdx = idx > 0 ? idx - 1 : null;
      final rightIdx = idx < _cols.length ? idx : null;
      final src = _dragSourceCol;

      // Check if inserting INSIDE a foreign shift instance (both sides same foreign instance)
      bool insideForeignInstance = false;
      if (src != null && leftIdx != null && rightIdx != null) {
        final leftCol = _cols[leftIdx];
        final rightCol = _cols[rightIdx];
        if (leftCol.parentShiftId != null &&
            _isSameShiftInstance(leftCol, rightCol) &&
            !_isSameShiftInstance(src, leftCol)) {
          insideForeignInstance = true;
        }
      }

      // Also: if source is in a shift, check if insert is OUTSIDE the shift instance
      // Allow only at the boundary (extending the shift) or inside same instance
      bool shiftSkillLeavingShift = false;
      if (src != null && src.parentShiftId != null) {
        // Source is shift skill — check if insert position is outside its instance
        final leftInInstance = leftIdx != null && _isSameShiftInstance(src, _cols[leftIdx]);
        final rightInInstance = rightIdx != null && _isSameShiftInstance(src, _cols[rightIdx]);
        if (!leftInInstance && !rightInInstance) {
          // Fully outside — forbidden
          shiftSkillLeavingShift = true;
        }
        // Boundary: one side in instance, other not → allowed (extends shift)
      }

      if (insideForeignInstance || shiftSkillLeavingShift) {
        final forbidden = _foreignColumnIndices();
        if (forbidden.isNotEmpty) {
          setState(() {
            _insertLineIndex = null;
            _highlightColIdx = null;
            _canDropOnHighlight = false;
            _forbiddenShiftCols = forbidden;
          });
          _updateAutoScroll(globalPos);
          return;
        }
      }
      if (_insertLineIndex != idx || _highlightColIdx != null) {
        setState(() { _insertLineIndex = idx; _highlightColIdx = null; _canDropOnHighlight = false; _forbiddenShiftCols = null; });
      }
    } else {
      bool canDrop = false;
      if (_isDraggingBlock && _activeDrag != null) {
        canDrop = _canDrop(_activeDrag!, idx);
      } else if (_isDraggingRole && _activeRoleDrag != null && idx < _cols.length) {
        final srcCol = _cols[_activeRoleDrag!.sourceColIdx];
        final tgtCol = _cols[idx];
        canDrop = idx != _activeRoleDrag!.sourceColIdx &&
            srcCol.parentShiftId == tgtCol.parentShiftId &&
            (srcCol.parentShiftId == null || srcCol.sourceDropIndex == tgtCol.sourceDropIndex);
      }
      // Cross-instance drop: highlight all foreign columns as forbidden
      if (!canDrop && idx < _cols.length && _isCrossInstanceTarget(idx)) {
        final forbidden = _foreignColumnIndices();
        if (forbidden.isNotEmpty) {
          setState(() {
            _highlightColIdx = idx;
            _insertLineIndex = null;
            _canDropOnHighlight = false;
            _forbiddenShiftCols = forbidden;
          });
          _updateAutoScroll(globalPos);
          return;
        }
      }
      if (_highlightColIdx != idx || _insertLineIndex != null || _canDropOnHighlight != canDrop) {
        setState(() { _highlightColIdx = idx; _insertLineIndex = null; _canDropOnHighlight = canDrop; _forbiddenShiftCols = null; });
      }
    }

    // Autoscroll: check if pointer is near viewport edges
    _updateAutoScroll(globalPos);
  }

  // ── Autoscroll during drag ────────────────────────────────────────────────
  static const double _kAutoScrollEdge = 40.0; // edge zone width in screen px
  static const double _kAutoScrollSpeed = 4.0; // px per tick (independent of zoom)

  void _updateAutoScroll(Offset globalPos) {
    // Find the InteractiveViewer viewport bounds in screen coordinates
    final renderBox = _contentKey.currentContext?.findRenderObject() as RenderBox?;
    if (renderBox == null) return;

    // Viewport left/right in screen coords (content area starts at _kTimeW)
    final viewportTopLeft = renderBox.localToGlobal(Offset.zero);
    final hSc = _hScale;
    final effectiveN = DragState.draggedWorkerId.value != null ? _visibleColCount : _cols.length;
    final contentW = effectiveN * (_kColW + _kColGap) + _kColGap;
    final scaledContentW = contentW * hSc;
    final tx = _txCtrl.value.getTranslation().x;

    // Screen-space bounds of the viewport (the InteractiveViewer clip area)
    // We use the global position of the pointer
    final screenX = globalPos.dx;

    // The InteractiveViewer is inside Positioned(left: _kTimeW, right: 0)
    // We need to know the viewport's screen-space left and right edges
    // Use the renderBox parent chain, but simpler: _kTimeW offset from overlay left
    final contentScreenLeft = viewportTopLeft.dx + tx;
    final contentScreenRight = contentScreenLeft + scaledContentW;

    // Screen boundaries of the visible viewport (InteractiveViewer area)
    final screenSize = MediaQuery.of(context).size;
    final vpLeft = _kTimeW; // viewport left edge in screen px (approx)
    final vpRight = screenSize.width; // viewport right edge

    double dx = 0;
    if (screenX < vpLeft + _kAutoScrollEdge && tx < 0) {
      // Near left edge and content is scrolled right (can scroll left)
      dx = _kAutoScrollSpeed;
    } else if (screenX > vpRight - _kAutoScrollEdge && contentScreenRight > vpRight) {
      // Near right edge and content extends beyond viewport
      dx = -_kAutoScrollSpeed;
    }

    if (dx != 0 && _autoScrollDx == 0) {
      // Start autoscroll timer
      _autoScrollDx = dx;
      _autoScrollTimer?.cancel();
      _autoScrollTimer = Timer.periodic(const Duration(milliseconds: 16), (_) {
        _tickAutoScroll();
      });
    } else if (dx == 0 && _autoScrollDx != 0) {
      // Stop autoscroll
      _stopAutoScroll();
    } else {
      _autoScrollDx = dx;
    }
  }

  void _tickAutoScroll() {
    final isWorkerDrag = DragState.draggedWorkerId.value != null;
    if (_autoScrollDx == 0 || (!_isDraggingBlock && !_isDraggingRole && !isWorkerDrag)) {
      _stopAutoScroll();
      return;
    }
    _panX = (_panX + _autoScrollDx).clamp(double.negativeInfinity, 0.0);
    _syncTransform();
  }

  void _stopAutoScroll() {
    _autoScrollTimer?.cancel();
    _autoScrollTimer = null;
    _autoScrollDx = 0;
  }

  void _clearDragState() {
    _stopAutoScroll();
    if (_insertLineIndex != null || _highlightColIdx != null || _isDraggingBlock || _isDraggingRole || _forbiddenShiftCols != null) {
      setState(() {
        _insertLineIndex = null;
        _highlightColIdx = null;
        _canDropOnHighlight = false;
        _isDraggingBlock = false;
        _isDraggingRole = false;
        _activeDrag = null;
        _activeRoleDrag = null;
        _forbiddenShiftCols = null;
      });
    }
  }

  Future<void> _handleInsertDrop(int insertAtIndex) async {
    final db = AppDatabase.instance;

    final src = _dragSourceCol;
    if (src == null) return;
    final leftCol = insertAtIndex > 0 ? _cols[insertAtIndex - 1] : null;
    final rightCol = insertAtIndex < _cols.length ? _cols[insertAtIndex] : null;

    // Cross-instance guard: don't insert INSIDE a foreign shift instance
    if (leftCol != null && rightCol != null &&
        leftCol.parentShiftId != null &&
        _isSameShiftInstance(leftCol, rightCol) &&
        !_isSameShiftInstance(src, leftCol)) return;

    // Shift skill leaving: only allowed at boundary (one side in instance, other not)
    if (src.parentShiftId != null) {
      final leftInInstance = leftCol != null && _isSameShiftInstance(src, leftCol);
      final rightInInstance = rightCol != null && _isSameShiftInstance(src, rightCol);
      if (!leftInInstance && !rightInInstance) return; // fully outside — blocked
    }

    // If shift skill at boundary, force the new column to belong to the shift instance
    String? forceShiftId;
    int? forceDropIndex;
    if (src.parentShiftId != null) {
      forceShiftId = src.parentShiftId;
      forceDropIndex = src.sourceDropIndex;
    }

    // Convert insertAtIndex from _cols (filtered) space to raw column space
    final rawCols = db.getDayColumnsRaw(widget.dateKey);
    int rawInsertIdx;
    if (insertAtIndex >= _cols.length) {
      final lastCol = _cols.last;
      rawInsertIdx = rawCols.indexWhere((c) => c.id == lastCol.id) + 1;
    } else {
      final refCol = _cols[insertAtIndex];
      rawInsertIdx = rawCols.indexWhere((c) => c.id == refCol.id);
      if (rawInsertIdx < 0) rawInsertIdx = rawCols.length;
    }

    if (_activeDrag != null) {
      // Block insert
      final drag = _activeDrag!;
      await db.insertEmptyColumn(widget.dateKey, rawInsertIdx,
          forceShiftId: forceShiftId, forceDropIndex: forceDropIndex);
      _cols = db.getDayColumnsRaw(widget.dateKey);
      if (rawInsertIdx >= _cols.length) return;
      final newColId = _cols[rawInsertIdx].id;
      await db.moveScheduleBlock(widget.dateKey, drag.colId, newColId, drag.block.id);
    } else if (_activeRoleDrag != null) {
      // Role insert into new column
      final drag = _activeRoleDrag!;
      await db.insertEmptyColumn(widget.dateKey, rawInsertIdx,
          forceShiftId: forceShiftId, forceDropIndex: forceDropIndex);
      _cols = db.getDayColumnsRaw(widget.dateKey);
      if (rawInsertIdx >= _cols.length) return;
      final newColId = _cols[rawInsertIdx].id;
      await db.moveRoleBlocks(widget.dateKey, drag.roleId, drag.sourceColId, newColId);
    }

    _insertDropPending = false;
    _refreshCols();
  }

  Widget _buildInsertLine(int atIndex) {
    final x = atIndex * (_kColW + _kColGap) - _kColGap / 2;
    return Positioned(
      left: x - 1,
      top: 0,
      width: 2,
      height: _dynTotalH,
      child: Container(
        decoration: BoxDecoration(
          color: AppColors.primary,
          borderRadius: BorderRadius.circular(1),
        ),
      ),
    );
  }

  void _handleRoleDrop(_RoleDrag drag, int targetIdx) {
    if (_insertDropPending) return; // insert drop in progress
    final targetColId = _cols[targetIdx].id;
    AppDatabase.instance.moveRoleBlocks(
      widget.dateKey, drag.roleId, drag.sourceColId, targetColId);
    _invalidateWidgetCaches();
    setState(() {});
  }

  @override
  Widget build(BuildContext context) {
    _cachedScreenW = MediaQuery.of(context).size.width;
    _cachedViewportH = MediaQuery.of(context).size.height - _fixedHeaderH;
    return SlideTransition(
      position: _slideAnim,
      child: GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: () {}, // block through-taps to calendar behind
      child: Material(
      color: Colors.white,
      child: Column(
        children: [
          _TopBar(
            dateKey: widget.dateKey,
            onClose: _animateClose,
            viewMode: _viewMode,
            onToggleMode: _toggleMode,
            builderMode: _builderMode,
            onToggleBuilder: () {
              final newMode = !_builderMode;
              // Mode B = all columns; Mode A = keep current range (recomputed by listener)
              if (!newMode) _lastVisRange = (0, _cols.length);
              setState(() => _builderMode = newMode);
            },
            tagoltShowEvents: _tagoltShowEvents,
            onToggleEvents: () => setState(() => _tagoltShowEvents = !_tagoltShowEvents),
            hasEvents: AppDatabase.instance.getEventsForDate(widget.dateKey).isNotEmpty,
            eventSectionOpen: _eventSectionOpen,
            onToggleEventSection: () {
              _invalidateWidgetCaches();
              setState(() => _eventSectionOpen = !_eventSectionOpen);
            },
          ),
          Expanded(
            child: !_contentReady
                ? const SizedBox.shrink()
                : (_cols.isEmpty && AppDatabase.instance.getEventsForDate(widget.dateKey).isEmpty)
                ? const Center(
                    child: Text(
                      'Nincs tartalom erre a napra.',
                      style: TextStyle(color: AppColors.textSecondary),
                    ),
                  )
                : _viewMode == 'tagolt'
                    ? DailyBreakdownTagolt(
                        dateKey: widget.dateKey,
                        onChanged: _refreshCols,
                        showEvents: _tagoltShowEvents,
                      )
                    : _buildBody(),
          ),
        ],
      ),
    ),
    ),
    );
  }

  Widget _buildBody() {
    final numCols  = _cols.length;
    // During worker drag, use visible column count for content width
    // to prevent phantom empty space on the right
    final effectiveColCount = DragState.draggedWorkerId.value != null ? _visibleColCount : numCols;
    final contentW = effectiveColCount * (_kColW + _kColGap) + _kColGap;
    final events = AppDatabase.instance.getEventsForDate(widget.dateKey);
    final hasEvents = events.isNotEmpty;
    final fixedH = _fixedHeaderH;

    return Row(
      children: [
        Expanded(
          child: Listener(
            behavior: HitTestBehavior.translucent,
            onPointerMove: (e) {
              if (_isDraggingRole) _onDragPointerMove(e.position);
              if (DragState.draggedWorkerId.value != null) _updateAutoScroll(e.position);
            },
            onPointerUp: (e) {
              if (_isDraggingRole && _insertLineIndex != null) {
                _insertDropPending = true;
                _handleInsertDrop(_insertLineIndex!);
              }
              if (_isDraggingRole) _clearDragState();
            },
            child: Stack(
            children: [
              // Directional zoom — RawGestureDetector + ScaleGestureRecognizer for smooth zoom
              Positioned(
                top: fixedH, left: _kTimeW, right: 0, bottom: 0,
                child: GestureDetector(
                  onDoubleTap: () { _hScale = 1; _vScale = 1; _panX = 0; _panY = 0; _syncTransform(); },
                  child: ClipRect(
                  child: RawGestureDetector(
                    behavior: HitTestBehavior.translucent,
                    gestures: <Type, GestureRecognizerFactory>{
                      ScaleGestureRecognizer: GestureRecognizerFactoryWithHandlers<ScaleGestureRecognizer>(
                        () => ScaleGestureRecognizer(),
                        (rec) {
                          rec.onStart = _onScaleStart;
                          rec.onUpdate = _onScaleUpdate;
                          rec.onEnd = _onScaleEnd;
                        },
                      ),
                    },
                    child: Listener(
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
                    child: AnimatedBuilder(
                      animation: _txCtrl,
                      builder: (_, child) => Transform(
                        alignment: Alignment.topLeft,
                        transform: _txCtrl.value,
                        child: child,
                      ),
                      child: SizedBox(
                        key: _contentKey,
                        width: contentW,
                        height: _dynTotalH + MediaQuery.of(context).viewPadding.bottom + 96,
                        child: Stack(
                        clipBehavior: Clip.none,
                        children: [
                          Positioned.fill(child: Container(color: Colors.white)),
                          Positioned(
                            left: _kColGap, top: 0, right: 0,
                            height: _dynTotalH,
                            child: RepaintBoundary(
                              child: CustomPaint(
                                isComplex: true, willChange: false, painter: _StaticLayerPainter(
                                  dayStart: _dynamicDayStart,
                                  dayEnd: _dynamicDayEnd,
                                  pxPerMin: _kPxPerMin,
                                  contentW: contentW,
                                  roleOverlays: _layoutMode == 'c' ? _roleOverlayData : const [],
                                  shiftBoxes: _layoutMode == 'a' ? _shiftBoxPaintData : const [],
                                  breakBands: const [],
                                  gridColor: AppColors.textSecondary.withValues(alpha: 0.15),
                                  dataVersion: _staticPaintVersion,
                                  hourIntervalNotifier: _hourIntervalNotifier,
                                ),
                                size: Size(contentW, _dynTotalH),
                              ),
                            ),
                          ),
                          if (_layoutMode == 'a') ...[
                            ...(_cachedRoleFrames ??= _buildRoleFrames()).map((w) => _offsetWidget(w, _kColGap, 0)),
                          ],
                          if (_layoutMode == 'b' || _layoutMode == 'd')
                            ...(_cachedShiftOverlays ??= _buildShiftOverlays()).map((w) => _offsetWidget(w, _kColGap, 0)),
                          // ★ ONLY visible columns — virtualized via _updateVisibleRange listener
                          ..._buildVisibleColumns(_lastVisRange.$1, _lastVisRange.$2).map((w) => _offsetWidget(w, _kColGap, 0)),
                          if (_breakBandPaintData.isNotEmpty)
                            Positioned(
                              left: _kColGap, top: 0, right: 0,
                              height: _dynTotalH,
                              child: IgnorePointer(
                                child: CustomPaint(
                                  isComplex: true, willChange: false, painter: _BreakBandOverlayPainter(
                                    bands: _breakBandPaintData,
                                    dataVersion: _staticPaintVersion,
                                  ),
                                  size: Size(contentW, _dynTotalH),
                                ),
                              ),
                            ),
                          if (_forbiddenShiftCols != null && _forbiddenShiftCols!.isNotEmpty)
                            ..._buildForbiddenShiftOverlay(),
                          if (_insertLineIndex != null)
                            _offsetWidget(_buildInsertLine(_insertLineIndex!), _kColGap, 0),
                        ],
                      ), // Stack
                    ), // SizedBox (AnimatedBuilder child)
                  ), // AnimatedBuilder
                  ), // Listener (drag)
                  ), // RawGestureDetector
                  ), // ClipRect
                ),
              ),
              // Fixed header overlay — worker slots + strips, always visible
              Positioned(
                top: 0, left: _kTimeW, right: 0, height: fixedH,
                child: _buildFixedHeader(contentW),
              ),
              // Frozen time axis — CustomPaint, repositioned via AnimatedBuilder
              Positioned(
                top: fixedH, left: 0, width: _kTimeW, bottom: 0,
                child: ClipRect(
                  child: Container(
                    color: Colors.white,
                    child: AnimatedBuilder(
                      animation: _txCtrl,
                      builder: (_, child) {
                        final ty = _txCtrl.value.getTranslation().y;
                        return Transform.translate(offset: Offset(0, ty), child: child);
                      },
                      child: RepaintBoundary(
                        child: CustomPaint(
                          isComplex: true, willChange: false, painter: _TimeAxisPainter(
                            vScaleNotifier: _vScaleNotifier,
                            hourIntervalNotifier: _hourIntervalNotifier,
                            dayStart: _dynamicDayStart,
                            dayEnd: _dynamicDayEnd,
                            pxPerMin: _kPxPerMin,
                            textColor: AppColors.textSecondary,
                            layoutWidth: _kTimeW - 4,
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
        ),
        if (_eventSectionOpen && hasEvents) _buildSeparator(),
        if (_eventSectionOpen && hasEvents) _buildEventSection(events),
      ],
    );
  }

  // ── Fixed header overlay (worker slots + strips) ─────────────────────────
  // Like the time axis: fixed size, only POSITIONED based on zoom/scroll.
  // Worker slots: fixed _kColW width, centered on scaled column center.
  // Strips: fixed _kStripH height, width follows scaled column widths.
  List<_HeaderSlotData> _buildHeaderSlotCache() {
    final db = AppDatabase.instance;
    return List.generate(_cols.length, (i) {
      final col = _cols[i];
      final worker = col.assignedWorkerId != null
          ? db.getWorkerById(col.assignedWorkerId!) : null;
      final colColor = worker != null
          ? resolveColumnColor(col)
          : (col.customColorSlot != null
              ? resolveColumnColor(col)
              : const Color(0xFFADB5BD));
      final visible = _isColVisibleDuringWorkerDrag(col);
      final customName = col.name.isNotEmpty ? col.name : null;
      // Pre-layout TextPainters (expensive — do once, not per frame)
      final lockTp = TextPainter(
        text: TextSpan(text: col.locked ? '\u{e897}' : '\u{e898}',
          style: TextStyle(fontFamily: 'MaterialIcons', fontSize: 12,
            color: col.locked ? const Color(0xFFADB5BD) : const Color(0xFFD1D5DB))),
        textDirection: TextDirection.ltr,
      )..layout();
      // Match tagolt mode: worker icon 16px, empty slot person_add_outlined 14px
      final iconCp = worker != null ? getIconData(worker.iconSlot).codePoint : Icons.person_add_outlined.codePoint;
      final iconTp = TextPainter(
        text: TextSpan(text: String.fromCharCode(iconCp),
          style: TextStyle(fontFamily: 'MaterialIcons', fontSize: worker != null ? 16 : 14,
            color: worker != null ? Colors.white : colColor.withOpacity(0.5))),
        textDirection: TextDirection.ltr,
      )..layout();
      TextPainter? nameTp;
      if (worker != null) {
        nameTp = TextPainter(
          text: TextSpan(text: worker.name,
            style: const TextStyle(fontSize: 8, fontWeight: FontWeight.w600, color: AppColors.text)),
          textDirection: TextDirection.ltr, maxLines: 1, ellipsis: '\u2026',
        )..layout(maxWidth: _kColW);
      }
      TextPainter? customNameTp;
      if (customName != null) {
        customNameTp = TextPainter(
          text: TextSpan(text: customName,
            style: TextStyle(fontSize: 7, fontWeight: FontWeight.w500, color: colColor)),
          textDirection: TextDirection.ltr, maxLines: 1, ellipsis: '\u2026',
        )..layout(maxWidth: _kColW);
      }
      return _HeaderSlotData(
        contentCenterX: _kColGap + _colLeft(i) + _kColW / 2,
        visible: visible,
        widget: _buildHeaderHitZone(col, worker, colColor, i),
        locked: col.locked,
        hasWorker: worker != null,
        workerGradient: worker != null ? getWorkerGradient(worker.colorSlot) : const [Color(0xFFADB5BD), Color(0xFF6C757D)],
        workerIconCodePoint: iconCp,
        workerName: worker?.name,
        colColor: colColor,
        customColorBorder: col.customColorSlot != null ? colColor : null,
        customName: customName,
        lockTp: lockTp,
        iconTp: iconTp,
        nameTp: nameTp,
        customNameTp: customNameTp,
        cachedGradientShader: worker != null
            ? ui.Gradient.linear(Offset.zero, const Offset(45, 45),
                worker != null ? getWorkerGradient(worker.colorSlot) : [const Color(0xFFADB5BD), const Color(0xFF6C757D)])
            : null,
      );
    });
  }

  Widget _buildFixedHeader(double contentW) {
    final stripData = _cachedHeaderStrips ??= _buildHeaderStripData();
    final slots = _cachedHeaderSlots ??= _buildHeaderSlotCache();

    return ClipRect(
      child: Container(
        color: Colors.white,
        child: Stack(
          clipBehavior: Clip.none,
          children: [
            // ALL visuals: AnimatedBuilder applies tx translation (cheap GPU op),
            // CustomPaint only rasterizes on zoom/data change (not every scroll frame)
            Positioned.fill(
              child: AnimatedBuilder(
                animation: _txCtrl,
                builder: (_, child) {
                  final tx = _txCtrl.value.getTranslation().x;
                  return Transform.translate(offset: Offset(tx, 0), child: child);
                },
                child: RepaintBoundary(
                  child: CustomPaint(
                    isComplex: true, willChange: false, painter: _HeaderPainter(
                      scaleNotifier: _scaleNotifier,
                      slots: slots,
                      strips: stripData,
                      colW: _kColW,
                      headerH: _kHdrH,
                      stripH: _kStripH,
                      workerHoverColIdx: _workerHoverColIdx,
                    ),
                    size: Size(contentW, _fixedHeaderH),
                  ),
                ),
              ),
            ),
            // Transparent hit-zones: positioned in content coords, moved by InteractiveViewer transform
            Positioned.fill(
              child: _HeaderHitZoneLayer(
                txCtrl: _txCtrl,
                slots: slots,
                colW: _kColW,
                headerH: _kHdrH,
              ),
            ),
          ],
        ),
      ),
    );
  }

  List<_HeaderStripData> _buildHeaderStripData() {
    if (_layoutMode != 'c' && _layoutMode != 'd') return [];
    final db = AppDatabase.instance;
    final strips = <_HeaderStripData>[];

    // Shift strips
    int si = 0;
    while (si < _cols.length) {
      final shiftId = _cols[si].parentShiftId;
      if (shiftId == null) { si++; continue; }
      final dropIdx = _cols[si].sourceDropIndex;
      int sj = si;
      while (sj < _cols.length && _cols[sj].parentShiftId == shiftId && _cols[sj].sourceDropIndex == dropIdx) sj++;
      final shift = db.shifts.where((s) => s.id == shiftId).firstOrNull;
      if (shift != null) {
        final visibleIndices = List.generate(sj - si, (k) => si + k)
            .where((idx) => _isColVisibleDuringWorkerDrag(_cols[idx])).toList();
        final allHidden = visibleIndices.isEmpty;
        final eSi = allHidden ? si : visibleIndices.first;
        final eSj = allHidden ? sj : visibleIndices.last + 1;
        final shiftTp = TextPainter(
          text: TextSpan(text: shift.name, style: const TextStyle(fontSize: 9, fontWeight: FontWeight.w700, color: Colors.white)),
          textDirection: TextDirection.ltr, maxLines: 1, ellipsis: '\u2026',
        )..layout(maxWidth: 200);
        strips.add(_HeaderStripData(
          contentLeft: _kColGap + _colLeft(eSi),
          contentRight: _kColGap + _colLeft(eSj - 1) + _kColW,
          topOffset: _kHdrH,
          height: _kStripH,
          color: getShiftColor(shift.colorSlot),
          label: shift.name,
          visible: !allHidden,
          opacity: 1.0,
          isRole: false,
          cachedLabelTp: shiftTp,
        ));
      }
      si = sj;
    }

    // Role strips
    final roleStripTop = _kHdrH + (_hasShifts ? _kStripH : 0);
    final seenRoles = <String>{};
    for (int ci = 0; ci < _cols.length; ci++) {
      final col = _cols[ci];
      final roleIds = col.blocks.where((b) => b.roleId != null).map((b) => b.roleId!).toSet();
      if (col.blocks.isEmpty && col.placeholderRoleId != null) roleIds.add(col.placeholderRoleId!);
      for (final roleId in roleIds) {
        final roleKey = '$roleId:${col.sourceDropIndex}';
        if (seenRoles.contains(roleKey)) continue;
        seenRoles.add(roleKey);
        final role = db.roles.where((r) => r.id == roleId).firstOrNull;
        if (role == null) continue;
        final isPlaceholder = col.blocks.where((b) => b.roleId == roleId).isEmpty;
        final roleTp = TextPainter(
          text: TextSpan(text: role.name, style: TextStyle(fontSize: 9, fontWeight: FontWeight.w700,
            color: Colors.white.withOpacity(isPlaceholder ? 0.4 : 1.0))),
          textDirection: TextDirection.ltr, maxLines: 1, ellipsis: '\u2026',
        )..layout(maxWidth: 200);
        strips.add(_HeaderStripData(
          contentLeft: _kColGap + _colLeft(ci),
          contentRight: _kColGap + _colLeft(ci) + _kColW,
          topOffset: roleStripTop - 8,
          height: _kStripH + 16,
          color: getRoleColor(role.colorSlot),
          label: role.name,
          visible: _isColVisibleDuringWorkerDrag(_cols[ci]),
          opacity: isPlaceholder ? 0.4 : 1.0,
          isRole: true,
          cachedLabelTp: roleTp,
        ));
      }
    }
    return strips;
  }

  /// Transparent hit-zone for header — visual is in _HeaderPainter CustomPaint.
  Widget _buildHeaderHitZone(ScheduleColumn col, Worker? worker,
      Color colColor, int colIdx) {
    final db = AppDatabase.instance;
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        // Lock toggle hit-zone
        GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTap: () {
            col.locked = !col.locked;
            _invalidateWidgetCaches();
            setState(() {});
            db.saveDaySchedules();
          },
          child: const SizedBox(width: 24, height: 22),
        ),
        const SizedBox(height: 2),
        // Worker slot hit-zone (DragTarget + long press + tap)
        GestureDetector(
          onLongPress: () => showColumnEditorDialog(context,
            dateKey: widget.dateKey, columnId: col.id,
            columnIndex: colIdx, onChanged: _refreshCols),
          onTap: worker != null && !col.locked ? () {
            db.unassignWorkerFromScheduleColumn(widget.dateKey, col.id);
            _refreshCols();
          } : null,
          child: DragTarget<String>(
            onWillAcceptWithDetails: (d) =>
                !col.locked && _isColumnCompatible(col, d.data) && col.assignedWorkerId == null,
            onAcceptWithDetails: (d) {
              db.assignWorkerToScheduleColumn(widget.dateKey, col.id, d.data);
              _refreshCols();
            },
            builder: (_, candidates, __) {
              final isHovered = candidates.isNotEmpty || _workerHoverColIdx == colIdx;
              // Transparent — no visual, just a hit area. Hover state communicated to painter.
              if (isHovered && _workerHoverColIdx != colIdx) {
                _workerHoverColIdx = colIdx;
                WidgetsBinding.instance.addPostFrameCallback((_) {
                  if (mounted) setState(() {});
                });
              }
              return const SizedBox(width: 45, height: 45);
            },
          ),
        ),
      ],
    );
  }

  /// Builds a single column header — mirrors the old _buildFloatingHeaders logic.
  Widget _buildSingleHeader(ScheduleColumn col, Worker? worker,
      Color colColor, int colIdx) {
    final db = AppDatabase.instance;
    final customName = col.name.isNotEmpty ? col.name : null;
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        // Lock button
        GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTap: () {
            col.locked = !col.locked;
            setState(() {});
            db.saveDaySchedules();
          },
          child: SizedBox(
            width: 24, height: 22,
            child: Center(
              child: Icon(
                col.locked ? Icons.lock : Icons.lock_open,
                size: 16,
                color: col.locked ? const Color(0xFFADB5BD) : const Color(0xFFD1D5DB),
              ),
            ),
          ),
        ),
        const SizedBox(height: 2),
        // Worker slot
        GestureDetector(
          onLongPress: () {
            DebugConsole.log('LONG PRESS col=${col.id.substring(0,6)}');
            showColumnEditorDialog(
              context,
              dateKey: widget.dateKey,
              columnId: col.id,
              columnIndex: colIdx,
              onChanged: _refreshCols,
            );
          },
          onTap: worker != null && !col.locked
              ? () {
                  db.unassignWorkerFromScheduleColumn(widget.dateKey, col.id);
                  _refreshCols();
                }
              : null,
          child: DragTarget<String>(
            onWillAcceptWithDetails: (d) =>
                !col.locked && _isColumnCompatible(col, d.data) && col.assignedWorkerId == null,
            onAcceptWithDetails: (d) {
              db.assignWorkerToScheduleColumn(widget.dateKey, col.id, d.data);
              _refreshCols();
            },
            builder: (_, candidates, rejected) {
              // Highlight if directly hovered OR column body is hovered by worker drag
              final isHeaderHovered = candidates.isNotEmpty || _workerHoverColIdx == colIdx;
              final workerWidget = worker != null
                  ? Container(
                      width: 45, height: 45,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        gradient: LinearGradient(
                          colors: getWorkerGradient(worker.colorSlot),
                          begin: Alignment.topLeft,
                          end: Alignment.bottomRight,
                        ),
                        border: col.customColorSlot != null
                            ? Border.all(color: colColor, width: 2.5)
                            : null,
                      ),
                      child: Icon(getIconData(worker.iconSlot), size: 20, color: Colors.white),
                    )
                  : Container(
                      width: 45, height: 45,
                      decoration: isHeaderHovered
                          ? BoxDecoration(
                              shape: BoxShape.circle,
                              border: Border.all(color: AppColors.primary, width: 2),
                            )
                          : rejected.isNotEmpty
                              ? BoxDecoration(
                                  shape: BoxShape.circle,
                                  border: Border.all(color: Colors.red.withOpacity(0.5), width: 2),
                                )
                              : const BoxDecoration(shape: BoxShape.circle),
                      child: CustomPaint(
                        painter: (!isHeaderHovered && rejected.isEmpty)
                            ? _DashedCirclePainter(color: colColor.withOpacity(0.4))
                            : null,
                        child: Icon(
                          Icons.person_add_outlined,
                          color: colColor.withOpacity(0.5),
                          size: 18,
                        ),
                      ),
                    );

              return Opacity(
                opacity: 1.0,
                child: Column(
                  children: [
                    workerWidget,
                    const SizedBox(height: 2),
                    if (worker != null)
                      Text(
                        worker.name,
                        style: const TextStyle(fontSize: 9, fontWeight: FontWeight.w600, color: AppColors.text),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                    if (customName != null)
                      Text(
                        customName,
                        style: TextStyle(fontSize: 8, color: colColor, fontWeight: FontWeight.w500),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                  ],
                ),
              );
            },
          ),
        ),
      ],
    );
  }

  /// Offsets a Positioned widget by adding dx/dy to its left/top.
  Widget _offsetWidget(Widget w, double dx, double dy) {
    if (w is Positioned) {
      return Positioned(
        left: (w.left ?? 0) + dx,
        top: (w.top ?? 0) + dy,
        width: w.width,
        height: w.height,
        child: w.child,
      );
    }
    return w;
  }

  // ── Event section ──────────────────────────────────────────────────────────
  Widget _buildEventSection(List<Event> events) {
    if (events.isEmpty) return const SizedBox();

    return SizedBox(
      width: _kColW + 16,
      child: ListView.builder(
        physics: const BouncingScrollPhysics(),
        padding: const EdgeInsets.symmetric(vertical: 8, horizontal: 4),
        itemCount: events.length,
        itemBuilder: (_, i) => _buildEventCard(events[i]),
      ),
    );
  }

  // ── Event/shift separator ──────────────────────────────────────────────────
  Widget _buildSeparator() {
    return Container(
      width: 2,
      color: Colors.grey.shade300,
    );
  }

  // ── Chevron toggle button ──────────────────────────────────────────────────
  Widget _buildChevronButton() {
    return GestureDetector(
      onTap: () => setState(() => _eventSectionOpen = !_eventSectionOpen),
      child: Container(
        width: 16,
        color: AppColors.surface,
        child: Center(
          child: Icon(
            _eventSectionOpen ? Icons.chevron_right : Icons.chevron_left,
            size: 14,
            color: AppColors.textSecondary,
          ),
        ),
      ),
    );
  }

  Widget _buildEventCard(Event event) {
    final eventColor = getEventColor(event.colorSlot);
    final startH = event.startMins ~/ 60;
    final startM = event.startMins % 60;
    final endH = event.endMins ~/ 60;
    final endM = event.endMins % 60;
    final timeStr = '${startH.toString().padLeft(2, '0')}:${startM.toString().padLeft(2, '0')}'
        '–${endH.toString().padLeft(2, '0')}:${endM.toString().padLeft(2, '0')}';

    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: GestureDetector(
        onTap: () => _editEvent(event),
        child: DragTarget<String>(
          onWillAcceptWithDetails: (_) => true,
          onAcceptWithDetails: (d) {
            AppDatabase.instance.assignWorkerToEvent(event.id, d.data);
            _refreshCols();
          },
          builder: (_, candidates, __) {
            final hovering = candidates.isNotEmpty;
            return Container(
              padding: const EdgeInsets.all(8),
              decoration: BoxDecoration(
                color: eventColor,
                borderRadius: BorderRadius.circular(8),
                border: hovering ? Border.all(color: Colors.white, width: 2) : null,
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(event.name, style: const TextStyle(fontSize: 10, color: Colors.white, fontWeight: FontWeight.w600), maxLines: 1, overflow: TextOverflow.ellipsis),
                  const SizedBox(height: 2),
                  Text(timeStr, style: TextStyle(fontSize: 8, color: Colors.white.withValues(alpha: 0.8))),
                  if (event.assignedWorkerIds.isNotEmpty) ...[
                    const SizedBox(height: 4),
                    Wrap(
                      spacing: 2, runSpacing: 2,
                      children: [
                        ...event.assignedWorkerIds.take(3).map((wid) {
                          final w = AppDatabase.instance.getWorkerById(wid);
                          if (w == null) return const SizedBox();
                          return Container(
                            width: 14, height: 14,
                            decoration: BoxDecoration(
                              shape: BoxShape.circle,
                              gradient: LinearGradient(colors: getWorkerGradient(w.colorSlot)),
                            ),
                          );
                        }),
                        if (event.assignedWorkerIds.length > 3)
                          Container(
                            width: 14, height: 14,
                            decoration: BoxDecoration(shape: BoxShape.circle, color: Colors.grey.withValues(alpha: 0.5)),
                            child: Center(child: Text('+${event.assignedWorkerIds.length - 3}', style: const TextStyle(fontSize: 6, color: Colors.white))),
                          ),
                      ],
                    ),
                  ],
                ],
              ),
            );
          },
        ),
      ),
    );
  }

  // ── Edit event helper ──────────────────────────────────────────────────────
  void _editEvent(Event event) {
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => EditEventScreen(
          eventId: event.id,
          onEventUpdated: _refreshCols,
        ),
      ),
    );
  }

  // ── Floating column headers (no height constraint) ─────────────────────────
  List<Widget> _buildFloatingHeaders(BuildContext context) {
    final db = AppDatabase.instance;
    return List.generate(_cols.length, (i) {
      final col = _cols[i];
      final worker = col.assignedWorkerId != null
          ? db.getWorkerById(col.assignedWorkerId!)
          : null;
      final colColor = resolveColumnColor(col);
      final customName = col.name.isNotEmpty ? col.name : null;
      final visibleDuringDrag = _isColVisibleDuringWorkerDrag(col);
      final left = _kColGap + _colLeft(i);
      return Positioned(
        left: left,
        top: 0,
        width: _kColW,
        child: Opacity(
          opacity: visibleDuringDrag ? 1.0 : 0.0,
          child: IgnorePointer(
            ignoring: !visibleDuringDrag,
            child: Column(
          children: [
            // Lock button
            GestureDetector(
              behavior: HitTestBehavior.opaque,
              onTap: () {
                // Optimistic: toggle on the live column object, rebuild immediately
                col.locked = !col.locked;
                setState(() {});
                // Persist in background (no toggle — just save current state)
                db.saveDaySchedules();
              },
              child: SizedBox(
                width: 28, height: 28,
                child: Center(
                  child: Icon(
                    col.locked ? Icons.lock : Icons.lock_open,
                    size: 20,
                    color: col.locked ? const Color(0xFFADB5BD) : const Color(0xFFD1D5DB),
                  ),
                ),
              ),
            ),
            const SizedBox(height: 3),
            // Worker slot — long press → editor, tap → remove worker (disabled if locked)
            GestureDetector(
              onLongPress: () {
                DebugConsole.log('LONG PRESS col=${col.id.substring(0,6)}');
                showColumnEditorDialog(
                  context,
                  dateKey: widget.dateKey,
                  columnId: col.id,
                  columnIndex: i,
                  onChanged: _refreshCols,
                );
              },
              onTap: worker != null && !col.locked
                  ? () {
                      db.unassignWorkerFromScheduleColumn(widget.dateKey, col.id);
                      _refreshCols();
                    }
                  : null,
              child: DragTarget<String>(
                onWillAcceptWithDetails: (d) =>
                    !col.locked && _isColumnCompatible(col, d.data) && col.assignedWorkerId == null,
                onAcceptWithDetails: (d) {
                  db.assignWorkerToScheduleColumn(widget.dateKey, col.id, d.data);
                  _refreshCols();
                },
                builder: (_, candidates, rejected) {
                  final workerWidget = worker != null
                      ? Container(
                          width: 56, height: 56,
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            gradient: LinearGradient(
                              colors: getWorkerGradient(worker.colorSlot),
                              begin: Alignment.topLeft,
                              end: Alignment.bottomRight,
                            ),
                            border: col.customColorSlot != null
                                ? Border.all(color: colColor, width: 2.5)
                                : null,
                          ),
                          child: Icon(getIconData(worker.iconSlot), size: 24, color: Colors.white),
                        )
                      : Container(
                          width: 56, height: 56,
                          decoration: candidates.isNotEmpty
                              ? BoxDecoration(
                                  shape: BoxShape.circle,
                                  color: AppColors.primary.withOpacity(0.12),
                                  border: Border.all(color: AppColors.primary, width: 2),
                                )
                              : rejected.isNotEmpty
                                  ? BoxDecoration(
                                      shape: BoxShape.circle,
                                      border: Border.all(color: Colors.red.withOpacity(0.5), width: 2),
                                    )
                                  : const BoxDecoration(shape: BoxShape.circle),
                          child: CustomPaint(
                            painter: (candidates.isEmpty && rejected.isEmpty)
                                ? _DashedCirclePainter(color: colColor.withOpacity(0.4))
                                : null,
                            child: Icon(
                              Icons.person_add_outlined,
                              color: candidates.isNotEmpty
                                  ? AppColors.primary
                                  : colColor.withOpacity(0.5),
                              size: 22,
                            ),
                          ),
                        );

                  return Opacity(
                    opacity: 1.0,
                    child: Column(
                      children: [
                        workerWidget,
                        const SizedBox(height: 2),
                        if (worker != null)
                          Text(
                            worker.name,
                            style: const TextStyle(fontSize: 9, fontWeight: FontWeight.w600, color: AppColors.text),
                            textAlign: TextAlign.center,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                          ),
                        if (customName != null)
                          Text(
                            customName,
                            style: TextStyle(fontSize: 9, fontWeight: FontWeight.w500, color: colColor),
                            textAlign: TextAlign.center,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                          ),
                      ],
                    ),
                  );
                },
              ),
            ),
          ],
        ),
        ),
        ),
      );
    });
  }

  // ── Grid lines ──────────────────────────────────────────────────────────────
  List<Widget> _buildGridLines(double contentW) {
    final lines = <Widget>[];
    for (int h = _dynamicDayStart ~/ 60 + 1; h <= _dynamicDayEnd ~/ 60; h++) {
      final y = _dynMinToY(h * 60);
      lines.add(Positioned(
        top: y, left: 0, width: contentW,
        child: Container(
          height: 0.5,
          color: AppColors.textSecondary.withValues(alpha: 0.15),
        ),
      ));
    }
    return lines;
  }

  // ── Shift group background boxes ────────────────────────────────────────────
  List<Widget> _buildShiftBoxes() {
    final widgets = <Widget>[];
    final cols = _cols;
    if (cols.isEmpty) return widgets;

    final db = AppDatabase.instance;
    int i = 0;
    while (i < cols.length) {
      final shiftId = cols[i].parentShiftId;
      if (shiftId == null) { i++; continue; }

      // Find contiguous columns with same shiftId AND same drop instance
      final dropIdx = cols[i].sourceDropIndex;
      int j = i;
      while (j < cols.length && cols[j].parentShiftId == shiftId && cols[j].sourceDropIndex == dropIdx) j++;

      final shift = db.shifts.where((s) => s.id == shiftId).firstOrNull;
      if (shift == null) { i = j; continue; }

      final shiftColor = getShiftColor(shift.colorSlot);

      // During worker drag: shrink shift box to compatible columns only
      final visibleBoxIndices = List.generate(j - i, (k) => i + k)
          .where((idx) => _isColVisibleDuringWorkerDrag(cols[idx]))
          .toList();
      final allBoxHidden = visibleBoxIndices.isEmpty;
      final effectiveBoxI = allBoxHidden ? i : visibleBoxIndices.first;
      final effectiveBoxJ = allBoxHidden ? j : visibleBoxIndices.last + 1;

      // Calculate bounds — shift box extends _kColGap outward on each side
      final leftPx = _colLeft(effectiveBoxI) - _kColGap;
      final rightPx = _colLeft(effectiveBoxJ > 0 ? effectiveBoxJ - 1 : 0) + _kColW + _kColGap;
      final width = rightPx - leftPx;

      int minStart = 1440, maxEnd = 0;
      for (int k = i; k < j; k++) {
        for (final b in cols[k].blocks) {
          if (b.startMins < minStart) minStart = b.startMins;
          final effectiveEnd = b.isOvernight ? b.endMins + 1440 : b.endMins;
          if (effectiveEnd > maxEnd) maxEnd = effectiveEnd;
        }
      }
      if (minStart >= maxEnd) { i = j; continue; }

      // Check if any column has role blocks → extra top padding
      final hasRoles = cols.sublist(i, j).any((c) =>
          c.blocks.any((b) => b.roleId != null));
      const labelH = 16.0;
      final extraTopForRole = hasRoles ? labelH : 0.0;

      // When roles exist, use 8px so shift↔role gap (4px) matches role↔skill gap (4px)
      final vPad = hasRoles ? 8.0 : 6.0;
      final topPx = (minStart - _dynamicDayStart) * _kPxPerMin - labelH - extraTopForRole - vPad;
      final bottomPx = (maxEnd - _dynamicDayStart) * _kPxPerMin + vPad;
      final height = bottomPx - topPx;

      widgets.add(Positioned(
        left: leftPx,
        top: topPx,
        child: Opacity(
          opacity: allBoxHidden ? 0.0 : 1.0,
          child: SizedBox(
          width: width,
          height: height,
          child: Stack(
            clipBehavior: Clip.none,
            children: [
              // Shift container background + border (below label)
              Positioned(
                top: labelH,
                child: Container(
                  width: width,
                  height: height - labelH,
                decoration: BoxDecoration(
                  color: shiftColor.withOpacity(0.10),
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(
                    color: shiftColor,
                    width: 1,
                  ),
                ),
              ),
            ),
            // Shift label (colored rounded box above border)
            Positioned(
              top: 0,
              left: 4 + _kColGap,
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 2),
                decoration: BoxDecoration(
                  color: shiftColor,
                  borderRadius: BorderRadius.circular(4),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(Icons.drag_indicator, size: 10, color: Colors.white70),
                    const SizedBox(width: 2),
                    Text(
                      shift.name,
                      style: const TextStyle(
                        fontSize: 7,
                        fontWeight: FontWeight.w600,
                        color: Colors.white,
                      ),
                    ),
                  ],
                ),
              ),
            ),
            ],
          ),
        ),
        ),
      ));

      i = j;
    }
    return widgets;
  }

  // ── Break bands (horizontal dashed bands at shift break times) ──────────────
  List<Widget> _buildBreakBands() {
    final widgets = <Widget>[];
    final cols = _cols;
    if (cols.isEmpty) return widgets;

    final db = AppDatabase.instance;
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
      if (shift == null || shift.breaks.isEmpty) {
        i = j;
        continue;
      }

      final shiftColor = getShiftColor(shift.colorSlot);
      // During worker drag: shrink break bands to compatible columns
      final visibleBreakIndices = List.generate(j - i, (k) => i + k)
          .where((idx) => _isColVisibleDuringWorkerDrag(cols[idx]))
          .toList();
      final allBreakHidden = visibleBreakIndices.isEmpty;
      final effectiveI = allBreakHidden ? i : visibleBreakIndices.first;
      final effectiveJ = allBreakHidden ? j : visibleBreakIndices.last + 1;
      final leftPx = _colLeft(effectiveI);
      final rightPx = _colLeft(effectiveJ > 0 ? effectiveJ - 1 : 0) + _kColW;
      final width = rightPx - leftPx;

      for (final brk in shift.breaks) {
        final topPx = (brk.startMins - _dynamicDayStart) * _kPxPerMin;
        final height = brk.durationMins * _kPxPerMin;

        widgets.add(Positioned(
          left: leftPx,
          top: topPx,
          child: IgnorePointer(
            child: Container(
              width: width,
              height: height,
              decoration: BoxDecoration(
                color: Colors.white.withOpacity(0.5),
              ),
              child: Container(
                decoration: BoxDecoration(
                  color: shiftColor.withOpacity(0.12),
                  border: Border.all(
                    color: shiftColor.withOpacity(0.5),
                    width: 1.0,
                  ),
                ),
                child: CustomPaint(
                  painter: _DashedLinePainter(color: shiftColor.withOpacity(0.3)),
                  size: Size(width, height),
                ),
              ),
            ),
          ),
        ));
      }

      i = j;
    }
    return widgets;
  }

  // ── Layout B: full-width color overlays per shift ─────────────────────────
  List<Widget> _buildShiftOverlays() {
    final widgets = <Widget>[];
    final cols = _cols;
    if (cols.isEmpty) return widgets;

    final db = AppDatabase.instance;
    int i = 0;
    while (i < cols.length) {
      final shiftId = cols[i].parentShiftId;
      if (shiftId == null) { i++; continue; }

      final dropIdx = cols[i].sourceDropIndex;
      int j = i;
      while (j < cols.length && cols[j].parentShiftId == shiftId && cols[j].sourceDropIndex == dropIdx) j++;

      final shift = db.shifts.where((s) => s.id == shiftId).firstOrNull;
      if (shift == null) { i = j; continue; }

      final shiftColor = getShiftColor(shift.colorSlot);
      final leftPx = _colLeft(i);
      final rightPx = _colLeft(j > 0 ? j - 1 : 0) + _kColW;
      final width = rightPx - leftPx;

      // Full height overlay
      widgets.add(Positioned(
        left: leftPx,
        top: 0,
        width: width,
        height: _dynTotalH,
        child: IgnorePointer(
          child: Container(
            decoration: BoxDecoration(
              gradient: LinearGradient(
                colors: [
                  shiftColor.withOpacity(0.08),
                  shiftColor.withOpacity(0.04),
                ],
                begin: Alignment.topCenter,
                end: Alignment.bottomCenter,
              ),
            ),
          ),
        ),
      ));

      i = j;
    }
    return widgets;
  }

  // ── Layout C: role-only color overlays per column ────────────────────────
  List<Widget> _buildRoleOverlays() {
    final widgets = <Widget>[];
    final db = AppDatabase.instance;

    for (int ci = 0; ci < _cols.length; ci++) {
      final col = _cols[ci];
      final roleId = col.blocks
          .where((b) => b.roleId != null)
          .map((b) => b.roleId!)
          .firstOrNull;
      if (roleId == null) continue;

      final role = db.roles.where((r) => r.id == roleId).firstOrNull;
      if (role == null) continue;

      final roleColor = getRoleColor(role.colorSlot);
      final leftPx = _colLeft(ci);
      final roleVisible = _isColVisibleDuringWorkerDrag(col);

      widgets.add(Positioned(
        left: leftPx.toDouble(),
        top: 0,
        width: _kColW,
        height: _dynTotalH,
        child: Opacity(
          opacity: roleVisible ? 1.0 : 0.0,
          child: IgnorePointer(
          child: Container(
            decoration: BoxDecoration(
              gradient: LinearGradient(
                colors: [
                  roleColor.withOpacity(0.08),
                  roleColor.withOpacity(0.04),
                ],
                begin: Alignment.topCenter,
                end: Alignment.bottomCenter,
              ),
            ),
          ),
          ),
        ),
      ));
    }
    return widgets;
  }

  // ── Layout C: shift name strips under headers ─────────────────────────────
  List<Widget> _buildShiftStrips() {
    final widgets = <Widget>[];
    final cols = _cols;
    if (cols.isEmpty) return widgets;

    final db = AppDatabase.instance;
    const stripH = 20.0;
    int i = 0;
    while (i < cols.length) {
      final shiftId = cols[i].parentShiftId;
      if (shiftId == null) { i++; continue; }

      final dropIdx = cols[i].sourceDropIndex;
      int j = i;
      while (j < cols.length && cols[j].parentShiftId == shiftId && cols[j].sourceDropIndex == dropIdx) j++;

      final shift = db.shifts.where((s) => s.id == shiftId).firstOrNull;
      if (shift == null) { i = j; continue; }

      final shiftColor = getShiftColor(shift.colorSlot);
      final leftPx = _kColGap + _colLeft(i);
      final rightPx = _kColGap + _colLeft(j > 0 ? j - 1 : 0) + _kColW;
      final width = rightPx - leftPx;

      widgets.add(Positioned(
        left: leftPx,
        top: _kHdrH, // right below headers
        width: width,
        height: stripH,
        child: IgnorePointer(
          child: Container(
            decoration: BoxDecoration(
              color: shiftColor,
              borderRadius: BorderRadius.circular(4),
            ),
            alignment: Alignment.center,
            child: Text(
              shift.name,
              style: const TextStyle(
                fontSize: 9,
                fontWeight: FontWeight.w700,
                color: Colors.white,
                letterSpacing: 0.5,
              ),
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
            ),
          ),
        ),
      ));

      i = j;
    }
    return widgets;
  }

  // ── Role group frames ─────────────────────────────────────────────────────
  List<Widget> _buildRoleFrames() {
    final widgets = <Widget>[];
    final db = AppDatabase.instance;
    const labelH = 16.0;

    for (int ci = 0; ci < _cols.length; ci++) {
      final col = _cols[ci];
      final roleIds = col.blocks
          .where((b) => b.roleId != null)
          .map((b) => b.roleId!)
          .toSet();

      for (final roleId in roleIds) {
        final roleBlocks = col.blocks.where((b) => b.roleId == roleId).toList();
        if (roleBlocks.isEmpty) continue;

        final role = db.roles.where((r) => r.id == roleId).firstOrNull;
        if (role == null) continue;

        final roleColor = getRoleColor(role.colorSlot);

        int minStart = 1440, maxEnd = 0;
        for (final b in roleBlocks) {
          if (b.startMins < minStart) minStart = b.startMins;
          if (b.endMins > maxEnd) maxEnd = b.endMins;
        }

        final leftPx = _colLeft(ci);
        final topPx = (minStart - _dynamicDayStart) * _kPxPerMin - labelH - 4;
        final bottomPx = (maxEnd - _dynamicDayStart) * _kPxPerMin + 4;
        final height = bottomPx - topPx;

        // Background container only (non-interactive)
        widgets.add(Positioned(
          left: leftPx,
          top: topPx + labelH,
          child: IgnorePointer(
            child: Container(
              width: _kColW,
              height: height - labelH,
              decoration: BoxDecoration(
                color: roleColor.withOpacity(0.10),
                borderRadius: BorderRadius.circular(8),
                border: Border.all(
                  color: roleColor,
                  width: 1,
                ),
              ),
            ),
          ),
        ));
      }
    }
    return widgets;
  }

  // ── Role drag feedback: label + all blocks ─────────────────────────────────
  Widget _buildRoleDragFeedback(String roleName, Color roleColor, List<ScheduleBlock> blocks) {
    final hSc = _hScale;
    final vSc = _vScale;
    const labelH = 16.0;
    const pad = 4.0;

    // Calculate extent from blocks
    int minStart = 1440, maxEnd = 0;
    for (final b in blocks) {
      if (b.startMins < minStart) minStart = b.startMins;
      if (b.endMins > maxEnd) maxEnd = b.endMins;
    }
    final topPx = _dynMinToY(minStart);
    final bottomPx = _dynMinToY(maxEnd);
    final totalH = labelH + pad + (bottomPx - topPx) + pad;

    return Transform(
      alignment: Alignment.topLeft,
      transform: Matrix4.identity()..scale(hSc, vSc, 1.0),
      child: SizedBox(
        width: _kColW,
        height: totalH,
        child: Stack(
          clipBehavior: Clip.none,
          children: [
            // Role label
            Positioned(
              top: 0,
              left: 0,
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 2),
                decoration: BoxDecoration(
                  color: roleColor,
                  borderRadius: BorderRadius.zero,
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(Icons.drag_indicator, size: 9, color: Colors.white70),
                    const SizedBox(width: 2),
                    Text(roleName, style: const TextStyle(fontSize: 7, fontWeight: FontWeight.w600, color: Colors.white)),
                  ],
                ),
              ),
            ),
            // Blocks — with sub-column layout for overlapping blocks
            ..._feedbackBlockWidgets(blocks, topPx, labelH + pad),
          ],
        ),
      ),
    );
  }

  // ── Feedback block widgets with sub-column overlap layout ──────────────────
  List<Widget> _feedbackBlockWidgets(List<ScheduleBlock> blocks, double originY, double offsetY) {
    if (blocks.isEmpty) return [];

    // Sub-column assignments (same algorithm as _buildBlockWidgets)
    final subColMap = <String, (int, int)>{};
    final sorted = [...blocks]..sort((a, b) => a.startMins.compareTo(b.startMins));
    final assigned = <String, int>{};

    for (int i = 0; i < sorted.length; i++) {
      final b = sorted[i];
      final overlapping = sorted.where((o) => o.id != b.id && o.overlapsWith(b)).toList();

      if (overlapping.isEmpty) {
        subColMap[b.id] = (0, 1);
      } else {
        final group = [b, ...overlapping];
        int maxOverlap = 1;
        for (final g in group) {
          int concurrent = 1;
          for (final other in group) {
            if (other.id != g.id && other.overlapsWith(g)) concurrent++;
          }
          if (concurrent > maxOverlap) maxOverlap = concurrent;
        }
        for (final g in group) {
          if (assigned.containsKey(g.id)) continue;
          int subCol = 0;
          while (group.any((o) =>
              o.id != g.id &&
              assigned[o.id] == subCol &&
              o.overlapsWith(g))) {
            subCol++;
          }
          assigned[g.id] = subCol;
          subColMap[g.id] = (subCol, maxOverlap);
        }
      }
    }

    return blocks.map((block) {
      final (subIdx, totalSubs) = subColMap[block.id] ?? (0, 1);
      final subWidth = _kColW / totalSubs;
      final leftOffset = subIdx * subWidth;
      final bTop = offsetY + (_dynMinToY(block.startMins) - originY);
      final bHeight = max(block.durationMins * _kPxPerMin, 22.0);
      return Positioned(
        left: leftOffset,
        top: bTop,
        width: subWidth,
        height: bHeight,
        child: _BlockChip(block: block, width: subWidth, height: bHeight, alpha: 0.85),
      );
    }).toList();
  }

  /// Break bands rendered inside each column's Stack (on top of blocks).
  List<Widget> _buildColumnBreakBands(ScheduleColumn col, int colIdx) {
    if (col.parentShiftId == null) return [];
    final db = AppDatabase.instance;
    final shift = db.shifts.where((s) => s.id == col.parentShiftId).firstOrNull;
    if (shift == null || shift.breaks.isEmpty) return [];

    // Determine if this column is first/last in its shift instance
    final isFirst = colIdx == 0 ||
        _cols[colIdx - 1].parentShiftId != col.parentShiftId ||
        _cols[colIdx - 1].sourceDropIndex != col.sourceDropIndex;
    final isLast = colIdx == _cols.length - 1 ||
        _cols[colIdx + 1].parentShiftId != col.parentShiftId ||
        _cols[colIdx + 1].sourceDropIndex != col.sourceDropIndex;

    final shiftColor = getShiftColor(shift.colorSlot);
    return shift.breaks.map((brk) {
      final topPx = (brk.startMins - _dynamicDayStart) * _kPxPerMin;
      final height = brk.durationMins * _kPxPerMin;
      return Positioned(
        left: isFirst ? 0.0 : -_kColGap,
        right: isLast ? 0.0 : -_kColGap,
        top: topPx,
        height: height,
        child: IgnorePointer(
          child: Container(
            color: Colors.white.withOpacity(0.45),
          ),
        ),
      );
    }).toList();
  }

  /// Builds a single forbidden veil covering the entire shift area.
  List<Widget> _buildForbiddenShiftOverlay() {
    if (_forbiddenShiftCols == null || _forbiddenShiftCols!.isEmpty) return [];
    // Group forbidden columns into contiguous spans (so source instance gap is respected)
    final sorted = _forbiddenShiftCols!.toList()..sort();
    final spans = <(int, int)>[]; // (firstColIdx, lastColIdx) inclusive
    int spanStart = sorted.first;
    int spanEnd = sorted.first;
    for (int k = 1; k < sorted.length; k++) {
      if (sorted[k] == spanEnd + 1) {
        spanEnd = sorted[k];
      } else {
        spans.add((spanStart, spanEnd));
        spanStart = sorted[k];
        spanEnd = sorted[k];
      }
    }
    spans.add((spanStart, spanEnd));

    return spans.map((span) {
      final left = span.$1 * (_kColW + _kColGap) + _kColGap;
      final right = (span.$2 + 1) * (_kColW + _kColGap);
      final width = right - left;
      return Positioned(
        left: left,
        top: 0,
        width: width,
        height: _dynTotalH,
        child: IgnorePointer(
          child: Container(
            decoration: BoxDecoration(
              color: const Color(0xFFE53935).withOpacity(0.10),
              border: Border.all(
                color: const Color(0xFFE53935).withOpacity(0.30),
                width: 1.5,
              ),
            ),
          ),
        ),
      ) as Widget;
    }).toList();
  }

  // ── Viewport-based visible column range ────────────────────────────────────
  // Returns (0, _cols.length) when all should be shown (no scroll yet, or small count).
  // ── Cached BlocksPainter per column (avoids TextPainter re-alloc on scroll) ──
  _BlocksPainter _getCachedBlocksPainter(ScheduleColumn col) {
    final existing = _blocksPainterCache[col.id];
    if (existing != null &&
        existing.dataVersion == _staticPaintVersion &&
        existing.blocks.length == col.blocks.length) {
      return existing;
    }
    final painter = _BlocksPainter(
      blocks: col.blocks,
      subColMap: _subColCache.putIfAbsent(col.id, () => _calcSubColMap(col.blocks)),
      colW: _kColW,
      dynMinToY: _dynMinToY,
      pxPerMin: _kPxPerMin,
      locked: col.locked,
      dataVersion: _staticPaintVersion,
      hScaleNotifier: _scaleNotifier,
      vScaleNotifier: _vScaleNotifier,
    );
    _blocksPainterCache[col.id] = painter;
    return painter;
  }

  // ── Column DragTargets ──────────────────────────────────────────────────────
  /// Build column widgets ONLY for the visible range (from InteractiveViewer.builder viewport).
  /// Off-screen columns have zero cost — no widget exists for them.
  List<Widget> _buildVisibleColumns(int visStart, int visEnd) {
    return List.generate(visEnd - visStart, (idx) {
      final i = visStart + idx;
      final col  = _cols[i];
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
          onWillAcceptWithDetails: (d) {
            // Trigger autoscroll from DragTarget (Listener doesn't receive external drag pointers)
            if (d.data is String) _updateAutoScroll(d.offset);
            if (_cols[i].locked) return false; // locked column rejects all drops
            // During worker drag, only accept String (workerId), not block/role moves
            final isWorkerDragActive = DragState.draggedWorkerId.value != null;
            if (d.data is _BlockDrag) return !isWorkerDragActive && _canDrop(d.data as _BlockDrag, i);
            if (d.data is _RoleDrag) {
              if (isWorkerDragActive) return false;
              final rd = d.data as _RoleDrag;
              if (rd.sourceColIdx == i) return false;
              final sourceCol = _cols[rd.sourceColIdx];
              final targetCol = _cols[i];
              if (sourceCol.parentShiftId != targetCol.parentShiftId) return false;
              if (sourceCol.parentShiftId != null &&
                  sourceCol.sourceDropIndex != targetCol.sourceDropIndex) return false;
              return true;
            }
            // Worker drop (String workerId) — accept on column body too
            if (d.data is String) {
              return col.assignedWorkerId == null && _isColumnCompatible(col, d.data as String);
            }
            return false;
          },
          onAcceptWithDetails: (d) {
            if (d.data is _BlockDrag) _moveBlock(d.data as _BlockDrag, i);
            if (d.data is _RoleDrag) _handleRoleDrop(d.data as _RoleDrag, i);
            if (d.data is String) {
              AppDatabase.instance.assignWorkerToScheduleColumn(
                widget.dateKey, col.id, d.data as String);
              _refreshCols();
            }
          },
          builder: (_, candidates, __) {
            final isSnapHighlight = _highlightColIdx == i;
            final isForbidden = _forbiddenShiftCols != null && _forbiddenShiftCols!.contains(i);
            final isWorkerHover = candidates.any((d) => d is String);
            final hovering = !isForbidden && _insertLineIndex == null && (candidates.isNotEmpty || isSnapHighlight);
            final highlightColor = (isSnapHighlight && !_canDropOnHighlight)
                ? const Color(0xFFE53935)
                : AppColors.primary;
            // Worker autoscroll: compute column screen-X and trigger
            if (isWorkerHover) {
              final whSc = _hScale;
              final txVal = _txCtrl.value.getTranslation().x;
              final colScreenX = _kTimeW + (_kColGap + _colLeft(i) + _kColW / 2) * whSc + txVal;
              _updateAutoScroll(Offset(colScreenX, 0));
            } else if (DragState.draggedWorkerId.value != null && _autoScrollDx != 0 && _workerHoverColIdx == null) {
              _stopAutoScroll();
            }
            // Track worker hover for header highlight sync — update synchronously
            // so header and column border appear on the same frame
            if (isWorkerHover && _workerHoverColIdx != i) {
              _workerHoverColIdx = i;
              WidgetsBinding.instance.addPostFrameCallback((_) {
                if (mounted) setState(() {});
              });
            } else if (!isWorkerHover && _workerHoverColIdx == i) {
              _workerHoverColIdx = null;
              WidgetsBinding.instance.addPostFrameCallback((_) {
                if (mounted) setState(() {});
              });
            }
            final isWorkerDragActive = DragState.draggedWorkerId.value != null;
            final isWorkerHovering = isWorkerHover && isWorkerDragActive;
            // Block/role hover highlight (not during worker drag)
            final showBlockHoverVeil = hovering && !isWorkerHovering;
            return Stack(
              clipBehavior: Clip.none,
              children: [
                if (showBlockHoverVeil)
                  Positioned.fill(
                    child: Container(
                      decoration: BoxDecoration(
                        color: highlightColor.withValues(alpha: 0.1),
                        border: Border.all(
                          color: highlightColor.withValues(alpha: 0.3),
                          width: 1.5,
                        ),
                      ),
                    ),
                  ),
                // Block visuals: CustomPaint (single paint call, no RenderBox per block)
                // Painter cached per-column — reused across visible range changes (avoids TextPainter alloc on scroll)
                Positioned.fill(
                  child: CustomPaint(
                    isComplex: true, willChange: false, painter: _getCachedBlocksPainter(col),
                  ),
                ),
                // Transparent hit-zones for LongPressDraggable (no visual, just interaction)
                ..._buildBlockHitZones(col.blocks, i, col.id, locked: col.locked, ignorePointer: isWorkerDragActive),
                // Worker hover: teal border from first skill top to last skill bottom (ON TOP of skills)
                if (isWorkerHovering && col.blocks.isNotEmpty) ...[
                  Builder(builder: (_) {
                    int minMins = 1440, maxMins = 0;
                    for (final b in col.blocks) {
                      if (b.startMins < minMins) minMins = b.startMins;
                      final effEnd = b.isOvernight ? b.endMins + 1440 : b.endMins;
                      if (effEnd > maxMins) maxMins = effEnd;
                    }
                    final topPx = (minMins - _dynamicDayStart) * _kPxPerMin;
                    final bottomPx = (maxMins - _dynamicDayStart) * _kPxPerMin;
                    return Positioned(
                      top: topPx,
                      left: 0, right: 0,
                      height: bottomPx - topPx,
                      child: IgnorePointer(
                        child: Container(
                          decoration: BoxDecoration(
                            borderRadius: BorderRadius.circular(6),
                            border: Border.all(color: AppColors.primary, width: 2),
                          ),
                        ),
                      ),
                    );
                  }),
                ],
              ],
            );
          },
        ),
        ),
        ),
      );
    });
  }

  // ── Role label widgets inside DragTarget builder ───────────────────────────
  List<Widget> _buildRoleLabelWidgets(ScheduleColumn col, int colIdx) {
    final db = AppDatabase.instance;
    const labelH = 16.0;
    final widgets = <Widget>[];

    final roleIds = col.blocks
        .where((b) => b.roleId != null)
        .map((b) => b.roleId!)
        .toSet();

    for (final roleId in roleIds) {
      final roleBlocks = col.blocks.where((b) => b.roleId == roleId).toList();
      if (roleBlocks.isEmpty) continue;

      final role = db.roles.where((r) => r.id == roleId).firstOrNull;
      if (role == null) continue;

      final roleColor = getRoleColor(role.colorSlot);

      int minStart = 1440;
      for (final b in roleBlocks) {
        if (b.startMins < minStart) minStart = b.startMins;
      }

      // Position relative to column (top=0 is column top = _dynMinToY(_dynamicDayStart) = 0)
      final topPx = _dynMinToY(minStart) - labelH - 4;

      widgets.add(Positioned(
        left: 2,
        top: topPx,
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 2),
          decoration: BoxDecoration(
            color: roleColor,
            borderRadius: BorderRadius.zero,
          ),
          child: Text(
            role.name,
            style: const TextStyle(fontSize: 7, fontWeight: FontWeight.w600, color: Colors.white),
          ),
        ),
      ));
    }
    return widgets;
  }

  // ── Block layout with sub-column support for overlapping blocks ────────────
  Map<String, (int, int)> _calcSubColMap(List<ScheduleBlock> blocks) {
    final subColMap = <String, (int, int)>{};
    final sorted = [...blocks]..sort((a, b) => a.startMins.compareTo(b.startMins));
    final assigned = <String, int>{};

    for (int i = 0; i < sorted.length; i++) {
      final b = sorted[i];
      final overlapping = sorted.where((o) => o.id != b.id && o.overlapsWith(b)).toList();
      if (overlapping.isEmpty) {
        subColMap[b.id] = (0, 1);
      } else {
        final group = [b, ...overlapping];
        int maxOverlap = 1;
        for (final g in group) {
          int concurrent = 1;
          for (final other in group) {
            if (other.id != g.id && other.overlapsWith(g)) concurrent++;
          }
          if (concurrent > maxOverlap) maxOverlap = concurrent;
        }
        for (final g in group) {
          if (assigned.containsKey(g.id)) continue;
          int subCol = 0;
          while (group.any((o) =>
              o.id != g.id &&
              assigned[o.id] == subCol &&
              o.overlapsWith(g))) {
            subCol++;
          }
          assigned[g.id] = subCol;
          subColMap[g.id] = (subCol, maxOverlap);
        }
      }
    }
    return subColMap;
  }

  /// Transparent hit-zones for block drag interaction (no visual rendering).
  List<Widget> _buildBlockHitZones(List<ScheduleBlock> blocks, int colIdx, String colId,
      {bool locked = false, bool ignorePointer = false}) {
    if (blocks.isEmpty) return [];
    final subColMap = _subColCache.putIfAbsent(colId, () => _calcSubColMap(blocks));

    return blocks.map((block) {
      final top = _dynMinToY(block.startMins);
      final height = max(block.durationMins * _kPxPerMin, 22.0);
      final (subIdx, totalSubs) = subColMap[block.id] ?? (0, 1);
      final subWidth = _kColW / totalSubs;
      final leftOffset = subIdx * subWidth;

      Widget child;
      if (locked || ignorePointer) {
        child = const SizedBox.expand(); // no interaction
      } else {
        child = LongPressDraggable<_BlockDrag>(
          data: _BlockDrag(colIdx: colIdx, colId: colId, block: block),
          delay: const Duration(milliseconds: 400),
          onDragStarted: () {
            _isDraggingBlock = true;
            _activeDrag = _BlockDrag(colIdx: colIdx, colId: colId, block: block);
          },
          onDragEnd: (_) => _clearDragState(),
          onDraggableCanceled: (_, __) => _clearDragState(),
          dragAnchorStrategy: (draggable, context, position) {
            final renderObject = context.findRenderObject()! as RenderBox;
            final local = renderObject.globalToLocal(position);
            return Offset(local.dx * _hScale, 0);
          },
          feedback: Builder(builder: (_) {
            final dHSc = _hScale;
            final dVSc = _vScale;
            return Material(
              color: Colors.transparent,
              child: Opacity(opacity: 0.7, child: SizedBox(
                width: subWidth * dHSc, height: height * dVSc,
                child: FittedBox(fit: BoxFit.fill,
                  child: _BlockChip(block: block, width: subWidth, height: height)),
              )),
            );
          }),
          childWhenDragging: const ColoredBox(color: Colors.transparent, child: SizedBox.expand()),
          child: const ColoredBox(color: Colors.transparent, child: SizedBox.expand()),
        );
      }

      return Positioned(
        key: ValueKey('hz-${block.id}'),
        left: leftOffset, width: subWidth,
        top: top, height: height,
        child: child,
      );
    }).toList();
  }
}

// ── Time Axis ─────────────────────────────────────────────────────────────────
class _DynTimeAxis extends StatelessWidget {
  final int dayStart;
  final int dayEnd;
  final double scale;
  const _DynTimeAxis({required this.dayStart, required this.dayEnd, this.scale = 1.0});

  @override
  Widget build(BuildContext context) {
    final dynTotalH = (dayEnd - dayStart) * _kPxPerMin * scale;
    double dynY(int m) => (m - dayStart) * _kPxPerMin * scale;
    // Skip the first hour (header area) — start from dayStart + 1 hour
    final firstHour = dayStart ~/ 60 + 1;
    final hours = List.generate(
      (dayEnd ~/ 60) - firstHour + 1,
      (i) => firstHour + i,
    );
    return SizedBox(
      width: _kTimeW,
      height: dynTotalH,
      child: Stack(
        children: hours.map((h) {
          final y = dynY(h * 60);
          return Positioned(
            top: y - 7, left: 0, right: 4,
            child: Text(
              '${h.toString().padLeft(2, '0')}:00',
              textAlign: TextAlign.right,
              style: const TextStyle(
                fontSize: 9,
                height: 1,
                color: AppColors.textSecondary,
              ),
            ),
          );
        }).toList(),
      ),
    );
  }
}

// ── Column Header ─────────────────────────────────────────────────────────────
class _ColumnHeader extends StatelessWidget {
  final List<ScheduleColumn> cols;
  final String dateKey;
  final VoidCallback onChanged;

  const _ColumnHeader({
    required this.cols,
    required this.dateKey,
    required this.onChanged,
  });

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: cols.length * (_kColW + _kColGap),
      height: _kHdrH,
      child: Row(
        children: List.generate(cols.length, (i) {
          final col    = cols[i];
          final worker = col.assignedWorkerId != null
              ? AppDatabase.instance.getWorkerById(col.assignedWorkerId!)
              : null;

          final colColor = resolveColumnColor(col);
          final customName = col.name.isNotEmpty ? col.name : null;

          return Container(
            width: _kColW + _kColGap,
            height: _kHdrH,
            padding: EdgeInsets.only(right: _kColGap),
            child: Column(
              children: [
                // ── Lock button (50% larger) ──
                _LockButton(
                  locked: col.locked,
                  onTap: () {
                    AppDatabase.instance
                        .toggleColumnLock(dateKey, col.id)
                        .then((_) => onChanged());
                  },
                ),
                const SizedBox(height: 3),
                // ── Worker slot (circle, long press → editor) — fixed position ──
                Expanded(
                  child: GestureDetector(
                    onLongPress: () {
                      showColumnEditorDialog(
                        context,
                        dateKey: dateKey,
                        columnId: col.id,
                        columnIndex: i,
                        onChanged: onChanged,
                      );
                    },
                    onTap: worker != null
                        ? () {
                            AppDatabase.instance
                                .unassignWorkerFromScheduleColumn(dateKey, col.id)
                                .then((_) => onChanged());
                          }
                        : null,
                    child: DragTarget<String>(
                      onWillAcceptWithDetails: (d) =>
                          _isColumnCompatible(col, d.data) && col.assignedWorkerId == null,
                      onAcceptWithDetails: (d) {
                        AppDatabase.instance
                            .assignWorkerToScheduleColumn(dateKey, col.id, d.data)
                            .then((_) => onChanged());
                      },
                      builder: (_, candidates, rejected) {
                        // Fixed layout: avatar always at top, labels below — no position shift
                        return Column(
                          children: [
                            worker != null
                                ? Container(
                                    width: 56, height: 56,
                                    decoration: BoxDecoration(
                                      shape: BoxShape.circle,
                                      gradient: LinearGradient(
                                        colors: getWorkerGradient(worker.colorSlot),
                                        begin: Alignment.topLeft,
                                        end: Alignment.bottomRight,
                                      ),
                                      border: col.customColorSlot != null
                                          ? Border.all(color: colColor, width: 2.5)
                                          : null,
                                    ),
                                    child: Icon(getIconData(worker.iconSlot), size: 24, color: Colors.white),
                                  )
                                : Container(
                                    width: 56, height: 56,
                                    decoration: BoxDecoration(
                                      shape: BoxShape.circle,
                                      color: colColor.withOpacity(0.15),
                                      border: Border.all(
                                        color: candidates.isNotEmpty
                                            ? AppColors.primary
                                            : rejected.isNotEmpty
                                                ? Colors.red.withOpacity(0.5)
                                                : colColor.withOpacity(0.4),
                                        width: candidates.isNotEmpty || rejected.isNotEmpty ? 2 : 1,
                                      ),
                                    ),
                                    child: Icon(
                                      Icons.person_add_outlined,
                                      color: colColor.withOpacity(0.5),
                                      size: 22,
                                    ),
                                  ),
                            const SizedBox(height: 2),
                            // Worker name — always present (empty if no worker)
                            SizedBox(
                              height: 10,
                              child: worker != null
                                  ? Text(
                                      worker.name,
                                      style: const TextStyle(fontSize: 6, fontWeight: FontWeight.w600, color: AppColors.text),
                                      textAlign: TextAlign.center,
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                    )
                                  : null,
                            ),
                            // Column name — always present (empty if no custom name)
                            SizedBox(
                              height: 9,
                              child: customName != null
                                  ? Text(
                                      customName,
                                      style: TextStyle(fontSize: 6, fontWeight: FontWeight.w500, color: colColor),
                                      textAlign: TextAlign.center,
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                    )
                                  : null,
                            ),
                          ],
                        );
                      },
                    ),
                  ),
                ),
              ],
            ),
          );
        }),
      ),
    );
  }
}

// ── Lock Button ───────────────────────────────────────────────────────────────
class _LockButton extends StatelessWidget {
  final bool locked;
  final VoidCallback onTap;

  const _LockButton({required this.locked, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: onTap,
      child: SizedBox(
        width: 28,
        height: 28,
        child: Center(
          child: Icon(
            locked ? Icons.lock : Icons.lock_open,
            size: 20,
            color: locked
                ? const Color(0xFFADB5BD)
                : const Color(0xFFD1D5DB),
          ),
        ),
      ),
    );
  }
}

// ── Column Name Strip ─────────────────────────────────────────────────────────
class _ColumnNameStrip extends StatelessWidget {
  final ScheduleColumn col;
  final int columnIndex;
  final String dateKey;
  final VoidCallback onChanged;

  const _ColumnNameStrip({
    required this.col,
    required this.columnIndex,
    required this.dateKey,
    required this.onChanged,
  });

  void _showColumnEditor(BuildContext context) {
    showColumnEditorDialog(
      context,
      dateKey: dateKey,
      columnId: col.id,
      columnIndex: columnIndex,
      onChanged: onChanged,
    );
  }

  @override
  Widget build(BuildContext context) {
    final displayColor = resolveColumnColor(col);
    final hasCustomColor = col.customColorSlot != null;

    return GestureDetector(
      onTap: () => _showColumnEditor(context),
      child: Container(
        height: 16,
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(4),
          color: displayColor,
        ),
        alignment: Alignment.center,
        padding: const EdgeInsets.symmetric(horizontal: 2),
        child: Text(
          col.name.isEmpty ? '—' : col.name,
          style: TextStyle(
            fontSize: 8,
            fontWeight: FontWeight.w600,
            color: hasCustomColor ? Colors.white : AppColors.textSecondary,
            height: 1.2,
          ),
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
        ),
      ),
    );
  }
}

class _WorkerCell extends StatelessWidget {
  final Worker worker;
  final VoidCallback onRemove;

  const _WorkerCell({required this.worker, required this.onRemove});

  @override
  Widget build(BuildContext context) {
    final gradient = getWorkerGradient(worker.colorSlot);
    final icon     = getIconData(worker.iconSlot);

    return GestureDetector(
      onTap: onRemove,
      child: Center(
        child: Container(
          width: 40, height: 40,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            gradient: LinearGradient(
              colors: gradient,
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
            ),
          ),
          child: Icon(icon, size: 18, color: Colors.white),
        ),
      ),
    );
  }
}

class _EmptyWorkerSlot extends StatelessWidget {
  final List<Color>? columnColors;
  const _EmptyWorkerSlot({this.columnColors});

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Container(
        width: 56, height: 56,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          color: columnColors != null ? columnColors![0].withOpacity(0.15) : const Color(0xFFE8E8E8),
          border: Border.all(
            color: columnColors != null ? columnColors![0].withOpacity(0.4) : const Color(0xFFCCCCCC),
            width: 1,
          ),
        ),
        child: Icon(
          Icons.person_add_outlined,
          color: columnColors != null ? columnColors![0].withOpacity(0.5) : AppColors.textSecondary,
          size: 18,
        ),
      ),
    );
  }
}

// ── Block Chip ────────────────────────────────────────────────────────────────
class _BlockChip extends StatelessWidget {
  final ScheduleBlock block;
  final double width, height;
  final double alpha;

  const _BlockChip({
    required this.block,
    required this.width,
    required this.height,
    this.alpha = 1.0,
  });

  @override
  Widget build(BuildContext context) {
    final blockClr = _blockColor(block);

    final chip = Container(
      width: width,
      height: height,
      decoration: BoxDecoration(
        color: blockClr,
        borderRadius: BorderRadius.circular(6),
      ),
      padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 3),
      child: Text(
        block.name,
        style: TextStyle(
          fontSize: 9,
          fontWeight: FontWeight.w600,
          color: Colors.white.withOpacity(alpha),
          height: 1.2,
          shadows: const [Shadow(color: Color(0x66000000), blurRadius: 2)],
        ),
        maxLines: 3,
        overflow: TextOverflow.ellipsis,
      ),
    );

    // Tag badge (if block has tagId)
    if (block.tagId == null) return chip;

    final tag = AppDatabase.instance.tags
        .where((t) => t.id == block.tagId)
        .firstOrNull;
    if (tag == null) return chip;

    final tagGradient = getTagGradient(tag.colorSlot);

    return Stack(
      clipBehavior: Clip.none,
      children: [
        chip,
        Positioned(
          top: -5,
          right: -5,
          child: Container(
            width: 20,
            height: 20,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              gradient: LinearGradient(
                colors: tagGradient,
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
              ),
              border: Border.all(color: Colors.white, width: 1.5),
            ),
            child: const Center(
              child: Icon(Icons.local_offer, size: 9, color: Colors.white),
            ),
          ),
        ),
      ],
    );
  }
}

// ── Top Bar ───────────────────────────────────────────────────────────────────
class _TopBar extends StatelessWidget {
  final String dateKey;
  final VoidCallback onClose;
  final String viewMode;
  final VoidCallback onToggleMode;
  final bool tagoltShowEvents;
  final VoidCallback onToggleEvents;
  final bool hasEvents;
  final bool eventSectionOpen;
  final VoidCallback onToggleEventSection;
  final bool builderMode;
  final VoidCallback onToggleBuilder;

  const _TopBar({
    required this.dateKey,
    required this.onClose,
    required this.viewMode,
    required this.onToggleMode,
    required this.tagoltShowEvents,
    required this.onToggleEvents,
    required this.hasEvents,
    required this.eventSectionOpen,
    required this.onToggleEventSection,
    required this.builderMode,
    required this.onToggleBuilder,
  });

  static const _wd = ['H', 'K', 'Sz', 'Cs', 'P', 'Szo', 'V'];
  static const _mo = [
    '', 'Jan', 'Feb', 'Már', 'Ápr', 'Máj', 'Jún',
    'Júl', 'Aug', 'Sze', 'Okt', 'Nov', 'Dec',
  ];

  @override
  Widget build(BuildContext context) {
    final p  = dateKey.split('-');
    final dt = DateTime(int.parse(p[0]), int.parse(p[1]), int.parse(p[2]));
    final label = '${_wd[dt.weekday - 1]}, ${_mo[dt.month]} ${dt.day}.';

    return Container(
      height: _kTopBarH,
      decoration: const BoxDecoration(
        color: AppColors.surface,
      ),
      padding: const EdgeInsets.symmetric(horizontal: 4),
      child: Row(
        children: [
          IconButton(
            onPressed: onClose,
            icon: const Icon(Icons.close, color: AppColors.text, size: 20),
            padding: EdgeInsets.zero,
          ),
          // A/B debug switch — sum mode scroll comparison
          if (viewMode == 'sum')
            GestureDetector(
              onTap: onToggleBuilder,
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                decoration: BoxDecoration(
                  color: builderMode ? const Color(0xFF2ECDC4) : const Color(0xFFE53935),
                  borderRadius: BorderRadius.circular(4),
                ),
                child: Text(
                  builderMode ? 'A' : 'B',
                  style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: Colors.white),
                ),
              ),
            ),
          // Compensate for extra buttons on right to keep title centered
          SizedBox(width: viewMode == 'tagolt' ? 48 : (hasEvents ? 48 : 0)),
          Expanded(
            child: Text(
              label,
              textAlign: TextAlign.center,
              style: const TextStyle(
                fontSize: 15,
                fontWeight: FontWeight.w700,
                color: AppColors.text,
              ),
            ),
          ),
          if (viewMode == 'tagolt')
            IconButton(
              onPressed: onToggleEvents,
              icon: SvgPicture.asset(
                tagoltShowEvents
                    ? 'assets/icons/lucide_calendar_1.svg'
                    : 'assets/icons/lucide_briefcase_business.svg',
                width: 18,
                height: 18,
                colorFilter: ColorFilter.mode(AppColors.text, BlendMode.srcIn),
              ),
              padding: EdgeInsets.zero,
              tooltip: tagoltShowEvents ? 'Események' : 'Műszakok',
            ),
          if (hasEvents && viewMode == 'sum')
            IconButton(
              onPressed: onToggleEventSection,
              icon: SvgPicture.asset(
                'assets/icons/panel_right_dashed.svg',
                width: 20, height: 20,
                colorFilter: ColorFilter.mode(
                  eventSectionOpen ? AppColors.primary : AppColors.text,
                  BlendMode.srcIn,
                ),
              ),
              padding: EdgeInsets.zero,
              tooltip: eventSectionOpen ? 'Események elrejtése' : 'Események mutatása',
            ),
          IconButton(
            onPressed: onToggleMode,
            icon: SvgPicture.asset(
              viewMode == 'sum'
                  ? 'assets/icons/between_vertical_end.svg'
                  : 'assets/icons/between_horizontal_start.svg',
              width: 20, height: 20,
              colorFilter: ColorFilter.mode(AppColors.text, BlendMode.srcIn),
            ),
            padding: EdgeInsets.zero,
            tooltip: viewMode == 'sum' ? 'Tagolt nézet' : 'Összesített nézet',
          ),
        ],
      ),
    );
  }
}

// ── Dashed circle painter for empty worker slots ────────────────────────────
class _DashedCirclePainter extends CustomPainter {
  final Color color;
  _DashedCirclePainter({required this.color});

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.5;

    final radius = min(size.width, size.height) / 2 - 1;
    final center = Offset(size.width / 2, size.height / 2);
    const dashCount = 12;
    const dashArc = (2 * pi) / dashCount;
    const gapFraction = 0.4;

    for (int i = 0; i < dashCount; i++) {
      final startAngle = i * dashArc;
      final sweepAngle = dashArc * (1 - gapFraction);
      canvas.drawArc(
        Rect.fromCircle(center: center, radius: radius),
        startAngle, sweepAngle, false, paint,
      );
    }
  }

  @override
  bool shouldRepaint(covariant _DashedCirclePainter old) => old.color != color;
}

class _DashedLinePainter extends CustomPainter {
  final Color color;
  const _DashedLinePainter({required this.color});

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = color
      ..strokeWidth = 0.8;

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

// ── Blocks CustomPainter (paints all skill blocks in one pass) ──────────────
class _BlocksPainter extends CustomPainter {
  final List<ScheduleBlock> blocks;
  final Map<String, (int, int)> subColMap;
  final double colW;
  final double Function(int) dynMinToY;
  final double pxPerMin;
  final bool locked;
  final int dataVersion;
  final ValueNotifier<double> hScaleNotifier;
  final ValueNotifier<double> vScaleNotifier;

  // Pre-allocated Paint (zero GC per frame)
  final Paint _blockPaint;
  // Pre-laid TextPainters (avoid layout() per frame)
  final List<TextPainter> _textPainters;
  // Pre-computed layout data per block
  final List<_BlockLayout> _layouts;

  _BlocksPainter({
    required this.blocks,
    required this.subColMap,
    required this.colW,
    required this.dynMinToY,
    required this.pxPerMin,
    required this.locked,
    required this.dataVersion,
    required this.hScaleNotifier,
    required this.vScaleNotifier,
  }) : _blockPaint = Paint(),
       _textPainters = List.generate(blocks.length, (i) {
         final block = blocks[i];
         final (_, totalSubs) = subColMap[block.id] ?? (0, 1);
         final subWidth = colW / totalSubs;
         final tp = TextPainter(
           text: TextSpan(
             text: block.name,
             style: TextStyle(
               fontSize: 9,
               fontWeight: FontWeight.w600,
               color: Colors.white.withOpacity(locked ? 0.35 : 1.0),
               height: 1.2,
             ),
           ),
           maxLines: 3,
           ellipsis: '\u2026',
           textDirection: TextDirection.ltr,
         )..layout(maxWidth: subWidth - 8);
         return tp;
       }),
       _layouts = List.generate(blocks.length, (i) {
         final block = blocks[i];
         final (subIdx, totalSubs) = subColMap[block.id] ?? (0, 1);
         final subWidth = colW / totalSubs;
         final blockColor = block.entityType == 'role'
             ? getRoleColor(block.colorSlot)
             : getSkillColor(block.colorSlot);
         return _BlockLayout(
           subWidth: subWidth,
           left: subIdx * subWidth,
           color: locked ? blockColor.withOpacity(0.35) : blockColor,
         );
       }),
       super(repaint: Listenable.merge([hScaleNotifier, vScaleNotifier]));

  @override
  void paint(Canvas canvas, Size size) {
    final hSc = hScaleNotifier.value;
    final vSc = vScaleNotifier.value;

    for (int i = 0; i < blocks.length; i++) {
      final block = blocks[i];
      final layout = _layouts[i];
      final top = dynMinToY(block.startMins);
      final height = max(block.durationMins * pxPerMin, 22.0);

      _blockPaint.color = layout.color;
      canvas.drawRRect(
        RRect.fromRectAndRadius(
          Rect.fromLTWH(layout.left, top, layout.subWidth, height),
          const Radius.circular(6),
        ),
        _blockPaint,
      );

      // Text at constant screen size: undo parent Transform scale, clip to block
      canvas.save();
      canvas.translate(layout.left + 4, top + 3);
      canvas.scale(1.0 / hSc, 1.0 / vSc);
      canvas.clipRect(Rect.fromLTWH(0, 0, (layout.subWidth - 8) * hSc, (height - 6) * vSc));
      _textPainters[i].paint(canvas, Offset.zero);
      canvas.restore();
    }
  }

  @override
  bool shouldRepaint(covariant _BlocksPainter old) =>
      old.dataVersion != dataVersion || old.blocks.length != blocks.length;
}

class _BlockLayout {
  final double subWidth;
  final double left;
  final Color color;
  const _BlockLayout({required this.subWidth, required this.left, required this.color});
}

// ── Header hit-zone layer (transparent, follows scroll via Transform) ────────
class _HeaderHitZoneLayer extends StatelessWidget {
  final TransformationController txCtrl;
  final List<_HeaderSlotData> slots;
  final double colW;
  final double headerH;

  const _HeaderHitZoneLayer({
    required this.txCtrl,
    required this.slots,
    required this.colW,
    required this.headerH,
  });

  @override
  Widget build(BuildContext context) {
    // Build hit-zones ONCE in content coordinates
    // AnimatedBuilder applies horizontal transform from txCtrl
    return ClipRect(
      child: AnimatedBuilder(
        animation: txCtrl,
        builder: (_, child) {
          final m = txCtrl.value;
          final tx = m.getTranslation().x;
          final hSc = m.storage[0]; // hScale from non-uniform matrix
          return Transform(
            transform: Matrix4.identity()
              ..translate(tx)
              ..scale(hSc, 1.0), // scale horizontal only
            child: child,
          );
        },
        child: SizedBox(
          width: slots.isEmpty ? 0 : (slots.last.contentCenterX + colW),
          height: headerH,
          child: Stack(
            clipBehavior: Clip.none,
            children: [
              for (int i = 0; i < slots.length; i++)
                if (slots[i].visible)
                  Positioned(
                    left: slots[i].contentCenterX - colW / 2,
                    top: 0, width: colW, height: headerH,
                    child: slots[i].widget,
                  ),
            ],
          ),
        ),
      ),
    );
  }
}

// ── Header CustomPainter (avatars + lock icons + names + strips — ALL visuals) ──
class _HeaderPainter extends CustomPainter {
  final ValueNotifier<double> scaleNotifier;
  final List<_HeaderSlotData> slots;
  final List<_HeaderStripData> strips;
  final double colW;
  final double headerH;
  final double stripH;
  final int? workerHoverColIdx;

  _HeaderPainter({
    required this.scaleNotifier,
    required this.slots,
    required this.strips,
    required this.colW,
    required this.headerH,
    required this.stripH,
    this.workerHoverColIdx,
  // Pre-allocated Paint objects (zero GC pressure per frame)
  }) : _fillPaint = Paint(),
       _strokePaint = Paint()..style = PaintingStyle.stroke,
       _hoverPaint = Paint()
         ..color = const Color(0xFF2ECDC4)
         ..style = PaintingStyle.stroke
         ..strokeWidth = 2,
       _dashedPaint = Paint()
         ..style = PaintingStyle.stroke
         ..strokeWidth = 1.5,
       super(repaint: scaleNotifier);

  final Paint _fillPaint;
  final Paint _strokePaint;
  final Paint _hoverPaint;
  final Paint _dashedPaint;

  @override
  void paint(Canvas canvas, Size size) {
    // Paint at SCALED content coordinates (no tx translation).
    // AnimatedBuilder handles tx via GPU Transform.translate → zero rasterization per scroll frame.
    // This painter only re-rasterizes on zoom change (via scaleNotifier) or data change.
    final sc = scaleNotifier.value;

    for (int i = 0; i < slots.length; i++) {
      final slot = slots[i];
      if (!slot.visible) continue;
      final centerX = slot.contentCenterX * sc;

      if (slot.lockTp != null) {
        slot.lockTp!.paint(canvas, Offset(centerX - slot.lockTp!.width / 2, 3));
      }

      const avatarY = 22.0;
      const avatarR = 18.0;
      final avatarCenter = Offset(centerX, avatarY + avatarR);
      if (slot.hasWorker) {
        // Reuse _fillPaint with cached gradient shader
        if (slot.cachedGradientShader != null) {
          _fillPaint.shader = slot.cachedGradientShader;
          canvas.drawCircle(avatarCenter, avatarR, _fillPaint);
          _fillPaint.shader = null;
        }
        if (slot.customColorBorder != null) {
          _strokePaint
            ..color = slot.customColorBorder!
            ..strokeWidth = 2.5;
          canvas.drawCircle(avatarCenter, avatarR, _strokePaint);
        }
      } else {
        if (workerHoverColIdx == i) {
          canvas.drawCircle(avatarCenter, avatarR, _hoverPaint);
        } else {
          _dashedPaint.color = slot.colColor.withOpacity(0.4);
          _drawDashedCircle(canvas, avatarCenter, avatarR, _dashedPaint);
        }
      }

      if (slot.iconTp != null) {
        slot.iconTp!.paint(canvas, Offset(centerX - slot.iconTp!.width / 2, avatarY + avatarR - slot.iconTp!.height / 2));
      }
      if (slot.nameTp != null) {
        slot.nameTp!.paint(canvas, Offset(centerX - slot.nameTp!.width / 2, avatarY + avatarR * 2 + 4));
      }
      if (slot.customNameTp != null) {
        final nameY = slot.hasWorker ? avatarY + avatarR * 2 + 16 : avatarY + avatarR * 2 + 4;
        slot.customNameTp!.paint(canvas, Offset(centerX - slot.customNameTp!.width / 2, nameY));
      }
    }

    // ── Strips (shift + role) — reuse _fillPaint ──
    for (final s in strips) {
      if (!s.visible) continue;
      final left = s.contentLeft * sc;
      final w = (s.contentRight - s.contentLeft) * sc;
      final rect = Rect.fromLTWH(left, s.topOffset, max(w, 1), s.isRole ? stripH : stripH);
      _fillPaint
        ..shader = null
        ..color = s.color.withOpacity(s.opacity);
      canvas.drawRect(rect, _fillPaint);
      if (s.cachedLabelTp != null && w > 12) {
        canvas.save();
        canvas.clipRect(Rect.fromLTWH(left, s.topOffset, w, stripH));
        s.cachedLabelTp!.paint(canvas, Offset(left + 6, s.topOffset + (stripH - s.cachedLabelTp!.height) / 2));
        canvas.restore();
      }
    }
  }

  void _drawDashedCircle(Canvas canvas, Offset center, double radius, Paint paint) {
    const dashCount = 12;
    const dashArc = (2 * 3.14159) / dashCount;
    const gapFraction = 0.4;
    for (int i = 0; i < dashCount; i++) {
      final startAngle = i * dashArc;
      canvas.drawArc(
        Rect.fromCircle(center: center, radius: radius),
        startAngle, dashArc * (1 - gapFraction), false, paint,
      );
    }
  }

  @override
  bool shouldRepaint(covariant _HeaderPainter old) =>
      slots != old.slots || strips != old.strips || workerHoverColIdx != old.workerHoverColIdx;
}

// ── Header strip CustomPainter (kept for backward compat, used by _HeaderPainter now) ──
class _HeaderStripPainter extends CustomPainter {
  final TransformationController txCtrl;
  final List<_HeaderStripData> strips;
  final double headerH;
  final double stripH;
  final bool hasShifts;

  _HeaderStripPainter({
    required this.txCtrl,
    required this.strips,
    required this.headerH,
    required this.stripH,
    required this.hasShifts,
  }) : super(repaint: txCtrl);

  @override
  void paint(Canvas canvas, Size size) {
    final m = txCtrl.value;
    final tx = m.getTranslation().x;
    final hSc = m.storage[0]; // hScale from non-uniform matrix

    for (final s in strips) {
      if (!s.visible) continue;
      final left = s.contentLeft * hSc + tx;
      final w = (s.contentRight - s.contentLeft) * hSc;
      if (left + w < -50 || left > size.width + 50) continue;

      final rect = Rect.fromLTWH(left, s.topOffset, max(w, 1), s.isRole ? stripH : stripH);
      final paint = Paint()..color = s.color.withOpacity(s.opacity);
      canvas.drawRect(rect, paint);

      // Label text
      final tp = TextPainter(
        text: TextSpan(text: s.label, style: TextStyle(
          fontSize: 9, fontWeight: FontWeight.w700,
          color: Colors.white.withOpacity(s.opacity))),
        textDirection: TextDirection.ltr, maxLines: 1, ellipsis: '\u2026',
      )..layout(maxWidth: max(w - 12, 10));
      // Center vertically in strip, left-aligned with padding
      tp.paint(canvas, Offset(left + 6, s.topOffset + (s.isRole ? (stripH + 16 - tp.height) / 2 : (stripH - tp.height) / 2)));
    }
  }

  @override
  bool shouldRepaint(covariant _HeaderStripPainter old) => strips != old.strips;
}

class _HeaderStripData {
  final double contentLeft;
  final double contentRight;
  final double topOffset;
  final double height;
  final Color color;
  final String label;
  final bool visible;
  final double opacity;
  final bool isRole;
  final TextPainter? cachedLabelTp;
  _HeaderStripData({
    required this.contentLeft, required this.contentRight,
    required this.topOffset, required this.height,
    required this.color, required this.label,
    required this.visible, required this.opacity,
    required this.isRole,
    this.cachedLabelTp,
  });
}

// ── Static layer CustomPainter (grid lines + role overlays) ─────────────────
class _StaticLayerPainter extends CustomPainter {
  final int dayStart;
  final int dayEnd;
  final double pxPerMin;
  final double contentW;
  final List<_RoleOverlayData> roleOverlays;
  final List<_ShiftBoxPaintData> shiftBoxes;
  final List<_BreakBandPaintData> breakBands;
  final Color gridColor;
  final int dataVersion;
  final ValueNotifier<int> hourIntervalNotifier;

  _StaticLayerPainter({
    required this.dayStart,
    required this.dayEnd,
    required this.pxPerMin,
    required this.contentW,
    required this.roleOverlays,
    required this.shiftBoxes,
    required this.breakBands,
    required this.gridColor,
    required this.dataVersion,
    required this.hourIntervalNotifier,
  }) : super(repaint: hourIntervalNotifier);

  @override
  void paint(Canvas canvas, Size size) {
    // ── Grid lines (interval changes to 2h when vertically zoomed out) ──
    final gridPaint = Paint()
      ..color = gridColor
      ..strokeWidth = 0.5;
    final interval = hourIntervalNotifier.value;
    for (int h = dayStart ~/ 60 + 1; h <= dayEnd ~/ 60; h++) {
      if (interval > 1 && h % interval != 0) continue;
      final y = (h * 60 - dayStart) * pxPerMin;
      canvas.drawLine(Offset(0, y), Offset(contentW, y), gridPaint);
    }

    // ── Role overlays ──
    for (final ro in roleOverlays) {
      if (!ro.visible) continue;
      final rect = Rect.fromLTWH(ro.left, 0, _kColW, size.height);
      final gradient = ui.Gradient.linear(
        rect.topCenter, rect.bottomCenter,
        [ro.color.withOpacity(0.08), ro.color.withOpacity(0.04)],
      );
      canvas.drawRect(rect, Paint()..shader = gradient);
    }

    // ── Shift boxes (background + border + label) ──
    for (final sb in shiftBoxes) {
      if (!sb.visible) continue;
      // Background
      final bgRect = RRect.fromRectAndRadius(
        Rect.fromLTWH(sb.left, sb.top + 16, sb.width, sb.height - 16),
        const Radius.circular(10),
      );
      canvas.drawRRect(bgRect, Paint()..color = sb.color.withOpacity(0.10));
      canvas.drawRRect(bgRect, Paint()
        ..color = sb.color
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1);
      // Label pill — clip text to available width
      final tp = TextPainter(
        text: TextSpan(text: sb.label, style: const TextStyle(
          fontSize: 7, fontWeight: FontWeight.w600, color: Colors.white)),
        textDirection: TextDirection.ltr, maxLines: 1, ellipsis: '\u2026',
      )..layout(maxWidth: sb.width - 16);
      final pillW = min(tp.width + 10, sb.width - 8);
      if (pillW > 4) {
        final pillRect = RRect.fromRectAndRadius(
          Rect.fromLTWH(sb.left + 4 + _kColGap, sb.top, pillW, 14),
          const Radius.circular(4),
        );
        canvas.drawRRect(pillRect, Paint()..color = sb.color);
        canvas.save();
        canvas.clipRect(Rect.fromLTWH(sb.left + 4 + _kColGap, sb.top, pillW, 14));
        tp.paint(canvas, Offset(sb.left + 4 + _kColGap + 5, sb.top + 2));
        canvas.restore();
      }
    }

    // ── Break bands (white overlay + colored border + dashed line) ──
    for (final bb in breakBands) {
      if (!bb.visible) continue;
      final rect = Rect.fromLTWH(bb.left, bb.top, bb.width, bb.height);
      canvas.drawRect(rect, Paint()..color = Colors.white.withOpacity(0.5));
      canvas.drawRect(rect, Paint()
        ..color = bb.color.withOpacity(0.12));
      canvas.drawRect(rect, Paint()
        ..color = bb.color.withOpacity(0.5)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1);
      // Dashed center line
      final midY = bb.top + bb.height / 2;
      final dashPaint = Paint()
        ..color = bb.color.withOpacity(0.3)
        ..strokeWidth = 0.8;
      double x = bb.left;
      while (x < bb.left + bb.width) {
        canvas.drawLine(Offset(x, midY), Offset(min(x + 4, bb.left + bb.width), midY), dashPaint);
        x += 7;
      }
    }
  }

  @override
  bool shouldRepaint(covariant _StaticLayerPainter old) =>
      old.dataVersion != dataVersion;
}

class _TimeAxisPainter extends CustomPainter {
  final ValueNotifier<double> vScaleNotifier;
  final ValueNotifier<int> hourIntervalNotifier;
  final int dayStart;
  final int dayEnd;
  final double pxPerMin;
  final Color textColor;
  final double layoutWidth;

  // Pre-computed: hour values and their pre-laid-out TextPainters (zero alloc in paint)
  final List<int> _hours;
  final List<TextPainter> _hourTps;

  _TimeAxisPainter({
    required this.vScaleNotifier,
    required this.hourIntervalNotifier,
    required this.dayStart,
    required this.dayEnd,
    required this.pxPerMin,
    required this.textColor,
    required this.layoutWidth,
  }) : _hours = [for (int h = dayStart ~/ 60 + 1; h <= dayEnd ~/ 60; h++) h],
       _hourTps = [
         for (int h = dayStart ~/ 60 + 1; h <= dayEnd ~/ 60; h++)
           TextPainter(
             text: TextSpan(
               text: '${(h % 24).toString().padLeft(2, '0')}:00',
               style: TextStyle(fontSize: 9, height: 1, color: textColor),
             ),
             textDirection: TextDirection.ltr,
             textAlign: TextAlign.right,
           )..layout(minWidth: layoutWidth, maxWidth: layoutWidth),
       ],
       super(repaint: Listenable.merge([vScaleNotifier, hourIntervalNotifier]));

  @override
  void paint(Canvas canvas, Size size) {
    // Paint at SCALED content coordinates (no ty translation).
    // AnimatedBuilder handles ty via GPU Transform.translate → zero rasterization per scroll frame.
    final vSc = vScaleNotifier.value;
    final interval = hourIntervalNotifier.value;

    for (int i = 0; i < _hours.length; i++) {
      if (interval > 1 && _hours[i] % interval != 0) continue;
      final contentY = (_hours[i] * 60 - dayStart) * pxPerMin * vSc;
      _hourTps[i].paint(canvas, Offset(0, contentY - 7));
    }
  }

  @override
  bool shouldRepaint(covariant _TimeAxisPainter old) =>
      old.dayStart != dayStart || old.dayEnd != dayEnd || old.layoutWidth != layoutWidth;
}

class _BreakBandOverlayPainter extends CustomPainter {
  final List<_BreakBandPaintData> bands;
  final int dataVersion;
  const _BreakBandOverlayPainter({required this.bands, required this.dataVersion});

  @override
  void paint(Canvas canvas, Size size) {
    for (final bb in bands) {
      if (!bb.visible) continue;
      final rect = Rect.fromLTWH(bb.left, bb.top, bb.width, bb.height);
      canvas.drawRect(rect, Paint()..color = Colors.white.withOpacity(0.5));
      canvas.drawRect(rect, Paint()..color = bb.color.withOpacity(0.12));
      canvas.drawRect(rect, Paint()
        ..color = bb.color.withOpacity(0.5)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1);
      final midY = bb.top + bb.height / 2;
      final dashPaint = Paint()..color = bb.color.withOpacity(0.3)..strokeWidth = 0.8;
      double x = bb.left;
      while (x < bb.left + bb.width) {
        canvas.drawLine(Offset(x, midY), Offset(min(x + 4, bb.left + bb.width), midY), dashPaint);
        x += 7;
      }
    }
  }

  @override
  bool shouldRepaint(covariant _BreakBandOverlayPainter old) => old.dataVersion != dataVersion;
}

class _RoleOverlayData {
  final double left;
  final Color color;
  final bool visible;
  const _RoleOverlayData({required this.left, required this.color, required this.visible});
}

class _ShiftBoxPaintData {
  final double left, top, width, height;
  final Color color;
  final String label;
  final bool visible;
  const _ShiftBoxPaintData({
    required this.left, required this.top, required this.width, required this.height,
    required this.color, required this.label, required this.visible,
  });
}

class _BreakBandPaintData {
  final double left, top, width, height;
  final Color color;
  final bool visible;
  const _BreakBandPaintData({
    required this.left, required this.top, required this.width, required this.height,
    required this.color, required this.visible,
  });
}

// ── Cached header slot data ─────────────────────────────────────────────────
class _HeaderSlotData {
  final double contentCenterX;
  final bool visible;
  final Widget widget; // interactive hit-zone (GestureDetector + DragTarget)
  final bool locked;
  final bool hasWorker;
  final List<Color> workerGradient;
  final int workerIconCodePoint;
  final String? workerName;
  final Color colColor;
  final Color? customColorBorder;
  final String? customName;
  // Pre-laid-out TextPainters (avoid layout() per frame in paint())
  final TextPainter? lockTp;
  final TextPainter? iconTp;
  final TextPainter? nameTp;
  final TextPainter? customNameTp;
  final ui.Shader? cachedGradientShader;
  _HeaderSlotData({
    required this.contentCenterX,
    required this.visible,
    required this.widget,
    this.locked = false,
    this.hasWorker = false,
    this.workerGradient = const [Color(0xFFADB5BD), Color(0xFF6C757D)],
    this.workerIconCodePoint = 0xe7fe,
    this.workerName,
    this.colColor = const Color(0xFFADB5BD),
    this.customColorBorder,
    this.customName,
    this.lockTp,
    this.iconTp,
    this.nameTp,
    this.customNameTp,
    this.cachedGradientShader,
  });
}
