import 'dart:math';
import 'package:flutter/material.dart';
import '../../core/models/tag.dart';
import '../../core/utils/slot_manager.dart';
import '../../core/theme/app_colors.dart';

/// Horizontal paged tag filter chip strip.
/// Shows 1 row of tags; when there are many, swipe between pages (PageView).
/// Long-press triggers onTagLongPress (edit menu).
/// Draggable<Tag>: drag a pill onto a skill card to assign that tag.
class TagFilterStrip extends StatefulWidget {
  final List<Tag> tags;
  final String? selectedTagId;
  final ValueChanged<String?> onTagSelected;
  final ValueChanged<Tag>? onTagLongPress;

  const TagFilterStrip({
    super.key,
    required this.tags,
    required this.selectedTagId,
    required this.onTagSelected,
    this.onTagLongPress,
  });

  @override
  State<TagFilterStrip> createState() => _TagFilterStripState();
}

class _TagFilterStripState extends State<TagFilterStrip> {
  final PageController _pageCtrl = PageController();
  int _currentPage = 0;

  @override
  void dispose() {
    _pageCtrl.dispose();
    super.dispose();
  }

  int _perPage(BuildContext context) {
    final screenW = MediaQuery.of(context).size.width;
    final availW = screenW - 32;
    return max(2, (availW / 90).floor());
  }

  @override
  Widget build(BuildContext context) {
    if (widget.tags.isEmpty) return const SizedBox.shrink();

    final items = <Widget>[];
    if (widget.selectedTagId != null) {
      items.add(_AllChip(onTap: () => widget.onTagSelected(null)));
    }
    for (final tag in widget.tags) {
      items.add(_TagChip(
        tag: tag,
        isSelected: tag.id == widget.selectedTagId,
        onTap: () => widget.onTagSelected(
          tag.id == widget.selectedTagId ? null : tag.id,
        ),
        onLongPress: widget.onTagLongPress != null
            ? () => widget.onTagLongPress!(tag)
            : null,
      ));
    }

    final perPage = _perPage(context);
    final pageCount = (items.length / perPage).ceil();
    final clampedPage = _currentPage.clamp(0, pageCount - 1);

    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        SizedBox(
          height: 36,
          child: pageCount <= 1
              ? _buildScrollRow(items)
              : PageView.builder(
                  controller: _pageCtrl,
                  itemCount: pageCount,
                  onPageChanged: (p) => setState(() => _currentPage = p),
                  itemBuilder: (ctx, page) {
                    final start = page * perPage;
                    final end = min(start + perPage, items.length);
                    return Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 16),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: items
                            .sublist(start, end)
                            .map((w) => Padding(
                                  padding: const EdgeInsets.only(right: 6),
                                  child: w,
                                ))
                            .toList(),
                      ),
                    );
                  },
                ),
        ),
        if (pageCount > 1) ...[
          const SizedBox(height: 4),
          Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: List.generate(
              pageCount,
              (i) => Container(
                width: 5,
                height: 5,
                margin: const EdgeInsets.symmetric(horizontal: 2),
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: i == clampedPage
                      ? const Color(0xFF2ECDC4)
                      : const Color(0xFFCCCCCC),
                ),
              ),
            ),
          ),
        ],
      ],
    );
  }

  Widget _buildScrollRow(List<Widget> items) {
    return ShaderMask(
      shaderCallback: (bounds) => const LinearGradient(
        colors: [
          Colors.transparent,
          Colors.white,
          Colors.white,
          Colors.transparent,
        ],
        stops: [0.0, 0.04, 0.96, 1.0],
      ).createShader(bounds),
      blendMode: BlendMode.dstIn,
      child: ListView(
        scrollDirection: Axis.horizontal,
        physics: const BouncingScrollPhysics(),
        padding: const EdgeInsets.symmetric(horizontal: 16),
        children: items
            .map((w) => Padding(
                  padding: const EdgeInsets.only(right: 6),
                  child: w,
                ))
            .toList(),
      ),
    );
  }
}

// ── All chip ──────────────────────────────────────────────────────────────────
class _AllChip extends StatelessWidget {
  final VoidCallback onTap;
  const _AllChip({required this.onTap});

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        height: 28,
        alignment: Alignment.center,
        padding: const EdgeInsets.symmetric(horizontal: 10),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(14),
          border: Border.all(color: AppColors.border, width: 1.5),
        ),
        child: const Text(
          'Minden',
          style: TextStyle(
            fontSize: 11,
            fontWeight: FontWeight.w600,
            color: AppColors.textSecondary,
          ),
        ),
      ),
    );
  }
}

// ── Tag chip ─────────────────────────────────────────────────────────────────
// Single gradient pill (no inner/outer double-pill).
// Icon: Icons.local_offer (tag icon), white, left of text.
// Draggable<Tag>: drag onto a SkillCard to assign this tag to the skill.
// Tap: toggle tag filter. Long press: open edit menu.
class _TagChip extends StatelessWidget {
  final Tag tag;
  final bool isSelected;
  final VoidCallback onTap;
  final VoidCallback? onLongPress;

  const _TagChip({
    required this.tag,
    required this.isSelected,
    required this.onTap,
    this.onLongPress,
  });

  @override
  Widget build(BuildContext context) {
    final gradient = getTagGradient(tag.colorSlot);

    final pill = Container(
      padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
      decoration: BoxDecoration(
        gradient: LinearGradient(
          colors: gradient,
          begin: Alignment.centerLeft,
          end: Alignment.centerRight,
        ),
        borderRadius: BorderRadius.circular(100),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          const Icon(Icons.local_offer, size: 9, color: Colors.white),
          const SizedBox(width: 3),
          Text(
            tag.name,
            style: const TextStyle(
              fontSize: 10,
              fontWeight: FontWeight.w700,
              color: Colors.white,
            ),
          ),
        ],
      ),
    );

    return GestureDetector(
      onTap: onTap,
      onLongPress: onLongPress,
      child: Draggable<Tag>(
        data: tag,
        feedback: Material(
          color: Colors.transparent,
          child: Opacity(
            opacity: 0.92,
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  colors: gradient,
                  begin: Alignment.centerLeft,
                  end: Alignment.centerRight,
                ),
                borderRadius: BorderRadius.circular(100),
                boxShadow: [
                  BoxShadow(
                    color: gradient[0].withOpacity(0.4),
                    blurRadius: 8,
                    offset: const Offset(0, 3),
                  )
                ],
              ),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Icon(Icons.local_offer, size: 10, color: Colors.white),
                  const SizedBox(width: 4),
                  Text(
                    tag.name,
                    style: const TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w700,
                      color: Colors.white,
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
        childWhenDragging: Opacity(opacity: 0.25, child: pill),
        child: pill,
      ),
    );
  }
}
