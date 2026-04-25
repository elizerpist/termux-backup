import 'package:flutter/material.dart';
import '../../core/database/app_database.dart';
import '../../core/models/day_card.dart';

// ── DayCardStrip ──────────────────────────────────────────────────────────────
//
// Horizontally scrollable strip of card-shaped buttons showing DayCard names
// with colored backgrounds/borders based on type.
// One card can be "active" (selected) to enable painting mode.

class DayCardStrip extends StatelessWidget {
  final String? activeCardId;
  final ValueChanged<String?> onCardSelected;

  const DayCardStrip({
    super.key,
    required this.activeCardId,
    required this.onCardSelected,
  });

  @override
  Widget build(BuildContext context) {
    final cards = AppDatabase.instance.sortedDayCards;
    if (cards.isEmpty) return const SizedBox.shrink();

    return SizedBox(
      height: 32,
      child: ListView.separated(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.symmetric(horizontal: 2),
        itemCount: cards.length,
        separatorBuilder: (_, __) => const SizedBox(width: 5),
        itemBuilder: (_, i) => _buildCard(cards[i]),
      ),
    );
  }

  Widget _buildCard(DayCard card) {
    final isActive = activeCardId == card.id;
    final hasActiveSelection = activeCardId != null;
    final solid = DayCardColors.solid(card.type, card.colorSlot);

    return GestureDetector(
      onTap: () {
        if (isActive) {
          onCardSelected(null);
        } else {
          onCardSelected(card.id);
        }
      },
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 200),
        curve: Curves.easeInOut,
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
        decoration: BoxDecoration(
          color: solid,
          borderRadius: BorderRadius.circular(8),
          boxShadow: isActive
              ? [
                  BoxShadow(
                    color: solid.withOpacity(0.4),
                    offset: const Offset(0, 2),
                    blurRadius: 6,
                  ),
                ]
              : null,
        ),
        child: AnimatedOpacity(
          duration: const Duration(milliseconds: 200),
          opacity: (!hasActiveSelection || isActive) ? 1.0 : 0.5,
          child: Center(
            child: Text(
              card.name,
              style: TextStyle(
                fontSize: 11,
                fontWeight: isActive ? FontWeight.w700 : FontWeight.w600,
                color: Colors.white,
                letterSpacing: -0.1,
              ),
            ),
          ),
        ),
      ),
    );
  }
}
