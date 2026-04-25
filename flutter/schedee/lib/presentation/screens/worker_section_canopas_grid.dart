// INACTIVE — canopas animated_reorderable_list–based implementation.
// Kept as reference. The active implementation is in worker_section.dart.
// ignore_for_file: unused_element, dead_code
// ignore: unused_import
import 'dart:async';
import 'dart:math';
import 'package:flutter/material.dart';
import 'package:animated_reorderable_list/animated_reorderable_list.dart';
import 'package:animated_reorderable_list/src/component/drag_listener.dart';
import '../../core/database/app_database.dart';
import '../../core/models/worker.dart';
import '../../core/models/team.dart';
import '../../core/models/skill.dart';
import '../../core/utils/slot_manager.dart';
import '../../core/theme/app_colors.dart';
import '../widgets/worker_card.dart';
import 'add_worker_screen.dart';
import 'edit_worker_screen.dart';

// ─── Add Team Dialog ──────────────────────────────────────────────────────────
Future<void> _showAddTeamDialog(BuildContext context, VoidCallback onCreated) async {
  final nameCtrl = TextEditingController();
  int colorSlot = 0;
  await showDialog(
    context: context,
    builder: (ctx) => StatefulBuilder(
      builder: (ctx, setState) => AlertDialog(backgroundColor: Colors.white,
        title: const Text('Új csapat'),
        content: Column(mainAxisSize: MainAxisSize.min, children: [
          TextField(
            controller: nameCtrl,
            decoration: InputDecoration(
              hintText: 'Csapat neve',
              border: OutlineInputBorder(borderRadius: BorderRadius.circular(8)),
            ),
          ),
          const SizedBox(height: 12),
          Wrap(
            spacing: 6, runSpacing: 6,
            children: getAllTeamColorSlots().map((s) {
              final slot = s['slot'] as int;
              final colors = getTeamGradient(slot);
              final selected = colorSlot == slot;
              return GestureDetector(
                onTap: () => setState(() => colorSlot = slot),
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
          ),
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

// ─── Compact folder card (shared by teams, roles, shifts in collapsed state) ──
/// Full-width horizontal card shown when a folder box is collapsed.
/// Tap the folder icon at the left to expand back to box view.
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
      child: Row(
        children: [
          // Folder icon — tap to expand to box view
          GestureDetector(
            onTap: onExpand,
            child: const Padding(
              padding: EdgeInsets.symmetric(horizontal: 12),
              child: Icon(Icons.folder_outlined, size: 20, color: Color(0xFF2ECDC4)),
            ),
          ),
          // Gradient indicator circle with icon
          Container(
            width: 32, height: 32,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              gradient: LinearGradient(colors: colors, begin: Alignment.topLeft, end: Alignment.bottomRight),
            ),
            child: Center(child: Icon(icon, size: 15, color: Colors.white)),
          ),
          const SizedBox(width: 10),
          // Name + subtitle
          Expanded(
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(name,
                    style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: AppColors.text),
                    maxLines: 1, overflow: TextOverflow.ellipsis),
                Text(subtitle,
                    style: const TextStyle(fontSize: 11, color: AppColors.textSecondary)),
              ],
            ),
          ),
          // Drag handle (immediate drag to reorder)
          if (reorderIndex != null)
            ReorderableGridDragStartListener(
              index: reorderIndex!,
              child: Padding(
                padding: const EdgeInsets.only(right: 12, left: 4),
                child: _dragHandleLines(),
              ),
            )
          else
            Padding(
              padding: const EdgeInsets.only(right: 12),
              child: _dragHandleLines(),
            ),
        ],
      ),
    );
  }

  Widget _dragHandleLines() => Column(
    mainAxisAlignment: MainAxisAlignment.center,
    children: [
      _dragLine(), const SizedBox(height: 3),
      _dragLine(), const SizedBox(height: 3),
      _dragLine(),
    ],
  );

  Widget _dragLine() => Container(
    width: 16, height: 2,
    decoration: BoxDecoration(color: const Color(0xFFCCCCCC), borderRadius: BorderRadius.circular(1)),
  );
}


// ─── Proxy decorator for drag-reorder elevation effect ───────────────────────
// Must provide explicit size: WorkerCard uses width:double.infinity which crashes
// in Overlay (unconstrained) when longPressDraggable:true places feedback there.
Widget _proxyDecorator(Widget child, int index, Animation<double> animation) {
  return AnimatedBuilder(
    animation: animation,
    builder: (ctx, _) {
      final w = (MediaQuery.of(ctx).size.width - 24 - 12) / 3;
      return Material(
        elevation: 8 * animation.value,
        shadowColor: Colors.black38,
        borderRadius: BorderRadius.circular(10),
        color: Colors.transparent,
        child: SizedBox(
          width: w, height: 135,
          child: Opacity(opacity: 0.85, child: child),
        ),
      );
    },
  );
}

// ─── Auto-scroll zone for drag-n-drop ────────────────────────────────────────
/// Transparent overlay zone that auto-scrolls [scrollController] when any
/// draggable item is hovered over it. Used at top/bottom of scroll views.
class AutoScrollZone extends StatefulWidget {
  final ScrollController scrollController;
  final bool scrollUp;
  final double height;
  const AutoScrollZone({
    super.key,
    required this.scrollController,
    required this.scrollUp,
    this.height = 80,
  });

  @override
  State<AutoScrollZone> createState() => _AutoScrollZoneState();
}

class _AutoScrollZoneState extends State<AutoScrollZone> {
  Timer? _timer;
  bool _active = false;

  void _setActive(bool active) {
    if (_active == active) return;
    _active = active;
    _timer?.cancel();
    _timer = null;
    if (active) {
      _timer = Timer.periodic(const Duration(milliseconds: 16), (_) {
        if (!widget.scrollController.hasClients) return;
        final pos = widget.scrollController.position;
        final speed = widget.scrollUp ? -8.0 : 8.0;
        final newOffset = (pos.pixels + speed).clamp(0.0, pos.maxScrollExtent);
        widget.scrollController.jumpTo(newOffset);
      });
    }
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: widget.height,
      child: DragTarget<Object>(
        onWillAcceptWithDetails: (_) => false,
        builder: (ctx, candidateData, rejectedData) {
          final isHovered = rejectedData.isNotEmpty;
          if (isHovered != _active) {
            WidgetsBinding.instance.addPostFrameCallback((_) {
              if (mounted) _setActive(isHovered);
            });
          }
          return const SizedBox.expand();
        },
      ),
    );
  }
}

// ─── Team BigBox (expanded view with workers) ─────────────────────────────────
class _TeamBigBox extends StatelessWidget {
  final Team team;
  final List<Worker> members;
  final void Function(Worker, String?) onWorkerDrop;
  final VoidCallback onCollapse;
  final VoidCallback onEditTeam;
  final VoidCallback onDeleteTeam;
  final void Function(Worker) onEditWorker;
  final void Function(Skill)? onSkillFilter;
  final void Function(int, int)? onWorkerReorder;
  final int listIndex;
  final bool hovering;
  final void Function(Worker)? onWorkerDragStart;
  /// GlobalKey placed on the inner AnimatedContainer for hit-test lookup.
  final Key? containerKey;
  /// Optional key resolver so the parent can look up each member card's RenderBox.
  final GlobalKey Function(String workerId)? workerKeyForId;

  const _TeamBigBox({super.key,
    required this.team,
    required this.members,
    required this.onWorkerDrop,
    required this.onCollapse,
    required this.onEditTeam,
    required this.onDeleteTeam,
    required this.onEditWorker,
    required this.listIndex,
    this.onSkillFilter,
    this.onWorkerReorder,
    this.hovering = false,
    this.onWorkerDragStart,
    this.containerKey,
    this.workerKeyForId,
  });

  @override
  Widget build(BuildContext context) {
    final gradient = getTeamGradient(team.colorSlot);
    return AnimatedContainer(
      key: containerKey,
      duration: const Duration(milliseconds: 150),
      margin: const EdgeInsets.only(bottom: 12),
      decoration: BoxDecoration(
        color: gradient[0].withOpacity(0.10),
        borderRadius: BorderRadius.circular(12),
        border: hovering
            ? Border.all(color: const Color(0xFF2ECDC4), width: 2)
            : Border.all(color: gradient[0].withOpacity(0.25)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Header
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
            decoration: BoxDecoration(
              gradient: LinearGradient(colors: gradient, begin: Alignment.topLeft, end: Alignment.bottomRight),
              borderRadius: const BorderRadius.vertical(top: Radius.circular(12)),
            ),
            child: Row(
              children: [
                // Reorder drag handle
                ReorderableGridDragStartListener(
                  index: listIndex,
                  child: const Padding(
                    padding: EdgeInsets.only(right: 6),
                    child: Icon(Icons.drag_indicator, size: 18, color: Colors.white54),
                  ),
                ),
                const Icon(Icons.people, size: 18, color: Colors.white),
                const SizedBox(width: 8),
                Expanded(child: Text(team.name,
                    style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: Colors.white))),
                Text('${members.length} fő',
                    style: const TextStyle(fontSize: 12, color: Colors.white70)),
                const SizedBox(width: 8),
                GestureDetector(onTap: onEditTeam,
                    child: const Icon(Icons.edit_outlined, size: 16, color: Colors.white70)),
                const SizedBox(width: 8),
                GestureDetector(onTap: onDeleteTeam,
                    child: const Icon(Icons.delete_outline, size: 16, color: Colors.white70)),
                const SizedBox(width: 8),
                // Folder icon — tap to collapse to card view (RIGHT side)
                GestureDetector(
                  onTap: onCollapse,
                  behavior: HitTestBehavior.opaque,
                  child: const Padding(
                    padding: EdgeInsets.all(4),
                    child: Icon(Icons.folder_outlined, size: 16, color: Colors.white70),
                  ),
                ),
              ],
            ),
          ),
          // Workers grid
          if (members.isEmpty)
            const Padding(
              padding: EdgeInsets.all(20),
              child: Center(child: Text('Húzz ide munkavállalót',
                  style: TextStyle(color: AppColors.textSecondary, fontSize: 13))),
            )
          else
            Padding(
              padding: const EdgeInsets.all(8),
              child: _WorkerGrid(
                workers: members,
                onEditWorker: onEditWorker,
                onSkillFilter: onSkillFilter,
                onReorder: onWorkerReorder,
                onDragStart: (i) => onWorkerDragStart?.call(members[i]),
                longPressDraggable: true,
                keyForWorker: workerKeyForId,
              ),
            ),
        ],
      ),
    );
  }
}

// ─── Collapsed team card — grid card with colored header ─────────────────────
class _CollapsedTeamCard extends StatefulWidget {
  final Team team;
  final List<Worker> members;
  final VoidCallback onExpand;
  final void Function(Team source) onMergeInto;
  final void Function(Worker)? onWorkerDrop;
  final int listIndex;
  final bool hovering;
  final Key? containerKey;

  const _CollapsedTeamCard({super.key,
    required this.team,
    required this.members,
    required this.onExpand,
    required this.onMergeInto,
    required this.listIndex,
    this.onWorkerDrop,
    this.hovering = false,
    this.containerKey,
  });

  @override
  State<_CollapsedTeamCard> createState() => _CollapsedTeamCardState();
}

class _CollapsedTeamCardState extends State<_CollapsedTeamCard> {
  int _page = 0;

  int get _totalPages {
    if (widget.members.isEmpty) return 1;
    return ((widget.members.length + 8) ~/ 9).clamp(1, 999);
  }

  @override
  void didUpdateWidget(_CollapsedTeamCard oldWidget) {
    super.didUpdateWidget(oldWidget);
    final max = _totalPages - 1;
    if (_page > max) setState(() => _page = max);
  }

  Widget _buildTeamPage(List<Color> gradient) {
    return Center(
      child: Container(
        width: 48, height: 48,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          gradient: LinearGradient(colors: gradient, begin: Alignment.topLeft, end: Alignment.bottomRight),
        ),
        child: const Center(child: Icon(Icons.people, size: 22, color: Colors.white)),
      ),
    );
  }

  Widget _buildWorkersPage(int pageIndex, {double? maxCap}) {
    final start = pageIndex * 9;
    final end = (start + 9).clamp(0, widget.members.length);
    final workers = widget.members.sublist(start, end);
    final count = workers.length;
    // Adaptive columns: 1-2→2col, 3→3col, 4→2col(2×2), 5-9→3col
    final int cols;
    if (count <= 2) cols = count.clamp(1, 2);
    else if (count == 3) cols = 3;
    else if (count == 4) cols = 2;
    else cols = 3;
    final rows = <List<Worker>>[];
    for (int i = 0; i < workers.length; i += cols) {
      rows.add(workers.sublist(i, (i + cols).clamp(0, workers.length)));
    }
    return LayoutBuilder(builder: (ctx, constraints) {
      final cap = maxCap ?? 60.0;
      final maxW = constraints.maxWidth > 0
          ? ((constraints.maxWidth - 4) / cols - 4).clamp(10.0, cap)
          : 30.0;
      final maxH = constraints.maxHeight > 0 && rows.isNotEmpty
          ? ((constraints.maxHeight - 4) / rows.length - 4).clamp(10.0, cap)
          : 30.0;
      final size = min(maxW, maxH);
      return Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: rows.map((row) => Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: row.map((w) => Padding(
              padding: const EdgeInsets.all(2),
              child: WorkerAvatar(worker: w, size: size),
            )).toList(),
          )).toList(),
        ),
      );
    });
  }

  Widget _buildDots(int total) {
    return Wrap(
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
  }

  @override
  Widget build(BuildContext context) {
    final gradient = getTeamGradient(widget.team.colorSlot);
    final totalPages = _totalPages;

    Widget cardContent(bool hovering) => AnimatedContainer(
      key: widget.containerKey,
      duration: const Duration(milliseconds: 150),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(12),
        border: (hovering || widget.hovering)
            ? Border.all(color: const Color(0xFF2ECDC4), width: 2)
            : Border.all(color: const Color(0xFFEEEEEE)),
        boxShadow: const [BoxShadow(color: Color(0x14000000), offset: Offset(0, 1), blurRadius: 3)],
      ),
      child: Column(
        children: [
          // Colored header — matches open team box header
          Container(
            height: 30,
            decoration: BoxDecoration(
              gradient: LinearGradient(colors: gradient, begin: Alignment.topLeft, end: Alignment.bottomRight),
              borderRadius: const BorderRadius.vertical(top: Radius.circular(12)),
            ),
            child: Row(children: [
              // Reorder drag handle
              ReorderableGridDragStartListener(
                index: widget.listIndex,
                child: const Padding(
                  padding: EdgeInsets.symmetric(horizontal: 5),
                  child: Icon(Icons.drag_indicator, size: 13, color: Colors.white54),
                ),
              ),
              const Icon(Icons.people, size: 11, color: Colors.white70),
              const SizedBox(width: 4),
              Expanded(child: Text(widget.team.name,
                  style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w700, color: Colors.white),
                  maxLines: 1, overflow: TextOverflow.ellipsis)),
              // Folder/expand button — generous touch area
              GestureDetector(
                onTap: widget.onExpand,
                behavior: HitTestBehavior.opaque,
                child: const SizedBox(
                  width: 36, height: 30,
                  child: Icon(Icons.folder_outlined, size: 13, color: Colors.white70),
                ),
              ),
            ]),
          ),
          // Paginated body
          Expanded(
            child: GestureDetector(
              onTap: () => setState(() => _page = (_page + 1) % totalPages),
              child: Padding(
                padding: const EdgeInsets.fromLTRB(6, 6, 6, 4),
                child: Column(
                  children: [
                    Expanded(
                      child: widget.members.isEmpty
                          ? _buildTeamPage(gradient)
                          : _buildWorkersPage(_page),
                    ),
                    if (totalPages > 1) ...[
                      const SizedBox(height: 3),
                      _buildDots(totalPages),
                    ],
                  ],
                ),
              ),
            ),
          ),
        ],
      ),
    );

    // Ghost: compact card with proportionally smaller avatars
    Widget ghostCard = Material(
      color: Colors.transparent,
      child: Opacity(
        opacity: 0.9,
        child: SizedBox(
          width: 80, height: 96,
          child: Container(
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: const Color(0xFFEEEEEE)),
              boxShadow: const [BoxShadow(color: Color(0x33000000), offset: Offset(0, 4), blurRadius: 12)],
            ),
            child: Column(
              children: [
                Container(
                  height: 26,
                  decoration: BoxDecoration(
                    gradient: LinearGradient(colors: gradient, begin: Alignment.topLeft, end: Alignment.bottomRight),
                    borderRadius: const BorderRadius.vertical(top: Radius.circular(12)),
                  ),
                  child: Row(children: [
                    const SizedBox(width: 6),
                    const Icon(Icons.people, size: 10, color: Colors.white70),
                    const SizedBox(width: 4),
                    Expanded(child: Text(widget.team.name,
                        style: const TextStyle(fontSize: 9, fontWeight: FontWeight.w700, color: Colors.white),
                        maxLines: 1, overflow: TextOverflow.ellipsis)),
                  ]),
                ),
                Expanded(
                  child: Center(
                    child: widget.members.isEmpty
                        ? _buildTeamPage(gradient)
                        : _buildWorkersPage(_page, maxCap: 22),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );

    return LongPressDraggable<Team>(
      data: widget.team,
      delay: const Duration(milliseconds: 350),
      onDragEnd: (_) => setState(() {}),
      onDraggableCanceled: (_, __) => setState(() {}),
      feedback: ghostCard,
      childWhenDragging: Opacity(opacity: 0.25, child: cardContent(false)),
      child: DragTarget<Worker>(
        onWillAcceptWithDetails: (d) => widget.onWorkerDrop != null,
        onAcceptWithDetails: (d) => widget.onWorkerDrop?.call(d.data),
        builder: (ctx, wCandidates, _) => DragTarget<Team>(
          onWillAcceptWithDetails: (d) => d.data.id != widget.team.id,
          onAcceptWithDetails: (d) => widget.onMergeInto(d.data),
          builder: (ctx, candidates, _) =>
              cardContent(candidates.isNotEmpty || wCandidates.isNotEmpty),
        ),
      ),
    );
  }
}

// ─── 3-column worker grid with drag ──────────────────────────────────────────
class _WorkerGrid extends StatelessWidget {
  final List<Worker> workers;
  final void Function(Worker) onEditWorker;
  final void Function(Skill)? onSkillFilter;
  final void Function(int, int)? onReorder;
  final void Function(int)? onDragStart;
  /// When true the grid itself provides LongPressDraggable for live reorder.
  final bool longPressDraggable;
  /// Optional key resolver so the parent can look up each card's RenderBox.
  final GlobalKey Function(String workerId)? keyForWorker;

  const _WorkerGrid({required this.workers, required this.onEditWorker, this.onSkillFilter, this.onReorder, this.onDragStart, this.longPressDraggable = false, this.keyForWorker});

  @override
  Widget build(BuildContext context) {
    const delegate = SliverGridDelegateWithFixedCrossAxisCount(
      crossAxisCount: 3, crossAxisSpacing: 6, mainAxisSpacing: 6, mainAxisExtent: 135,
    );
    if (onReorder != null) {
      return AnimatedReorderableGridView<Worker>(
        items: workers,
        shrinkWrap: true,
        physics: const NeverScrollableScrollPhysics(),
        longPressDraggable: longPressDraggable,
        proxyDecorator: _proxyDecorator,
        sliverGridDelegate: delegate,
        onReorder: onReorder!,
        onReorderStart: onDragStart,
        isSameItem: (a, b) => a.id == b.id,
        enterTransition: [],
        exitTransition: [],
        removeDuration: Duration.zero,
        itemBuilder: (_, i) {
          final cell = _DraggableWorkerCell(
            key: ValueKey('wg-${workers[i].id}'),
            worker: workers[i],
            reorderIndex: longPressDraggable ? null : i,
            onEditWorker: onEditWorker, onSkillFilter: onSkillFilter,
            gridHandlesDrag: longPressDraggable,
          );
          final gk = keyForWorker?.call(workers[i].id);
          return gk != null ? KeyedSubtree(key: gk, child: cell) : cell;
        },
      );
    }
    return GridView.builder(
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      gridDelegate: delegate,
      itemCount: workers.length,
      itemBuilder: (_, i) => _DraggableWorkerCell(
        worker: workers[i],
        onEditWorker: onEditWorker, onSkillFilter: onSkillFilter,
      ),
    );
  }
}

class _DraggableWorkerCell extends StatelessWidget {
  final Worker worker;
  final void Function(Worker) onEditWorker;
  final int? reorderIndex;
  final void Function(Skill)? onSkillFilter;
  /// When true the parent AnimatedReorderableGridView manages the drag itself
  /// (longPressDraggable: true on grid) — no inner LongPressDraggable needed.
  final bool gridHandlesDrag;

  const _DraggableWorkerCell({super.key, required this.worker, required this.onEditWorker, this.reorderIndex, this.onSkillFilter, this.gridHandlesDrag = false});

  @override
  Widget build(BuildContext context) {
    final card = WorkerCard(
      worker: worker,
      onEditPress: () => onEditWorker(worker),
      reorderIndex: gridHandlesDrag ? null : reorderIndex,
      onSkillFilter: onSkillFilter,
    );
    if (gridHandlesDrag) return card;
    return LongPressDraggable<Worker>(
      data: worker,
      delay: const Duration(milliseconds: 400),
      feedback: Builder(builder: (ctx) {
        final w = (MediaQuery.of(ctx).size.width - 24 - 12) / 3;
        return Material(
          elevation: 8, shadowColor: Colors.black38,
          borderRadius: BorderRadius.circular(10),
          child: SizedBox(width: w, height: 135, child: WorkerCard(worker: worker)),
        );
      }),
      childWhenDragging: Opacity(opacity: 0, child: WorkerCard(worker: worker)),
      child: card,
    );
  }
}

// ─── Main WorkerSection ───────────────────────────────────────────────────────
class WorkerSectionCanopasGrid extends StatefulWidget {
  const WorkerSectionCanopasGrid({super.key});

  @override
  State<WorkerSectionCanopasGrid> createState() => _WorkerSectionCanopasGridState();
}

class _WorkerSectionCanopasGridState extends State<WorkerSectionCanopasGrid> {
  List<Worker> _workers = [];
  List<Team> _teams = [];
  Map<String, String> _workerTeamMap = {};
  final ScrollController _scrollController = ScrollController();

  /// IDs of teams currently collapsed to compact card view.
  final Set<String> _collapsedTeams = {};
  /// Tracks last worker dropped onto a team box (to prevent outer DragTarget from undoing it).
  String? _lastWorkerDropId;

  // Cross-grid drag tracking (grid-internal drag detected via onReorderStart + Listener)
  Worker? _gridDragWorker;
  String? _gridDragFromTeamId;   // null = from no-team section
  String? _gridDragHoveredTeamId;  // team currently hovered during grid drag
  String? _gridDragHoveredWorkerId; // no-team worker being hovered during grid drag
  Offset _lastPointerPos = Offset.zero;
  /// Where inside the dragged card the user initially touched (= package's dragOffset).
  /// Ghost top-left = pointer - _gridDragOffset. Used for accurate overlap detection.
  Offset _gridDragOffset = Offset.zero;
  bool _gridReorderFired = false;
  /// Set to true when a worker-drop team-creation is in progress so that the
  /// package's delayed onReorder callback (fired ~250 ms after pointer-up) is
  /// ignored for that drop.  Cleared on the next drag start or when consumed.
  bool _ignoreNextReorder = false;
  /// Workers optimistically hidden from the no-team grid while a team-creation
  /// dialog is pending.  Cleared when the dialog closes (confirmed or cancelled).
  final Set<String> _pendingTeamWorkerIds = {};
  /// Insertion slot in the no-team grid for cross-grid drag preview.
  /// -1 = ghost not over no-team area (hide placeholder).
  int _crossGridInsertIndex = -1;

  final Map<String, GlobalKey> _teamBoxKeys = {};
  final Map<String, GlobalKey> _noTeamWorkerKeys = {};
  final Map<String, GlobalKey> _teamWorkerKeys = {};

  // ── Search / filter state ──────────────────────────────────────────────────
  List<Skill> _skillFilters = [];
  String _searchText = '';
  final TextEditingController _searchCtrl = TextEditingController();

  @override
  void initState() {
    super.initState();
    _reload();
  }

  @override
  void dispose() {
    _scrollController.dispose();
    _searchCtrl.dispose();
    super.dispose();
  }

  void _toggleSkillFilter(Skill skill) {
    setState(() {
      final idx = _skillFilters.indexWhere((s) => s.id == skill.id);
      if (idx >= 0) { _skillFilters.removeAt(idx); } else { _skillFilters.add(skill); }
    });
  }

  void _clearFilters() {
    setState(() { _skillFilters.clear(); _searchText = ''; _searchCtrl.clear(); });
  }

  /// Returns null when no filter active; otherwise filtered list.
  List<Worker>? get _filteredWorkers {
    final hasFilter = _skillFilters.isNotEmpty || _searchText.trim().isNotEmpty;
    if (!hasFilter) return null;
    return _workers.where((w) {
      // Skill filter: worker must have ALL selected skills as competencies
      final skillMatch = _skillFilters.isEmpty ||
          _skillFilters.every((s) => w.competencyIds.contains(s.id));
      // Name filter: prefix match, supports spaces for full-name search
      final nameTrim = _searchText.trim().toLowerCase();
      bool nameMatch = true;
      if (nameTrim.isNotEmpty) {
        final searchParts = nameTrim.split(' ').where((p) => p.isNotEmpty).toList();
        final nameParts = w.name.toLowerCase().split(' ').where((p) => p.isNotEmpty).toList();
        // Sliding-window prefix match: search parts must appear in order in name
        int si = 0;
        for (final np in nameParts) {
          if (si < searchParts.length && np.startsWith(searchParts[si])) si++;
        }
        nameMatch = si == searchParts.length;
      }
      return skillMatch && nameMatch;
    }).toList();
  }

  /// Returns teams matching the current name search (prefix match, same logic as workers).
  /// Returns null when no search text is active.
  List<Team>? get _filteredTeams {
    final nameTrim = _searchText.trim().toLowerCase();
    if (nameTrim.isEmpty) return null;
    final searchParts = nameTrim.split(' ').where((p) => p.isNotEmpty).toList();
    return _teams.where((t) {
      final nameParts = t.name.toLowerCase().split(' ').where((p) => p.isNotEmpty).toList();
      int si = 0;
      for (final np in nameParts) {
        if (si < searchParts.length && np.startsWith(searchParts[si])) si++;
      }
      return si == searchParts.length;
    }).toList();
  }

  Future<void> _createTeamFromWorkerDrop(Worker dropped, Worker recipient) async {
    // Give the package one frame to process the drop before showing a dialog.
    // The optimistic setState above already removed both workers from noTeam, so
    // the package's snap-back animation has nothing to revert.
    await Future.delayed(const Duration(milliseconds: 50));
    if (!mounted) return;

    // Show team setup modal before creating — user cancellation aborts team creation.
    final nameCtrl = TextEditingController(text: 'Csapat');
    int colorSlot = 0;
    String? finalName;
    int finalColorSlot = 0;

    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setS) => AlertDialog(backgroundColor: Colors.white,
          title: const Text('Új csapat'),
          content: Column(mainAxisSize: MainAxisSize.min, children: [
            TextField(
              controller: nameCtrl,
              decoration: InputDecoration(
                hintText: 'Csapat neve',
                border: OutlineInputBorder(borderRadius: BorderRadius.circular(8)),
              ),
            ),
            const SizedBox(height: 12),
            Wrap(
              spacing: 6, runSpacing: 6,
              children: getAllTeamColorSlots().map((s) {
                final slot = s['slot'] as int;
                final colors = getTeamGradient(slot);
                final selected = colorSlot == slot;
                return GestureDetector(
                  onTap: () => setS(() => colorSlot = slot),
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
            ),
          ]),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Mégse')),
            TextButton(
              onPressed: () {
                if (nameCtrl.text.trim().isEmpty) return;
                finalName = nameCtrl.text.trim();
                finalColorSlot = colorSlot;
                Navigator.pop(ctx, true);
              },
              child: const Text('OK'),
            ),
          ],
        ),
      ),
    );
    nameCtrl.dispose();
    if (confirmed != true || finalName == null) {
      // User cancelled — revert optimistic hide so workers reappear in the grid.
      if (mounted) setState(() { _pendingTeamWorkerIds..remove(dropped.id)..remove(recipient.id); });
      return;
    }

    _lastWorkerDropId = dropped.id;
    final db = AppDatabase.instance;
    final oldTeamId = _workerTeamMap[dropped.id];
    if (oldTeamId != null) await _dissolveIfSingleton(oldTeamId, dropped.id);
    await db.setWorkerTeam(dropped.id, null);
    final newTeam = await db.createTeam(name: finalName!, colorSlot: finalColorSlot);
    await db.setWorkerTeam(dropped.id, newTeam.id);
    await db.setWorkerTeam(recipient.id, newTeam.id);
    _pendingTeamWorkerIds..remove(dropped.id)..remove(recipient.id);
    _reload();
  }

  void _reload() {
    final db = AppDatabase.instance;
    setState(() {
      _workers = db.workers;
      _teams = db.teams;
      _workerTeamMap = {
        for (final w in db.workers)
          if (db.getWorkerTeam(w.id) != null) w.id: db.getWorkerTeam(w.id)!
      };
      // Remove stale collapsed IDs for deleted teams
      _collapsedTeams.removeWhere((id) => !_teams.any((t) => t.id == id));
      // Auto-collapse empty teams — no empty big-box state
      for (final t in _teams) {
        if (!_workers.any((w) => _workerTeamMap[w.id] == t.id)) {
          _collapsedTeams.add(t.id);
        }
      }
    });
  }

  List<Worker> _getTeamMembers(String teamId) =>
      _workers.where((w) => _workerTeamMap[w.id] == teamId).toList();

  List<Worker> get _noTeamWorkers {
    final base = _workers
        .where((w) => !_workerTeamMap.containsKey(w.id) && !_pendingTeamWorkerIds.contains(w.id))
        .toList();
    // Cross-grid drag: insert dragged team worker as invisible placeholder so the
    // no-team grid gap-animates around it.  The itemBuilder renders it transparent.
    if (_gridDragFromTeamId != null && _gridDragWorker != null && _crossGridInsertIndex >= 0) {
      final idx = _crossGridInsertIndex.clamp(0, base.length);
      base.insert(idx, _gridDragWorker!);
    }
    return base;
  }

  /// If removing [worker] from [oldTeamId] would leave fewer than 2 members, dissolve the team.
  /// Remaining singleton worker is freed to the no-team section; empty teams are also deleted.
  Future<void> _dissolveIfSingleton(String oldTeamId, String removedWorkerId) async {
    final remaining = _workers
        .where((w) => _workerTeamMap[w.id] == oldTeamId && w.id != removedWorkerId)
        .toList();
    if (remaining.length <= 1) {
      if (remaining.length == 1) {
        await AppDatabase.instance.setWorkerTeam(remaining.first.id, null);
      }
      await AppDatabase.instance.deleteTeam(oldTeamId);
      if (mounted) setState(() => _collapsedTeams.remove(oldTeamId));
    }
  }

  Future<void> _onWorkerDrop(Worker worker, String? teamId) async {
    if (teamId != null) _lastWorkerDropId = worker.id;
    final oldTeamId = _workerTeamMap[worker.id];
    // Immediately update local map to prevent flicker before async DB ops complete
    setState(() {
      _workerTeamMap.remove(worker.id);
      if (teamId != null) _workerTeamMap[worker.id] = teamId;
    });
    if (oldTeamId != null && oldTeamId != teamId) {
      await _dissolveIfSingleton(oldTeamId, worker.id);
    }
    await AppDatabase.instance.setWorkerTeam(worker.id, teamId);
    _reload();
  }

  GlobalKey _getTeamBoxKey(String teamId) =>
      _teamBoxKeys.putIfAbsent(teamId, () => GlobalKey());

  GlobalKey _getNoTeamWorkerKey(String workerId) =>
      _noTeamWorkerKeys.putIfAbsent(workerId, () => GlobalKey());

  GlobalKey _getTeamWorkerKey(String workerId) =>
      _teamWorkerKeys.putIfAbsent(workerId, () => GlobalKey());

  void _onGridDragStart(Worker worker, String? fromTeamId) {
    _gridDragWorker = worker;
    _gridDragFromTeamId = fromTeamId;
    _gridReorderFired = false;
    _ignoreNextReorder = false;
    _gridDragHoveredTeamId = null;
    _gridDragHoveredWorkerId = null;
    _crossGridInsertIndex = -1;
    // Compute drag offset: where in the card the user initially touched.
    // Ghost top-left = pointer - _gridDragOffset (mirrors the package's own calculation).
    // Note: when onReorderStart fires, the package has replaced the dragged item with
    // a SizedBox, so the GlobalKey context may already be detached. We use try-catch.
    if (fromTeamId == null) {
      try {
        final box = _getNoTeamWorkerKey(worker.id).currentContext?.findRenderObject() as RenderBox?;
        if (box != null && box.hasSize && box.attached) {
          _gridDragOffset = _lastPointerPos - box.localToGlobal(Offset.zero);
        } else {
          _gridDragOffset = Offset.zero;
        }
      } catch (_) {
        _gridDragOffset = Offset.zero;
      }
    } else {
      // Use the team worker card's GlobalKey to get the exact touch offset.
      try {
        final box = _getTeamWorkerKey(worker.id).currentContext?.findRenderObject() as RenderBox?;
        if (box != null && box.hasSize && box.attached) {
          _gridDragOffset = _lastPointerPos - box.localToGlobal(Offset.zero);
        } else {
          // Fallback: approximate with card center.
          final approxHalfW = (MediaQuery.of(context).size.width - 36) / 6;
          _gridDragOffset = Offset(approxHalfW, 67.5);
        }
      } catch (_) {
        final approxHalfW = (MediaQuery.of(context).size.width - 36) / 6;
        _gridDragOffset = Offset(approxHalfW, 67.5);
      }
    }
  }

  void _onGridDragEnd() {
    if (_gridDragWorker == null) return;
    final worker = _gridDragWorker!;
    final fromTeamId = _gridDragFromTeamId;
    final hoveredTeamId = _gridDragHoveredTeamId;
    final hoveredWorkerId = _gridDragHoveredWorkerId;
    final crossIdx = _crossGridInsertIndex;
    // Clear drag state and rebuild so hover border disappears immediately.
    setState(() {
      _gridDragWorker = null;
      _gridDragFromTeamId = null;
      _gridDragHoveredTeamId = null;
      _gridDragHoveredWorkerId = null;
      _crossGridInsertIndex = -1;
    });

    if (_gridReorderFired) {
      _gridReorderFired = false;
      return;
    }
    _gridReorderFired = false;

    if (hoveredTeamId != null && hoveredTeamId != fromTeamId) {
      // Drop onto a different team (open or closed)
      _lastWorkerDropId = worker.id;
      _onWorkerDrop(worker, hoveredTeamId);
    } else if (hoveredWorkerId != null) {
      // Re-verify the hover overlap is still ≥10% at drop time.
      // During a reorder the gap-animation shifts the target card away; by the time
      // _onGridDragEnd fires (~16 ms after pointer-up) the overlap would have dropped
      // below the threshold.  Only genuine team-creation drops keep ≥10% overlap.
      bool confirmedHover = false;
      final hoverBox = _getNoTeamWorkerKey(hoveredWorkerId).currentContext?.findRenderObject() as RenderBox?;
      if (hoverBox != null && hoverBox.hasSize && hoverBox.attached) {
        try {
          final rect = hoverBox.localToGlobal(Offset.zero) & hoverBox.size;
          final ghostLeft = _lastPointerPos.dx - _gridDragOffset.dx;
          final ghostTop  = _lastPointerPos.dy - _gridDragOffset.dy;
          final ox = max(0.0, min(ghostLeft + rect.width, rect.right)  - max(ghostLeft, rect.left));
          final oy = max(0.0, min(ghostTop  + rect.height, rect.bottom) - max(ghostTop,  rect.top));
          confirmedHover = (ox * oy) / (rect.width * rect.height) >= 0.10;
        } catch (_) {}
      }
      if (confirmedHover) {
        // Drop onto a highlighted no-team worker → create team (regardless of source)
        final idx = _workers.indexWhere((w) => w.id == hoveredWorkerId);
        if (idx >= 0) {
          final targetWorker = _workers[idx];
          // Block the package's delayed onReorder callback if needed.
          if (fromTeamId == null) _ignoreNextReorder = true;
          // Optimistic: hide target from no-team grid (and dragged worker if no-team)
          // so the package has nothing to snap-back-animate.
          setState(() {
            _pendingTeamWorkerIds.add(targetWorker.id);
            if (fromTeamId == null) _pendingTeamWorkerIds.add(worker.id);
          });
          _createTeamFromWorkerDrop(worker, targetWorker);
        }
      }
    } else if (fromTeamId != null) {
      // Team worker released with no hover — check if released inside source team box.
      // If yes: intra-team drop → let onWorkerReorder handle the reorder (or snap back).
      // If no:  dragged out to no-team area → remove from team.
      bool releasedInsideTeam = false;
      final teamBox = _getTeamBoxKey(fromTeamId).currentContext?.findRenderObject() as RenderBox?;
      if (teamBox != null && teamBox.hasSize && teamBox.attached) {
        try {
          releasedInsideTeam = (teamBox.localToGlobal(Offset.zero) & teamBox.size).contains(_lastPointerPos);
        } catch (_) {}
      }
      if (!releasedInsideTeam) {
        // Remove from team and position at the slot shown by the gap animation.
        _onTeamWorkerDropToNoTeam(worker, fromTeamId, crossIdx);
      }
      // else: dropped inside team — onWorkerReorder fires at ~250 ms (or snap-back if no move)
    }
    // No-team → empty no-team area: snap back (no-op)
  }

  /// Removes [dropped] from their team and inserts them near [near] in the no-team list.
  /// Called when a team worker is dragged onto a specific no-team cell.
  Future<void> _onWorkerDropNear(Worker dropped, Worker near) async {
    _lastWorkerDropId = dropped.id;
    final oldTeamId = _workerTeamMap[dropped.id];
    setState(() {
      _workerTeamMap.remove(dropped.id);
      // Insert dropped worker just before 'near' in the master list
      final di = _workers.indexWhere((w) => w.id == dropped.id);
      if (di >= 0) _workers.removeAt(di);
      final ni = _workers.indexWhere((w) => w.id == near.id);
      _workers.insert(ni >= 0 ? ni : _workers.length, dropped);
    });
    if (oldTeamId != null) await _dissolveIfSingleton(oldTeamId, dropped.id);
    await AppDatabase.instance.setWorkerTeam(dropped.id, null);
    _reload();
  }

  /// Removes [worker] from [oldTeamId] and places them at [insertIndex] in the no-team list.
  /// Uses the cross-grid placeholder index so the card lands exactly where the gap showed.
  Future<void> _onTeamWorkerDropToNoTeam(Worker worker, String oldTeamId, int insertIndex) async {
    _lastWorkerDropId = worker.id;
    setState(() {
      _workerTeamMap.remove(worker.id);
      // Reposition in _workers at the slot the gap animation was showing.
      final wi = _workers.indexOf(worker);
      if (wi >= 0) _workers.removeAt(wi);
      // noTeamBase = all current no-team workers (worker already removed from map)
      final noTeamBase = _workers.where((w) => !_workerTeamMap.containsKey(w.id)).toList();
      final clampedIdx = insertIndex < 0 ? noTeamBase.length : insertIndex.clamp(0, noTeamBase.length);
      if (clampedIdx >= noTeamBase.length) {
        _workers.add(worker);
      } else {
        final anchor = noTeamBase[clampedIdx];
        final ai = _workers.indexOf(anchor);
        _workers.insert(ai >= 0 ? ai : _workers.length, worker);
      }
    });
    await _dissolveIfSingleton(oldTeamId, worker.id);
    await AppDatabase.instance.setWorkerTeam(worker.id, null);
    AppDatabase.instance.persistWorkerOrder(_workers.toList());
    _reload();
  }

  /// Merges [source] team into [target]: transfers all workers, deletes source.
  Future<void> _mergeTeams(Team source, Team target) async {
    _collapsedTeams.remove(source.id);
    await AppDatabase.instance.mergeTeams(source.id, target.id);
    _reload();
  }

  void _onTeamsReorder(int oldIndex, int newIndex) {
    setState(() {
      final item = _teams.removeAt(oldIndex);
      _teams.insert(newIndex.clamp(0, _teams.length), item);
    });
  }

  void _openAddWorker() {
    Navigator.of(context).push(
      MaterialPageRoute(builder: (_) => AddWorkerScreen(onWorkerCreated: _reload)),
    );
  }

  void _openEditWorker(Worker worker) {
    Navigator.of(context).push(
      MaterialPageRoute(builder: (_) => EditWorkerScreen(workerId: worker.id, onWorkerUpdated: _reload)),
    );
  }

  Future<void> _editTeam(Team team) async {
    final nameCtrl = TextEditingController(text: team.name);
    int colorSlot = team.colorSlot;
    await showDialog(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setState) => AlertDialog(backgroundColor: Colors.white,
          title: const Text('Csapat szerkesztése'),
          content: Column(mainAxisSize: MainAxisSize.min, children: [
            TextField(controller: nameCtrl,
                decoration: InputDecoration(hintText: 'Csapat neve',
                    border: OutlineInputBorder(borderRadius: BorderRadius.circular(8)))),
            const SizedBox(height: 12),
            Wrap(spacing: 6, runSpacing: 6,
                children: getAllTeamColorSlots().map((s) {
                  final slot = s['slot'] as int;
                  final colors = getTeamGradient(slot);
                  final selected = colorSlot == slot;
                  return GestureDetector(
                    onTap: () => setState(() => colorSlot = slot),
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
                }).toList()),
          ]),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Mégse')),
            TextButton(
              onPressed: () async {
                await AppDatabase.instance.updateTeam(team.id,
                    name: nameCtrl.text.trim(), colorSlot: colorSlot);
                if (ctx.mounted) Navigator.pop(ctx);
                _reload();
              },
              child: const Text('Mentés'),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _deleteTeam(Team team) async {
    final confirm = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(backgroundColor: Colors.white,
        title: const Text('Csapat törlése'),
        content: Text('Biztosan törlöd a(z) "${team.name}" csapatot? A tagok csapat nélküliek lesznek.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Mégse')),
          TextButton(onPressed: () => Navigator.pop(ctx, true),
              child: const Text('Törlés', style: TextStyle(color: Colors.red))),
        ],
      ),
    );
    if (confirm != true) return;
    _collapsedTeams.remove(team.id);
    await AppDatabase.instance.deleteTeam(team.id);
    _reload();
  }

  Widget _buildSearchPill() {
    final hasFilter = _skillFilters.isNotEmpty || _searchText.isNotEmpty;
    return AnimatedContainer(
      duration: const Duration(milliseconds: 200),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 13),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(30),
        boxShadow: const [BoxShadow(color: Color(0x1A000000), blurRadius: 8, offset: Offset(0, 2))],
        border: hasFilter
            ? Border.all(color: const Color(0xFF2ECDC4), width: 1.5)
            : Border.all(color: const Color(0xFFEEEEEE)),
      ),
      child: Row(
        children: [
          const Icon(Icons.search, size: 18, color: AppColors.textSecondary),
          const SizedBox(width: 8),
          Expanded(
            child: SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: Row(
                children: [
                  ..._skillFilters.map((s) => Padding(
                    padding: const EdgeInsets.only(right: 6),
                    child: _FilterPill(skill: s, onRemove: () => _toggleSkillFilter(s)),
                  )),
                  IntrinsicWidth(
                    child: TextField(
                      controller: _searchCtrl,
                      style: const TextStyle(fontSize: 13),
                      decoration: InputDecoration(
                        hintText: _skillFilters.isEmpty ? 'Keresés...' : '',
                        hintStyle: const TextStyle(fontSize: 13, color: AppColors.textSecondary),
                        border: InputBorder.none,
                        isDense: true,
                        contentPadding: EdgeInsets.zero,
                      ),
                      onChanged: (v) => setState(() => _searchText = v),
                    ),
                  ),
                ],
              ),
            ),
          ),
          if (hasFilter) ...[
            const SizedBox(width: 8),
            GestureDetector(
              onTap: _clearFilters,
              child: const Icon(Icons.close, size: 18, color: AppColors.textSecondary),
            ),
          ],
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final noTeam = _noTeamWorkers;
    final filtered = _filteredWorkers;
    final fTeams = _filteredTeams ?? [];
    return Stack(
      children: [
        Listener(
          onPointerMove: (e) {
            _lastPointerPos = e.position;
            if (_gridDragWorker == null) return;
            // Detect which team box (if any) the pointer is over
            String? newHovered;
            for (final t in _teams) {
              final box = _getTeamBoxKey(t.id).currentContext?.findRenderObject() as RenderBox?;
              if (box != null && box.hasSize && box.attached) {
                Rect rect;
                try { rect = box.localToGlobal(Offset.zero) & box.size; } catch (_) { continue; }
                if (rect.contains(e.position)) { newHovered = t.id; break; }
              }
            }
            if (newHovered != _gridDragHoveredTeamId) {
              setState(() => _gridDragHoveredTeamId = newHovered);
            }
            // Detect no-team worker hover using live RenderBox positions.
            // Transform.translate (package gap-animation) shifts localToGlobal, so live
            // rects follow the visual card position — ghost over empty gap = no trigger.
            // Hysteresis: activate at ≥10% overlap, keep active at ≥2% (avoids flicker
            // while the gap-animation is sliding the card away).
            String? newHoveredWorker;
            if (newHovered == null) {
              final ghostLeft = e.position.dx - _gridDragOffset.dx;
              final ghostTop  = e.position.dy - _gridDragOffset.dy;
              double _overlapFor(Rect rect) {
                final gR = ghostLeft + rect.width;
                final gB = ghostTop  + rect.height;
                final ox = max(0.0, min(gR, rect.right)  - max(ghostLeft, rect.left));
                final oy = max(0.0, min(gB, rect.bottom) - max(ghostTop,  rect.top));
                return (ox * oy) / (rect.width * rect.height);
              }
              // 1. Keep current hover alive if still ≥2% (hysteresis).
              if (_gridDragHoveredWorkerId != null) {
                final box = _getNoTeamWorkerKey(_gridDragHoveredWorkerId!).currentContext?.findRenderObject() as RenderBox?;
                if (box != null && box.hasSize && box.attached) {
                  try {
                    if (_overlapFor(box.localToGlobal(Offset.zero) & box.size) >= 0.02) {
                      newHoveredWorker = _gridDragHoveredWorkerId;
                    }
                  } catch (_) {}
                }
              }
              // 2. If current hover lost, scan all no-team workers for fresh ≥10% overlap.
              if (newHoveredWorker == null) {
                for (final w in _noTeamWorkers) {
                  if (w.id == _gridDragWorker?.id) continue;
                  final box = _getNoTeamWorkerKey(w.id).currentContext?.findRenderObject() as RenderBox?;
                  if (box == null || !box.hasSize || !box.attached) continue;
                  try {
                    if (_overlapFor(box.localToGlobal(Offset.zero) & box.size) >= 0.10) {
                      newHoveredWorker = w.id;
                      break;
                    }
                  } catch (_) {}
                }
              }
            }
            if (newHoveredWorker != _gridDragHoveredWorkerId) {
              setState(() => _gridDragHoveredWorkerId = newHoveredWorker);
            }

            // Cross-grid drag: compute which no-team slot the ghost is nearest to.
            // Ghost center ≈ pointer (team drag offset = half card size).
            // Workers in no-team that are real (not the placeholder) give us anchor positions.
            if (_gridDragFromTeamId != null) {
              final ghostCenter = e.position;
              int newCrossIdx = -1;
              if (newHovered == null) {
                // Build list of actual no-team workers (no placeholder, no dragged worker)
                final actual = _workers
                    .where((w) => !_workerTeamMap.containsKey(w.id) &&
                        !_pendingTeamWorkerIds.contains(w.id) &&
                        w.id != _gridDragWorker?.id)
                    .toList();
                newCrossIdx = actual.length; // default: append
                bool foundAny = false;
                for (int i = 0; i < actual.length; i++) {
                  final box = _getNoTeamWorkerKey(actual[i].id).currentContext?.findRenderObject() as RenderBox?;
                  if (box == null || !box.hasSize || !box.attached) continue;
                  Rect rect;
                  try { rect = box.localToGlobal(Offset.zero) & box.size; } catch (_) { continue; }
                  foundAny = true;
                  final c = rect.center;
                  if (ghostCenter.dy < c.dy - rect.height / 3) {
                    newCrossIdx = i; break;
                  } else if (ghostCenter.dy <= c.dy + rect.height / 3) {
                    newCrossIdx = ghostCenter.dx <= c.dx ? i : i + 1; break;
                  } else {
                    newCrossIdx = i + 1;
                  }
                }
                if (!foundAny) newCrossIdx = -1;
              }
              if (newCrossIdx != _crossGridInsertIndex) {
                setState(() => _crossGridInsertIndex = newCrossIdx);
              }
            }
          },
          onPointerUp: (_) => WidgetsBinding.instance.addPostFrameCallback((_) => _onGridDragEnd()),
          onPointerCancel: (_) {
            _gridDragWorker = null;
            _gridDragFromTeamId = null;
            _gridDragHoveredTeamId = null;
            _gridDragHoveredWorkerId = null;
            _crossGridInsertIndex = -1;
          },
          child: ListView(
              controller: _scrollController,
              padding: const EdgeInsets.fromLTRB(12, 70, 12, 100),
              children: [
                // Filtered view — matching teams + workers
                if (filtered != null) ...[
                  Builder(builder: (ctx) {
                    final List<Widget> sections = [];
                    final matchingTeamIds = fTeams.map((t) => t.id).toSet();

                    // 1. Matching teams — show with ALL members
                    for (final team in fTeams) {
                      final members = _getTeamMembers(team.id);
                      final grad = getTeamGradient(team.colorSlot);
                      sections.add(Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Container(
                            margin: const EdgeInsets.only(bottom: 6, top: 4),
                            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                            decoration: BoxDecoration(
                              gradient: LinearGradient(colors: grad, begin: Alignment.topLeft, end: Alignment.bottomRight),
                              borderRadius: BorderRadius.circular(8),
                            ),
                            child: Row(children: [
                              const Icon(Icons.people, size: 14, color: Colors.white),
                              const SizedBox(width: 6),
                              Text(team.name, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: Colors.white)),
                              const SizedBox(width: 6),
                              Text('${members.length} fő', style: const TextStyle(fontSize: 11, color: Colors.white70)),
                            ]),
                          ),
                          GridView.builder(
                            shrinkWrap: true,
                            physics: const NeverScrollableScrollPhysics(),
                            gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                              crossAxisCount: 3, crossAxisSpacing: 6, mainAxisSpacing: 6, mainAxisExtent: 135,
                            ),
                            itemCount: members.length,
                            itemBuilder: (_, i) => _DraggableWorkerCell(
                              key: ValueKey('fteam-${team.id}-${members[i].id}'),
                              worker: members[i],
                              onEditWorker: _openEditWorker,
                              onSkillFilter: _toggleSkillFilter,
                            ),
                          ),
                        ],
                      ));
                    }

                    // 2. Matching workers from non-matching teams
                    for (final team in _teams.where((t) => !matchingTeamIds.contains(t.id))) {
                      final matching = filtered.where((w) => _workerTeamMap[w.id] == team.id).toList();
                      if (matching.isEmpty) continue;
                      final grad = getTeamGradient(team.colorSlot);
                      sections.add(Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Container(
                            margin: const EdgeInsets.only(bottom: 6, top: 4),
                            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                            decoration: BoxDecoration(
                              gradient: LinearGradient(colors: grad, begin: Alignment.topLeft, end: Alignment.bottomRight),
                              borderRadius: BorderRadius.circular(8),
                            ),
                            child: Row(children: [
                              const Icon(Icons.people, size: 14, color: Colors.white),
                              const SizedBox(width: 6),
                              Text(team.name, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: Colors.white)),
                              const SizedBox(width: 6),
                              Text('${matching.length} fő', style: const TextStyle(fontSize: 11, color: Colors.white70)),
                            ]),
                          ),
                          GridView.builder(
                            shrinkWrap: true,
                            physics: const NeverScrollableScrollPhysics(),
                            gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                              crossAxisCount: 3, crossAxisSpacing: 6, mainAxisSpacing: 6, mainAxisExtent: 135,
                            ),
                            itemCount: matching.length,
                            itemBuilder: (_, i) => _DraggableWorkerCell(
                              key: ValueKey('filtered-${matching[i].id}'),
                              worker: matching[i],
                              onEditWorker: _openEditWorker,
                              onSkillFilter: _toggleSkillFilter,
                            ),
                          ),
                        ],
                      ));
                    }

                    // 3. Matching no-team workers
                    final noTeamFiltered = filtered.where((w) => !_workerTeamMap.containsKey(w.id)).toList();
                    if (noTeamFiltered.isNotEmpty) {
                      sections.add(GridView.builder(
                        shrinkWrap: true,
                        physics: const NeverScrollableScrollPhysics(),
                        gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                          crossAxisCount: 3, crossAxisSpacing: 6, mainAxisSpacing: 6, mainAxisExtent: 135,
                        ),
                        itemCount: noTeamFiltered.length,
                        itemBuilder: (_, i) => _DraggableWorkerCell(
                          key: ValueKey('filtered-nt-${noTeamFiltered[i].id}'),
                          worker: noTeamFiltered[i],
                          onEditWorker: _openEditWorker,
                          onSkillFilter: _toggleSkillFilter,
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
                // Closed teams — 3-column grid (same as worker cards)
                Builder(builder: (ctx) {
                  final closed = _teams.where((t) => _collapsedTeams.contains(t.id)).toList();
                  final open = _teams.where((t) => !_collapsedTeams.contains(t.id)).toList();
                  return Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      if (closed.isNotEmpty) ...[
                        AnimatedReorderableGridView<Team>(
                          items: closed,
                          shrinkWrap: true,
                          physics: const NeverScrollableScrollPhysics(),
                          longPressDraggable: false,
                          proxyDecorator: _proxyDecorator,
                          sliverGridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                            crossAxisCount: 3,
                            crossAxisSpacing: 6,
                            mainAxisSpacing: 6,
                            childAspectRatio: 90 / 128,
                          ),
                          onReorder: (oldIdx, newIdx) {
                            setState(() {
                              final forward = newIdx > oldIdx;
                              final t = closed[oldIdx];
                              final mi = _teams.indexOf(t);
                              _teams.removeAt(mi);
                              final clampedIdx = newIdx.clamp(0, closed.length - 1);
                              final target = closed[clampedIdx];
                              final ti = _teams.indexOf(target);
                              if (ti >= 0) {
                                _teams.insert(forward ? ti + 1 : ti, t);
                              } else {
                                _teams.add(t);
                              }
                            });
                          },
                          isSameItem: (a, b) => a.id == b.id,
                          enterTransition: [],
                          exitTransition: [],
                          itemBuilder: (ctx, index) {
                            final team = closed[index];
                            return _CollapsedTeamCard(
                              key: ValueKey('team-card-${team.id}'),
                              containerKey: _getTeamBoxKey(team.id),
                              hovering: _gridDragHoveredTeamId == team.id,
                              team: team,
                              listIndex: index,
                              members: _getTeamMembers(team.id),
                              onExpand: () => setState(() => _collapsedTeams.remove(team.id)),
                              onMergeInto: (source) => _mergeTeams(source, team),
                              onWorkerDrop: (worker) {
                                _lastWorkerDropId = worker.id;
                                _onWorkerDrop(worker, team.id);
                              },
                            );
                          },
                        ),
                        if (open.isNotEmpty) const SizedBox(height: 12),
                      ],
                      // Open teams — full-width boxes, reorderable
                      if (open.isNotEmpty)
                        AnimatedReorderableListView<Team>(
                          items: open,
                          shrinkWrap: true,
                          physics: const NeverScrollableScrollPhysics(),
                          buildDefaultDragHandles: false,
                          proxyDecorator: _proxyDecorator,
                          onReorder: (oldIdx, newIdx) {
                            setState(() {
                              final forward = newIdx > oldIdx;
                              final t = open[oldIdx];
                              final mi = _teams.indexOf(t);
                              _teams.removeAt(mi);
                              final clampedIdx = newIdx.clamp(0, open.length - 1);
                              final target = open[clampedIdx];
                              final ti = _teams.indexOf(target);
                              if (ti >= 0) {
                                _teams.insert(forward ? ti + 1 : ti, t);
                              } else {
                                _teams.add(t);
                              }
                            });
                          },
                          isSameItem: (a, b) => a.id == b.id,
                          enterTransition: [],
                          exitTransition: [],
                          itemBuilder: (ctx, index) {
                            final team = open[index];
                            return DragTarget<Worker>(
                              key: ValueKey('team-drop-${team.id}'),
                              onWillAcceptWithDetails: (d) => _workerTeamMap[d.data.id] != team.id,
                              onAcceptWithDetails: (d) {
                                _lastWorkerDropId = d.data.id;
                                _onWorkerDrop(d.data, team.id);
                              },
                              builder: (ctx, candidates, _) => _TeamBigBox(
                                key: ValueKey('team-box-${team.id}'),
                                containerKey: _getTeamBoxKey(team.id),
                                team: team,
                                members: _getTeamMembers(team.id),
                                listIndex: index,
                                hovering: candidates.isNotEmpty || _gridDragHoveredTeamId == team.id,
                                onWorkerDrop: _onWorkerDrop,
                                onCollapse: () => setState(() => _collapsedTeams.add(team.id)),
                                onEditTeam: () => _editTeam(team),
                                onDeleteTeam: () => _deleteTeam(team),
                                onEditWorker: _openEditWorker,
                                onSkillFilter: _toggleSkillFilter,
                                onWorkerDragStart: (w) => _onGridDragStart(w, team.id),
                                workerKeyForId: _getTeamWorkerKey,
                                onWorkerReorder: (oldIdx, newIdx) {
                                  setState(() {
                                    final forward = newIdx > oldIdx;
                                    final tm = _getTeamMembers(team.id);
                                    final w = tm[oldIdx];
                                    final mi = _workers.indexOf(w);
                                    _workers.removeAt(mi);
                                    final clampedIdx = newIdx.clamp(0, tm.length - 1);
                                    final target = tm[clampedIdx];
                                    final ti = _workers.indexOf(target);
                                    if (ti >= 0) {
                                      _workers.insert(forward ? ti + 1 : ti, w);
                                    } else {
                                      _workers.add(w);
                                    }
                                  });
                                  AppDatabase.instance.persistWorkerOrder(_workers.toList());
                                  _gridReorderFired = true;
                                },
                              ),
                            );
                          },
                        ),
                    ],
                  );
                }),

                // Unassigned workers
                if (noTeam.isNotEmpty) ...[
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: 8),
                    child: Row(children: [
                      const Expanded(child: Divider()),
                      Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 8),
                        child: Text('Csapat nélkül (${noTeam.length})',
                            style: const TextStyle(fontSize: 12, color: AppColors.textSecondary)),
                      ),
                      const Expanded(child: Divider()),
                    ]),
                  ),
                  AnimatedReorderableGridView<Worker>(
                    items: noTeam,
                    shrinkWrap: true,
                    physics: const NeverScrollableScrollPhysics(),
                    longPressDraggable: true,
                    proxyDecorator: _proxyDecorator,
                    // enableSwap=true only during cross-grid drag so the gap follows
                    // the placeholder.  During no-team-only drag keep it false to
                    // avoid double-swap animation on 2-item reorders.
                    enableSwap: _gridDragFromTeamId != null,
                    sliverGridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                      crossAxisCount: 3,
                      crossAxisSpacing: 6,
                      mainAxisSpacing: 6,
                      mainAxisExtent: 135,
                    ),
                    onReorderStart: (i) => _onGridDragStart(noTeam[i], null),
                    onReorder: (oldIdx, newIdx) {
                      // Block reorder if a team-creation drop just happened (package fires
                      // onReorder ~250 ms after pointer-up even when we handled the drop).
                      if (_ignoreNextReorder) { _ignoreNextReorder = false; return; }
                      // Secondary guard: hover still active (safeguard, shouldn't fire).
                      if (_gridDragHoveredWorkerId != null) return;
                      // Also block if this fired from the cross-grid placeholder being
                      // re-sorted after we already committed the drop.
                      if (_gridDragWorker != null && _gridDragFromTeamId != null) return;
                      setState(() {
                        final forward = newIdx > oldIdx;
                        final w = noTeam[oldIdx];
                        final mi = _workers.indexOf(w);
                        _workers.removeAt(mi);
                        final clampedIdx = newIdx.clamp(0, noTeam.length - 1);
                        final target = noTeam[clampedIdx];
                        final ti = _workers.indexOf(target);
                        if (ti >= 0) {
                          _workers.insert(forward ? ti + 1 : ti, w);
                        } else {
                          _workers.add(w);
                        }
                      });
                      // Persist the new order so it survives app restarts.
                      AppDatabase.instance.persistWorkerOrder(_workers.toList());
                      _gridReorderFired = true;
                    },
                    isSameItem: (a, b) => a.id == b.id,
                    enterTransition: [],
                    exitTransition: [],
                    removeDuration: Duration.zero,
                    itemBuilder: (ctx, index) {
                      final worker = noTeam[index];
                      // Cross-grid placeholder: render as invisible gap (ghost provides visual)
                      final isPlaceholder = _gridDragFromTeamId != null &&
                          worker.id == _gridDragWorker?.id;
                      if (isPlaceholder) {
                        return SizedBox(
                          key: _getNoTeamWorkerKey(worker.id),
                        );
                      }
                      // Show cyan border when this worker is the drop-zone target.
                      final isHovered = _gridDragHoveredWorkerId == worker.id;
                      return AnimatedContainer(
                        key: _getNoTeamWorkerKey(worker.id),
                        duration: const Duration(milliseconds: 120),
                        decoration: isHovered ? BoxDecoration(
                          borderRadius: BorderRadius.circular(12),
                          border: Border.all(color: const Color(0xFF2ECDC4), width: 2.5),
                        ) : null,
                        child: _DraggableWorkerCell(
                          key: ValueKey('worker-${worker.id}'),
                          worker: worker,
                          onEditWorker: _openEditWorker,
                          onSkillFilter: _toggleSkillFilter,
                          gridHandlesDrag: true,
                        ),
                      );
                    },
                  ),
                ],

                  if (_workers.isEmpty)
                    const Padding(
                      padding: EdgeInsets.only(top: 60),
                      child: Center(child: Text('Még nincsenek munkavállalók.\nNyomj a + gombra!',
                          textAlign: TextAlign.center,
                          style: TextStyle(color: AppColors.textSecondary, fontSize: 14))),
                    ),
                ], // end else (no filter)
              ],
            ),
          ),

        // Auto-scroll zones for drag-n-drop (below search pill in z-order)
        Positioned(
          top: 0, left: 0, right: 0,
          child: AutoScrollZone(scrollController: _scrollController, scrollUp: true),
        ),
        Positioned(
          bottom: 0, left: 0, right: 0,
          child: AutoScrollZone(scrollController: _scrollController, scrollUp: false, height: 100),
        ),

        // Top fade — veil from body top, search pill renders above it
        Positioned(
          top: -1, left: 0, right: 0,
          child: IgnorePointer(
            child: Container(
              height: 84,
              decoration: const BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                  colors: [Color(0xFFF5F5F5), Color(0x00F5F5F5)],
                ),
              ),
            ),
          ),
        ),

        // Bottom fade — veil above FAB area
        Positioned(
          bottom: 0, left: 0, right: 0,
          child: IgnorePointer(
            child: Container(
              height: 90,
              decoration: const BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.bottomCenter,
                  end: Alignment.topCenter,
                  colors: [Color(0xFFF5F5F5), Color(0x00F5F5F5)],
                ),
              ),
            ),
          ),
        ),

        // Floating search pill — on top so TextField receives taps
        Positioned(
          top: 8, left: 12, right: 12,
          child: _buildSearchPill(),
        ),

        // Floating add-worker button
        Positioned(
          right: 16,
          bottom: 16,
          child: _AddWorkerButton(onTap: _openAddWorker),
        ),
      ],
    );
  }
}

// ─── Search filter skill pill ─────────────────────────────────────────────────
class _FilterPill extends StatelessWidget {
  final Skill skill;
  final VoidCallback onRemove;
  const _FilterPill({required this.skill, required this.onRemove});

  @override
  Widget build(BuildContext context) {
    final skillColor = getSkillColor(skill.colorSlot);
    final icon = getIconData(skill.iconSlot);
    return Container(
      padding: const EdgeInsets.fromLTRB(8, 4, 4, 4),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(20),
        color: skillColor,
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 11, color: Colors.white),
          const SizedBox(width: 4),
          Text(skill.name,
              style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: Colors.white)),
          const SizedBox(width: 4),
          GestureDetector(
            onTap: onRemove,
            child: const Icon(Icons.close, size: 12, color: Colors.white70),
          ),
        ],
      ),
    );
  }
}

// ─── Animated add-worker button (rotating gradient) ──────────────────────────
class _AddWorkerButton extends StatefulWidget {
  final VoidCallback onTap;
  const _AddWorkerButton({required this.onTap});

  @override
  State<_AddWorkerButton> createState() => _AddWorkerButtonState();
}

class _AddWorkerButtonState extends State<_AddWorkerButton>
    with SingleTickerProviderStateMixin {
  late AnimationController _ctrl;

  @override
  void initState() {
    super.initState();
    _ctrl = AnimationController(vsync: this, duration: const Duration(milliseconds: 1600))..repeat();
  }

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: widget.onTap,
      child: Container(
        width: 54, height: 54,
        decoration: const BoxDecoration(
          shape: BoxShape.circle,
          boxShadow: [BoxShadow(color: Color(0x33000000), blurRadius: 8, offset: Offset(0, 3))],
        ),
        clipBehavior: Clip.antiAlias,
        child: Stack(
          alignment: Alignment.center,
          children: [
            AnimatedBuilder(
              animation: _ctrl,
              builder: (_, child) => Transform.rotate(
                angle: _ctrl.value * 2 * 3.14159,
                child: Transform.scale(
                  scale: 1.5,
                  child: Container(
                    decoration: const BoxDecoration(
                      gradient: LinearGradient(
                        colors: [Color(0xFF2ECDC4), Color(0xFF29ABE2)],
                        begin: Alignment.topLeft,
                        end: Alignment.bottomRight,
                      ),
                    ),
                  ),
                ),
              ),
            ),
            const Icon(Icons.add, size: 30, color: Colors.white),
          ],
        ),
      ),
    );
  }
}
