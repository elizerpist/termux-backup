import 'dart:async';
import 'dart:math';
import 'package:flutter/material.dart';
import '../../core/database/app_database.dart';
import '../../core/models/pattern.dart';
import '../../core/models/card_pattern.dart';
import '../../core/models/day_card.dart';
import '../../core/theme/app_colors.dart';
import '../../core/utils/slot_manager.dart';
import 'add_pattern_screen.dart';
import 'edit_pattern_screen.dart';
import 'add_card_pattern_screen.dart';
import 'edit_card_pattern_screen.dart';

class PatternSection extends StatefulWidget {
  const PatternSection({super.key});

  @override
  State<PatternSection> createState() => _PatternSectionState();
}

class _PatternSectionState extends State<PatternSection>
    with SingleTickerProviderStateMixin {
  bool _fabExpanded = false;
  late AnimationController _fabCtrl;
  late Animation<double> _fabAnim;

  final ValueNotifier<String> _searchNotifier = ValueNotifier('');
  final TextEditingController _searchCtrl = TextEditingController();
  Timer? _searchDebounce;

  String get _searchText => _searchNotifier.value;
  set _searchText(String v) => _searchNotifier.value = v;

  @override
  void initState() {
    super.initState();
    _fabCtrl = AnimationController(vsync: this, duration: const Duration(milliseconds: 250));
    _fabAnim = CurvedAnimation(parent: _fabCtrl, curve: Curves.easeOutCubic);
  }

  @override
  void dispose() {
    _fabCtrl.dispose();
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

  List<SchedulePattern> _filterSchedulePatterns(List<SchedulePattern> all) {
    final q = _searchText.trim().toLowerCase();
    if (q.isEmpty) return all;
    return all.where((p) => p.name.toLowerCase().contains(q)).toList();
  }

  List<CardPattern> _filterCardPatterns(List<CardPattern> all) {
    final q = _searchText.trim().toLowerCase();
    if (q.isEmpty) return all;
    return all.where((p) => p.name.toLowerCase().contains(q)).toList();
  }

  void _toggleFab() {
    setState(() => _fabExpanded = !_fabExpanded);
    if (_fabExpanded) { _fabCtrl.forward(); } else { _fabCtrl.reverse(); }
  }

  Color _resolveUnitColor(String unitId, String unitType) {
    final db = AppDatabase.instance;
    switch (unitType) {
      case 'shift':
        final shift = db.shifts.where((s) => s.id == unitId).firstOrNull;
        return shift != null ? getShiftColor(shift.colorSlot) : Colors.grey;
      case 'role':
        final role = db.roles.where((r) => r.id == unitId).firstOrNull;
        return role != null ? getRoleColor(role.colorSlot) : Colors.grey;
      default:
        final skill = db.skills.where((s) => s.id == unitId).firstOrNull;
        return skill != null ? getSkillColor(skill.colorSlot) : Colors.grey;
    }
  }

  Color _cardTypeColor(String cardTypeId) {
    final card = AppDatabase.instance.dayCards.where((c) => c.id == cardTypeId).firstOrNull;
    if (card == null) return Colors.grey;
    return card.color;
  }

  void _reorderSchedulePatterns(int oldIndex, int newIndex) {
    final list = AppDatabase.instance.patterns.toList();
    if (newIndex > oldIndex) newIndex--;
    final item = list.removeAt(oldIndex);
    list.insert(newIndex, item);
    // Update DB order by re-saving
    AppDatabase.instance.reorderPatterns(list.map((p) => p.id).toList());
  }

  void _reorderCardPatterns(int oldIndex, int newIndex) {
    final list = AppDatabase.instance.cardPatterns.toList();
    if (newIndex > oldIndex) newIndex--;
    final item = list.removeAt(oldIndex);
    list.insert(newIndex, item);
    AppDatabase.instance.reorderCardPatterns(list.map((p) => p.id).toList());
  }

  void _openAddPattern() {
    Navigator.of(context).push(
      MaterialPageRoute(builder: (_) => AddPatternScreen(onPatternCreated: () {})),
    );
    _toggleFab();
  }

  void _openAddCardPattern() {
    Navigator.of(context).push(
      MaterialPageRoute(builder: (_) => AddCardPatternScreen(onCreated: () {})),
    );
    _toggleFab();
  }

  void _openEditPattern(SchedulePattern pattern) {
    Navigator.of(context).push(
      MaterialPageRoute(builder: (_) => EditPatternScreen(patternId: pattern.id, onPatternUpdated: () {})),
    );
  }

  void _openEditCardPattern(CardPattern pattern) {
    Navigator.of(context).push(
      MaterialPageRoute(builder: (_) => EditCardPatternScreen(patternId: pattern.id, onUpdated: () {})),
    );
  }

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: AppDatabase.instance,
      builder: (context, _) {
        final allPatterns = AppDatabase.instance.patterns;
        final allCardPatterns = AppDatabase.instance.cardPatterns;
        final hasContent = allPatterns.isNotEmpty || allCardPatterns.isNotEmpty;

        return Stack(
          children: [
            Positioned.fill(
              child: hasContent
                  ? ValueListenableBuilder<String>(
                      valueListenable: _searchNotifier,
                      builder: (_, __, ___) {
                        final patterns = _filterSchedulePatterns(allPatterns);
                        final cardPatterns = _filterCardPatterns(allCardPatterns);
                        return SingleChildScrollView(
                          padding: const EdgeInsets.fromLTRB(12, 70, 12, 100),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              if (patterns.isNotEmpty) ...[
                                const _SectionLabel('Beosztás minták'),
                                const SizedBox(height: 8),
                                _buildPatternGrid(patterns),
                                const SizedBox(height: 20),
                              ],
                              if (cardPatterns.isNotEmpty) ...[
                                const _SectionLabel('Kártya minták'),
                                const SizedBox(height: 8),
                                _buildCardPatternGrid(cardPatterns),
                              ],
                              if (patterns.isEmpty && cardPatterns.isEmpty)
                                const Center(
                                  child: Padding(
                                    padding: EdgeInsets.only(top: 40),
                                    child: Text('Nincs találat', style: TextStyle(color: AppColors.textSecondary, fontSize: 13)),
                                  ),
                                ),
                            ],
                          ),
                        );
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

            // Tap-to-close overlay (transparent — no dimming)
            if (_fabExpanded)
              Positioned.fill(
                child: GestureDetector(
                  onTap: _toggleFab,
                  child: const SizedBox.expand(),
                ),
              ),

            // Animated sub-buttons
            Positioned(
              right: 16, bottom: 86,
              child: AnimatedBuilder(
                animation: _fabAnim,
                builder: (_, child) => Opacity(
                  opacity: _fabAnim.value,
                  child: Transform.translate(
                    offset: Offset(0, (1 - _fabAnim.value) * 20),
                    child: child,
                  ),
                ),
                child: _FabOption(
                  label: 'Beosztás',
                  icon: Icons.calendar_month,
                  onTap: _openAddPattern,
                ),
              ),
            ),
            Positioned(
              right: 16, bottom: 136,
              child: AnimatedBuilder(
                animation: _fabAnim,
                builder: (_, child) => Opacity(
                  opacity: _fabAnim.value,
                  child: Transform.translate(
                    offset: Offset(0, (1 - _fabAnim.value) * 35),
                    child: child,
                  ),
                ),
                child: _FabOption(
                  label: 'Kártya',
                  icon: Icons.style_rounded,
                  onTap: _openAddCardPattern,
                ),
              ),
            ),

            // Main FAB
            Positioned(
              right: 16, bottom: 16,
              child: _AddPatternButton(
                expanded: _fabExpanded,
                onTap: _toggleFab,
              ),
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
          Icon(Icons.pattern, size: 40, color: AppColors.textSecondary.withOpacity(0.4)),
          const SizedBox(height: 12),
          const Text(
            'Hozz létre beosztás vagy\nkártya mintákat az ismétlődő\nsémák gyors alkalmazásához',
            textAlign: TextAlign.center,
            style: TextStyle(color: AppColors.textSecondary, fontSize: 13, height: 1.5),
          ),
        ],
      ),
    );
  }

  // ── Schedule pattern grid (worker card sized: 3 cols, 6px spacing, 135px) ──
  Widget _buildPatternGrid(List<SchedulePattern> patterns) {
    return LayoutBuilder(builder: (ctx, box) {
      const cols = 3;
      const spacing = 6.0;
      final cellW = (box.maxWidth - spacing * (cols - 1)) / cols;
      return Wrap(
        spacing: spacing, runSpacing: spacing,
        children: patterns.map((p) => SizedBox(
          width: cellW,
          child: _SchedulePatternCard(
            pattern: p,
            resolveColor: _resolveUnitColor,
            onEdit: () => _openEditPattern(p),
          ),
        )).toList(),
      );
    });
  }

  // ── Card pattern grid (worker card sized: 3 cols, 6px spacing, 135px) ─────
  Widget _buildCardPatternGrid(List<CardPattern> patterns) {
    return LayoutBuilder(builder: (ctx, box) {
      const cols = 3;
      const spacing = 6.0;
      final cellW = (box.maxWidth - spacing * (cols - 1)) / cols;
      return Wrap(
        spacing: spacing, runSpacing: spacing,
        children: patterns.map((p) => SizedBox(
          width: cellW,
          child: _CardPatternCard(
            pattern: p,
            color: _cardTypeColor(p.cardTypeId),
            onEdit: () => _openEditCardPattern(p),
          ),
        )).toList(),
      );
    });
  }
}

// ── Schedule Pattern Card (worker card sized: 135px tall) ────────────────────
class _SchedulePatternCard extends StatelessWidget {
  final SchedulePattern pattern;
  final Color Function(String unitId, String unitType) resolveColor;
  final VoidCallback onEdit;

  const _SchedulePatternCard({
    required this.pattern,
    required this.resolveColor, required this.onEdit,
  });

  @override
  Widget build(BuildContext context) {
    final previewRows = pattern.rows.take(3).toList();
    final isWeekly = pattern.type == PatternType.weekly;
    final cellsPerRow = isWeekly ? 7 : 8;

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
            child: Padding(padding: EdgeInsets.all(4),
              child: Icon(Icons.drag_indicator, size: 16, color: Color(0xFFD0D0D0))),
          ),
          // Edit button — top right
          Positioned(
            top: 5, right: 5,
            child: GestureDetector(
              onTap: onEdit,
              child: const Icon(Icons.edit_outlined, size: 14, color: Color(0xFFBBBBBB)),
            ),
          ),
          // Main content
          Padding(
            padding: const EdgeInsets.all(10),
            child: Column(
              children: [
                Expanded(
                  child: Center(
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        if (previewRows.isEmpty)
                          Icon(Icons.calendar_month, size: 32, color: Colors.grey.shade300)
                        else
                          ...previewRows.map((row) {
                            final color = resolveColor(row.unitId, row.unitType);
                            final slots = row.slots.take(cellsPerRow).toList();
                            return Padding(
                              padding: const EdgeInsets.only(bottom: 4),
                              child: Row(
                                mainAxisAlignment: MainAxisAlignment.center,
                                children: slots.map((active) => Container(
                                  width: 8, height: 8,
                                  margin: const EdgeInsets.symmetric(horizontal: 1),
                                  decoration: BoxDecoration(
                                    color: active ? color : const Color(0xFFE0E0E0),
                                    borderRadius: BorderRadius.circular(2),
                                  ),
                                )).toList(),
                              ),
                            );
                          }),
                      ],
                    ),
                  ),
                ),
                Text(
                  pattern.name,
                  style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.text),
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

// ── Card Pattern Card (worker card sized: 135px tall) ────────────────────────
class _CardPatternCard extends StatelessWidget {
  final CardPattern pattern;
  final Color color;
  final VoidCallback onEdit;

  const _CardPatternCard({
    required this.pattern,
    required this.color, required this.onEdit,
  });

  @override
  Widget build(BuildContext context) {
    final isWeekly = pattern.type == CardPatternType.weekly;
    final maxSlots = isWeekly ? 7 : 8;
    final slots = pattern.slots.take(maxSlots).toList();

    return Container(
      width: double.infinity,
      height: 135,
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: color, width: 2),
        boxShadow: const [BoxShadow(color: Color(0x14000000), offset: Offset(0, 1), blurRadius: 3)],
      ),
      child: Stack(
        children: [
          // Drag handle — top left
          const Positioned(
            top: 2, left: 2,
            child: Padding(padding: EdgeInsets.all(4),
              child: Icon(Icons.drag_indicator, size: 16, color: Color(0xFFD0D0D0))),
          ),
          // Edit button — top right
          Positioned(
            top: 5, right: 5,
            child: GestureDetector(
              onTap: onEdit,
              child: const Icon(Icons.edit_outlined, size: 14, color: Color(0xFFBBBBBB)),
            ),
          ),
          // Main content
          Padding(
            padding: const EdgeInsets.all(10),
            child: Column(
              children: [
                Expanded(
                  child: Center(
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: slots.map((active) => Container(
                        width: 8, height: 8,
                        margin: const EdgeInsets.symmetric(horizontal: 1),
                        decoration: BoxDecoration(
                          color: active ? color : const Color(0xFFD0D0D0),
                          borderRadius: BorderRadius.circular(2),
                        ),
                      )).toList(),
                    ),
                  ),
                ),
                Text(
                  pattern.name,
                  style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.text),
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

// ── Section label ────────────────────────────────────────────────────────────
class _SectionLabel extends StatelessWidget {
  final String text;
  const _SectionLabel(this.text);

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: 16, bottom: 8),
    child: Text(text, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.textSecondary)),
  );
}

// ── FAB option button (animated) ─────────────────────────────────────────────
class _FabOption extends StatelessWidget {
  final String label;
  final IconData icon;
  final VoidCallback onTap;
  const _FabOption({required this.label, required this.icon, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(8),
              boxShadow: const [BoxShadow(color: Color(0x22000000), blurRadius: 6, offset: Offset(0, 2))],
            ),
            child: Text(label, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.text)),
          ),
          const SizedBox(width: 8),
          Container(
            width: 42, height: 42,
            decoration: const BoxDecoration(
              shape: BoxShape.circle,
              gradient: LinearGradient(colors: [Color(0xFF2ECDC4), Color(0xFF29ABE2)]),
              boxShadow: [BoxShadow(color: Color(0x33000000), blurRadius: 6, offset: Offset(0, 2))],
            ),
            child: Icon(icon, size: 20, color: Colors.white),
          ),
        ],
      ),
    );
  }
}

// ── Main FAB (rotating gradient, toggles expand) ─────────────────────────────
class _AddPatternButton extends StatefulWidget {
  final bool expanded;
  final VoidCallback onTap;
  const _AddPatternButton({required this.expanded, required this.onTap});
  @override
  State<_AddPatternButton> createState() => _AddPatternButtonState();
}

class _AddPatternButtonState extends State<_AddPatternButton>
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
          AnimatedRotation(
            turns: widget.expanded ? 0.125 : 0,
            duration: const Duration(milliseconds: 250),
            child: const Icon(Icons.add, size: 30, color: Colors.white),
          ),
        ]),
      ),
    );
  }
}
