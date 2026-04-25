import 'package:flutter/material.dart';
import 'package:animated_reorderable_list/src/component/drag_listener.dart';
import '../../core/models/skill.dart';
import '../../core/models/tag.dart';
import '../../core/utils/slot_manager.dart';
import '../../core/theme/app_colors.dart';
import '../painters/skill_card_painter.dart';

// Skill card — CustomPaint-based compact card with gradient avatar, name, time range
class SkillCard extends StatelessWidget {
  final Skill skill;
  final VoidCallback? onEditPress;
  final int? reorderIndex;
  final Tag? tag;
  final bool highlighted;
  final Color? highlightColor;

  const SkillCard({
    super.key,
    required this.skill,
    this.onEditPress,
    this.reorderIndex,
    this.tag,
    this.highlighted = false,
    this.highlightColor,
  });

  @override
  Widget build(BuildContext context) {
    final grad = getSkillAvatarGradient(skill.colorSlot);
    final iconD = getIconData(skill.iconSlot);
    return RepaintBoundary(
      child: CustomPaint(
        painter: SkillCardPainter(
          gradA: grad[0],
          gradB: grad[1],
          iconData: iconD,
          name: skill.name,
          timeRange: skill.is24h ? '24h' : '${skill.startTime}\u2013${skill.endTime}',
          highlighted: highlighted,
          highlightColor: highlightColor,
          tagGradient: tag != null ? getTagGradient(tag!.colorSlot) : null,
        ),
      ),
    );
  }
}

// Ghost card shown while dragging
class GhostSkillCard extends StatelessWidget {
  final Skill skill;
  const GhostSkillCard({super.key, required this.skill});

  @override
  Widget build(BuildContext context) {
    final skillColor = getSkillColor(skill.colorSlot);
    final icon = getIconData(skill.iconSlot);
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
            boxShadow: const [
              BoxShadow(color: Color(0x33000000), offset: Offset(0, 4), blurRadius: 12),
            ],
          ),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Container(
                width: 54,
                height: 54,
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(14),
                  color: skillColor,
                ),
                child: Center(child: Icon(icon, size: 22, color: Colors.white)),
              ),
              const SizedBox(height: 6),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 6),
                child: Text(
                  skill.name,
                  style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  textAlign: TextAlign.center,
                ),
              ),
              const SizedBox(height: 2),
              Text(
                '${skill.startTime}–${skill.endTime}',
                style: const TextStyle(fontSize: 9, color: Color(0xFF999999)),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

// Small pill for showing a skill as a competency tag
class SkillPill extends StatelessWidget {
  final Skill skill;
  final bool selected;
  final VoidCallback? onTap;

  const SkillPill({super.key, required this.skill, this.selected = false, this.onTap});

  @override
  Widget build(BuildContext context) {
    final skillColor = getSkillColor(skill.colorSlot);
    final icon = getIconData(skill.iconSlot);
    return GestureDetector(
      onTap: onTap,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 150),
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(20),
          color: selected ? skillColor : const Color(0xFFF0F0F0),
          border: selected ? null : Border.all(color: const Color(0xFFDDDDDD)),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 12, color: selected ? Colors.white : AppColors.textSecondary),
            const SizedBox(width: 5),
            Text(
              skill.name,
              style: TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.w600,
                color: selected ? Colors.white : AppColors.textSecondary,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
