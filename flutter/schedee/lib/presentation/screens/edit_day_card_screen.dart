import 'package:flutter/material.dart';
import '../../core/database/app_database.dart';
import '../../core/models/day_card.dart';
import '../../core/theme/app_colors.dart';
import '../../core/utils/slot_manager.dart';

class EditDayCardScreen extends StatefulWidget {
  final String? cardId; // null = add mode
  final VoidCallback? onSaved;
  const EditDayCardScreen({super.key, this.cardId, this.onSaved});

  @override
  State<EditDayCardScreen> createState() => _EditDayCardScreenState();
}

class _EditDayCardScreenState extends State<EditDayCardScreen> {
  late final TextEditingController _nameCtrl;
  DayCardType _type = DayCardType.green;
  int _colorSlot = 0;
  bool _submitting = false;

  bool get _isEdit => widget.cardId != null;
  DayCard? _existing;

  @override
  void initState() {
    super.initState();
    if (_isEdit) {
      _existing = AppDatabase.instance.getDayCardById(widget.cardId!);
      _nameCtrl = TextEditingController(text: _existing?.name ?? '');
      _type = _existing?.type ?? DayCardType.green;
      _colorSlot = _existing?.colorSlot ?? 0;
    } else {
      _nameCtrl = TextEditingController();
    }
  }

  @override
  void dispose() { _nameCtrl.dispose(); super.dispose(); }

  Future<void> _submit() async {
    final name = _nameCtrl.text.trim();
    if (name.isEmpty) return;
    setState(() => _submitting = true);
    try {
      if (_isEdit) {
        await AppDatabase.instance.updateDayCard(
          widget.cardId!, name: name, type: _type, colorSlot: _colorSlot);
      } else {
        await AppDatabase.instance.createDayCard(
          name: name, type: _type, colorSlot: _colorSlot);
      }
      widget.onSaved?.call();
      if (mounted) Navigator.of(context).pop();
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  Future<void> _delete() async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: Colors.white,
        title: const Text('Kártya törlése'),
        content: Text('Biztosan törlöd a(z) "${_nameCtrl.text}" kártyát?'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false),
              child: const Text('Mégse')),
          TextButton(onPressed: () => Navigator.pop(ctx, true),
              child: const Text('Törlés',
                  style: TextStyle(color: Colors.red, fontWeight: FontWeight.w600))),
        ],
      ),
    );
    if (ok == true) {
      await AppDatabase.instance.deleteDayCard(widget.cardId!);
      widget.onSaved?.call();
      if (mounted) Navigator.of(context).pop();
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.white,
      appBar: AppBar(
        backgroundColor: Colors.white, elevation: 0,
        automaticallyImplyLeading: false,
        title: Text(_isEdit ? 'Kártya szerkesztése' : 'Új kártya',
            style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700, color: AppColors.text)),
        actions: [
          if (_isEdit)
            IconButton(
              icon: const Icon(Icons.delete_outline, color: Colors.red),
              onPressed: _delete,
            ),
        ],
      ),
      body: Column(children: [
        Expanded(child: SingleChildScrollView(
          padding: const EdgeInsets.all(20),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            // Name field
            const Text('Kártya neve', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: AppColors.text)),
            const SizedBox(height: 8),
            TextField(
              controller: _nameCtrl,
              autofocus: !_isEdit,
              textCapitalization: TextCapitalization.sentences,
              decoration: InputDecoration(
                hintText: 'Név megadása',
                hintStyle: const TextStyle(color: AppColors.textSecondary),
                border: OutlineInputBorder(borderRadius: BorderRadius.circular(100)),
                enabledBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(100),
                  borderSide: const BorderSide(color: Color(0xFFDDDDDD)),
                ),
                contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
              ),
            ),
            const SizedBox(height: 24),

            // Type selector — pill toggle matching worker avatar toggle design
            const Text('Típus', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: AppColors.text)),
            const SizedBox(height: 8),
            Container(
              decoration: BoxDecoration(color: AppColors.surface, borderRadius: BorderRadius.circular(100)),
              padding: const EdgeInsets.all(3),
              child: Row(children: [
                _typePill('Engedélyező', DayCardType.green),
                _typePill('Tiltó', DayCardType.red),
              ]),
            ),
            const SizedBox(height: 24),

            // Color palette
            const Text('Szín', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: AppColors.text)),
            const SizedBox(height: 8),
            Wrap(
              spacing: 10, runSpacing: 10,
              children: getAllDayCardColorSlots(_type.name).map((s) {
                final slot = s['slot'] as int;
                final color = Color(s['color'] as int);
                final selected = _colorSlot == slot;
                return GestureDetector(
                  onTap: () => setState(() => _colorSlot = slot),
                  child: Container(
                    width: 40, height: 40,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: color,
                      border: selected ? Border.all(color: Colors.black, width: 2.5) : null,
                    ),
                    child: selected ? const Icon(Icons.check, size: 18, color: Colors.white) : null,
                  ),
                );
              }).toList(),
            ),
          ]),
        )),
        // Bottom buttons
        _bottomButtons(),
      ]),
    );
  }

  Widget _typePill(String label, DayCardType type) {
    final active = _type == type;
    return Expanded(
      child: GestureDetector(
        onTap: () => setState(() {
          _type = type;
          _colorSlot = 0;
        }),
        child: active
            ? Container(
                padding: const EdgeInsets.symmetric(vertical: 6),
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(100),
                  gradient: const LinearGradient(colors: [Color(0xFF2ECDC4), Color(0xFF29ABE2)]),
                ),
                child: Center(child: Text(label,
                  style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: Colors.white),
                )),
              )
            : Padding(
                padding: const EdgeInsets.symmetric(vertical: 6),
                child: Center(child: Text(label,
                  style: const TextStyle(fontSize: 12, color: AppColors.textSecondary),
                )),
              ),
      ),
    );
  }

  Widget _bottomButtons() {
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
      child: Row(children: [
        Expanded(child: GestureDetector(
          onTap: () => Navigator.of(context).pop(),
          child: Container(
            padding: const EdgeInsets.symmetric(vertical: 14),
            decoration: BoxDecoration(
              color: AppColors.surface,
              borderRadius: BorderRadius.circular(24),
              border: Border.all(color: const Color(0xFFDDDDDD)),
            ),
            child: const Center(child: Text('Mégse',
                style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600, color: AppColors.text))),
          ),
        )),
        const SizedBox(width: 8),
        Expanded(child: GestureDetector(
          onTap: _submitting ? null : _submit,
          child: Container(
            padding: const EdgeInsets.symmetric(vertical: 14),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(24),
              gradient: const LinearGradient(colors: [AppColors.primary, AppColors.primaryEnd]),
            ),
            child: Center(child: Text(
              _submitting ? 'Mentés...' : (_isEdit ? 'Mentés' : 'Létrehozás'),
              style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600, color: Colors.white),
            )),
          ),
        )),
      ]),
    );
  }
}
