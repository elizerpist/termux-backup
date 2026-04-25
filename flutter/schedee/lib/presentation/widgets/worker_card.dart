import 'package:flutter/material.dart';
import 'package:animated_reorderable_list/src/component/drag_listener.dart';
import '../../core/models/worker.dart';
import '../../core/models/skill.dart';
import '../../core/models/day_card.dart';
import '../../core/database/app_database.dart';
import '../../core/utils/slot_manager.dart';
import '../../core/theme/app_colors.dart';
import '../painters/worker_card_painter.dart';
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

  bool get _hasCardStats {
    final w = widget.worker;
    return w.allowedCardIds.isNotEmpty;
  }

  @override
  Widget build(BuildContext context) {
    final competencies = _competencies;
    // Page 0 = avatar; pages 1+ = skill pills; last page (if cards) = card stats
    final skillPageCount = competencies.isEmpty ? 0 : ((competencies.length + 1) ~/ 2);
    final hasCards = _hasCardStats;
    final totalPages = 1 + skillPageCount + (hasCards ? 1 : 0);
    final cardStatsPageIdx = hasCards ? totalPages - 1 : -1;
    final grad = getWorkerGradient(widget.worker.colorSlot);
    final iconD = getIconData(widget.worker.iconSlot);
    final hasPhoto = widget.worker.photoDataUrl != null;
    // Page 0 avatar: painted by CustomPaint (no photo) or widget overlay (photo)
    final showAvatarPaint = _page == 0 && !hasPhoto;
    // Non-avatar pages need widget overlay for skill pills / card stats
    final needsContentOverlay = _page != 0 || hasPhoto;

    return GestureDetector(
      onTap: () => setState(() => _page = (_page + 1) % totalPages),
      child: RepaintBoundary(
        child: SizedBox(
          width: double.infinity,
          height: 135,
          child: Stack(
            children: [
              // Layer 1: CustomPaint — card shell (bg, shadow, drag handle, edit icon, name, dots)
              // + avatar circle on page 0 (if no photo)
              Positioned.fill(
                child: CustomPaint(
                  painter: WorkerCardAvatarPainter(
                    avatarGrad: grad,
                    iconData: iconD,
                    name: widget.worker.name,
                    currentPage: _page,
                    totalPages: totalPages,
                    photoUrl: hasPhoto ? widget.worker.photoDataUrl : null,
                  ),
                ),
              ),
              // Layer 2: Widget overlay for content that can't be painted
              if (needsContentOverlay)
                Positioned(
                  left: 10, right: 10, top: 10, bottom: 30,
                  child: _page == 0 && hasPhoto
                      ? Center(child: _buildAvatar())
                      : _page == cardStatsPageIdx
                          ? _buildCardStatsPage()
                          : _buildSkillPage(competencies, _page - 1),
                ),
              // Edit button — widget for tap handling (painted icon is visual only)
              Positioned(
                top: 0, right: 0,
                child: GestureDetector(
                  behavior: HitTestBehavior.opaque,
                  onTap: widget.onEditPress,
                  child: const SizedBox(width: 28, height: 28),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildCardStatsPage() {
    final db = AppDatabase.instance;
    final w = widget.worker;
    final now = DateTime.now();
    final monthCards = db.getWorkerDayCardsForMonth(w.id, now.year, now.month);
    final yearCards = db.getWorkerDayCardsForYear(w.id, now.year);

    // Count per cardId
    final monthCounts = <String, int>{};
    for (final cardId in monthCards.values) {
      monthCounts[cardId] = (monthCounts[cardId] ?? 0) + 1;
    }
    final yearCounts = <String, int>{};
    for (final cardId in yearCards.values) {
      yearCounts[cardId] = (yearCounts[cardId] ?? 0) + 1;
    }

    final allowedCards = w.allowedCardIds
        .map((id) => db.getDayCardById(id))
        .where((c) => c != null)
        .cast<DayCard>()
        .toList();

    return Column(
      mainAxisAlignment: MainAxisAlignment.center,
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        ...allowedCards.take(4).map((card) {
          final cardColor = card.color;
          final ratio = w.cardRatio(card.id);
          final maxDays = w.cardMaxDays[card.id] ?? 0;
          final monthUsed = ((monthCounts[card.id] ?? 0) * ratio).round();
          final yearUsed = ((yearCounts[card.id] ?? 0) * ratio).round();
          return Padding(
            padding: const EdgeInsets.symmetric(vertical: 1.5),
            child: Row(
              children: [
                Container(
                  width: 6, height: 6,
                  decoration: BoxDecoration(color: cardColor, borderRadius: BorderRadius.circular(1.5)),
                ),
                const SizedBox(width: 4),
                Expanded(
                  child: Text(
                    card.name,
                    style: const TextStyle(fontSize: 8, fontWeight: FontWeight.w500, color: AppColors.text),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
                Text(
                  '$monthUsed/h  $yearUsed/$maxDays',
                  style: TextStyle(
                    fontSize: 8,
                    fontWeight: FontWeight.w600,
                    color: yearUsed >= maxDays && maxDays > 0
                        ? const Color(0xFFE53935)
                        : AppColors.textSecondary,
                  ),
                ),
              ],
            ),
          );
        }),
      ],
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
