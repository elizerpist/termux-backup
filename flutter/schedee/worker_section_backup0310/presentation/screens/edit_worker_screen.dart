import 'dart:async';
// ignore: avoid_web_libraries_in_flutter
import 'dart:html' as html;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../../core/database/app_database.dart';
import '../../core/models/worker.dart';
import '../../core/theme/app_colors.dart';
import '../../core/utils/slot_manager.dart';
import '../widgets/skill_card.dart';

class EditWorkerScreen extends StatefulWidget {
  final String workerId;
  final VoidCallback? onWorkerUpdated;

  const EditWorkerScreen({super.key, required this.workerId, this.onWorkerUpdated});

  @override
  State<EditWorkerScreen> createState() => _EditWorkerScreenState();
}

class _EditWorkerScreenState extends State<EditWorkerScreen> {
  Worker? _worker;
  String _avatarMode = 'icon';
  String? _photoDataUrl;
  final _firstNameCtrl = TextEditingController();
  final _lastNameCtrl = TextEditingController();
  int _colorSlot = 0;
  int _iconSlot = 1;
  bool _submitting = false;
  String _view = 'colors';
  List<String> _competencyIds = [];
  int _maxMonthlyHours = 160;
  double _vacationPercentage = 1.0;
  bool _overtimeAllowed = false;
  int _maxOvertimeHours = 0;
  final _maxMonthlyHoursCtrl = TextEditingController(text: '160');
  final _maxOvertimeHoursCtrl = TextEditingController(text: '0');

  final _colorSlots = getAllWorkerColorSlots();
  final _iconSlots = getAllIconSlots();

  @override
  void initState() {
    super.initState();
    _loadWorker();
  }

  void _loadWorker() {
    final w = AppDatabase.instance.getWorkerById(widget.workerId);
    if (w == null) return;
    setState(() {
      _worker = w;
      _firstNameCtrl.text = w.firstName ?? '';
      _lastNameCtrl.text = w.lastName ?? '';
      _colorSlot = w.colorSlot;
      _iconSlot = w.iconSlot;
      _photoDataUrl = w.photoDataUrl;
      _avatarMode = w.photoDataUrl != null ? 'photo' : 'icon';
      _competencyIds = List.from(w.competencyIds);
      _maxMonthlyHours = w.maxMonthlyHours;
      _vacationPercentage = w.vacationPercentage;
      _overtimeAllowed = w.overtimeAllowed;
      _maxOvertimeHours = w.maxOvertimeHours;
      _maxMonthlyHoursCtrl.text = w.maxMonthlyHours.toString();
      _maxOvertimeHoursCtrl.text = w.maxOvertimeHours.toString();
    });
  }

  @override
  void dispose() {
    _firstNameCtrl.dispose();
    _lastNameCtrl.dispose();
    _maxMonthlyHoursCtrl.dispose();
    _maxOvertimeHoursCtrl.dispose();
    super.dispose();
  }

  Future<void> _pickPhoto() async {
    final completer = Completer<String?>();
    final input = html.FileUploadInputElement();
    input.accept = 'image/*';
    input.click();
    input.onChange.listen((event) {
      final file = input.files?.first;
      if (file == null) { completer.complete(null); return; }
      final reader = html.FileReader();
      reader.readAsDataUrl(file);
      reader.onLoad.listen((_) => completer.complete(reader.result as String?));
    });
    final result = await completer.future;
    if (result != null && mounted) setState(() => _photoDataUrl = result);
  }

  Future<void> _submit() async {
    if (_firstNameCtrl.text.trim().isEmpty && _lastNameCtrl.text.trim().isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Kérlek add meg a nevet!')));
      return;
    }
    setState(() => _submitting = true);
    try {
      await AppDatabase.instance.updateWorker(
        widget.workerId,
        firstName: _firstNameCtrl.text.trim().isEmpty ? null : _firstNameCtrl.text.trim(),
        lastName: _lastNameCtrl.text.trim().isEmpty ? null : _lastNameCtrl.text.trim(),
        colorSlot: _colorSlot,
        iconSlot: _iconSlot,
        photoDataUrl: _avatarMode == 'photo' ? _photoDataUrl : null,
        competencyIds: _competencyIds,
        maxMonthlyHours: _maxMonthlyHours,
        vacationPercentage: _vacationPercentage,
        overtimeAllowed: _overtimeAllowed,
        maxOvertimeHours: _maxOvertimeHours,
      );
      widget.onWorkerUpdated?.call();
      if (mounted) Navigator.of(context).pop();
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Hiba: $e')));
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  Future<void> _delete() async {
    final name = _worker?.name ?? 'ezt a munkavállalót';
    final confirm = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Törlés'),
        content: Text('Biztosan törlöd $name-t?'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Mégse')),
          TextButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Törlés', style: TextStyle(color: Colors.red)),
          ),
        ],
      ),
    );
    if (confirm != true || !mounted) return;
    await AppDatabase.instance.deleteWorker(widget.workerId);
    widget.onWorkerUpdated?.call();
    if (mounted) Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) {
    if (_worker == null) {
      return const Scaffold(body: Center(child: CircularProgressIndicator()));
    }
    final allSkills = AppDatabase.instance.skills;
    return Scaffold(
      backgroundColor: AppColors.background,
      body: SafeArea(
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
              child: Row(children: [
                const Expanded(
                  child: Text('Munkavállaló szerkesztése',
                      style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700, color: AppColors.text)),
                ),
                GestureDetector(
                  onTap: _delete,
                  child: const Icon(Icons.delete_outline, size: 24, color: Colors.red),
                ),
              ]),
            ),
            Expanded(
              child: SingleChildScrollView(
                padding: const EdgeInsets.symmetric(horizontal: 16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    _label('Avatar típus'),
                    _avatarToggle(),
                    const SizedBox(height: 12),
                    if (_avatarMode == 'photo') _photoSection(),
                    if (_avatarMode == 'icon') _iconColorSection(),
                    _label('Keresztnév'),
                    _textField(_firstNameCtrl, 'Keresztnév'),
                    _label('Családinév'),
                    _textField(_lastNameCtrl, 'Családinév'),
                    if (allSkills.isNotEmpty) ...[
                      _label('Kompetenciák'),
                      _competencySection(allSkills),
                    ],
                    _label('Havi max. óra'),
                    TextField(
                      controller: _maxMonthlyHoursCtrl,
                      keyboardType: TextInputType.number,
                      inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                      decoration: InputDecoration(
                        hintText: 'Havi max. óra',
                        hintStyle: const TextStyle(color: AppColors.textSecondary),
                        filled: true,
                        fillColor: AppColors.surface,
                        border: OutlineInputBorder(borderRadius: BorderRadius.circular(100), borderSide: const BorderSide(color: Color(0xFFDDDDDD))),
                        enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(100), borderSide: const BorderSide(color: Color(0xFFDDDDDD))),
                        contentPadding: const EdgeInsets.symmetric(horizontal: 18, vertical: 12),
                      ),
                      onChanged: (v) => setState(() => _maxMonthlyHours = int.tryParse(v) ?? 160),
                    ),
                    _label('Szabadság aránya (${(_vacationPercentage * 100).round()}%)'),
                    Slider(
                      value: _vacationPercentage,
                      min: 0.0,
                      max: 1.0,
                      divisions: 10,
                      label: '${(_vacationPercentage * 100).round()}%',
                      onChanged: (v) => setState(() => _vacationPercentage = v),
                    ),
                    Row(children: [
                      Expanded(child: Text('Túlóra engedélyezett',
                          style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: AppColors.text))),
                      Switch(
                        value: _overtimeAllowed,
                        onChanged: (v) => setState(() => _overtimeAllowed = v),
                      ),
                    ]),
                    if (_overtimeAllowed) ...[
                      _label('Max. túlóra (h)'),
                      TextField(
                        controller: _maxOvertimeHoursCtrl,
                        keyboardType: TextInputType.number,
                        inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                        decoration: InputDecoration(
                          hintText: 'Max. túlóra (h)',
                          hintStyle: const TextStyle(color: AppColors.textSecondary),
                          filled: true,
                          fillColor: AppColors.surface,
                          border: OutlineInputBorder(borderRadius: BorderRadius.circular(100), borderSide: const BorderSide(color: Color(0xFFDDDDDD))),
                          enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(100), borderSide: const BorderSide(color: Color(0xFFDDDDDD))),
                          contentPadding: const EdgeInsets.symmetric(horizontal: 18, vertical: 12),
                        ),
                        onChanged: (v) => setState(() => _maxOvertimeHours = int.tryParse(v) ?? 0),
                      ),
                    ],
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

  Widget _competencySection(List skills) {
    return Wrap(
      spacing: 6,
      runSpacing: 6,
      children: skills.map((s) {
        final selected = _competencyIds.contains(s.id);
        return SkillPill(
          skill: s,
          selected: selected,
          onTap: () => setState(() {
            if (selected) {
              _competencyIds = _competencyIds.where((id) => id != s.id).toList();
            } else {
              _competencyIds = [..._competencyIds, s.id];
            }
          }),
        );
      }).toList(),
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

  Widget _avatarToggle() {
    return Container(
      decoration: BoxDecoration(color: AppColors.surface, borderRadius: BorderRadius.circular(100)),
      padding: const EdgeInsets.all(3),
      child: Row(children: [
        _avatarTab('icon', Icons.palette_outlined, 'Szín + Ikon'),
        _avatarTab('photo', Icons.camera_alt_outlined, 'Profilkép'),
      ]),
    );
  }

  Widget _avatarTab(String mode, IconData icon, String label) {
    final active = _avatarMode == mode;
    return Expanded(
      child: GestureDetector(
        onTap: () => setState(() => _avatarMode = mode),
        child: active
            ? Container(
                padding: const EdgeInsets.symmetric(vertical: 6),
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(100),
                  gradient: const LinearGradient(colors: [Color(0xFF2ECDC4), Color(0xFF29ABE2)]),
                ),
                child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                  Icon(icon, size: 12, color: Colors.white),
                  const SizedBox(width: 5),
                  Text(label, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: Colors.white)),
                ]),
              )
            : Padding(
                padding: const EdgeInsets.symmetric(vertical: 6),
                child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                  Icon(icon, size: 12, color: AppColors.textSecondary),
                  const SizedBox(width: 5),
                  Text(label, style: const TextStyle(fontSize: 12, color: AppColors.textSecondary)),
                ]),
              ),
      ),
    );
  }

  Widget _photoSection() => Column(children: [
    GestureDetector(
      onTap: _pickPhoto,
      child: CircleAvatar(
        radius: 48,
        backgroundColor: const Color(0xFFEEEEEE),
        backgroundImage: _photoDataUrl != null ? NetworkImage(_photoDataUrl!) : null,
        child: _photoDataUrl == null ? const Icon(Icons.camera_alt, size: 36, color: AppColors.textSecondary) : null,
      ),
    ),
    const SizedBox(height: 10),
    GestureDetector(
      onTap: _pickPhoto,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
        decoration: BoxDecoration(color: AppColors.surface, borderRadius: BorderRadius.circular(100), border: Border.all(color: const Color(0xFFDDDDDD))),
        child: const Row(mainAxisSize: MainAxisSize.min, children: [
          Icon(Icons.image_outlined, size: 16), SizedBox(width: 6), Text('Kép kiválasztása'),
        ]),
      ),
    ),
  ]);

  Widget _iconColorSection() => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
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
    ],
  );

  Widget _colorGrid() {
    return GridView.builder(
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
        crossAxisCount: 7, crossAxisSpacing: 4, mainAxisSpacing: 4,
      ),
      itemCount: _colorSlots.length,
      itemBuilder: (_, i) {
        final slot = _colorSlots[i]['slot'] as int;
        final selected = _colorSlot == slot;
        final colors = getWorkerGradient(slot);
        return GestureDetector(
          onTap: () => setState(() => _colorSlot = slot),
          child: Container(
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              gradient: LinearGradient(colors: colors, begin: Alignment.topLeft, end: Alignment.bottomRight),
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
        crossAxisCount: 7, crossAxisSpacing: 4, mainAxisSpacing: 4,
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

  Widget _bottomButtons() => Padding(
    padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
    child: Row(children: [
      Expanded(
        child: GestureDetector(
          onTap: () => Navigator.of(context).pop(),
          child: Container(
            padding: const EdgeInsets.symmetric(vertical: 14),
            decoration: BoxDecoration(color: AppColors.surface, borderRadius: BorderRadius.circular(24),
                border: Border.all(color: const Color(0xFFDDDDDD))),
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
            decoration: BoxDecoration(borderRadius: BorderRadius.circular(24),
                gradient: const LinearGradient(colors: [Color(0xFF2ECDC4), Color(0xFF29ABE2)])),
            child: Center(child: Text(_submitting ? 'Mentés...' : 'OK',
                style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600, color: Colors.white))),
          ),
        ),
      ),
    ]),
  );
}
