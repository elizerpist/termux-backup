import 'package:flutter/material.dart';
import '../../core/database/app_database.dart';
import '../../core/models/event.dart';
import '../../core/theme/app_colors.dart';
import '../../core/utils/slot_manager.dart';

class AddEventScreen extends StatefulWidget {
  final VoidCallback? onEventCreated;
  const AddEventScreen({super.key, this.onEventCreated});

  @override
  State<AddEventScreen> createState() => _AddEventScreenState();
}

class _AddEventScreenState extends State<AddEventScreen> {
  final _nameCtrl = TextEditingController();
  int _colorSlot = 0;
  late DateTime _startDate;
  late TimeOfDay _startTime;
  late DateTime _endDate;
  late TimeOfDay _endTime;
  bool _countsAsWorkTime = false;
  bool _scopeEveryone = true;
  List<String> _scopeWorkerIds = [];
  List<String> _scopeTeamIds = [];
  bool _submitting = false;

  final _colorSlots = getAllEventColorSlots();

  @override
  void initState() {
    super.initState();
    final now = DateTime.now();
    _startDate = now;
    _startTime = TimeOfDay(hour: now.hour, minute: 0);
    _endDate = now;
    _endTime = TimeOfDay(hour: (now.hour + 1) % 24, minute: 0);
  }

  @override
  void dispose() {
    _nameCtrl.dispose();
    super.dispose();
  }

  Future<void> _pickStartDate() async {
    final picked = await showDatePicker(
      context: context,
      initialDate: _startDate,
      firstDate: DateTime(2020),
      lastDate: DateTime(2100),
    );
    if (picked != null) setState(() => _startDate = picked);
  }

  Future<void> _pickStartTime() async {
    final picked = await showTimePicker(
      context: context,
      initialTime: _startTime,
    );
    if (picked != null) setState(() => _startTime = picked);
  }

  Future<void> _pickEndDate() async {
    final picked = await showDatePicker(
      context: context,
      initialDate: _endDate,
      firstDate: DateTime(2020),
      lastDate: DateTime(2100),
    );
    if (picked != null) setState(() => _endDate = picked);
  }

  Future<void> _pickEndTime() async {
    final picked = await showTimePicker(
      context: context,
      initialTime: _endTime,
    );
    if (picked != null) setState(() => _endTime = picked);
  }

  Future<void> _submit() async {
    if (_nameCtrl.text.trim().isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Kérlek add meg az event nevét!')));
      return;
    }
    setState(() => _submitting = true);
    try {
      await AppDatabase.instance.createEvent(
        name: _nameCtrl.text.trim(),
        colorSlot: _colorSlot,
        startDateTime: DateTime(_startDate.year, _startDate.month, _startDate.day, _startTime.hour, _startTime.minute),
        endDateTime: DateTime(_endDate.year, _endDate.month, _endDate.day, _endTime.hour, _endTime.minute),
        countsAsWorkTime: _countsAsWorkTime,
        workerScope: WorkerScope(
          everyone: _scopeEveryone,
          workerIds: _scopeWorkerIds,
          teamIds: _scopeTeamIds,
        ),
      );
      widget.onEventCreated?.call();
      if (mounted) Navigator.of(context).pop();
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Hiba: $e')));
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
                  child: Text('Új event',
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
                    _textField(_nameCtrl, 'Event neve'),
                    _label('Szín'),
                    _colorGrid(),
                    _label('Kezdés'),
                    _dateTimeRow(_startDate, _startTime, _pickStartDate, _pickStartTime),
                    _label('Befejezés'),
                    _dateTimeRow(_endDate, _endTime, _pickEndDate, _pickEndTime),
                    const SizedBox(height: 8),
                    _switchTile('Beleszámít munkaidőbe?', _countsAsWorkTime, (v) => setState(() => _countsAsWorkTime = v)),
                    const SizedBox(height: 8),
                    _label('Hatókör'),
                    _switchTile('Mindenki', _scopeEveryone, (v) => setState(() => _scopeEveryone = v)),
                    if (!_scopeEveryone) ...[
                      _workerMultiSelect(),
                      _teamMultiSelect(),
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
        final color = getEventColor(slot);
        return GestureDetector(
          onTap: () => setState(() => _colorSlot = slot),
          child: Container(
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              color: color,
              border: selected ? Border.all(color: AppColors.text, width: 2.5) : null,
            ),
            child: selected ? const Icon(Icons.check, size: 16, color: Colors.white) : null,
          ),
        );
      },
    );
  }

  Widget _dateTimeRow(DateTime date, TimeOfDay time, VoidCallback onDateTap, VoidCallback onTimeTap) {
    final dateStr = '${date.year}.${date.month.toString().padLeft(2, '0')}.${date.day.toString().padLeft(2, '0')}';
    final timeStr = '${time.hour.toString().padLeft(2, '0')}:${time.minute.toString().padLeft(2, '0')}';
    return Row(
      children: [
        Expanded(
          child: GestureDetector(
            onTap: onDateTap,
            child: Container(
              padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 16),
              decoration: BoxDecoration(
                color: AppColors.surface,
                borderRadius: BorderRadius.circular(100),
                border: Border.all(color: const Color(0xFFDDDDDD)),
              ),
              child: Row(
                children: [
                  const Icon(Icons.calendar_today, size: 16, color: AppColors.textSecondary),
                  const SizedBox(width: 8),
                  Text(dateStr, style: const TextStyle(fontSize: 14, color: AppColors.text)),
                ],
              ),
            ),
          ),
        ),
        const SizedBox(width: 8),
        Expanded(
          child: GestureDetector(
            onTap: onTimeTap,
            child: Container(
              padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 16),
              decoration: BoxDecoration(
                color: AppColors.surface,
                borderRadius: BorderRadius.circular(100),
                border: Border.all(color: const Color(0xFFDDDDDD)),
              ),
              child: Row(
                children: [
                  const Icon(Icons.access_time, size: 16, color: AppColors.textSecondary),
                  const SizedBox(width: 8),
                  Text(timeStr, style: const TextStyle(fontSize: 14, color: AppColors.text)),
                ],
              ),
            ),
          ),
        ),
      ],
    );
  }

  Widget _switchTile(String title, bool value, ValueChanged<bool> onChanged) {
    return Row(
      children: [
        Expanded(
          child: Text(title, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: AppColors.text)),
        ),
        Switch(value: value, onChanged: onChanged),
      ],
    );
  }

  Widget _workerMultiSelect() {
    final workers = AppDatabase.instance.workers;
    if (workers.isEmpty) return const SizedBox.shrink();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _label('Munkavállalók'),
        ...workers.map((w) {
          final selected = _scopeWorkerIds.contains(w.id);
          final name = [w.lastName, w.firstName].where((n) => n != null && n.isNotEmpty).join(' ');
          return CheckboxListTile(
            value: selected,
            title: Text(name.isEmpty ? '(névtelen)' : name,
                style: const TextStyle(fontSize: 14, color: AppColors.text)),
            dense: true,
            contentPadding: EdgeInsets.zero,
            controlAffinity: ListTileControlAffinity.leading,
            onChanged: (_) => setState(() {
              if (selected) {
                _scopeWorkerIds = _scopeWorkerIds.where((id) => id != w.id).toList();
              } else {
                _scopeWorkerIds = [..._scopeWorkerIds, w.id];
              }
            }),
          );
        }),
      ],
    );
  }

  Widget _teamMultiSelect() {
    final teams = AppDatabase.instance.teams;
    if (teams.isEmpty) return const SizedBox.shrink();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _label('Csapatok'),
        ...teams.map((t) {
          final selected = _scopeTeamIds.contains(t.id);
          return CheckboxListTile(
            value: selected,
            title: Text(t.name, style: const TextStyle(fontSize: 14, color: AppColors.text)),
            dense: true,
            contentPadding: EdgeInsets.zero,
            controlAffinity: ListTileControlAffinity.leading,
            onChanged: (_) => setState(() {
              if (selected) {
                _scopeTeamIds = _scopeTeamIds.where((id) => id != t.id).toList();
              } else {
                _scopeTeamIds = [..._scopeTeamIds, t.id];
              }
            }),
          );
        }),
      ],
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
