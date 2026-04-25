import 'package:flutter/material.dart';
import '../../core/database/app_database.dart';
import '../../core/models/card_pattern.dart';
import '../../core/models/day_card.dart';
import '../../core/theme/app_colors.dart';

class EditCardPatternScreen extends StatefulWidget {
  final String patternId;
  final VoidCallback? onUpdated;
  const EditCardPatternScreen({super.key, required this.patternId, this.onUpdated});

  @override
  State<EditCardPatternScreen> createState() => _EditCardPatternScreenState();
}

class _EditCardPatternScreenState extends State<EditCardPatternScreen> {
  final _nameCtrl = TextEditingController();
  CardPatternType _type = CardPatternType.weekly;
  String? _selectedCardId;
  List<bool> _slots = List.filled(7, false);
  bool _loaded = false;

  List<DayCard> get _availableCards => AppDatabase.instance.dayCards;

  static const _dayLabels = ['H', 'K', 'Sz', 'Cs', 'P', 'Sz', 'V'];

  Color _cardColor(DayCard card) => card.color;

  @override
  void initState() {
    super.initState();
    _loadPattern();
  }

  void _loadPattern() {
    final db = AppDatabase.instance;
    final pattern = db.cardPatterns.cast<CardPattern?>().firstWhere(
      (p) => p!.id == widget.patternId,
      orElse: () => null,
    );
    if (pattern == null) return;

    _nameCtrl.text = pattern.name;
    _type = pattern.type;
    _selectedCardId = pattern.cardTypeId;
    _slots = List<bool>.from(pattern.slots);

    // If the referenced card type was deleted, select the first available one
    final cardExists = _availableCards.any((c) => c.id == _selectedCardId);
    if (!cardExists && _availableCards.isNotEmpty) {
      _selectedCardId = _availableCards.first.id;
    } else if (!cardExists) {
      _selectedCardId = null;
    }

    setState(() => _loaded = true);
  }

  @override
  void dispose() { _nameCtrl.dispose(); super.dispose(); }

  void _switchType(CardPatternType t) {
    if (t == _type) return;
    setState(() {
      _type = t;
      _slots = t == CardPatternType.weekly ? List.filled(7, false) : [false];
    });
  }

  Future<void> _save() async {
    final name = _nameCtrl.text.trim();
    if (name.isEmpty || _selectedCardId == null) return;
    final updated = CardPattern(
      id: widget.patternId,
      name: name,
      type: _type,
      cardTypeId: _selectedCardId!,
      slots: List.of(_slots),
    );
    await AppDatabase.instance.updateCardPattern(updated);
    widget.onUpdated?.call();
    if (mounted) Navigator.of(context).pop();
  }

  Future<void> _delete() async {
    final confirm = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(backgroundColor: Colors.white,
        title: const Text('Törlés'),
        content: Text('Biztosan törlöd a(z) "${_nameCtrl.text}" patternt?'),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Mégse'),
          ),
          TextButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Törlés', style: TextStyle(color: Colors.red)),
          ),
        ],
      ),
    );
    if (confirm != true || !mounted) return;
    await AppDatabase.instance.deleteCardPattern(widget.patternId);
    widget.onUpdated?.call();
    if (mounted) Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) {
    if (!_loaded) {
      return const Scaffold(body: Center(child: CircularProgressIndicator()));
    }
    final topPad = MediaQuery.of(context).viewPadding.top;
    final selectedCard = _availableCards.where((c) => c.id == _selectedCardId).firstOrNull;
    final activeColor = selectedCard != null ? _cardColor(selectedCard) : Colors.grey;

    return Material(
      color: AppColors.background,
      child: Padding(
        padding: EdgeInsets.fromLTRB(20, topPad + 12, 20, 20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Header
            Row(children: [
              GestureDetector(
                onTap: () => Navigator.of(context).pop(),
                child: const Icon(Icons.arrow_back, color: AppColors.text),
              ),
              const SizedBox(width: 12),
              const Expanded(
                child: Text('Kártya pattern szerkesztése',
                    style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700, color: AppColors.text)),
              ),
              GestureDetector(
                onTap: _delete,
                child: const Icon(Icons.delete_outline, size: 24, color: Colors.red),
              ),
            ]),
            const SizedBox(height: 20),

            // Name
            TextField(
              controller: _nameCtrl,
              decoration: InputDecoration(
                hintText: 'Pattern neve',
                hintStyle: const TextStyle(color: AppColors.textSecondary),
                filled: true,
                fillColor: AppColors.surface,
                border: OutlineInputBorder(borderRadius: BorderRadius.circular(100), borderSide: const BorderSide(color: Color(0xFFDDDDDD))),
                enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(100), borderSide: const BorderSide(color: Color(0xFFDDDDDD))),
                contentPadding: const EdgeInsets.symmetric(horizontal: 18, vertical: 12),
              ),
            ),
            const SizedBox(height: 16),

            // Type toggle
            Row(children: [
              _TypePill(label: 'Heti', active: _type == CardPatternType.weekly, onTap: () => _switchType(CardPatternType.weekly)),
              const SizedBox(width: 8),
              _TypePill(label: 'Folyamatos', active: _type == CardPatternType.continuous, onTap: () => _switchType(CardPatternType.continuous)),
            ]),
            const SizedBox(height: 16),

            // Card type selector
            const Text('Kártya típus', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.textSecondary)),
            const SizedBox(height: 8),
            if (_availableCards.isEmpty)
              const Padding(
                padding: EdgeInsets.symmetric(vertical: 8),
                child: Text('Nincs elérhető kártya típus',
                    style: TextStyle(fontSize: 13, color: AppColors.textSecondary)),
              )
            else
              Wrap(
                spacing: 8,
                children: _availableCards.map((card) {
                  final selected = card.id == _selectedCardId;
                  final color = _cardColor(card);
                  return GestureDetector(
                    onTap: () => setState(() => _selectedCardId = card.id),
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                      decoration: BoxDecoration(
                        color: selected ? color : color.withOpacity(0.15),
                        borderRadius: BorderRadius.circular(20),
                        border: selected ? Border.all(color: color, width: 2) : null,
                      ),
                      child: Text(
                        card.name,
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                          color: selected ? Colors.white : color,
                        ),
                      ),
                    ),
                  );
                }).toList(),
              ),
            const SizedBox(height: 20),

            // Slots
            const Text('Mintázat', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.textSecondary)),
            const SizedBox(height: 8),
            _buildSlots(activeColor),

            const Spacer(),

            // Bottom buttons
            Padding(
              padding: const EdgeInsets.fromLTRB(0, 8, 0, 0),
              child: Row(children: [
                Expanded(
                  child: GestureDetector(
                    onTap: () => Navigator.of(context).pop(),
                    child: Container(
                      padding: const EdgeInsets.symmetric(vertical: 14),
                      decoration: BoxDecoration(
                        color: AppColors.surface,
                        borderRadius: BorderRadius.circular(24),
                        border: Border.all(color: const Color(0xFFDDDDDD)),
                      ),
                      child: const Center(child: Text('Mégse', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: Color(0xFF6C757D)))),
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                // Delete button
                GestureDetector(
                  onTap: _delete,
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 14),
                    decoration: BoxDecoration(
                      borderRadius: BorderRadius.circular(24),
                      color: Colors.red.withOpacity(0.1),
                      border: Border.all(color: Colors.red.withOpacity(0.3)),
                    ),
                    child: const Text('Törlés',
                        style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: Colors.red)),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: GestureDetector(
                    onTap: _save,
                    child: Container(
                      padding: const EdgeInsets.symmetric(vertical: 14),
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(24),
                        gradient: const LinearGradient(colors: [Color(0xFF2ECDC4), Color(0xFF29ABE2)]),
                      ),
                      child: const Center(child: Text('Mentés', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: Colors.white))),
                    ),
                  ),
                ),
              ]),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildSlots(Color activeColor) {
    if (_type == CardPatternType.weekly) {
      return Row(
        children: List.generate(7, (i) => Expanded(
          child: GestureDetector(
            onTap: () => setState(() => _slots[i] = !_slots[i]),
            child: Container(
              height: 36,
              margin: const EdgeInsets.symmetric(horizontal: 2),
              decoration: BoxDecoration(
                color: _slots[i] ? activeColor : const Color(0xFFE0E0E0),
                borderRadius: BorderRadius.circular(8),
              ),
              child: Center(child: Text(
                _dayLabels[i],
                style: TextStyle(
                  fontSize: 10,
                  fontWeight: FontWeight.w700,
                  color: _slots[i] ? Colors.white : const Color(0xFF9CA3AF),
                ),
              )),
            ),
          ),
        )),
      );
    }

    // Continuous
    return Row(children: [
      Expanded(
        child: SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          child: Row(
            children: [
              ...List.generate(_slots.length, (i) => GestureDetector(
                onTap: () => setState(() => _slots[i] = !_slots[i]),
                onLongPress: _slots.length > 1 ? () => setState(() => _slots.removeAt(i)) : null,
                child: Container(
                  width: 36, height: 36,
                  margin: const EdgeInsets.only(right: 4),
                  decoration: BoxDecoration(
                    color: _slots[i] ? activeColor : const Color(0xFFE0E0E0),
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Center(child: Text(
                    '${i + 1}',
                    style: TextStyle(fontSize: 10, fontWeight: FontWeight.w700, color: _slots[i] ? Colors.white : const Color(0xFF9CA3AF)),
                  )),
                ),
              )),
              GestureDetector(
                onTap: () => setState(() => _slots.add(false)),
                child: Container(
                  width: 36, height: 36,
                  decoration: BoxDecoration(
                    color: const Color(0xFFF0F0F0),
                    borderRadius: BorderRadius.circular(8),
                    border: Border.all(color: const Color(0xFFD0D0D0)),
                  ),
                  child: const Center(child: Icon(Icons.add, size: 16, color: Color(0xFF9CA3AF))),
                ),
              ),
            ],
          ),
        ),
      ),
    ]);
  }
}

class _TypePill extends StatelessWidget {
  final String label;
  final bool active;
  final VoidCallback onTap;
  const _TypePill({required this.label, required this.active, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
        decoration: BoxDecoration(
          gradient: active ? const LinearGradient(colors: [Color(0xFF2ECDC4), Color(0xFF29ABE2)]) : null,
          color: active ? null : const Color(0xFFE9ECEF),
          borderRadius: BorderRadius.circular(20),
        ),
        child: Text(label, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: active ? Colors.white : const Color(0xFF6C757D))),
      ),
    );
  }
}
