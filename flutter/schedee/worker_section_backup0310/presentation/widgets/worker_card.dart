import 'package:flutter/material.dart';
import 'package:animated_reorderable_list/src/component/drag_listener.dart';
import '../../core/models/worker.dart';
import '../../core/models/skill.dart';
import '../../core/database/app_database.dart';
import '../../core/utils/slot_manager.dart';
import '../../core/theme/app_colors.dart';
import 'skill_card.dart';

// Reusable worker avatar circle — centralizes avatar rendering per CLAUDE.md
class WorkerAvatar extends StatelessWidget {
  final Worker worker;
  final double size;
  const WorkerAvatar({super.key, required this.worker, this.size = 64});

  @override
  Widget build(BuildContext context) {
    if (worker.photoDataUrl != null) {
      return CircleAvatar(
        radius: size / 2,
        backgroundImage: NetworkImage(worker.photoDataUrl!),
      );
    }
    final gradient = getWorkerGradient(worker.colorSlot);
    final icon = getIconData(worker.iconSlot);
    return Container(
      width: size, height: size,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        gradient: LinearGradient(colors: gradient, begin: Alignment.topLeft, end: Alignment.bottomRight),
      ),
      child: Center(child: Icon(icon, size: size * 0.4, color: Colors.white)),
    );
  }
}

// Worker card — matches roster WorkerCircle design exactly
// 95% width, 135px height, white card, gradient circle avatar, name, page dots
class WorkerCard extends StatefulWidget {
  final Worker worker;
  final VoidCallback? onEditPress;
  final int? reorderIndex;
  /// Called when user taps a skill pill on the back of the card (for search filter).
  final void Function(Skill)? onSkillFilter;

  const WorkerCard({super.key, required this.worker, this.onEditPress, this.reorderIndex, this.onSkillFilter});

  @override
  State<WorkerCard> createState() => _WorkerCardState();
}

class _WorkerCardState extends State<WorkerCard> {
  int _page = 0;

  List<Skill> get _competencies {
    final ids = widget.worker.competencyIds;
    if (ids.isEmpty) return [];
    return AppDatabase.instance.skills
        .where((s) => ids.contains(s.id))
        .toList();
  }

  @override
  Widget build(BuildContext context) {
    final competencies = _competencies;
    // Page 0 = avatar; pages 1+ = 2 skill pills each
    final skillPageCount = competencies.isEmpty ? 0 : ((competencies.length + 1) ~/ 2);
    final totalPages = 1 + skillPageCount;
    return GestureDetector(
      onTap: () => setState(() => _page = (_page + 1) % totalPages),
      child: Container(
        width: double.infinity,
        height: 135,
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(10),
          boxShadow: const [
            BoxShadow(
              color: Color(0x14000000),
              offset: Offset(0, 1),
              blurRadius: 3,
            ),
          ],
        ),
        child: Stack(
          children: [
            // Drag handle — top left (reorder handle when reorderIndex is set)
            Positioned(
              top: 2,
              left: 2,
              child: Builder(builder: (ctx) {
                const icon = Icon(Icons.drag_indicator, size: 16, color: Color(0xFFD0D0D0));
                if (widget.reorderIndex != null) {
                  return ReorderableGridDragStartListener(
                    index: widget.reorderIndex!,
                    child: const Padding(padding: EdgeInsets.all(4), child: icon),
                  );
                }
                return const Padding(padding: EdgeInsets.all(4), child: icon);
              }),
            ),
            // Edit button — top right
            Positioned(
              top: 5,
              right: 5,
              child: GestureDetector(
                onTap: widget.onEditPress,
                child: const Icon(Icons.edit_outlined, size: 14, color: Color(0xFFBBBBBB)),
              ),
            ),
            // Main content
            Padding(
              padding: const EdgeInsets.all(10),
              child: Column(
                children: [
                  Expanded(
                    child: _page == 0
                        ? Center(child: _buildAvatar())
                        : _buildSkillPage(competencies, _page - 1),
                  ),
                  // Name + page dots
                  Text(
                    widget.worker.name,
                    style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                      color: AppColors.text,
                    ),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    textAlign: TextAlign.center,
                  ),
                  // Always reserve space so name Y stays consistent with/without dots
                  Visibility(
                    visible: totalPages > 1,
                    maintainSize: true,
                    maintainAnimation: true,
                    maintainState: true,
                    child: Padding(
                      padding: const EdgeInsets.only(top: 4),
                      child: Wrap(
                        alignment: WrapAlignment.center,
                        spacing: 4,
                        children: List.generate(totalPages.clamp(1, 99), (i) =>
                          Container(
                            width: 5, height: 5,
                            decoration: BoxDecoration(
                              shape: BoxShape.circle,
                              color: i == _page
                                  ? const Color(0xFF2ECDC4)
                                  : const Color(0xFFCCCCCC),
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildAvatar() => WorkerAvatar(worker: widget.worker, size: 64);

  /// Shows up to 2 skill pills for the given page index, centered.
  Widget _buildSkillPage(List<Skill> all, int pageIndex) {
    final start = pageIndex * 2;
    final end = (start + 2).clamp(0, all.length);
    final pills = all.sublist(start, end);
    return Center(
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        crossAxisAlignment: CrossAxisAlignment.center,
        children: pills.map((s) => Padding(
          padding: const EdgeInsets.symmetric(vertical: 3),
          child: SkillPill(
            skill: s,
            selected: true,
            onTap: widget.onSkillFilter != null ? () => widget.onSkillFilter!(s) : null,
          ),
        )).toList(),
      ),
    );
  }
}

// Ghost card shown while dragging
class GhostWorkerCard extends StatelessWidget {
  final Worker worker;
  const GhostWorkerCard({super.key, required this.worker});

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.transparent,
      child: Opacity(
        opacity: 0.85,
        child: Container(
          width: 90,
          height: 110,
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(10),
            boxShadow: const [BoxShadow(color: Color(0x33000000), offset: Offset(0, 4), blurRadius: 12)],
          ),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              WorkerAvatar(worker: worker, size: 54),
              const SizedBox(height: 6),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 6),
                child: Text(worker.name,
                  style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600),
                  maxLines: 1, overflow: TextOverflow.ellipsis, textAlign: TextAlign.center),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
