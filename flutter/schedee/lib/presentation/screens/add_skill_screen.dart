import 'package:flutter/material.dart';
import '../../core/database/app_database.dart';
import '../../core/models/tag.dart';
import '../../core/theme/app_colors.dart';
import '../../core/utils/slot_manager.dart';

class AddSkillScreen extends StatefulWidget {
  final VoidCallback? onSkillCreated;
  const AddSkillScreen({super.key, this.onSkillCreated});

  @override
  State<AddSkillScreen> createState() => _AddSkillScreenState();
}

class _AddSkillScreenState extends State<AddSkillScreen> {
  final _nameCtrl = TextEditingController();
  String _startTime = '08:00';
  String _endTime = '16:00';
  int _colorSlot = 0;
  int _iconSlot = 1;
  bool _submitting = false;
  bool _is24h = false;
  String _view = 'colors'; // 'colors' | 'icons'
  String? _selectedTagId;

  final _colorSlots = getAllSkillColorSlots();
  final _iconSlots = getAllIconSlots();

  @override
  void dispose() {
    _nameCtrl.dispose();
    super.dispose();
  }

  Future<void> _pickTime(bool isStart) async {
    final parts = (isStart ? _startTime : _endTime).split(':');
    final initial = TimeOfDay(
      hour: int.tryParse(parts[0]) ?? (isStart ? 8 : 16),
      minute: int.tryParse(parts.length > 1 ? parts[1] : '0') ?? 0,
    );
    final picked = await showTimePicker(
      context: context,
      initialTime: initial,
      builder: (ctx, child) => MediaQuery(
        data: MediaQuery.of(ctx).copyWith(alwaysUse24HourFormat: true),
        child: child!,
      ),
    );
    if (picked != null && mounted) {
      final str = '${picked.hour.toString().padLeft(2, '0')}:${picked.minute.toString().padLeft(2, '0')}';
      setState(() {
        if (isStart) { _startTime = str; } else { _endTime = str; }
      });
    }
  }

  Future<void> _submit() async {
    if (_nameCtrl.text.trim().isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Kérlek add meg a skill nevét!')));
      return;
    }
    setState(() => _submitting = true);
    try {
      final skill = await AppDatabase.instance.createSkill(
        name: _nameCtrl.text.trim(),
        startTime: _startTime,
        endTime: _endTime,
        colorSlot: _colorSlot,
        iconSlot: _iconSlot,
        is24h: _is24h,
      );
      if (_selectedTagId != null) {
        await AppDatabase.instance.setSkillTag(skill.id, _selectedTagId);
      }
      widget.onSkillCreated?.call();
      if (mounted) Navigator.of(context).pop();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Hiba: $e')));
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.background,
      body: SafeArea(
        child: Column(
          children: [
            // Header
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
              child: Row(children: [
                const Expanded(
                  child: Text('Új skill',
                      style: TextStyle(fontSize: 20, fontWeight: FontWeight.w700, color: AppColors.text)),
                ),
              ]),
            ),
            Expanded(
              child: SingleChildScrollView(
                padding: const EdgeInsets.symmetric(horizontal: 16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    _label('Név'),
                    _textField(_nameCtrl, 'Skill neve'),
                    _label('Szín / Ikon'),
                    Row(children: [
                      Text(_view == 'colors' ? 'Szín' : 'Ikon',
                          style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: AppColors.text)),
                      const SizedBox(width: 4),
                      const Text(' (swipe: váltás)', style: TextStyle(fontSize: 11, color: AppColors.textSecondary)),
                    ]),
                    const SizedBox(height: 8),
                    GestureDetector(
                      onHorizontalDragEnd: (d) {
                        if ((d.primaryVelocity ?? 0).abs() > 200) {
                          setState(() => _view = _view == 'colors' ? 'icons' : 'colors');
                        }
                      },
                      child: _view == 'colors' ? _colorGrid() : _iconGrid(),
                    ),
                    SwitchListTile(
                      title: const Text('24 órás', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: AppColors.text)),
                      value: _is24h,
                      onChanged: (v) => setState(() => _is24h = v),
                      contentPadding: const EdgeInsets.only(top: 12),
                      activeColor: const Color(0xFF2ECDC4),
                    ),
                    if (!_is24h) ...[
                      _label('Kezdés'),
                      _timePicker(_startTime, () => _pickTime(true)),
                      _label('Vége'),
                      _timePicker(_endTime, () => _pickTime(false)),
                    ],
                    _label('Tag'),
                    ListenableBuilder(
                      listenable: AppDatabase.instance,
                      builder: (_, __) {
                        final tags = AppDatabase.instance.tags;
                        if (tags.isEmpty) {
                          return Container(
                            height: 44,
                            alignment: Alignment.centerLeft,
                            padding: const EdgeInsets.symmetric(horizontal: 12),
                            decoration: BoxDecoration(
                              color: const Color(0xFFE8F5F3),
                              borderRadius: BorderRadius.circular(8),
                            ),
                            child: const Row(
                              children: [
                                Icon(Icons.label_outline, size: 14, color: Color(0xFF2ECDC4)),
                                SizedBox(width: 8),
                                Text('Nincs tag — hozz létre a Role szekcióban',
                                    style: TextStyle(fontSize: 12, color: Color(0xFF2ECDC4))),
                              ],
                            ),
                          );
                        }
                        return Wrap(
                          spacing: 6, runSpacing: 6,
                          children: tags.map((tag) {
                            final isSelected = _selectedTagId == tag.id;
                            final gradient = getTagGradient(tag.colorSlot);
                            return GestureDetector(
                              onTap: () => setState(() =>
                                  _selectedTagId = isSelected ? null : tag.id),
                              child: Container(
                                padding: const EdgeInsets.fromLTRB(8, 6, 8, 6),
                                decoration: BoxDecoration(
                                  borderRadius: BorderRadius.circular(20),
                                  gradient: isSelected
                                      ? LinearGradient(colors: gradient, begin: Alignment.topLeft, end: Alignment.bottomRight)
                                      : null,
                                  color: isSelected ? null : const Color(0xFFEEEEEE),
                                ),
                                child: Row(mainAxisSize: MainAxisSize.min, children: [
                                  Icon(Icons.local_offer, size: 11,
                                      color: isSelected ? Colors.white : const Color(0xFF999999)),
                                  const SizedBox(width: 4),
                                  Text(tag.name,
                                      style: TextStyle(
                                        fontSize: 11,
                                        fontWeight: FontWeight.w600,
                                        color: isSelected ? Colors.white : const Color(0xFF999999),
                                      )),
                                ]),
                              ),
                            );
                          }).toList(),
                        );
                      },
                    ),
                    const SizedBox(height: 24),
                  ],
                ),
              ),
            ),
            _bottomButtons(),
          ],
        ),
      ),
    );
  }

  Widget _label(String text) => Padding(
    padding: const EdgeInsets.only(top: 16, bottom: 8),
    child: Text(text, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: AppColors.text)),
  );

  Widget _textField(TextEditingController ctrl, String hint) => TextField(
    controller: ctrl,
    decoration: InputDecoration(
      hintText: hint,
      hintStyle: const TextStyle(color: AppColors.textSecondary),
      filled: true,
      fillColor: AppColors.surface,
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(100), borderSide: const BorderSide(color: Color(0xFFDDDDDD))),
      enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(100), borderSide: const BorderSide(color: Color(0xFFDDDDDD))),
      contentPadding: const EdgeInsets.symmetric(horizontal: 18, vertical: 12),
    ),
  );

  Widget _timePicker(String time, VoidCallback onTap) => GestureDetector(
    onTap: onTap,
    child: Container(
      padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 12),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(100),
        border: Border.all(color: const Color(0xFFDDDDDD)),
      ),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(time, style: const TextStyle(fontSize: 16, color: AppColors.text)),
          const Icon(Icons.access_time, size: 20, color: AppColors.textSecondary),
        ],
      ),
    ),
  );

  Widget _colorGrid() {
    return GridView.builder(
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
        crossAxisCount: 7,
        crossAxisSpacing: 4,
        mainAxisSpacing: 4,
      ),
      itemCount: _colorSlots.length,
      itemBuilder: (_, i) {
        final slot = _colorSlots[i]['slot'] as int;
        final selected = _colorSlot == slot;
        final skillColor = getSkillColor(slot);
        return GestureDetector(
          onTap: () => setState(() => _colorSlot = slot),
          child: Container(
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              color: skillColor,
              border: selected ? Border.all(color: AppColors.text, width: 2.5) : null,
            ),
            child: selected ? const Icon(Icons.check, size: 16, color: Colors.white) : null,
          ),
        );
      },
    );
  }

  Widget _iconGrid() {
    return GridView.builder(
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
        crossAxisCount: 7,
        crossAxisSpacing: 4,
        mainAxisSpacing: 4,
      ),
      itemCount: _iconSlots.length,
      itemBuilder: (_, i) {
        final slot = _iconSlots[i]['slot'] as int;
        final icon = _iconSlots[i]['icon'] as IconData;
        final selected = _iconSlot == slot;
        return GestureDetector(
          onTap: () => setState(() => _iconSlot = slot),
          child: Container(
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              color: selected ? AppColors.primary : AppColors.surface,
              border: Border.all(color: selected ? AppColors.primary : const Color(0xFFDDDDDD)),
            ),
            child: Icon(icon, size: 16, color: selected ? Colors.white : AppColors.textSecondary),
          ),
        );
      },
    );
  }

  Widget _bottomButtons() {
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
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
              child: const Center(child: Text('Mégse', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600, color: AppColors.text))),
            ),
          ),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: GestureDetector(
            onTap: _submitting ? null : _submit,
            child: Container(
              padding: const EdgeInsets.symmetric(vertical: 14),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(24),
                gradient: const LinearGradient(colors: [Color(0xFF2ECDC4), Color(0xFF29ABE2)]),
              ),
              child: Center(child: Text(
                _submitting ? 'Mentés...' : 'OK',
                style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600, color: Colors.white),
              )),
            ),
          ),
        ),
      ]),
    );
  }
}
