import 'dart:async';
import 'dart:math';
import 'package:flutter/material.dart';
import 'package:lucide_icons/lucide_icons.dart';
import '../../core/database/app_database.dart';
import '../../core/models/worker.dart';
import '../../core/models/team.dart';
import '../../core/models/skill.dart';
import '../../core/utils/slot_manager.dart';
import '../../core/utils/debug_console.dart';
import '../../core/theme/app_colors.dart';
import '../widgets/worker_card.dart';
import '../painters/worker_grid_painter.dart';
import '../painters/painter_cache.dart';
import 'add_worker_screen.dart';
import 'edit_worker_screen.dart';

// ─── Drag pointer state (updated 60fps via ValueNotifier, no setState) ────────
class _DragPointerState {
  final int noTeamSlot;
  final int teamSlot;
  final String? hoveredTeamId;
  final String? hoveredWorkerId;
  final int closedTeamSlot;
  final String? hoveredMergeTeamId;
  const _DragPointerState({
    this.noTeamSlot = -1,
    this.teamSlot = -1,
    this.hoveredTeamId,
    this.hoveredWorkerId,
    this.closedTeamSlot = -1,
    this.hoveredMergeTeamId,
  });
}

// ─── Add Team Dialog ──────────────────────────────────────────────────────────
Future<void> _showAddTeamDialog(BuildContext context, VoidCallback onCreated) async {
  final nameCtrl = TextEditingController();
  int colorSlot = 0;
  await showDialog(
    context: context,
    builder: (ctx) => StatefulBuilder(
      builder: (ctx, ss) => AlertDialog(backgroundColor: Colors.white,
        title: const Text('Új csapat'),
        content: Column(mainAxisSize: MainAxisSize.min, children: [
          TextField(
            controller: nameCtrl,
            decoration: InputDecoration(
              hintText: 'Csapat neve',
              border: OutlineInputBorder(borderRadius: BorderRadius.circular(100)),
            ),
          ),
          const SizedBox(height: 12),
          SizedBox(width: 260, child: Wrap(
            spacing: 6, runSpacing: 6,
            children: getAllTeamColorSlots().map((s) {
              final slot = s['slot'] as int;
              final colors = getTeamGradient(slot);
              final selected = colorSlot == slot;
              return GestureDetector(
                onTap: () => ss(() => colorSlot = slot),
                child: Container(
                  width: 32, height: 32,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    gradient: LinearGradient(colors: colors, begin: Alignment.topLeft, end: Alignment.bottomRight),
                    border: selected ? Border.all(color: Colors.black, width: 2.5) : null,
                  ),
                  child: selected ? const Icon(Icons.check, size: 16, color: Colors.white) : null,
                ),
              );
            }).toList(),
          )),
        ]),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Mégse')),
          TextButton(
            onPressed: () async {
              if (nameCtrl.text.trim().isEmpty) return;
              await AppDatabase.instance.createTeam(name: nameCtrl.text.trim(), colorSlot: colorSlot);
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

// ─── Compact folder card ──────────────────────────────────────────────────────
class FolderCompactCard extends StatelessWidget {
  final List<Color> colors;
  final IconData icon;
  final String name;
  final String subtitle;
  final VoidCallback onExpand;
  final bool hovering;
  final int? reorderIndex;

  const FolderCompactCard({
    super.key,
    required this.colors,
    required this.icon,
    required this.name,
    required this.subtitle,
    required this.onExpand,
    this.hovering = false,
    this.reorderIndex,
  });

  @override
  Widget build(BuildContext context) {
    return AnimatedContainer(
      duration: const Duration(milliseconds: 150),
      margin: const EdgeInsets.only(bottom: 8),
      height: 56,
      decoration: BoxDecoration(
        color: hovering ? const Color(0xFFE8FFF8) : AppColors.surface,
        borderRadius: BorderRadius.circular(12),
        border: hovering
            ? Border.all(color: const Color(0xFF2ECDC4), width: 2)
            : Border.all(color: const Color(0xFFEEEEEE)),
        boxShadow: const [BoxShadow(color: Color(0x0A000000), blurRadius: 4, offset: Offset(0, 1))],
      ),
      child: Row(children: [
        GestureDetector(
          onTap: onExpand,
          child: const Padding(
            padding: EdgeInsets.symmetric(horizontal: 12),
            child: Icon(Icons.folder_outlined, size: 20, color: Color(0xFF2ECDC4)),
          ),
        ),
        Container(
          width: 32, height: 32,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            gradient: LinearGradient(colors: colors, begin: Alignment.topLeft, end: Alignment.bottomRight),
          ),
          child: Center(child: Icon(icon, size: 15, color: Colors.white)),
        ),
        const SizedBox(width: 10),
        Expanded(
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(name,
                  style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: AppColors.text),
                  maxLines: 1, overflow: TextOverflow.ellipsis),
              Text(subtitle, style: const TextStyle(fontSize: 11, color: AppColors.textSecondary)),
            ],
          ),
        ),
        const Padding(
          padding: EdgeInsets.only(right: 12),
          child: Icon(Icons.drag_handle, size: 18, color: Color(0xFFCCCCCC)),
        ),
      ]),
    );
  }
}

// ─── Auto-scroll zone ─────────────────────────────────────────────────────────
class AutoScrollZone extends StatefulWidget {
  final ScrollController scrollController;
  final bool scrollUp;
  final double height;
  const AutoScrollZone({super.key, required this.scrollController, required this.scrollUp, this.height = 80});

  @override
  State<AutoScrollZone> createState() => _AutoScrollZoneState();
}

class _AutoScrollZoneState extends State<AutoScrollZone> {
  Timer? _timer;
  bool _active = false;

  void _setActive(bool v) {
    if (_active == v) return;
    _active = v;
    _timer?.cancel();
    _timer = null;
    if (v) {
      _timer = Timer.periodic(const Duration(milliseconds: 16), (_) {
        if (!widget.scrollController.hasClients) return;
        final pos = widget.scrollController.position;
        final speed = widget.scrollUp ? -8.0 : 8.0;
        widget.scrollController.jumpTo((pos.pixels + speed).clamp(0.0, pos.maxScrollExtent));
      });
    }
  }

  @override
  void dispose() { _timer?.cancel(); super.dispose(); }

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: widget.height,
      child: DragTarget<Object>(
        onWillAcceptWithDetails: (_) => false,
        builder: (ctx, _, rejected) {
          final isHov = rejected.isNotEmpty;
          if (isHov != _active) {
            WidgetsBinding.instance.addPostFrameCallback((_) { if (mounted) _setActive(isHov); });
          }
          return const SizedBox.expand();
        },
      ),
    );
  }
}

// ─── Worker ghost (drag feedback) ─────────────────────────────────────────────
class _WorkerGhost extends StatelessWidget {
  final Worker worker;
  const _WorkerGhost({required this.worker});

  @override
  Widget build(BuildContext context) {
    final w = (MediaQuery.of(context).size.width - 24 - 12) / 3;
    return Material(
      elevation: 8,
      shadowColor: Colors.black38,
      borderRadius: BorderRadius.circular(10),
      color: Colors.transparent,
      child: SizedBox(width: w, height: 135,
          child: Opacity(opacity: 0.88, child: WorkerCard(worker: worker))),
    );
  }
}

// ─── Worker drag cell ─────────────────────────────────────────────────────────
/// LongPressDraggable with optional DragTarget.
/// - No-team cells: onAccept=null → no DragTarget, highlight from [isHovered] state.
/// - Team member cells: onAccept provided → DragTarget for intra-team reorder, highlight from candidates.
class _WorkerDragCell extends StatelessWidget {
  final Worker worker;
  final GlobalKey? cellKey;
  final void Function(Worker) onEditWorker;
  final void Function(Skill)? onSkillFilter;
  final VoidCallback onDragStarted;
  final void Function(DraggableDetails) onDragEnd;
  final void Function(Worker dropped)? onAccept;
  final bool isHovered;
  final bool useCustomPaint; // when true, skip WorkerCard (painted by parent)

  const _WorkerDragCell({
    super.key,
    required this.worker,
    required this.onEditWorker,
    required this.onDragStarted,
    required this.onDragEnd,
    this.cellKey,
    this.onSkillFilter,
    this.onAccept,
    this.isHovered = false,
    this.useCustomPaint = false,
  });

  Widget _cell(bool hovering) {
    final child = useCustomPaint
        // CustomPaint mode: transparent overlay for drag only, visual from parent painter
        ? LongPressDraggable<Worker>(
            data: worker,
            delay: const Duration(milliseconds: 400),
            onDragStarted: onDragStarted,
            onDragEnd: onDragEnd,
            onDraggableCanceled: (_, __) => onDragEnd(DraggableDetails(velocity: Velocity.zero, offset: Offset.zero)),
            feedback: _WorkerGhost(worker: worker),
            childWhenDragging: const SizedBox.expand(),
            child: GestureDetector(
              behavior: HitTestBehavior.translucent,
              onTap: () => onEditWorker(worker),
              child: const SizedBox.expand(), // transparent — visual from CustomPaint
            ),
          )
        // Widget mode: full WorkerCard (fallback for team grids etc.)
        : LongPressDraggable<Worker>(
            data: worker,
            delay: const Duration(milliseconds: 400),
            onDragStarted: onDragStarted,
            onDragEnd: onDragEnd,
            onDraggableCanceled: (_, __) => onDragEnd(DraggableDetails(velocity: Velocity.zero, offset: Offset.zero)),
            feedback: _WorkerGhost(worker: worker),
            childWhenDragging: Opacity(opacity: 0, child: WorkerCard(worker: worker)),
            child: WorkerCard(
              worker: worker,
              onEditPress: () => onEditWorker(worker),
              onSkillFilter: onSkillFilter,
            ),
          );

    if (useCustomPaint) return KeyedSubtree(key: cellKey, child: child);
    return AnimatedContainer(
      key: cellKey,
      duration: const Duration(milliseconds: 120),
      decoration: (hovering || isHovered)
          ? BoxDecoration(
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: const Color(0xFF2ECDC4), width: 2.5),
            )
          : null,
      child: child,
    );
  }

  @override
  Widget build(BuildContext context) {
    if (onAccept != null) {
      return DragTarget<Worker>(
        onWillAcceptWithDetails: (d) => d.data.id != worker.id,
        onAcceptWithDetails: (d) => onAccept!(d.data),
        builder: (_, candidates, __) => _cell(candidates.isNotEmpty),
      );
    }
    return _cell(isHovered);
  }
}


// ─── Team BigBox ──────────────────────────────────────────────────────────────
class _TeamBigBox extends StatelessWidget {
  final Team team;
  final List<Worker> members;
  final void Function(Worker, String?) onWorkerDrop;
  final VoidCallback onCollapse;
  final VoidCallback onEditTeam;
  final VoidCallback onDeleteTeam;
  final void Function(Worker) onEditWorker;
  final void Function(Skill)? onSkillFilter;
  final int listIndex;
  final bool hovering;
  final Key? containerKey;
  final void Function(Worker) onWorkerDragStarted;
  final void Function(DraggableDetails, Worker) onWorkerDragEnd;
  final void Function(Worker dropped, Worker target) onMemberAccept;
  final GlobalKey Function(String workerId)? cellKeyProvider;
  // Stable GlobalKey provider for _WorkerDragCell widget identity.
  // Same keys as the Offstage in build() — lets Flutter move elements
  // between GridView and Offstage without disposing them.
  final GlobalKey Function(String workerId)? memberWidgetKeyProvider;
  final GlobalKey? gridKey;
  final Worker? draggingWorker;   // non-null during intra-team drag
  final bool isIntraTeamDrag;     // true = ghost came from this team

  const _TeamBigBox({
    super.key,
    required this.team,
    required this.members,
    required this.onWorkerDrop,
    required this.onCollapse,
    required this.onEditTeam,
    required this.onDeleteTeam,
    required this.onEditWorker,
    required this.listIndex,
    required this.onWorkerDragStarted,
    required this.onWorkerDragEnd,
    required this.onMemberAccept,
    this.onSkillFilter,
    this.hovering = false,
    this.containerKey,
    this.cellKeyProvider,
    this.memberWidgetKeyProvider,
    this.gridKey,
    this.draggingWorker,
    this.isIntraTeamDrag = false,
  });

  @override
  Widget build(BuildContext context) {
    final gradient = getTeamGradient(team.colorSlot);
    return Stack(
      children: [
      AnimatedContainer(
      key: containerKey,
      duration: const Duration(milliseconds: 150),
      clipBehavior: Clip.antiAlias,
      // bottom margin kivéve innen — a DragTarget fölötti Padding wrapper adja,
      // hogy a padding területre ejtés ne essen bele a team DragTarget-be.
      decoration: BoxDecoration(
        color: gradient[0].withOpacity(0.10),
        borderRadius: BorderRadius.circular(12),
        // Border a foreground overlayban — hogy a header ne fedje a sarkokat.
      ),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        // Header — no borderRadius needed: parent AnimatedContainer has
        // clipBehavior: Clip.antiAlias which rounds all children automatically.
        // An explicit borderRadius here creates inset corners that leave a gap
        // against the highlight border.
        GestureDetector(
          onTap: onCollapse,
          behavior: HitTestBehavior.opaque,
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
            decoration: BoxDecoration(
              gradient: LinearGradient(colors: gradient, begin: Alignment.topLeft, end: Alignment.bottomRight),
            ),
            child: Row(children: [
              // Folder icon — outside drag listener for reliable tap
              GestureDetector(
                behavior: HitTestBehavior.opaque,
                onTap: onCollapse,
                child: const SizedBox(
                  width: 36, height: 36,
                  child: Center(child: Icon(LucideIcons.folderOpen, size: 15, color: Colors.white70)),
                ),
              ),
              // Drag handle covers drag icon + people icon + name + count for easy reorder
              Expanded(
                child: ReorderableDragStartListener(
                  index: listIndex,
                  child: Row(children: [
                    const Icon(Icons.drag_indicator, size: 18, color: Colors.white54),
                    const SizedBox(width: 6),
                    const Icon(Icons.people, size: 18, color: Colors.white),
                  const SizedBox(width: 8),
                  Expanded(child: Text(team.name,
                      style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: Colors.white),
                      maxLines: 1, overflow: TextOverflow.ellipsis)),
                  Text('${members.length} fő', style: const TextStyle(fontSize: 12, color: Colors.white70)),
                  const SizedBox(width: 8),
                ]),
              ),
            ),
            GestureDetector(
              onTap: onEditTeam,
              behavior: HitTestBehavior.opaque,
              child: const Padding(
                padding: EdgeInsets.all(4),
                child: Icon(Icons.edit_outlined, size: 16, color: Colors.white70),
              ),
            ),
            const SizedBox(width: 4),
            GestureDetector(
              onTap: onDeleteTeam,
              behavior: HitTestBehavior.opaque,
              child: const Padding(
                padding: EdgeInsets.all(4),
                child: Icon(Icons.delete_outline, size: 16, color: Colors.white70),
              ),
            ),
            const SizedBox(width: 4),
          ]),
        ),
        ),
        // Worker grid
        if (members.isEmpty)
          const Padding(
            padding: EdgeInsets.all(20),
            child: Center(child: Text('Húzz ide munkavállalót',
                style: TextStyle(color: AppColors.textSecondary, fontSize: 13))),
          )
        else
          Padding(
            padding: const EdgeInsets.all(8),
            // AnimatedPositioned-based grid: each card slides to its new position
            // as the gap moves → cascade reorder animation on every pointer move.
            child: Container(
              key: gridKey,
              child: LayoutBuilder(
                builder: (ctx, box) {
                  const cols    = 3;
                  const spacing = 6.0;
                  const cellH   = 135.0;
                  final cellW   = (box.maxWidth - spacing * (cols - 1)) / cols;
                  final rowCount = (members.length / cols).ceil();
                  final totalH   = rowCount > 0
                      ? rowCount * (cellH + spacing) - spacing
                      : 0.0;
                  return SizedBox(
                    height: totalH,
                    child: Stack(
                      children: members.asMap().entries.map((e) {
                        final i = e.key;
                        final w = e.value;
                        final Key itemKey = memberWidgetKeyProvider?.call(w.id)
                            ?? ValueKey('tm-${team.id}-${w.id}');
                        final left = (i % cols) * (cellW + spacing);
                        final top  = (i ~/ cols) * (cellH + spacing);
                        return AnimatedPositioned(
                          // Outer key drives positional animation: Flutter matches
                          // this key across rebuilds and animates left/top changes.
                          key: ValueKey('tm-pos-${team.id}-${w.id}'),
                          duration: const Duration(milliseconds: 200),
                          curve: Curves.easeOut,
                          left: left, top: top,
                          width: cellW, height: cellH,
                          child: _WorkerDragCell(
                            key: itemKey,
                            cellKey: cellKeyProvider?.call(w.id),
                            worker: w,
                            onEditWorker: onEditWorker,
                            onSkillFilter: onSkillFilter,
                            onDragStarted: () => onWorkerDragStarted(w),
                            onDragEnd: (d) => onWorkerDragEnd(d, w),
                            onAccept: null,
                          ),
                        );
                      }).toList(),
                    ),
                  );
                },
              ),
            ),
          ),
      ]),
    ),
    // Foreground border overlay: painted AFTER children so it appears on top
    // of the header gradient (Flutter paints BoxDecoration border before children).
    Positioned.fill(
      child: IgnorePointer(
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 150),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(12),
            border: hovering
                ? Border.all(color: const Color(0xFF2ECDC4), width: 2)
                : Border.all(color: gradient[0].withOpacity(0.25)),
          ),
        ),
      ),
    ),
    ],
    );
  }
}

// ─── Collapsed team card ───────────────────────────────────────────────────────
class _CollapsedTeamCard extends StatefulWidget {
  final Team team;
  final List<Worker> members;
  final VoidCallback onExpand;
  final void Function(Team source) onMergeInto;
  final void Function(Worker)? onWorkerDrop;
  final bool hovering;
  final Key? containerKey;
  final VoidCallback? onDragStarted;
  final void Function(DraggableDetails)? onDragEnd;

  const _CollapsedTeamCard({
    super.key,
    required this.team,
    required this.members,
    required this.onExpand,
    required this.onMergeInto,
    this.onWorkerDrop,
    this.hovering = false,
    this.containerKey,
    this.onDragStarted,
    this.onDragEnd,
  });

  @override
  State<_CollapsedTeamCard> createState() => _CollapsedTeamCardState();
}

class _CollapsedTeamCardState extends State<_CollapsedTeamCard> {
  int _page = 0;

  int get _totalPages =>
      widget.members.isEmpty ? 1 : ((widget.members.length + 8) ~/ 9).clamp(1, 999);

  @override
  void didUpdateWidget(_CollapsedTeamCard old) {
    super.didUpdateWidget(old);
    final max = _totalPages - 1;
    if (_page > max) setState(() => _page = max);
  }

  Widget _teamCircle(List<Color> g) => Center(
    child: Container(
      width: 48, height: 48,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        gradient: LinearGradient(colors: g, begin: Alignment.topLeft, end: Alignment.bottomRight),
      ),
      child: const Center(child: Icon(Icons.people, size: 22, color: Colors.white)),
    ),
  );

  Widget _workersPage(int page, {double? maxCap}) {
    final start = page * 9;
    final end = (start + 9).clamp(0, widget.members.length);
    final ws = widget.members.sublist(start, end);
    final count = ws.length;
    final cols = count <= 2 ? count.clamp(1, 2) : count == 3 ? 3 : count == 4 ? 2 : 3;
    final rows = <List<Worker>>[];
    for (int i = 0; i < ws.length; i += cols) {
      rows.add(ws.sublist(i, (i + cols).clamp(0, ws.length)));
    }
    return LayoutBuilder(builder: (ctx, c) {
      final cap = maxCap ?? 60.0;
      final mw = c.maxWidth > 0 ? ((c.maxWidth - 4) / cols - 4).clamp(10.0, cap) : 30.0;
      final mh = c.maxHeight > 0 && rows.isNotEmpty ? ((c.maxHeight - 4) / rows.length - 4).clamp(10.0, cap) : 30.0;
      final sz = min(mw, mh);
      return Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: rows.map((row) => Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: row.map((w) => Padding(
              padding: const EdgeInsets.all(2),
              child: WorkerAvatar(worker: w, size: sz),
            )).toList(),
          )).toList(),
        ),
      );
    });
  }

  Widget _dots(int total) => Wrap(
    alignment: WrapAlignment.center,
    spacing: 4,
    children: List.generate(total, (i) => Container(
      width: 5, height: 5,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: i == _page ? const Color(0xFF2ECDC4) : const Color(0xFFCCCCCC),
      ),
    )),
  );

  @override
  Widget build(BuildContext context) {
    final gradient = getTeamGradient(widget.team.colorSlot);
    final total = _totalPages;

    // Grid cell méret: 3 col, crossAxisSpacing:6, lista hPad:12+12
    final screenW = MediaQuery.of(context).size.width;
    final cardW = (screenW - 24.0 - 12.0) / 3;
    final cardH = cardW * 128.0 / 90.0;

    Widget card(bool localHovering, {bool showBorder = true, Color? bgColor}) => RepaintBoundary(child: Stack(children: [
      AnimatedContainer(
      // No GlobalKey here — if the same key were shared with _TeamBigBox's
      // AnimatedContainer, Flutter would animate between the two decorations
      // on open↔close, causing a colored flash. Key is placed on the outer
      // Container wrapper in the build instead.
      duration: const Duration(milliseconds: 150),
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: bgColor ?? Colors.white,
        borderRadius: BorderRadius.circular(12),
        // Border a foreground overlayban — hogy a header ne fedje a sarkokat.
        boxShadow: bgColor != null ? null : const [BoxShadow(color: Color(0x14000000), offset: Offset(0, 1), blurRadius: 3)],
      ),
      child: Column(children: [
        Container(
          height: 30,
          // No borderRadius: parent AnimatedContainer clips with antiAlias.
          decoration: BoxDecoration(
            gradient: LinearGradient(colors: gradient, begin: Alignment.topLeft, end: Alignment.bottomRight),
          ),
          child: Row(children: [
            const Padding(
              padding: EdgeInsets.symmetric(horizontal: 5),
              child: Icon(Icons.drag_indicator, size: 13, color: Colors.white54),
            ),
            const Icon(LucideIcons.folder, size: 10, color: Colors.white54),
            const SizedBox(width: 3),
            const Icon(Icons.people, size: 11, color: Colors.white70),
            const SizedBox(width: 4),
            Expanded(child: GestureDetector(
              onTap: widget.onExpand,
              behavior: HitTestBehavior.opaque,
              child: Text(widget.team.name,
                style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w700, color: Colors.white),
                maxLines: 1, overflow: TextOverflow.ellipsis),
            )),
          ]),
        ),
        Expanded(
          child: GestureDetector(
            onTap: () => setState(() => _page = (_page + 1) % total),
            child: Padding(
              padding: const EdgeInsets.fromLTRB(6, 6, 6, 4),
              child: Column(children: [
                Expanded(
                  child: widget.members.isEmpty ? _teamCircle(gradient) : _workersPage(_page),
                ),
                if (total > 1) ...[const SizedBox(height: 3), _dots(total)],
              ]),
            ),
          ),
        ),
      ]),
    ),
    // Foreground border overlay: painted AFTER children so it appears on top
    // of the header gradient (Flutter paints BoxDecoration border before children).
    // showBorder=false a ghost cardnál: drag közben ne legyen látható keret.
    if (showBorder) Positioned.fill(
      child: IgnorePointer(
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 150),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(12),
            border: (localHovering || widget.hovering)
                ? Border.all(color: const Color(0xFF2ECDC4), width: 2)
                : Border.all(color: const Color(0xFFEEEEEE)),
          ),
        ),
      ),
    ),
    ]));

    // Ghost: card(false, showBorder: false) — border és hover keret nélkül.
    // Material(transparency) reseteli az Overlay default text decoration-jét
    // (aláhúzás), ami különben megjelenik a drag feedback widgetekben.
    final ghost = Material(
      type: MaterialType.transparency,
      child: SizedBox(
        width: cardW,
        height: cardH,
        child: Opacity(
          opacity: 0.88,
          child: card(false, showBorder: false, bgColor: gradient[0].withOpacity(0.10)),
        ),
      ),
    );

    return LongPressDraggable<Team>(
      data: widget.team,
      delay: const Duration(milliseconds: 350),
      onDragStarted: widget.onDragStarted,
      onDragEnd: (d) { setState(() {}); widget.onDragEnd?.call(d); },
      onDraggableCanceled: (_, __) => setState(() {}),
      feedback: ghost,
      // Eredeti eltűnik drag közben (opacity 0), nem 0.25 — ugyanaz mint a worker cardoknál
      childWhenDragging: Opacity(opacity: 0, child: card(false)),
      child: DragTarget<Worker>(
        onWillAcceptWithDetails: (_) => widget.onWorkerDrop != null,
        onAcceptWithDetails: (d) => widget.onWorkerDrop?.call(d.data),
        builder: (ctx, wc, _) => DragTarget<Team>(
          onWillAcceptWithDetails: (d) => d.data.id != widget.team.id,
          onAcceptWithDetails: (d) => widget.onMergeInto(d.data),
          builder: (ctx, tc, _) => card(tc.isNotEmpty || wc.isNotEmpty),
        ),
      ),
    );
  }
}

// ─── Main WorkerSection ───────────────────────────────────────────────────────
class WorkerSection extends StatefulWidget {
  const WorkerSection({super.key});
  @override
  State<WorkerSection> createState() => _WorkerSectionState();
}

class _WorkerSectionState extends State<WorkerSection> {
  // ── DB state ───────────────────────────────────────────────────────────────
  List<Worker> _workers = [];
  List<Team>   _teams   = [];
  Map<String, String> _workerTeamMap = {};
  final ScrollController _scrollController = ScrollController();
  late Set<String> _collapsedTeams;

  // ── Filter ─────────────────────────────────────────────────────────────────
  List<Skill> _skillFilters = [];
  // ValueNotifier: typing updates only the VLB-wrapped ListView and search pill,
  // not the full root widget — no setState on every keystroke.
  final ValueNotifier<String> _searchNotifier = ValueNotifier('');
  String get _searchText => _searchNotifier.value;
  set _searchText(String v) => _searchNotifier.value = v;
  // 150ms debounce: fires _searchNotifier update only after typing pauses,
  // preventing per-keystroke rebuilds of the 50-100 widget subtree on JS thread.
  Timer? _searchDebounce;
  final TextEditingController _searchCtrl = TextEditingController();

  // ── Drag state ─────────────────────────────────────────────────────────────
  Worker?  _draggingWorker;
  String?  _draggingFromTeamId;     // null = from no-team grid
  int      _noTeamInsertSlot = -1;  // gap position in displayed no-team list
  int      _teamInsertSlot   = -1;  // gap position inside the source team (intra-team drag)
  Worker?  _hoveredWorker;          // no-team card overlapped by ghost → highlight + team-create target
  String?  _hoveredTeamId;          // team box under ghost center → add-to-team / intra-team target
  bool     _dragAccepted = false;
  Offset   _dragOffset   = Offset.zero;
  Offset   _lastPointerPos = Offset.zero;
  // ValueNotifier for hot drag pointer state — updated on every onPointerMove
  // WITHOUT setState, so only ValueListenableBuilder subtrees rebuild (not the root).
  final ValueNotifier<_DragPointerState> _dragNotifier = ValueNotifier(const _DragPointerState());
  // Closed-team drag state
  Team?    _draggingTeam;
  int      _closedTeamInsertSlot = -1;
  Team?    _hoveredMergeTeam;       // ghost center over another closed card → merge target


  // ── Keys ───────────────────────────────────────────────────────────────────
  final GlobalKey _noTeamGridKey = GlobalKey();
  final GlobalKey _closedTeamGridKey = GlobalKey();
  final Map<String, GlobalKey> _teamBoxKeys        = {};
  final Map<String, GlobalKey> _teamGridKeys       = {};
  final Map<String, GlobalKey> _noTeamCellKeys     = {};
  final Map<String, GlobalKey> _teamCellKeys       = {};
  // Stable widget-identity keys for _WorkerDragCell widgets inside team GridViews.
  // Using GlobalKey (not ValueKey) lets Flutter MOVE the element between the GridView
  // and the Offstage container — crucial for keeping the drag alive when the ghost
  // exits the team box and we collapse that team's grid slot.
  final Map<String, GlobalKey> _teamMemberWidgetKeys = {};

  GlobalKey _getTeamBoxKey(String id)          => _teamBoxKeys.putIfAbsent(id, GlobalKey.new);
  GlobalKey _getTeamGridKey(String id)         => _teamGridKeys.putIfAbsent(id, GlobalKey.new);
  GlobalKey _getNoTeamCellKey(String id)       => _noTeamCellKeys.putIfAbsent(id, GlobalKey.new);
  GlobalKey _getTeamCellKey(String id)         => _teamCellKeys.putIfAbsent(id, GlobalKey.new);
  GlobalKey _getTeamMemberWidgetKey(String id) => _teamMemberWidgetKeys.putIfAbsent(id, GlobalKey.new);

  @override
  void initState() {
    super.initState();
    _collapsedTeams = Set<String>.from(AppDatabase.instance.collapsedTeamIds);
    _reload();
  }

  @override
  void dispose() { _scrollController.dispose(); _searchCtrl.dispose(); _dragNotifier.dispose(); _searchNotifier.dispose(); _searchDebounce?.cancel(); super.dispose(); }

  // ── Filter helpers ─────────────────────────────────────────────────────────
  void _toggleSkillFilter(Skill skill) {
    setState(() {
      final i = _skillFilters.indexWhere((s) => s.id == skill.id);
      if (i >= 0) _skillFilters.removeAt(i); else _skillFilters.add(skill);
    });
  }

  void _clearFilters() {
    _searchDebounce?.cancel();
    _searchText = '';           // immediate notifier clear — no debounce on X tap
    _searchCtrl.clear();
    setState(() => _skillFilters.clear());
  }

  List<Worker>? get _filteredWorkers {
    if (_skillFilters.isEmpty && _searchText.trim().isEmpty) return null;
    return _workers.where((w) {
      final sk = _skillFilters.isEmpty || _skillFilters.every((s) => w.competencyIds.contains(s.id));
      final q  = _searchText.trim().toLowerCase();
      if (q.isEmpty) return sk;
      final sp = q.split(' ').where((p) => p.isNotEmpty).toList();
      final np = w.name.toLowerCase().split(' ').where((p) => p.isNotEmpty).toList();
      int si = 0;
      for (final p in np) { if (si < sp.length && p.startsWith(sp[si])) si++; }
      return sk && si == sp.length;
    }).toList();
  }

  List<Team>? get _filteredTeams {
    final q = _searchText.trim().toLowerCase();
    if (q.isEmpty) return null;
    final sp = q.split(' ').where((p) => p.isNotEmpty).toList();
    return _teams.where((t) {
      final np = t.name.toLowerCase().split(' ').where((p) => p.isNotEmpty).toList();
      int si = 0;
      for (final p in np) { if (si < sp.length && p.startsWith(sp[si])) si++; }
      return si == sp.length;
    }).toList();
  }

  // ── DB helpers ─────────────────────────────────────────────────────────────
  void _reload() {
    PainterCache.invalidate();
    final db = AppDatabase.instance;
    _dragNotifier.value = const _DragPointerState();
    setState(() {
      _workers = List<Worker>.from(db.workers); // mutable copy — db.workers is unmodifiable
      _teams   = List<Team>.from(db.teams);     // mutable copy — needed for in-place reorder
      _workerTeamMap = {
        for (final w in db.workers)
          if (db.getWorkerTeam(w.id) != null) w.id: db.getWorkerTeam(w.id)!
      };
      _collapsedTeams.removeWhere((id) => !_teams.any((t) => t.id == id));
      for (final t in _teams) {
        if (!_workers.any((w) => _workerTeamMap[w.id] == t.id)) _collapsedTeams.add(t.id);
      }
      // Clear any stale hover state so no highlight lingers after team/worker ops.
      _hoveredTeamId    = null;
      _hoveredWorker    = null;
      _hoveredMergeTeam = null;
    });
    _persistTeamCollapsedState();
  }

  void _persistTeamCollapsedState() {
    AppDatabase.instance.saveCollapsedState(teams: _collapsedTeams);
  }

  List<Worker> _getTeamMembers(String teamId) =>
      _workers.where((w) => _workerTeamMap[w.id] == teamId).toList();

  Future<void> _dissolveIfSingleton(String teamId, String removedId) async {
    final rem = _workers.where((w) => _workerTeamMap[w.id] == teamId && w.id != removedId).toList();
    if (rem.length <= 1) {
      if (rem.length == 1) {
        await AppDatabase.instance.setWorkerTeam(rem.first.id, null);
        // Move released worker to end of _workers → appears last in no-team grid.
        // Persist before _reload() so DB reflects the intended order.
        final wi = _workers.indexWhere((w) => w.id == rem.first.id);
        if (wi >= 0) {
          _workers.removeAt(wi);
          _workers.add(rem.first);
          AppDatabase.instance.persistWorkerOrder(_workers.toList());
        }
      }
      await AppDatabase.instance.deleteTeam(teamId);
      if (mounted) setState(() => _collapsedTeams.remove(teamId));
    }
  }

  Future<void> _onWorkerDrop(Worker worker, String? teamId) async {
    if (teamId == null) {
      await AppDatabase.instance.setWorkerTeam(worker.id, null);
      _reload();
      return;
    }

    final sw = Stopwatch()..start();
    final oldTeamId = _workerTeamMap[worker.id];
    DebugConsole.log('workerDrop START  worker=${worker.name}  from=${oldTeamId ?? "noTeam"}  to=$teamId');

    // ── Optimistic UI update ──────────────────────────────────────────
    setState(() {
      _workerTeamMap.remove(worker.id);
      _workerTeamMap[worker.id] = teamId;

      // Move worker to end of target team in _workers
      final wi = _workers.indexWhere((w) => w.id == worker.id);
      if (wi >= 0) {
        _workers.removeAt(wi);
        // Find last member of target team and insert after
        int insertAt = _workers.length;
        for (int i = _workers.length - 1; i >= 0; i--) {
          if (_workerTeamMap[_workers[i].id] == teamId) {
            insertAt = i + 1;
            break;
          }
        }
        _workers.insert(insertAt, worker);
      }

      // Dissolve old team if it now has ≤1 member
      if (oldTeamId != null && oldTeamId != teamId) {
        final remaining = _workers
            .where((w) => _workerTeamMap[w.id] == oldTeamId && w.id != worker.id)
            .toList();
        if (remaining.length <= 1) {
          if (remaining.length == 1) {
            _workerTeamMap.remove(remaining.first.id);
            final ri = _workers.indexWhere((w) => w.id == remaining.first.id);
            if (ri >= 0) { _workers.removeAt(ri); _workers.add(remaining.first); }
          }
          _teams.removeWhere((t) => t.id == oldTeamId);
          _collapsedTeams.remove(oldTeamId);
        }
      }
    });
    DebugConsole.log('workerDrop optimistic setState done  t=${sw.elapsedMilliseconds}ms');

    // ── Batch DB mentés (1 _save()) ───────────────────────────────────
    final swDb = Stopwatch()..start();
    await AppDatabase.instance.addWorkerToTeam(worker.id, teamId, fromTeamId: oldTeamId);
    DebugConsole.log('workerDrop DB save done  dbMs=${swDb.elapsedMilliseconds}ms  totalMs=${sw.elapsedMilliseconds}ms');

    _reload();
    DebugConsole.log('workerDrop _reload done  totalMs=${sw.elapsedMilliseconds}ms');
  }

  Future<void> _createTeamFromWorkerDrop(Worker dropped, Worker recipient) async {
    final sw = Stopwatch()..start();
    DebugConsole.log('createTeam START  dropped=${dropped.name}  recipient=${recipient.name}');

    await Future.delayed(const Duration(milliseconds: 50));
    if (!mounted) return;

    final nameCtrl = TextEditingController(text: 'Csapat');
    int colorSlot = 0;
    String? finalName;
    int finalSlot = 0;

    DebugConsole.log('createTeam dialog open  t=${sw.elapsedMilliseconds}ms');
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(builder: (ctx, ss) => AlertDialog(backgroundColor: Colors.white,
        title: const Text('Új csapat'),
        content: Column(mainAxisSize: MainAxisSize.min, children: [
          TextField(controller: nameCtrl,
            decoration: InputDecoration(hintText: 'Csapat neve',
                border: OutlineInputBorder(borderRadius: BorderRadius.circular(100)))),
          const SizedBox(height: 12),
          SizedBox(width: 260, child: Wrap(spacing: 6, runSpacing: 6,
            children: getAllTeamColorSlots().map((s) {
              final slot = s['slot'] as int;
              final colors = getTeamGradient(slot);
              final sel = colorSlot == slot;
              return GestureDetector(
                onTap: () => ss(() => colorSlot = slot),
                child: Container(width: 32, height: 32,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    gradient: LinearGradient(colors: colors, begin: Alignment.topLeft, end: Alignment.bottomRight),
                    border: sel ? Border.all(color: Colors.black, width: 2.5) : null,
                  ),
                  child: sel ? const Icon(Icons.check, size: 16, color: Colors.white) : null,
                ),
              );
            }).toList())),
        ]),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Mégse')),
          TextButton(
            onPressed: () {
              if (nameCtrl.text.trim().isEmpty) return;
              finalName = nameCtrl.text.trim();
              finalSlot = colorSlot;
              Navigator.pop(ctx, true);
            },
            child: const Text('OK'),
          ),
        ],
      )),
    );
    nameCtrl.dispose();
    if (ok != true || finalName == null) {
      DebugConsole.log('createTeam CANCELLED  t=${sw.elapsedMilliseconds}ms');
      return;
    }

    DebugConsole.log('createTeam OK pressed  t=${sw.elapsedMilliseconds}ms  name="$finalName"');

    // ── Optimistic UI update — azonnali megjelenés, mielőtt DB ment ──
    final optimisticId = 'tmp_${DateTime.now().millisecondsSinceEpoch}';
    final optimisticTeam = Team(
      id: optimisticId,
      name: finalName!,
      colorSlot: finalSlot,
      sortOrder: DateTime.now().millisecondsSinceEpoch,
    );
    final oldTeamId = _workerTeamMap[dropped.id];
    setState(() {
      _teams.add(optimisticTeam);
      _workerTeamMap[dropped.id]   = optimisticId;
      _workerTeamMap[recipient.id] = optimisticId;
      _collapsedTeams.add(optimisticId);
    });
    DebugConsole.log('createTeam optimistic setState done  t=${sw.elapsedMilliseconds}ms');

    // ── DB mentés (1 _save() hívás) ──────────────────────────────────
    final swDb = Stopwatch()..start();
    String? realId;
    try {
      final newTeam = await AppDatabase.instance.createTeamWithMembers(
        name: finalName!,
        colorSlot: finalSlot,
        memberIds: [dropped.id, recipient.id],
        dissolveTeamId: oldTeamId,
      );
      realId = newTeam.id;
      DebugConsole.log('createTeam DB save done  dbMs=${swDb.elapsedMilliseconds}ms  totalMs=${sw.elapsedMilliseconds}ms  realId=$realId');
    } catch (e) {
      DebugConsole.log('createTeam DB ERROR: $e');
    }

    // ── Reload: lecseréli az optimistic ID-t a valódira.
    // A real ID-t előre _collapsedTeams-be rakjuk → team kártya marad, nem nyílik ki.
    if (realId != null) _collapsedTeams.add(realId);
    _collapsedTeams.remove(optimisticId);
    final swReload = Stopwatch()..start();
    _reload();
    DebugConsole.log('createTeam _reload done  reloadMs=${swReload.elapsedMilliseconds}ms  totalMs=${sw.elapsedMilliseconds}ms');

    // Ensure the new team is at the END of the list
    if (realId != null) {
      final idx = _teams.indexWhere((t) => t.id == realId);
      if (idx >= 0 && idx < _teams.length - 1) {
        final team = _teams.removeAt(idx);
        _teams.add(team);
        DebugConsole.log('⚡ createTeam  moved to end: idx=$idx → ${_teams.length - 1}');
        await AppDatabase.instance.persistTeamOrder(_teams.toList());
        _reload();
      }
      DebugConsole.log('⚡ createTeam END  teams=[${_teams.map((t) => '${t.name}(${t.sortOrder})').join(", ")}]');
    }
  }

  Future<void> _mergeTeams(Team source, Team target) async {
    _collapsedTeams.remove(source.id);
    await AppDatabase.instance.mergeTeams(source.id, target.id);
    _reload();
  }

  Future<void> _editTeam(Team team) async {
    final nc = TextEditingController(text: team.name);
    int cs = team.colorSlot;
    // showGeneralDialog with Duration.zero: dialog appears instantly, no fade/scale delay.
    await showGeneralDialog(
      context: context,
      barrierDismissible: true,
      barrierLabel: MaterialLocalizations.of(context).modalBarrierDismissLabel,
      barrierColor: Colors.black54,
      transitionDuration: Duration.zero,
      pageBuilder: (ctx, _, __) => StatefulBuilder(builder: (ctx, ss) => AlertDialog(backgroundColor: Colors.white,
      title: const Text('Csapat szerkesztése'),
      content: Column(mainAxisSize: MainAxisSize.min, children: [
        TextField(controller: nc,
            decoration: InputDecoration(hintText: 'Csapat neve',
                border: OutlineInputBorder(borderRadius: BorderRadius.circular(100)))),
        const SizedBox(height: 12),
        SizedBox(width: 260, child: Wrap(spacing: 6, runSpacing: 6, children: getAllTeamColorSlots().map((s) {
          final slot = s['slot'] as int;
          final colors = getTeamGradient(slot);
          final sel = cs == slot;
          return GestureDetector(
            onTap: () => ss(() => cs = slot),
            child: Container(width: 32, height: 32,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                gradient: LinearGradient(colors: colors, begin: Alignment.topLeft, end: Alignment.bottomRight),
                border: sel ? Border.all(color: Colors.black, width: 2.5) : null,
              ),
              child: sel ? const Icon(Icons.check, size: 16, color: Colors.white) : null,
            ),
          );
        }).toList())),
      ]),
      actions: [
        TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Mégse')),
        TextButton(onPressed: () async {
          await AppDatabase.instance.updateTeam(team.id, name: nc.text.trim(), colorSlot: cs);
          if (ctx.mounted) Navigator.pop(ctx);
          _reload();
        }, child: const Text('Mentés')),
      ],
    )));
  }

  Future<void> _deleteTeam(Team team) async {
    final ok = await showDialog<bool>(context: context, builder: (ctx) => AlertDialog(backgroundColor: Colors.white,
      title: const Text('Csapat törlése'),
      content: Text('Biztosan törlöd a(z) "${team.name}" csapatot? A tagok csapat nélküliek lesznek.'),
      actions: [
        TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Mégse')),
        TextButton(onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Törlés', style: TextStyle(color: Colors.red))),
      ],
    ));
    if (ok != true) return;

    // Capture freed workers before any mutations.
    final freed = _workers.where((w) => _workerTeamMap[w.id] == team.id).toList();

    // Optimistic UI: update local state immediately so the team disappears
    // without waiting for DB writes — user sees instant response.
    _dragNotifier.value = const _DragPointerState();
    setState(() {
      _teams.removeWhere((t) => t.id == team.id);
      _collapsedTeams.remove(team.id);
      for (final w in freed) {
        _workerTeamMap.remove(w.id);
        _workers.remove(w);
        _workers.add(w); // freed workers go to end of no-team grid
      }
      _hoveredTeamId    = null;
      _hoveredWorker    = null;
      _hoveredMergeTeam = null;
    });

    // DB writes (UI is already updated above).
    await AppDatabase.instance.deleteTeam(team.id);
    if (freed.isNotEmpty) {
      await AppDatabase.instance.persistWorkerOrder(_workers.toList());
    }
    _reload(); // final sync from DB
  }

  void _openAddWorker() {
    Navigator.of(context).push(
      MaterialPageRoute(builder: (_) => AddWorkerScreen(onWorkerCreated: _reload)),
    );
  }

  void _openEditWorker(Worker w) {
    Navigator.of(context).push(MaterialPageRoute(
      builder: (_) => EditWorkerScreen(
        workerId: w.id,
        onWorkerUpdated: _reload,
        onWorkerDeleted: (id) {
          // Optimistic: remove card instantly, DB write + full reload happen in background.
          setState(() {
            _workers.removeWhere((worker) => worker.id == id);
            _workerTeamMap.remove(id);
          });
        },
      ),
    ));
  }

  // ── Drag: displayed list ───────────────────────────────────────────────────
  List<Worker> _noTeamBase() => _workers
      .where((w) => !_workerTeamMap.containsKey(w.id))
      .toList();

  /// Builds the displayed no-team list with a transparent placeholder at [_noTeamInsertSlot].
  /// Items slide around the placeholder as the ghost moves → gap animation.
  List<Worker> _buildDisplayedNoTeam() {
    final base = _noTeamBase();
    if (_draggingWorker == null) return base;

    if (_draggingFromTeamId != null) {
      // Cross-grid: insert placeholder at slot (if ghost is over no-team grid)
      if (_noTeamInsertSlot >= 0) {
        final r = List<Worker>.from(base);
        r.insert(_noTeamInsertSlot.clamp(0, r.length), _draggingWorker!);
        return r;
      }
      return base;
    }

    // Same-grid: remove from original position, insert at current slot.
    // Gap position is managed by _updateDragState: frozen at orig in team-create mode,
    // follows ghost center otherwise. No extra freeze needed here.
    final without = base.where((w) => w.id != _draggingWorker!.id).toList();
    final orig    = base.indexWhere((w) => w.id == _draggingWorker!.id);
    // orig == -1 means the worker was already moved to a team by optimistic setState
    // while _draggingWorker is still set — no placeholder needed, cards fill gap naturally.
    if (orig < 0) return without;
    final slot    = _noTeamInsertSlot >= 0
        ? _noTeamInsertSlot.clamp(0, without.length)
        : orig.clamp(0, without.length);
    without.insert(slot, _draggingWorker!);
    return without;
  }

  /// Builds the displayed member list for [teamId] with a gap placeholder when
  /// dragging from that team and the ghost is over the same team box.
  List<Worker> _buildDisplayedTeamMembers(String teamId) {
    final base = _getTeamMembers(teamId);
    if (_draggingWorker == null || _draggingFromTeamId != teamId) return base;
    final without = base.where((w) => w.id != _draggingWorker!.id).toList();
    // Ghost over this team → show gap at the computed slot (or orig if not yet computed)
    if (_hoveredTeamId == teamId) {
      final orig = base.indexWhere((w) => w.id == _draggingWorker!.id);
      final slot = _teamInsertSlot >= 0 ? _teamInsertSlot : orig;
      without.insert(slot.clamp(0, without.length), _draggingWorker!);
      return without;
    }
    // Ghost outside team → return without (no gap, no empty slot).
    // The _WorkerDragCell element is kept alive via the Offstage widget in build()
    // using _getTeamMemberWidgetKey (stable GlobalKey), so the drag doesn't break.
    return without;
  }

  /// Reorders [worker] within [teamId] to [displayedSlot] (index in the without-worker list).
  void _applyIntraTeamReorder(Worker worker, String teamId, int displayedSlot) {
    setState(() {
      final members = _getTeamMembers(teamId);
      final without = members.where((w) => w.id != worker.id).toList();
      final slot    = displayedSlot.clamp(0, without.length);
      final wi      = _workers.indexWhere((w) => w.id == worker.id);
      if (wi < 0) return;
      _workers.removeAt(wi);
      if (slot >= without.length) {
        final li = without.isNotEmpty ? _workers.indexWhere((w) => w.id == without.last.id) : -1;
        _workers.insert(li >= 0 ? li + 1 : _workers.length, worker);
      } else {
        final ai = _workers.indexWhere((w) => w.id == without[slot].id);
        _workers.insert(ai >= 0 ? ai : _workers.length, worker);
      }
    });
    AppDatabase.instance.persistWorkerOrder(_workers.toList());
  }

  // ── Drag: pointer tracking ─────────────────────────────────────────────────
  /// Main state update called on every pointer move during a worker drag.
  /// Computes [_noTeamInsertSlot], [_hoveredWorker], and [_hoveredTeamId]
  /// from the ghost center position — no per-card GlobalKey lookups needed.
  void _updateDragState(Offset pointer) {
    _lastPointerPos = pointer;
    if (_draggingWorker == null && _draggingTeam == null) return;

    // ── Closed-team drag: track insert slot + ghost-center-based merge target ─
    if (_draggingTeam != null) {
      final box = _closedTeamGridKey.currentContext?.findRenderObject() as RenderBox?;

      int    newSlot     = _closedTeamInsertSlot; // default: keep last valid
      Team?  newHovMerge;

      if (box != null && box.hasSize && box.attached) {
        const cols    = 3;
        const spacing = 6.0;
        final cellW = (box.size.width - spacing * (cols - 1)) / cols;
        final cellH = cellW * 128.0 / 90.0;
        final ghostCenter = Offset(
          pointer.dx - _dragOffset.dx + cellW / 2,
          pointer.dy - _dragOffset.dy + cellH / 2,
        );
        final local = box.globalToLocal(ghostCenter);

        // Slot: position in displayed list where ghost center lands
        if (local.dy > -cellH && local.dx > -cellW && local.dx < box.size.width + cellW) {
          final col = (local.dx / (cellW + spacing)).floor().clamp(0, cols - 1);
          final row = max(0, (local.dy / (cellH + spacing)).floor());
          final wo  = _closedTeamBase().where((t) => t.id != _draggingTeam!.id).toList();
          newSlot = (row * cols + col).clamp(0, wo.length);
        }

        // Merge target: which other closed card does the ghost RECT overlap?
        // Uses ghost rect intersection (any overlap triggers) — identical to worker hover.
        final ghostGlobalTL = Offset(pointer.dx - _dragOffset.dx, pointer.dy - _dragOffset.dy);
        final ghostRect = ghostGlobalTL & Size(cellW, cellH);
        for (final t in _closedTeamBase()) {
          if (t.id == _draggingTeam!.id) continue;
          final tbox = _teamBoxKeys[t.id]?.currentContext?.findRenderObject() as RenderBox?;
          if (tbox == null || !tbox.hasSize || !tbox.attached) continue;
          Rect r;
          try { r = tbox.localToGlobal(Offset.zero) & tbox.size; } catch (_) { continue; }
          if (!ghostRect.intersect(r).isEmpty) { newHovMerge = t; break; }
        }
      }

      final changed = newSlot != _closedTeamInsertSlot || newHovMerge?.id != _hoveredMergeTeam?.id;
      if (changed) {
        DebugConsole.log(
          'TEAM slot $newSlot  merge=${newHovMerge?.name ?? "-"}',
        );
        _closedTeamInsertSlot = newSlot;
        _hoveredMergeTeam     = newHovMerge;
        _dragNotifier.value   = _DragPointerState(
          noTeamSlot:          _noTeamInsertSlot,
          teamSlot:            _teamInsertSlot,
          hoveredTeamId:       _hoveredTeamId,
          hoveredWorkerId:     _hoveredWorker?.id,
          closedTeamSlot:      newSlot,
          hoveredMergeTeamId:  newHovMerge?.id,
        );
      }
      return;
    }

    // 1. Team box hover — use ghost CENTER (not raw pointer) so the card can be
    //    highlighted approaching from any direction, matching no-team worker hover.
    //    Ghost size = dragged worker card: cellW × 135. We compute cellW from the
    //    no-team grid width (same grid spacing / column count as team grids).
    const workerCellH = 135.0;
    final ntBox = _noTeamGridKey.currentContext?.findRenderObject() as RenderBox?;
    final gCellW = (ntBox != null && ntBox.hasSize)
        ? (ntBox.size.width - 6.0 * 2) / 3
        : 90.0;
    final workerGhostCenter = Offset(
      pointer.dx - _dragOffset.dx + gCellW / 2,
      pointer.dy - _dragOffset.dy + workerCellH / 2,
    );
    String? newHovTeam;
    for (final t in _teams) {
      final tbox = _teamBoxKeys[t.id]?.currentContext?.findRenderObject() as RenderBox?;
      if (tbox == null || !tbox.hasSize || !tbox.attached) continue;
      Rect r;
      try { r = tbox.localToGlobal(Offset.zero) & tbox.size; } catch (_) { continue; }
      if (r.contains(workerGhostCenter)) { newHovTeam = t.id; break; }
    }

    // 2a. Intra-team insert slot (only when dragging from a team over the SAME team)
    int newTeamSlot = -1;
    if (newHovTeam != null && newHovTeam == _draggingFromTeamId) {
      final gridBox = _teamGridKeys[newHovTeam]?.currentContext?.findRenderObject() as RenderBox?;
      if (gridBox != null && gridBox.hasSize && gridBox.attached) {
        const cols    = 3;
        const spacing = 6.0;
        const cellH   = 135.0;
        final cellW   = (gridBox.size.width - spacing * (cols - 1)) / cols;
        final ghostCenter = Offset(
          pointer.dx - _dragOffset.dx + cellW / 2,
          pointer.dy - _dragOffset.dy + cellH / 2,
        );
        final local = gridBox.globalToLocal(ghostCenter);
        if (local.dy > -cellH && local.dx > -cellW && local.dx < gridBox.size.width + cellW) {
          final col  = (local.dx / (cellW + spacing)).floor().clamp(0, cols - 1);
          final row  = max(0, (local.dy / (cellH + spacing)).floor());
          final members = _getTeamMembers(newHovTeam!);
          final wo      = members.where((w) => w.id != _draggingWorker!.id).toList();
          newTeamSlot   = (row * cols + col).clamp(0, wo.length);
        }
      }
    }

    // 2b. No-team insert slot + hovered worker
    //
    // The ghost overlapping any card triggers team-create on drop.
    // The gap always follows the ghost center freely.
    int     newSlot = -1;
    Worker? newHovW;

    if (newHovTeam == null) {
      final box = _noTeamGridKey.currentContext?.findRenderObject() as RenderBox?;
      if (box != null && box.hasSize) {
        const cols    = 3;
        const spacing = 6.0;
        const cellH   = 135.0;
        final cellW   = (box.size.width - spacing * (cols - 1)) / cols;
        final cellArea = cellW * cellH;

        // Ghost center in global coords (ghost top-left = pointer - _dragOffset)
        final ghostCenter = Offset(
          pointer.dx - _dragOffset.dx + cellW / 2,
          pointer.dy - _dragOffset.dy + cellH / 2,
        );
        final local = box.globalToLocal(ghostCenter);
        // Ghost top-left in grid-local coords (for overlap rect)
        final ghostLocalTL = local - Offset(cellW / 2, cellH / 2);
        final ghostRect    = ghostLocalTL & Size(cellW, cellH);

        if (local.dy > -cellH && local.dx > -cellW && local.dx < box.size.width + cellW) {
          final col  = (local.dx / (cellW + spacing)).floor().clamp(0, cols - 1);
          final row  = max(0, (local.dy / (cellH + spacing)).floor());
          final base = _noTeamBase();
          final wo   = _draggingFromTeamId == null
              ? base.where((w) => w.id != _draggingWorker!.id).toList()
              : List<Worker>.from(base);
          final origSlot = _draggingFromTeamId == null
              ? base.indexWhere((w) => w.id == _draggingWorker!.id).clamp(0, wo.length)
              : 0;
          newSlot = (row * cols + col).clamp(0, wo.length);

          // Find which card the ghost overlaps most (using current slot for overlap list)
          final currentSlot = _noTeamInsertSlot >= 0 ? _noTeamInsertSlot : origSlot;
          final overlapList = List<Worker>.from(wo);
          overlapList.insert(currentSlot.clamp(0, overlapList.length), _draggingWorker!);

          double maxOverlapPct = 0;
          for (int i = 0; i < overlapList.length; i++) {
            final w = overlapList[i];
            if (w.id == _draggingWorker!.id) continue;
            final iCol = i % cols;
            final iRow = i ~/ cols;
            final cardRect = Rect.fromLTWH(
              iCol * (cellW + spacing),
              iRow * (cellH + spacing),
              cellW, cellH,
            );
            final inter = ghostRect.intersect(cardRect);
            if (!inter.isEmpty) {
              final pct = (inter.width * inter.height) / cellArea;
              if (pct > maxOverlapPct) { maxOverlapPct = pct; newHovW = w; }
            }
          }
        }
      }
    }

    // 3. Batch setState only when something changed; throttle to once per frame
    //    to prevent 60+ consecutive rebuilds per second during rapid pointer moves.
    final changed = newSlot != _noTeamInsertSlot ||
        newTeamSlot != _teamInsertSlot ||
        newHovW?.id != _hoveredWorker?.id ||
        newHovTeam != _hoveredTeamId;
    if (changed) {
      if (newHovW?.id != _hoveredWorker?.id) {
        if (newHovW != null) {
          DebugConsole.log('HOVER  "${newHovW.name}"  slot=$newSlot');
        } else if (_hoveredWorker != null) {
          DebugConsole.log('HOVER  off  slot=$newSlot');
        }
      }
      _noTeamInsertSlot = newSlot;
      _teamInsertSlot   = newTeamSlot;
      _hoveredWorker    = newHovW;
      _hoveredTeamId    = newHovTeam;
      // Always update notifier so the no-team grid VLB gets fresh hoveredWorkerId
      // (needed for the teal highlight when a team worker hovers a no-team card).
      _dragNotifier.value = _DragPointerState(
        noTeamSlot:         newSlot,
        teamSlot:           newTeamSlot,
        hoveredTeamId:      newHovTeam,
        hoveredWorkerId:    newHovW?.id,
        closedTeamSlot:     _closedTeamInsertSlot,
        hoveredMergeTeamId: _hoveredMergeTeam?.id,
      );
      if (_draggingFromTeamId != null) {
        // Team drag: Offstage/GlobalKey movement must be atomic with TeamBigBox
        // rebuild → use setState so root build runs and both update in same pass.
        setState(() {});
      }
    }
  }

  // ── Drag: offset helper ────────────────────────────────────────────────────
  Offset _computeDragOffset(GlobalKey key) {
    try {
      final box = key.currentContext?.findRenderObject() as RenderBox?;
      if (box != null && box.hasSize && box.attached) {
        return _lastPointerPos - box.localToGlobal(Offset.zero);
      }
    } catch (_) {}
    return const Offset(45, 67);
  }

  // ── Drag: no-team worker handlers ──────────────────────────────────────────
  void _onNoTeamDragStarted(Worker worker) {
    _dragOffset = _computeDragOffset(_getNoTeamCellKey(worker.id));
    final base  = _noTeamBase();
    final orig  = base.indexWhere((w) => w.id == worker.id);
    DebugConsole.log('DRAG START  "${worker.name}"  slot=$orig  (no-team)');
    setState(() {
      _draggingWorker     = worker;
      _draggingFromTeamId = null;
      _dragAccepted       = false;
      _noTeamInsertSlot   = orig.clamp(0, max(0, base.length - 1));
      _teamInsertSlot     = -1;
      _hoveredWorker      = null;
      _hoveredTeamId      = null;
    });
  }

  void _onNoTeamDragEnd(DraggableDetails details, Worker worker) {
    final slot     = _noTeamInsertSlot;
    final hov      = _hoveredWorker;
    final hovTeam  = _hoveredTeamId;
    final accepted = _dragAccepted;

    DebugConsole.log(
      'DRAG END    "${worker.name}"  slot=$slot  '
      'hov=${hov?.name ?? "-"}  hovTeam=${hovTeam ?? "-"}  accepted=$accepted',
    );

    setState(() {
      _draggingWorker     = null;
      _draggingFromTeamId = null;
      _noTeamInsertSlot   = -1;
      _teamInsertSlot     = -1;
      _hoveredWorker      = null;
      _hoveredTeamId      = null;
      _dragAccepted       = false;
    });
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) _reload();
    });

    if (accepted) { DebugConsole.log('  → DragTarget handled'); return; }

    if (hovTeam != null && _workerTeamMap[worker.id] != hovTeam) {
      DebugConsole.log('  → ADD TO TEAM $hovTeam');
      _onWorkerDrop(worker, hovTeam);
      return;
    }

    // Team-create if ghost overlapped a card at drop.
    // Apply reorder first so the dropped card slides into the gap slot — both cards
    // stay visible while the popup is open. On OK _reload() removes them; on Cancel
    // the layout stays as-is (dropped card at slot, target card at its position).
    if (hov != null) {
      DebugConsole.log('  → TEAM CREATE  "${worker.name}" + "${hov.name}"  slot=$slot');
      if (slot >= 0) _applyNoTeamReorder(worker, null, slot);
      _createTeamFromWorkerDrop(worker, hov);
      return;
    }

    if (slot < 0) { DebugConsole.log('  → SNAP BACK (slot<0)'); return; }
    DebugConsole.log('  → REORDER to slot $slot');
    _applyNoTeamReorder(worker, null, slot);
  }

  // ── Drag: team worker handlers ─────────────────────────────────────────────
  void _onTeamWorkerDragStarted(Worker worker, String teamId) {
    _dragOffset = _computeDragOffset(_getTeamCellKey(worker.id));
    final members = _getTeamMembers(teamId);
    final orig = members.indexWhere((w) => w.id == worker.id);
    DebugConsole.log('DRAG START  "${worker.name}"  from team=$teamId  orig=$orig');
    setState(() {
      _draggingWorker     = worker;
      _draggingFromTeamId = teamId;
      _dragAccepted       = false;
      _noTeamInsertSlot   = -1;
      _hoveredWorker      = null;
      // Ghost starts inside the source team → maintain the gap at original slot
      // from the very first frame, preventing the "right card snaps to slot" flash.
      _hoveredTeamId      = teamId;
      _teamInsertSlot     = orig.clamp(0, max(0, members.length - 1));
    });
  }

  void _onTeamWorkerDragEnd(DraggableDetails details, Worker worker, String teamId) {
    final slot       = _noTeamInsertSlot;
    final teamSlot   = _teamInsertSlot;   // capture before clear
    final hov        = _hoveredWorker;
    final hovTeam    = _hoveredTeamId;
    final accepted   = _dragAccepted;

    DebugConsole.log(
      'DRAG END    "${worker.name}"  fromTeam=$teamId  slot=$slot  teamSlot=$teamSlot  '
      'hov=${hov?.name ?? "-"}  hovTeam=${hovTeam ?? "-"}  accepted=$accepted',
    );

    setState(() {
      _draggingWorker     = null;
      _draggingFromTeamId = null;
      _noTeamInsertSlot   = -1;
      _teamInsertSlot     = -1;
      _hoveredWorker      = null;
      _hoveredTeamId      = null;
      _dragAccepted       = false;
    });
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) _reload();
    });

    if (accepted) { DebugConsole.log('  → DragTarget handled'); return; }

    if (hovTeam != null && hovTeam != teamId) {
      DebugConsole.log('  → MOVE TO TEAM $hovTeam');
      _onWorkerDrop(worker, hovTeam);
      return;
    }

    // Intra-team reorder: ghost dropped inside the source team box.
    // Guard: also check that the POINTER itself is inside the team box.
    // If pointer is in the padding gap between boxes, ghost center may still
    // be inside the source team (due to drag offset), causing a false reorder
    // instead of letting the worker leave the team.
    if (hovTeam == teamId) {
      bool pointerInTeam = false;
      try {
        final tbox = _teamBoxKeys[teamId]?.currentContext?.findRenderObject() as RenderBox?;
        if (tbox != null && tbox.hasSize && tbox.attached) {
          pointerInTeam = (tbox.localToGlobal(Offset.zero) & tbox.size).contains(_lastPointerPos);
        }
      } catch (_) {}
      if (pointerInTeam) {
        final effectiveSlot = teamSlot >= 0 ? teamSlot : 0;
        DebugConsole.log('  → INTRA-TEAM REORDER  slot=$effectiveSlot');
        _applyIntraTeamReorder(worker, teamId, effectiveSlot);
        return;
      }
      DebugConsole.log('  → GHOST IN TEAM BUT POINTER IN GAP → leave team');
    }

    // At this point the worker is leaving the team regardless of popup result.
    // Move to no-team at the drop slot immediately (fire & forget async DB).
    final dropSlot = slot >= 0 ? slot : _noTeamBase().length;

    if (hov != null) {
      DebugConsole.log('  → TEAM CREATE  "${worker.name}" + "${hov.name}"  slot=$dropSlot');
      // Apply cross-grid reorder now so both cards are visible in no-team during popup.
      // Cancel keeps the worker in no-team at this slot; OK creates the team.
      _performCrossGridDrop(worker, teamId, dropSlot);
      _createTeamFromWorkerDrop(worker, hov);
      return;
    }

    DebugConsole.log('  → MOVE TO NO-TEAM  slot=$dropSlot');
    _performCrossGridDrop(worker, teamId, dropSlot);
  }

  void _onTeamMemberAccept(Worker dropped, Worker target, String teamId) {
    // Intra-team drag: gap animation handles reorder via _onTeamWorkerDragEnd.
    // Do NOT set _dragAccepted so that _onTeamWorkerDragEnd can apply the gap slot.
    if (_workerTeamMap[dropped.id] == teamId) return;
    // Cross-grid or cross-team → add to team
    _dragAccepted = true;
    _onWorkerDrop(dropped, teamId);
  }

  // ── Drag: reorder logic ────────────────────────────────────────────────────
  /// Applies a reorder of [worker] to position [displayedSlot] in the no-team list.
  /// [fromTeamId] non-null = worker is coming from a team (cross-grid).
  void _applyNoTeamReorder(Worker worker, String? fromTeamId, int displayedSlot) {
    setState(() {
      if (fromTeamId != null) _workerTeamMap.remove(worker.id);

      // Use id-based lookup to avoid object-identity issues after any list rebuild
      final wi = _workers.indexWhere((w) => w.id == worker.id);
      if (wi < 0) return;
      _workers.removeAt(wi);

      // After removal, compute current no-team list (worker is gone)
      final noTeamNow = _workers.where((w) => !_workerTeamMap.containsKey(w.id)).toList();
      final insertAt  = displayedSlot.clamp(0, noTeamNow.length);

      if (insertAt >= noTeamNow.length) {
        // After last no-team worker
        if (noTeamNow.isNotEmpty) {
          final li = _workers.indexOf(noTeamNow.last);
          _workers.insert(li >= 0 ? li + 1 : _workers.length, worker);
        } else {
          _workers.add(worker);
        }
      } else {
        final anchor = noTeamNow[insertAt];
        final ai     = _workers.indexOf(anchor);
        _workers.insert(ai >= 0 ? ai : _workers.length, worker);
      }
    });
    AppDatabase.instance.persistWorkerOrder(_workers.toList());
  }

  Future<void> _performCrossGridDrop(Worker worker, String fromTeamId, int slot) async {
    final sw = Stopwatch()..start();
    DebugConsole.log('crossDrop START  worker=${worker.name}  from=$fromTeamId  slot=$slot');

    // ── Check dissolve BEFORE any setState ───────────────────────────
    // Read remaining members now (worker still in team map at this point).
    final remaining = _workers
        .where((w) => _workerTeamMap[w.id] == fromTeamId && w.id != worker.id)
        .toList();
    final willDissolve = remaining.length <= 1;
    DebugConsole.log('crossDrop  remaining=${remaining.length}  willDissolve=$willDissolve  t=${sw.elapsedMilliseconds}ms');

    // ── Optimistic UI update — egyetlen setState ──────────────────────
    setState(() {
      // 1. Remove worker from team mapping
      _workerTeamMap.remove(worker.id);

      if (willDissolve) {
        // 2a. Dissolve: remove last member from team too
        if (remaining.length == 1) _workerTeamMap.remove(remaining.first.id);
        _teams.removeWhere((t) => t.id == fromTeamId);
        _collapsedTeams.remove(fromTeamId);

        // 2b. Both workers go to the END of _workers (dragged first, then last member)
        _workers.removeWhere((w) => w.id == worker.id || (remaining.isNotEmpty && w.id == remaining.first.id));
        _workers.add(worker);
        if (remaining.isNotEmpty) _workers.add(remaining.first);
      } else {
        // 3. Normal cross-drop: place dragged worker at slot in no-team list
        final noTeamNow = _workers.where((w) => !_workerTeamMap.containsKey(w.id) && w.id != worker.id).toList();
        final wi = _workers.indexWhere((w) => w.id == worker.id);
        if (wi >= 0) _workers.removeAt(wi);
        final insertAt = slot.clamp(0, noTeamNow.length);
        if (insertAt >= noTeamNow.length) {
          final lastNoTeam = noTeamNow.isNotEmpty ? _workers.lastIndexWhere((w) => !_workerTeamMap.containsKey(w.id)) : -1;
          _workers.insert(lastNoTeam >= 0 ? lastNoTeam + 1 : _workers.length, worker);
        } else {
          final ai = _workers.indexWhere((w) => w.id == noTeamNow[insertAt].id);
          _workers.insert(ai >= 0 ? ai : _workers.length, worker);
        }
      }
    });
    DebugConsole.log('crossDrop optimistic setState done  t=${sw.elapsedMilliseconds}ms');

    // ── Batch DB mentés — egyetlen _save() ───────────────────────────
    final swDb = Stopwatch()..start();
    await AppDatabase.instance.removeWorkerFromTeam(
      worker.id,
      fromTeamId,
      workerOrder: _workers.toList(),
    );
    DebugConsole.log('crossDrop DB save done  dbMs=${swDb.elapsedMilliseconds}ms  totalMs=${sw.elapsedMilliseconds}ms  dissolved=$willDissolve');

    _reload();
    DebugConsole.log('crossDrop _reload done  totalMs=${sw.elapsedMilliseconds}ms');
  }

  // ── Team reorder ───────────────────────────────────────────────────────────
  void _swapTeams(Team a, Team b) {
    setState(() {
      final i = _teams.indexOf(a);
      final j = _teams.indexOf(b);
      if (i >= 0 && j >= 0) { final tmp = _teams[i]; _teams[i] = _teams[j]; _teams[j] = tmp; }
    });
    AppDatabase.instance.persistTeamOrder(_teams);
  }

  // ── Closed-team drag: gap-animation reorder ───────────────────────────────
  List<Team> _closedTeamBase() =>
      _teams.where((t) => _collapsedTeams.contains(t.id)).toList();

  List<Team> _buildDisplayedClosedTeams() {
    final base = _closedTeamBase();
    if (_draggingTeam == null) return base;
    final without = base.where((t) => t.id != _draggingTeam!.id).toList();
    final orig    = base.indexWhere((t) => t.id == _draggingTeam!.id);
    final slot    = _closedTeamInsertSlot >= 0
        ? _closedTeamInsertSlot.clamp(0, without.length)
        : orig.clamp(0, without.length);
    without.insert(slot, _draggingTeam!);
    return without;
  }

  void _onClosedTeamDragStarted(Team team) {
    _dragOffset = _computeDragOffset(_getTeamBoxKey(team.id));
    final base = _closedTeamBase();
    final orig = base.indexWhere((t) => t.id == team.id);
    DebugConsole.log('TEAM DRAG START  "${team.name}"  orig=$orig  offset=$_dragOffset');
    setState(() {
      _draggingTeam         = team;
      _closedTeamInsertSlot = orig.clamp(0, max(0, base.length - 1));
    });
  }

  void _onClosedTeamDragEnd(DraggableDetails details, Team team) {
    final slot        = _closedTeamInsertSlot;
    final mergeTarget = _hoveredMergeTeam;
    // Check existence before clearing (DragTarget<Team> inside the card may have
    // already triggered a pointer-based merge → _reload() removed the team).
    final stillExists = _closedTeamBase().any((t) => t.id == team.id);
    DebugConsole.log(
      'TEAM DRAG END  "${team.name}"  slot=$slot  '
      'merge=${mergeTarget?.name ?? "-"}  stillExists=$stillExists',
    );
    // Atomically clear drag state + apply reorder (avoids intermediate rebuild).
    setState(() {
      _draggingTeam         = null;
      _closedTeamInsertSlot = -1;
      _hoveredMergeTeam     = null;
      if (stillExists && mergeTarget == null && slot >= 0) {
        _applyClosedTeamReorderSync(team, slot);
      }
    });
    if (stillExists && mergeTarget == null && slot >= 0) {
      AppDatabase.instance.persistTeamOrder(_teams);
    }
    // Ghost-center merge: DragTarget didn't fire (pointer was outside the target
    // card), but the ghost was visually over it → merge now.
    if (stillExists && mergeTarget != null) {
      DebugConsole.log('  → GHOST MERGE  "${team.name}" into "${mergeTarget.name}"');
      _mergeTeams(team, mergeTarget);
    }
  }

  // Called INSIDE a setState lambda — no nested setState.
  void _applyClosedTeamReorderSync(Team team, int displayedSlot) {
    final base    = _closedTeamBase();
    final without = base.where((t) => t.id != team.id).toList();
    final slot    = displayedSlot.clamp(0, without.length);
    final ti = _teams.indexWhere((t) => t.id == team.id);
    if (ti < 0) {
      DebugConsole.log('  REORDER SKIP: team not in _teams!');
      return;
    }
    _teams.removeAt(ti);
    if (slot >= without.length) {
      if (without.isNotEmpty) {
        final li = _teams.indexWhere((t) => t.id == without.last.id);
        _teams.insert(li >= 0 ? li + 1 : _teams.length, team);
      } else {
        _teams.add(team);
      }
    } else {
      final anchor = without[slot];
      final ai = _teams.indexWhere((t) => t.id == anchor.id);
      _teams.insert(ai >= 0 ? ai : _teams.length, team);
    }
    DebugConsole.log('  REORDER → slot=$slot  new order: ${_closedTeamBase().map((t) => t.name).join(", ")}');
  }

  void _applyClosedTeamReorder(Team team, int displayedSlot) {
    setState(() => _applyClosedTeamReorderSync(team, displayedSlot));
  }

  void _onOpenTeamReorder(int oldIdx, int newIdx, List<Team> snapshot) {
    setState(() {
      if (newIdx > oldIdx) newIdx--;
      final t  = snapshot[oldIdx];
      final wo = snapshot.where((x) => x.id != t.id).toList();
      _teams.removeWhere((x) => x.id == t.id);
      final ins = newIdx.clamp(0, wo.length);
      if (ins >= wo.length) {
        _teams.add(t);
      } else {
        final ti = _teams.indexOf(wo[ins]);
        _teams.insert(ti >= 0 ? ti : _teams.length, t);
      }
    });
    AppDatabase.instance.persistTeamOrder(_teams);
  }

  // ── Search result: team box (same design as _TeamBigBox) ───────────────────
  Widget _buildSearchTeamBox(Team team, List<Worker> workers, String keyPrefix) {
    final grad = getTeamGradient(team.colorSlot);
    return Container(
      margin: const EdgeInsets.only(bottom: 8),
      decoration: BoxDecoration(
        color: grad[0].withOpacity(0.10),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: grad[0].withOpacity(0.25)),
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
          decoration: BoxDecoration(
            gradient: LinearGradient(colors: grad, begin: Alignment.topLeft, end: Alignment.bottomRight),
          ),
          child: Row(children: [
            const Icon(Icons.people, size: 18, color: Colors.white),
            const SizedBox(width: 8),
            Expanded(child: Text(team.name,
                style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: Colors.white),
                maxLines: 1, overflow: TextOverflow.ellipsis)),
            Text('${workers.length} fő',
                style: const TextStyle(fontSize: 11, color: Colors.white70)),
          ]),
        ),
        Padding(
          padding: const EdgeInsets.all(8),
          // Hybrid CustomPaint grid: single painter draws all cards,
          // thin GestureDetector overlays handle tap interaction.
          child: LayoutBuilder(
            builder: (ctx2, box) {
              const cols    = 3;
              const spacing = 6.0;
              const cellH   = 135.0;
              final cellW   = (box.maxWidth - spacing * (cols - 1)) / cols;
              final rowCount = (workers.length / cols).ceil();
              final totalH   = rowCount > 0
                  ? rowCount * (cellH + spacing) - spacing
                  : 0.0;

              final cardData = workers.map((w) => WorkerCardData(
                id: w.id,
                name: w.name,
                gradient: getWorkerGradient(w.colorSlot),
                iconData: getIconData(w.iconSlot),
                hasPhoto: w.photoDataUrl != null,
              )).toList();

              return SizedBox(
                height: totalH,
                child: Stack(
                  children: [
                    Positioned.fill(
                      child: RepaintBoundary(
                        child: CustomPaint(
                          painter: WorkerGridPainter(
                            cards: cardData,
                            columns: cols,
                            cellWidth: cellW,
                            cellHeight: cellH,
                            spacing: spacing,
                          ),
                        ),
                      ),
                    ),
                    // Layer 2: Thin tap overlays
                    ...workers.asMap().entries.map((e) {
                      final i      = e.key;
                      final worker = e.value;
                      final left = (i % cols) * (cellW + spacing);
                      final top  = (i ~/ cols) * (cellH + spacing);
                      return Positioned(
                        key: ValueKey('$keyPrefix-${worker.id}'),
                        left: left, top: top,
                        width: cellW, height: cellH,
                        child: GestureDetector(
                          behavior: HitTestBehavior.translucent,
                          onTap: () => _openEditWorker(worker),
                          child: const SizedBox.expand(),
                        ),
                      );
                    }),
                  ],
                ),
              );
            },
          ),
        ),
      ]),
    );
  }

  // ── Search pill ────────────────────────────────────────────────────────────
  Widget _buildSearchPill() {
    final hasFilter = _skillFilters.isNotEmpty || _searchText.isNotEmpty;
    return AnimatedContainer(
      duration: const Duration(milliseconds: 200),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(30),
        boxShadow: const [BoxShadow(color: Color(0x1A000000), blurRadius: 8, offset: Offset(0, 2))],
        border: hasFilter
            ? Border.all(color: const Color(0xFF2ECDC4), width: 1.5)
            : Border.all(color: const Color(0xFFEEEEEE)),
      ),
      child: Row(children: [
        const Icon(Icons.search, size: 18, color: AppColors.textSecondary),
        const SizedBox(width: 8),
        Expanded(
          child: SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(children: [
              ..._skillFilters.map((s) => Padding(
                padding: const EdgeInsets.only(right: 6),
                child: _FilterPill(skill: s, onRemove: () => _toggleSkillFilter(s)),
              )),
              IntrinsicWidth(
                child: TextField(
                  controller: _searchCtrl,
                  style: const TextStyle(fontSize: 13),
                  // cursorOpacityAnimates: false stops the blink-fade loop —
                  // a known Flutter Web CPU hog that runs even while typing.
                  cursorOpacityAnimates: false,
                  decoration: InputDecoration(
                    hintText: _skillFilters.isEmpty ? 'Keresés...' : '',
                    hintStyle: const TextStyle(fontSize: 13, color: AppColors.textSecondary),
                    border: InputBorder.none,
                    isDense: true,
                    contentPadding: EdgeInsets.zero,
                  ),
                  onChanged: (v) {
                    // Debounce: cancel previous timer, start fresh 150ms window.
                    // The notifier (and VLB rebuild) only fires after typing pauses.
                    _searchDebounce?.cancel();
                    _searchDebounce = Timer(
                      const Duration(milliseconds: 150),
                      () => _searchText = v,
                    );
                  },
                ),
              ),
            ]),
          ),
        ),
        if (hasFilter) ...[
          const SizedBox(width: 8),
          GestureDetector(onTap: _clearFilters, child: const Icon(Icons.close, size: 18, color: AppColors.textSecondary)),
        ],
      ]),
    );
  }

  // ── Build ──────────────────────────────────────────────────────────────────
  @override
  Widget build(BuildContext context) {
    return Stack(children: [
      // Keeps the intra-team dragging worker's _WorkerDragCell element alive while the
      // ghost is outside its source team box. _getTeamMemberWidgetKey gives a STABLE
      // GlobalKey — the same object that the team GridView uses for this worker's cell.
      // Flutter MOVES the element between GridView ↔ Offstage without disposing it,
      // so the LongPressDraggable state (and onDragEnd) stays active throughout.
      if (_draggingFromTeamId != null &&
          _draggingWorker != null &&
          _hoveredTeamId != _draggingFromTeamId)
        Offstage(
          offstage: true,
          child: _WorkerDragCell(
            key: _getTeamMemberWidgetKey(_draggingWorker!.id),
            worker: _draggingWorker!,
            cellKey: _getTeamCellKey(_draggingWorker!.id),
            onEditWorker: _openEditWorker,
            onSkillFilter: _toggleSkillFilter,
            onDragStarted: () => _onTeamWorkerDragStarted(_draggingWorker!, _draggingFromTeamId!),
            onDragEnd: (d) => _onTeamWorkerDragEnd(d, _draggingWorker!, _draggingFromTeamId!),
          ),
        ),
      // VLB: typing writes only to _searchNotifier — this subtree rebuilds,
      // the root build() does NOT run, so drag grids/team boxes are untouched.
      ValueListenableBuilder<String>(
        valueListenable: _searchNotifier,
        builder: (_, __, ___) {
          final displayedNoTeam = _buildDisplayedNoTeam();
          final filtered        = _filteredWorkers;
          final fTeams          = _filteredTeams ?? [];
          return Listener(
        onPointerDown:   (e) => _lastPointerPos = e.position,
        onPointerMove:   (e) => _updateDragState(e.position),
        onPointerUp:     (_) {
          // Skip cleanup while dragging — onDragEnd captures state first, then clears.
          if (_draggingWorker != null) return;
          if (_hoveredTeamId != null || _hoveredWorker != null) {
            setState(() { _hoveredTeamId = null; _hoveredWorker = null; });
          }
        },
        onPointerCancel: (_) {
          setState(() {
            _draggingWorker        = null;
            _draggingFromTeamId    = null;
            _noTeamInsertSlot      = -1;
            _teamInsertSlot        = -1;
            _hoveredWorker         = null;
            _hoveredTeamId         = null;
            _dragAccepted          = false;
            _draggingTeam          = null;
            _closedTeamInsertSlot  = -1;
            _hoveredMergeTeam      = null;
          });
        },
        child: ListView(
          controller: _scrollController,
          padding: const EdgeInsets.fromLTRB(12, 70, 12, 100),
          children: [
            // ── Filtered view ─────────────────────────────────────────────
            if (filtered != null) ...[
              Builder(builder: (ctx) {
                final List<Widget> sections = [];
                final matchIds = fTeams.map((t) => t.id).toSet();

                // Teams matching search (full team box design)
                for (final t in fTeams) {
                  final members = _getTeamMembers(t.id);
                  sections.add(_buildSearchTeamBox(t, members, 'ft-${t.id}'));
                }

                // Workers from non-matching teams (box design, csak az egyező workerekkel)
                for (final t in _teams.where((t) => !matchIds.contains(t.id))) {
                  final matching = filtered.where((w) => _workerTeamMap[w.id] == t.id).toList();
                  if (matching.isEmpty) continue;
                  sections.add(_buildSearchTeamBox(t, matching, 'fm-${t.id}'));
                }

                // No-team filtered workers — külön szekció extra felső paddingal
                final ntf = filtered.where((w) => !_workerTeamMap.containsKey(w.id)).toList();
                if (ntf.isNotEmpty) {
                  final hasTeams = sections.isNotEmpty;
                  sections.add(Padding(
                    padding: EdgeInsets.only(top: hasTeams ? 8 : 0),
                    // Hybrid CustomPaint grid: single painter draws all cards,
                    // thin GestureDetector overlays handle tap interaction.
                    child: LayoutBuilder(
                      builder: (ctx3, box) {
                        const cols    = 3;
                        const spacing = 6.0;
                        const cellH   = 135.0;
                        final cellW   = (box.maxWidth - spacing * (cols - 1)) / cols;
                        final rowCount = (ntf.length / cols).ceil();
                        final totalH   = rowCount > 0
                            ? rowCount * (cellH + spacing) - spacing
                            : 0.0;

                        final cardData = ntf.map((w) => WorkerCardData(
                          id: w.id,
                          name: w.name,
                          gradient: getWorkerGradient(w.colorSlot),
                          iconData: getIconData(w.iconSlot),
                          hasPhoto: w.photoDataUrl != null,
                        )).toList();

                        return SizedBox(
                          height: totalH,
                          child: Stack(
                            children: [
                              Positioned.fill(
                                child: RepaintBoundary(
                                  child: CustomPaint(
                                    painter: WorkerGridPainter(
                                      cards: cardData,
                                      columns: cols,
                                      cellWidth: cellW,
                                      cellHeight: cellH,
                                      spacing: spacing,
                                    ),
                                  ),
                                ),
                              ),
                              // Layer 2: Thin tap overlays
                              ...ntf.asMap().entries.map((e) {
                                final i      = e.key;
                                final worker = e.value;
                                final left = (i % cols) * (cellW + spacing);
                                final top  = (i ~/ cols) * (cellH + spacing);
                                return Positioned(
                                  key: ValueKey('fnt-${worker.id}'),
                                  left: left, top: top,
                                  width: cellW, height: cellH,
                                  child: GestureDetector(
                                    behavior: HitTestBehavior.translucent,
                                    onTap: () => _openEditWorker(worker),
                                    child: const SizedBox.expand(),
                                  ),
                                );
                              }),
                            ],
                          ),
                        );
                      },
                    ),
                  ));
                }

                if (sections.isEmpty) {
                  return const Padding(
                    padding: EdgeInsets.only(top: 40),
                    child: Center(child: Text('Nincs találat',
                        style: TextStyle(color: AppColors.textSecondary, fontSize: 14))),
                  );
                }
                return Column(crossAxisAlignment: CrossAxisAlignment.start, children: sections);
              }),
            ] else ...[
              // ── Normal view ────────────────────────────────────────────
              Builder(builder: (ctx) {
                final closed = _teams.where((t) =>  _collapsedTeams.contains(t.id)).toList();
                final open   = _teams.where((t) => !_collapsedTeams.contains(t.id)).toList();
                return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [

                  // "Csapatok" section title — only when there are teams
                  if (_teams.isNotEmpty)
                    const Padding(
                      padding: EdgeInsets.only(top: 16, bottom: 8),
                      child: Text('Csapatok',
                          style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.textSecondary)),
                    ),

                  // Collapsed team cards — 3-column grid, gap-animation reorder
                  if (_closedTeamBase().isNotEmpty) ...[
                    Container(
                      key: _closedTeamGridKey,
                      child: ValueListenableBuilder<_DragPointerState>(
                        valueListenable: _dragNotifier,
                        builder: (ctx, ds, _) => LayoutBuilder(builder: (ctx2, box) {
                        const cols    = 3;
                        const spacing = 6.0;
                        final cellW = (box.maxWidth - spacing * (cols - 1)) / cols;
                        final cellH = cellW * 128.0 / 90.0;
                        final displayed = _buildDisplayedClosedTeams();
                        final rowCount  = (displayed.length / cols).ceil();
                        final totalH    = rowCount > 0
                            ? rowCount * (cellH + spacing) - spacing
                            : 0.0;
                        return SizedBox(
                          height: totalH,
                          child: Stack(
                            children: displayed.asMap().entries.map((e) {
                              final i    = e.key;
                              final team = e.value;
                              final left = (i % cols) * (cellW + spacing);
                              final top  = (i ~/ cols) * (cellH + spacing);
                              // IMPORTANT: _CollapsedTeamCard is ALWAYS kept in the
                              // tree — never replaced by SizedBox.shrink(). If we
                              // removed it during drag, Flutter would dispose the
                              // LongPressDraggable, cancelling the drag and leaving
                              // _draggingTeam set → gap stuck forever. The visual gap
                              // is provided by childWhenDragging: Opacity(0) inside
                              // _CollapsedTeamCard itself, matching the worker pattern.
                              return AnimatedPositioned(
                                key: ValueKey('ct-${team.id}'),
                                duration: const Duration(milliseconds: 200),
                                curve: Curves.easeOut,
                                left: left, top: top,
                                width: cellW, height: cellH,
                                // Plain Container carries the team box GlobalKey for
                                // bounds detection in _updateDragState. Using a plain
                                // Container (not AnimatedContainer) avoids the flash:
                                // if the same key were on _TeamBigBox's AnimatedContainer,
                                // Flutter would animate the decoration on open↔close.
                                child: Container(
                                  key: _getTeamBoxKey(team.id),
                                  child: DragTarget<Worker>(
                                    onWillAcceptWithDetails: (_) => true,
                                    onAcceptWithDetails: (d) {
                                      _dragAccepted = true;
                                      _onWorkerDrop(d.data, team.id);
                                    },
                                    builder: (_, wc, __) => _CollapsedTeamCard(
                                      key: ValueKey('ctc-${team.id}'),
                                      hovering: wc.isNotEmpty ||
                                          ds.hoveredTeamId == team.id ||
                                          ds.hoveredMergeTeamId == team.id,
                                      team: team,
                                      members: _getTeamMembers(team.id),
                                      onExpand: () { setState(() => _collapsedTeams.remove(team.id)); _persistTeamCollapsedState(); },
                                      onMergeInto: (src) => _mergeTeams(src, team),
                                      onWorkerDrop: (w) { _dragAccepted = true; _onWorkerDrop(w, team.id); },
                                      onDragStarted: () => _onClosedTeamDragStarted(team),
                                      onDragEnd: (d) => _onClosedTeamDragEnd(d, team),
                                    ),
                                  ),
                                ),
                              );
                            }).toList(),
                          ),
                        );
                      }),
                      ),
                    ),
                    if (open.isNotEmpty) const SizedBox(height: 12),
                  ],

                  // Open teams — ReorderableListView with drag handles
                  if (open.isNotEmpty)
                    ReorderableListView(
                      shrinkWrap: true,
                      physics: const NeverScrollableScrollPhysics(),
                      buildDefaultDragHandles: false,
                      proxyDecorator: (child, index, animation) => Material(
                        type: MaterialType.transparency,
                        child: child,
                      ),
                      onReorder: (o, n) => _onOpenTeamReorder(o, n, open),
                      children: open.map((t) => RepaintBoundary(
                        // Key a RepaintBoundary-n: ReorderableListView ezt látja reorderable itemnek.
                        // RepaintBoundary: Flutter GPU-textúraként cache-eli a _TeamBigBox-ot,
                        // így az első drag proxyDecorator Opacity compositing-ja is textúrát
                        // használ, nem re-raszterizál — megszünteti az első drag lagot.
                        key: ValueKey('ot-drop-${t.id}'),
                        child: Padding(
                        padding: const EdgeInsets.only(bottom: 12),
                        child: DragTarget<Worker>(
                          onWillAcceptWithDetails: (d) => _workerTeamMap[d.data.id] != t.id,
                          onAcceptWithDetails: (d) {
                            _dragAccepted = true;
                            _onWorkerDrop(d.data, t.id);
                          },
                          builder: (_, wc, __) {
                            final intraTeam = _draggingFromTeamId == t.id;
                            return _TeamBigBox(
                              key: ValueKey('ot-box-${t.id}'),
                              containerKey: _getTeamBoxKey(t.id),
                              gridKey: _getTeamGridKey(t.id),
                              team: t,
                              members: _buildDisplayedTeamMembers(t.id),
                              draggingWorker: intraTeam ? _draggingWorker : null,
                              isIntraTeamDrag: intraTeam,
                              memberWidgetKeyProvider: _getTeamMemberWidgetKey,
                              listIndex: open.indexOf(t),
                              hovering: wc.isNotEmpty || (_hoveredTeamId == t.id && _draggingFromTeamId != t.id),
                              onWorkerDrop: _onWorkerDrop,
                              onCollapse: () {
                                setState(() {
                                  _collapsedTeams.add(t.id);
                                  final idx = _teams.indexWhere((x) => x.id == t.id);
                                  if (idx >= 0 && idx < _teams.length - 1) {
                                    final team = _teams.removeAt(idx);
                                    _teams.add(team);
                                  }
                                });
                                _persistTeamCollapsedState();
                              },
                              onEditTeam: () => _editTeam(t),
                              onDeleteTeam: () => _deleteTeam(t),
                              onEditWorker: _openEditWorker,
                              onSkillFilter: _toggleSkillFilter,
                              onWorkerDragStarted: (w) => _onTeamWorkerDragStarted(w, t.id),
                              onWorkerDragEnd: (d, w) => _onTeamWorkerDragEnd(d, w, t.id),
                              onMemberAccept: (dropped, target) => _onTeamMemberAccept(dropped, target, t.id),
                              cellKeyProvider: _getTeamCellKey,
                            );
                          },
                        ),
                      ))).toList(),
                    ),
                ]);
              }),

              // ── Unassigned workers ───────────────────────────────────────
              if (displayedNoTeam.isNotEmpty) ...[
                Padding(
                  padding: const EdgeInsets.only(top: 16, bottom: 8),
                  child: Text('Munkavállalók',
                      style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.textSecondary)),
                ),
                // Hybrid CustomPaint grid: single painter draws all cards,
                // thin AnimatedPositioned overlay handles drag interaction.
                Container(
                  key: _noTeamGridKey,
                  child: ValueListenableBuilder<_DragPointerState>(
                    valueListenable: _dragNotifier,
                    builder: (ctx, ds, _) => LayoutBuilder(
                      builder: (ctx2, box) {
                        final displayedNt = _buildDisplayedNoTeam();
                        const cols    = 3;
                        const spacing = 6.0;
                        const cellH   = 135.0;
                        final cellW   = (box.maxWidth - spacing * (cols - 1)) / cols;
                        final rowCount = (displayedNt.length / cols).ceil();
                        final totalH   = rowCount > 0
                            ? rowCount * (cellH + spacing) - spacing
                            : 0.0;

                        // No viewport culling for this grid — it lives inside the
                        // BottomCard's IndexedStack where localToGlobal can return
                        // stale positions (inactive tab layout), causing the painter
                        // to skip all rows. The no-team grid is small enough to
                        // always render fully without performance issues.

                        final cardData = displayedNt.map((w) => WorkerCardData(
                          id: w.id,
                          name: w.name,
                          gradient: getWorkerGradient(w.colorSlot),
                          iconData: getIconData(w.iconSlot),
                          hasPhoto: w.photoDataUrl != null,
                        )).toList();

                        return SizedBox(
                          height: totalH,
                          child: Stack(
                            children: [
                              // Layer 1: Single CustomPaint — renders all rows (no culling)
                              Positioned.fill(
                                child: RepaintBoundary(
                                  child: CustomPaint(
                                    painter: WorkerGridPainter(
                                      cards: cardData,
                                      columns: cols,
                                      cellWidth: cellW,
                                      cellHeight: cellH,
                                      spacing: spacing,
                                      draggedId: _draggingWorker?.id,
                                      hoveredId: ds.hoveredWorkerId,
                                    ),
                                  ),
                                ),
                              ),
                              // Layer 2: Thin drag overlays — all cards (transparent, cheap)
                              ...displayedNt.asMap().entries.map((e) {
                                final i      = e.key;
                                final worker = e.value;
                                final isDragging = _draggingWorker?.id == worker.id;
                                final left = (i % cols) * (cellW + spacing);
                                final top  = (i ~/ cols) * (cellH + spacing);

                                if (isDragging && _draggingFromTeamId != null) {
                                  return AnimatedPositioned(
                                    key: ValueKey('nt-${worker.id}'),
                                    duration: const Duration(milliseconds: 200),
                                    curve: Curves.easeOut,
                                    left: left, top: top,
                                    width: cellW, height: cellH,
                                    child: const SizedBox(), // invisible placeholder
                                  );
                                }

                                return AnimatedPositioned(
                                  key: ValueKey('nt-${worker.id}'),
                                  duration: const Duration(milliseconds: 200),
                                  curve: Curves.easeOut,
                                  left: left, top: top,
                                  width: cellW, height: cellH,
                                  child: _WorkerDragCell(
                                    key: ValueKey('nt-cell-${worker.id}'),
                                    worker: worker,
                                    cellKey: _getNoTeamCellKey(worker.id),
                                    isHovered: false, // visual handled by painter
                                    onEditWorker: _openEditWorker,
                                    onSkillFilter: _toggleSkillFilter,
                                    onDragStarted: () => _onNoTeamDragStarted(worker),
                                    onDragEnd: (d) => _onNoTeamDragEnd(d, worker),
                                    useCustomPaint: true, // flag to skip WorkerCard rendering
                                  ),
                                );
                              }),
                            ],
                          ),
                        );
                      },
                    ),
                  ),
                ),
              ],

              if (_workers.isEmpty)
                Padding(
                  padding: const EdgeInsets.only(top: 60),
                  child: Center(child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(Icons.person_outline, size: 40, color: AppColors.textSecondary.withOpacity(0.4)),
                      const SizedBox(height: 12),
                      const Text(
                        'Hozz létre munkavállalókat\nés rendezd őket csapatokba',
                        textAlign: TextAlign.center,
                        style: TextStyle(color: AppColors.textSecondary, fontSize: 13, height: 1.5),
                      ),
                    ],
                  )),
                ),
            ],
          ],
        ),       // closes ListView
          );     // closes return Listener(
        },
      ),

      // Auto-scroll zones
      Positioned(top: 0, left: 0, right: 0,
          child: AutoScrollZone(scrollController: _scrollController, scrollUp: true)),
      Positioned(bottom: 0, left: 0, right: 0,
          child: AutoScrollZone(scrollController: _scrollController, scrollUp: false, height: 100)),

      // Top fade
      Positioned(top: -1, left: 0, right: 0,
          child: IgnorePointer(child: Container(height: 84,
            decoration: const BoxDecoration(gradient: LinearGradient(
              begin: Alignment.topCenter, end: Alignment.bottomCenter,
              colors: [Color(0xFFF5F5F5), Color(0x00F5F5F5)],
            ))))),

      // Bottom fade
      Positioned(bottom: 0, left: 0, right: 0,
          child: IgnorePointer(child: Container(height: 90,
            decoration: const BoxDecoration(gradient: LinearGradient(
              begin: Alignment.bottomCenter, end: Alignment.topCenter,
              colors: [Color(0xFFF5F5F5), Color(0x00F5F5F5)],
            ))))),

      // Floating search pill — own VLB so border/X updates without root rebuild
      Positioned(top: 13, left: 12, right: 12,
        child: ValueListenableBuilder<String>(
          valueListenable: _searchNotifier,
          builder: (_, __, ___) => _buildSearchPill(),
        ),
      ),

      // Add-worker button
      Positioned(right: 16, bottom: 16, child: _AddWorkerButton(onTap: _openAddWorker)),
    ]);
  }
}

// ─── Filter pill ──────────────────────────────────────────────────────────────
class _FilterPill extends StatelessWidget {
  final Skill skill;
  final VoidCallback onRemove;
  const _FilterPill({required this.skill, required this.onRemove});

  @override
  Widget build(BuildContext context) {
    final skillColor = getSkillColor(skill.colorSlot);
    final icon     = getIconData(skill.iconSlot);
    return Container(
      padding: const EdgeInsets.fromLTRB(8, 4, 4, 4),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(20),
        color: skillColor,
      ),
      child: Row(mainAxisSize: MainAxisSize.min, children: [
        Icon(icon, size: 11, color: Colors.white),
        const SizedBox(width: 4),
        Text(skill.name, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: Colors.white)),
        const SizedBox(width: 4),
        GestureDetector(onTap: onRemove, child: const Icon(Icons.close, size: 12, color: Colors.white70)),
      ]),
    );
  }
}

// ─── Animated add-worker button ───────────────────────────────────────────────
class _AddWorkerButton extends StatefulWidget {
  final VoidCallback onTap;
  const _AddWorkerButton({required this.onTap});
  @override
  State<_AddWorkerButton> createState() => _AddWorkerButtonState();
}

class _AddWorkerButtonState extends State<_AddWorkerButton> with SingleTickerProviderStateMixin {
  late AnimationController _ctrl;

  @override
  void initState() {
    super.initState();
    _ctrl = AnimationController(vsync: this, duration: const Duration(milliseconds: 1600))..repeat();
  }

  @override
  void dispose() { _ctrl.dispose(); super.dispose(); }

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: widget.onTap,
      child: Container(
        width: 54, height: 54,
        decoration: const BoxDecoration(
          shape: BoxShape.circle,
          boxShadow: [BoxShadow(color: Color(0x33000000), blurRadius: 8, offset: Offset(0, 3))],
        ),
        clipBehavior: Clip.antiAlias,
        child: Stack(alignment: Alignment.center, children: [
          AnimatedBuilder(
            animation: _ctrl,
            builder: (_, __) => Transform.rotate(
              angle: _ctrl.value * 2 * 3.14159,
              child: Transform.scale(scale: 1.5,
                child: Container(decoration: const BoxDecoration(
                  gradient: LinearGradient(
                    colors: [Color(0xFF2ECDC4), Color(0xFF29ABE2)],
                    begin: Alignment.topLeft, end: Alignment.bottomRight,
                  ),
                )),
              ),
            ),
          ),
          const Icon(Icons.add, size: 30, color: Colors.white),
        ]),
      ),
    );
  }
}
