import 'dart:async';
import 'package:flutter/material.dart';
import '../../core/database/app_database.dart';
import '../../core/models/day_card.dart';
import '../../core/theme/app_colors.dart';
import 'edit_day_card_screen.dart';

// ─── CardSection — expanded bottom-card tab for day card management ─────────
class CardSection extends StatefulWidget {
  const CardSection({super.key});

  @override
  State<CardSection> createState() => _CardSectionState();
}

class _CardSectionState extends State<CardSection> {
  final ValueNotifier<String> _searchNotifier = ValueNotifier('');
  final TextEditingController _searchCtrl = TextEditingController();
  Timer? _searchDebounce;

  String get _searchText => _searchNotifier.value;
  set _searchText(String v) => _searchNotifier.value = v;

  @override
  void dispose() {
    _searchCtrl.dispose();
    _searchNotifier.dispose();
    _searchDebounce?.cancel();
    super.dispose();
  }

  void _clearSearch() {
    _searchDebounce?.cancel();
    _searchText = '';
    _searchCtrl.clear();
  }

  List<DayCard> _filtered(List<DayCard> all) {
    final q = _searchText.trim().toLowerCase();
    if (q.isEmpty) return all;
    return all.where((c) => c.name.toLowerCase().contains(q)).toList();
  }

  void _openAddCard() {
    Navigator.of(context).push(
      MaterialPageRoute(builder: (_) => const EditDayCardScreen()),
    );
  }

  void _openEditCard(DayCard card) {
    Navigator.of(context).push(
      MaterialPageRoute(builder: (_) => EditDayCardScreen(cardId: card.id)),
    );
  }

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: AppDatabase.instance,
      builder: (context, _) {
        final allCards = AppDatabase.instance.sortedDayCards;
        final hasContent = allCards.isNotEmpty;

        return Stack(
          children: [
            Positioned.fill(
              child: hasContent
                  ? ValueListenableBuilder<String>(
                      valueListenable: _searchNotifier,
                      builder: (_, __, ___) {
                        final cards = _filtered(allCards);
                        return cards.isEmpty
                            ? const Center(
                                child: Text('Nincs találat',
                                    style: TextStyle(color: AppColors.textSecondary, fontSize: 13)),
                              )
                            : _buildGrid(cards);
                      },
                    )
                  : _buildEmptyState(),
            ),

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

            // Search pill
            if (hasContent)
              Positioned(
                top: 13, left: 12, right: 12,
                child: ValueListenableBuilder<String>(
                  valueListenable: _searchNotifier,
                  builder: (_, __, ___) => _buildSearchPill(),
                ),
              ),

            // FAB
            Positioned(
              right: 16, bottom: 16,
              child: _AddCardButton(onTap: _openAddCard),
            ),
          ],
        );
      },
    );
  }

  Widget _buildSearchPill() {
    final hasText = _searchText.isNotEmpty;
    return AnimatedContainer(
      duration: const Duration(milliseconds: 200),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(30),
        boxShadow: const [BoxShadow(color: Color(0x1A000000), blurRadius: 8, offset: Offset(0, 2))],
        border: hasText
            ? Border.all(color: const Color(0xFF2ECDC4), width: 1.5)
            : Border.all(color: const Color(0xFFEEEEEE)),
      ),
      child: Row(children: [
        const Icon(Icons.search, size: 18, color: AppColors.textSecondary),
        const SizedBox(width: 8),
        Expanded(
          child: IntrinsicWidth(
            child: TextField(
              controller: _searchCtrl,
              style: const TextStyle(fontSize: 13),
              cursorOpacityAnimates: false,
              decoration: const InputDecoration(
                hintText: 'Keresés...',
                hintStyle: TextStyle(fontSize: 13, color: AppColors.textSecondary),
                border: InputBorder.none,
                isDense: true,
                contentPadding: EdgeInsets.zero,
              ),
              onChanged: (v) {
                _searchDebounce?.cancel();
                _searchDebounce = Timer(
                  const Duration(milliseconds: 150),
                  () => _searchText = v,
                );
              },
            ),
          ),
        ),
        if (hasText) ...[
          const SizedBox(width: 8),
          GestureDetector(onTap: _clearSearch, child: const Icon(Icons.close, size: 18, color: AppColors.textSecondary)),
        ],
      ]),
    );
  }

  Widget _buildEmptyState() {
    return Center(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(Icons.style_outlined, size: 40, color: AppColors.textSecondary.withOpacity(0.4)),
          const SizedBox(height: 12),
          const Text(
            'Hozz létre nap kártyákat\na dolgozók elérhetőségéhez',
            textAlign: TextAlign.center,
            style: TextStyle(color: AppColors.textSecondary, fontSize: 13, height: 1.5),
          ),
        ],
      ),
    );
  }

  Widget _buildGrid(List<DayCard> cards) {
    final greens = cards.where((c) => c.type == DayCardType.green).toList();
    final reds = cards.where((c) => c.type == DayCardType.red).toList();

    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(12, 70, 12, 100),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (greens.isNotEmpty) ...[
            const _TypeLabel('Engedélyező'),
            const SizedBox(height: 8),
            _buildTypeGrid(greens),
            const SizedBox(height: 16),
          ],
          if (reds.isNotEmpty) ...[
            const _TypeLabel('Tiltó'),
            const SizedBox(height: 8),
            _buildTypeGrid(reds),
          ],
        ],
      ),
    );
  }

  Widget _buildTypeGrid(List<DayCard> cards) {
    return LayoutBuilder(builder: (ctx, box) {
      const cols = 3;
      const spacing = 6.0;
      final cellW = (box.maxWidth - spacing * (cols - 1)) / cols;
      return Wrap(
        spacing: spacing, runSpacing: spacing,
        children: cards.map((c) => SizedBox(
          width: cellW,
          child: _DayCardCard(card: c, onEdit: () => _openEditCard(c)),
        )).toList(),
      );
    });
  }
}

// ── Type section label (grey, like worker section) ───────────────────────────
class _TypeLabel extends StatelessWidget {
  final String text;
  const _TypeLabel(this.text);

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: 16, bottom: 8),
    child: Text(text, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.textSecondary)),
  );
}

// ── Day card card (worker card sized, white bg, colored rounded square avatar)
class _DayCardCard extends StatelessWidget {
  final DayCard card;
  final VoidCallback onEdit;

  const _DayCardCard({required this.card, required this.onEdit});

  @override
  Widget build(BuildContext context) {
    final color = card.color;

    return Container(
      width: double.infinity,
      height: 135,
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(10),
        boxShadow: const [BoxShadow(color: Color(0x14000000), offset: Offset(0, 1), blurRadius: 3)],
      ),
      child: Stack(
        children: [
          // Drag handle — top left
          const Positioned(
            top: 2, left: 2,
            child: Padding(
              padding: EdgeInsets.all(4),
              child: Icon(Icons.drag_indicator, size: 16, color: Color(0xFFD0D0D0)),
            ),
          ),
          // Edit button — top right
          Positioned(
            top: 5, right: 5,
            child: GestureDetector(
              onTap: onEdit,
              child: const Icon(Icons.edit_outlined, size: 14, color: Color(0xFFBBBBBB)),
            ),
          ),
          // Main content — colored rounded square avatar + name
          Padding(
            padding: const EdgeInsets.all(10),
            child: Column(
              children: [
                Expanded(
                  child: Center(
                    child: Container(
                      width: 52, height: 52,
                      decoration: BoxDecoration(
                        color: color,
                        borderRadius: BorderRadius.circular(13),
                      ),
                      child: const Center(
                        child: Icon(Icons.style_rounded, size: 24, color: Colors.white),
                      ),
                    ),
                  ),
                ),
                Text(
                  card.name,
                  style: const TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                    color: AppColors.text,
                  ),
                  maxLines: 1, overflow: TextOverflow.ellipsis, textAlign: TextAlign.center,
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

// ── FAB button (identical to worker section) ─────────────────────────────────
class _AddCardButton extends StatefulWidget {
  final VoidCallback onTap;
  const _AddCardButton({required this.onTap});
  @override
  State<_AddCardButton> createState() => _AddCardButtonState();
}

class _AddCardButtonState extends State<_AddCardButton>
    with SingleTickerProviderStateMixin {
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
