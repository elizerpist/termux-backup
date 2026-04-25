import 'package:flutter/material.dart';
import '../../core/database/app_database.dart';
import '../../core/models/event.dart';
import '../../core/theme/app_colors.dart';
import '../../core/utils/slot_manager.dart';

class EditEventScreen extends StatefulWidget {
  final String eventId;
  final VoidCallback? onEventUpdated;
  final void Function(String eventId)? onEventDeleted;

  const EditEventScreen({
    super.key,
    required this.eventId,
    this.onEventUpdated,
    this.onEventDeleted,
  });

  @override
  State<EditEventScreen> createState() => _EditEventScreenState();
}

class _EditEventScreenState extends State<EditEventScreen> {
  Event? _event;
  final _nameCtrl = TextEditingController();
  int _colorSlot = 0;
  DateTime _startDateTime = DateTime.now();
  DateTime _endDateTime = DateTime.now().add(const Duration(hours: 1));
  bool _countsAsWorkTime = false;
  bool _scopeEveryone = true;
  List<String> _scopeWorkerIds = [];
  List<String> _scopeTeamIds = [];
  bool _submitting = false;

  final _colorSlots = getAllEventColorSlots();

  @override
  void initState() {
    super.initState();
    _loadEvent();
  }

  void _loadEvent() {
    final e = AppDatabase.instance.getEventById(widget.eventId);
    if (e == null) return;
    setState(() {
      _event = e;
      _nameCtrl.text = e.name;
      _colorSlot = e.colorSlot;
      _startDateTime = e.startDateTime;
      _endDateTime = e.endDateTime;
      _countsAsWorkTime = e.countsAsWorkTime;
      _scopeEveryone = e.workerScope.everyone;
      _scopeWorkerIds = List.from(e.workerScope.workerIds);
      _scopeTeamIds = List.from(e.workerScope.teamIds);
    });
  }

  @override
  void dispose() {
    _nameCtrl.dispose();
    super.dispose();
  }

  Future<void> _pickStartDate() async {
    final date = await showDatePicker(
      context: context,
      initialDate: _startDateTime,
      firstDate: DateTime(2020),
      lastDate: DateTime(2100),
    );
    if (date == null || !mounted) return;
    setState(() {
      _startDateTime = DateTime(
        date.year, date.month, date.day,
        _startDateTime.hour, _startDateTime.minute,
      );
      if (_endDateTime.isBefore(_startDateTime)) {
        _endDateTime = _startDateTime.add(const Duration(hours: 1));
      }
    });
  }

  Future<void> _pickStartTime() async {
    final time = await showTimePicker(
      context: context,
      initialTime: TimeOfDay.fromDateTime(_startDateTime),
    );
    if (time == null || !mounted) return;
    setState(() {
      _startDateTime = DateTime(
        _startDateTime.year, _startDateTime.month, _startDateTime.day,
        time.hour, time.minute,
      );
      if (_endDateTime.isBefore(_startDateTime)) {
        _endDateTime = _startDateTime.add(const Duration(hours: 1));
      }
    });
  }

  Future<void> _pickEndDate() async {
    final date = await showDatePicker(
      context: context,
      initialDate: _endDateTime,
      firstDate: _startDateTime,
      lastDate: DateTime(2100),
    );
    if (date == null || !mounted) return;
    setState(() {
      _endDateTime = DateTime(
        date.year, date.month, date.day,
        _endDateTime.hour, _endDateTime.minute,
      );
    });
  }

  Future<void> _pickEndTime() async {
    final time = await showTimePicker(
      context: context,
      initialTime: TimeOfDay.fromDateTime(_endDateTime),
    );
    if (time == null || !mounted) return;
    setState(() {
      _endDateTime = DateTime(
        _endDateTime.year, _endDateTime.month, _endDateTime.day,
        time.hour, time.minute,
      );
    });
  }

  Future<void> _submit() async {
    if (_nameCtrl.text.trim().isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Kérlek add meg az esemény nevét!')),
      );
      return;
    }
    setState(() => _submitting = true);
    try {
      await AppDatabase.instance.updateEvent(
        widget.eventId,
        name: _nameCtrl.text.trim(),
        colorSlot: _colorSlot,
        startDateTime: _startDateTime,
        endDateTime: _endDateTime,
        countsAsWorkTime: _countsAsWorkTime,
        workerScope: WorkerScope(
          everyone: _scopeEveryone,
          workerIds: _scopeWorkerIds,
          teamIds: _scopeTeamIds,
        ),
      );
      widget.onEventUpdated?.call();
      if (mounted) Navigator.of(context).pop();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Hiba: $e')),
        );
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  Future<void> _delete() async {
    final confirm = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(backgroundColor: Colors.white,
        title: const Text('Törlés'),
        content: Text('Biztosan törlöd a(z) "${_nameCtrl.text}" eventet?'),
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
    Navigator.of(context).pop();
    widget.onEventDeleted?.call(widget.eventId);
    await AppDatabase.instance.deleteEvent(widget.eventId);
    widget.onEventUpdated?.call();
  }

  Future<void> _assignAllScopeWorkers() async {
    await AppDatabase.instance.assignAllScopeWorkersToEvent(widget.eventId);
    _loadEvent();
    if (mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Minden scope-beli munkavállaló hozzárendelve!')),
      );
    }
  }

  String _formatDate(DateTime dt) =>
      '${dt.year}.${dt.month.toString().padLeft(2, '0')}.${dt.day.toString().padLeft(2, '0')}';

  String _formatTime(DateTime dt) =>
      '${dt.hour.toString().padLeft(2, '0')}:${dt.minute.toString().padLeft(2, '0')}';

  @override
  Widget build(BuildContext context) {
    if (_event == null) {
      return const Scaffold(body: Center(child: CircularProgressIndicator()));
    }
    final allWorkers = AppDatabase.instance.workers;
    final allTeams = AppDatabase.instance.teams;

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
                  child: Text('Esemény szerkesztése',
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
                    // Name
                    _label('Név'),
                    _textField(_nameCtrl, 'Esemény neve'),

                    // Color
                    _label('Szín'),
                    _colorGrid(),

                    // Start datetime
                    _label('Kezdés'),
                    _dateTimePicker(
                      date: _startDateTime,
                      onPickDate: _pickStartDate,
                      onPickTime: _pickStartTime,
                    ),

                    // End datetime
                    _label('Befejezés'),
                    _dateTimePicker(
                      date: _endDateTime,
                      onPickDate: _pickEndDate,
                      onPickTime: _pickEndTime,
                    ),

                    // Counts as work time
                    const SizedBox(height: 12),
                    Row(children: [
                      const Expanded(
                        child: Text('Munkaidőnek számít',
                            style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: AppColors.text)),
                      ),
                      Switch(
                        value: _countsAsWorkTime,
                        onChanged: (v) => setState(() => _countsAsWorkTime = v),
                      ),
                    ]),

                    // Worker scope
                    _label('Munkavállalói kör'),
                    _scopeSection(allWorkers, allTeams),

                    // Assign all scope workers button
                    const SizedBox(height: 16),
                    SizedBox(
                      width: double.infinity,
                      child: OutlinedButton.icon(
                        onPressed: _assignAllScopeWorkers,
                        icon: const Icon(Icons.group_add, size: 18),
                        label: const Text('Hozzáadás mindenkihez'),
                        style: OutlinedButton.styleFrom(
                          foregroundColor: AppColors.primary,
                          side: const BorderSide(color: AppColors.primary),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(24),
                          ),
                          padding: const EdgeInsets.symmetric(vertical: 12),
                        ),
                      ),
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

  Widget _scopeSection(List allWorkers, List allTeams) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        // Everyone toggle
        Row(children: [
          const Expanded(
            child: Text('Mindenki',
                style: TextStyle(fontSize: 13, fontWeight: FontWeight.w500, color: AppColors.text)),
          ),
          Switch(
            value: _scopeEveryone,
            onChanged: (v) => setState(() => _scopeEveryone = v),
          ),
        ]),
        if (!_scopeEveryone) ...[
          // Team selection
          if (allTeams.isNotEmpty) ...[
            const SizedBox(height: 8),
            const Text('Csapatok', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.textSecondary)),
            const SizedBox(height: 4),
            Wrap(
              spacing: 6,
              runSpacing: 6,
              children: allTeams.map((t) {
                final selected = _scopeTeamIds.contains(t.id);
                return GestureDetector(
                  onTap: () => setState(() {
                    if (selected) {
                      _scopeTeamIds = _scopeTeamIds.where((id) => id != t.id).toList();
                    } else {
                      _scopeTeamIds = [..._scopeTeamIds, t.id];
                    }
                  }),
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                    decoration: BoxDecoration(
                      color: selected ? AppColors.primary.withOpacity(0.15) : AppColors.surface,
                      borderRadius: BorderRadius.circular(100),
                      border: Border.all(
                        color: selected ? AppColors.primary : const Color(0xFFDDDDDD),
                      ),
                    ),
                    child: Text(
                      t.name,
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w500,
                        color: selected ? AppColors.primary : AppColors.text,
                      ),
                    ),
                  ),
                );
              }).toList(),
            ),
          ],
          // Worker selection
          if (allWorkers.isNotEmpty) ...[
            const SizedBox(height: 8),
            const Text('Munkavállalók', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.textSecondary)),
            const SizedBox(height: 4),
            Wrap(
              spacing: 6,
              runSpacing: 6,
              children: allWorkers.map((w) {
                final selected = _scopeWorkerIds.contains(w.id);
                return GestureDetector(
                  onTap: () => setState(() {
                    if (selected) {
                      _scopeWorkerIds = _scopeWorkerIds.where((id) => id != w.id).toList();
                    } else {
                      _scopeWorkerIds = [..._scopeWorkerIds, w.id];
                    }
                  }),
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                    decoration: BoxDecoration(
                      color: selected ? AppColors.primary.withOpacity(0.15) : AppColors.surface,
                      borderRadius: BorderRadius.circular(100),
                      border: Border.all(
                        color: selected ? AppColors.primary : const Color(0xFFDDDDDD),
                      ),
                    ),
                    child: Text(
                      w.name ?? w.id,
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w500,
                        color: selected ? AppColors.primary : AppColors.text,
                      ),
                    ),
                  ),
                );
              }).toList(),
            ),
          ],
        ],
      ],
    );
  }

  Widget _dateTimePicker({
    required DateTime date,
    required VoidCallback onPickDate,
    required VoidCallback onPickTime,
  }) {
    return Row(
      children: [
        Expanded(
          child: GestureDetector(
            onTap: onPickDate,
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
              decoration: BoxDecoration(
                color: AppColors.surface,
                borderRadius: BorderRadius.circular(100),
                border: Border.all(color: const Color(0xFFDDDDDD)),
              ),
              child: Row(children: [
                const Icon(Icons.calendar_today, size: 16, color: AppColors.textSecondary),
                const SizedBox(width: 8),
                Text(_formatDate(date),
                    style: const TextStyle(fontSize: 14, color: AppColors.text)),
              ]),
            ),
          ),
        ),
        const SizedBox(width: 8),
        GestureDetector(
          onTap: onPickTime,
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
            decoration: BoxDecoration(
              color: AppColors.surface,
              borderRadius: BorderRadius.circular(100),
              border: Border.all(color: const Color(0xFFDDDDDD)),
            ),
            child: Row(children: [
              const Icon(Icons.access_time, size: 16, color: AppColors.textSecondary),
              const SizedBox(width: 8),
              Text(_formatTime(date),
                  style: const TextStyle(fontSize: 14, color: AppColors.text)),
            ]),
          ),
        ),
      ],
    );
  }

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

  Widget _label(String text) => Padding(
    padding: const EdgeInsets.only(top: 16, bottom: 8),
    child: Text(text,
        style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: AppColors.text)),
  );

  Widget _textField(TextEditingController ctrl, String hint) => TextField(
    controller: ctrl,
    decoration: InputDecoration(
      hintText: hint,
      hintStyle: const TextStyle(color: AppColors.textSecondary),
      filled: true,
      fillColor: AppColors.surface,
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(100),
        borderSide: const BorderSide(color: Color(0xFFDDDDDD)),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(100),
        borderSide: const BorderSide(color: Color(0xFFDDDDDD)),
      ),
      contentPadding: const EdgeInsets.symmetric(horizontal: 18, vertical: 12),
    ),
  );

  Widget _bottomButtons() => Padding(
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
            child: const Center(
              child: Text('Mégse',
                  style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600, color: AppColors.text)),
            ),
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
            child: Center(
              child: Text(
                _submitting ? 'Mentés...' : 'OK',
                style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600, color: Colors.white),
              ),
            ),
          ),
        ),
      ),
    ]),
  );
}
