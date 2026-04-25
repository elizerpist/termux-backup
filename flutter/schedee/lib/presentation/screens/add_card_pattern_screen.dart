import 'package:flutter/material.dart';
import '../../core/database/app_database.dart';
import '../../core/models/card_pattern.dart';
import '../../core/models/day_card.dart';
import '../../core/theme/app_colors.dart';
import '../../core/utils/id_generator.dart';

class AddCardPatternScreen extends StatefulWidget {
  final VoidCallback? onCreated;
  const AddCardPatternScreen({super.key, this.onCreated});

  @override
  State<AddCardPatternScreen> createState() => _AddCardPatternScreenState();
}

class _AddCardPatternScreenState extends State<AddCardPatternScreen> {
  final _nameCtrl = TextEditingController();
  CardPatternType _type = CardPatternType.weekly;
  String? _selectedCardId;
  List<bool> _slots = List.filled(7, false);

  List<DayCard> get _availableCards => AppDatabase.instance.dayCards;

  static const _dayLabels = ['H', 'K', 'Sz', 'Cs', 'P', 'Sz', 'V'];

  Color _cardColor(DayCard card) => card.color;

  @override
  void initState() {
    super.initState();
    if (_availableCards.isNotEmpty) _selectedCardId = _availableCards.first.id;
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

  void _save() async {
    final name = _nameCtrl.text.trim();
    if (name.isEmpty || _selectedCardId == null) return;
    final pattern = CardPattern(
      id: generateId(),
      name: name,
      type: _type,
      cardTypeId: _selectedCardId!,
      slots: List.of(_slots),
    );
    await AppDatabase.instance.addCardPattern(pattern);
    if (mounted) Navigator.of(context).pop();
    widget.onCreated?.call();
  }

  @override
  Widget build(BuildContext context) {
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
            const Text('Új kártya pattern', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700, color: AppColors.text)),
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
                const SizedBox(width: 12),
                Expanded(
                  child: GestureDetector(
                    onTap: _save,
                    child: Container(
                      padding: const EdgeInsets.symmetric(vertical: 14),
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(24),
                        gradient: const LinearGradient(colors: [Color(0xFF2ECDC4), Color(0xFF29ABE2)]),
                      ),
                      child: const Center(child: Text('OK', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: Colors.white))),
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
