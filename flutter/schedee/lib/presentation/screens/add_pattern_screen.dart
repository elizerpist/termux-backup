import 'package:flutter/material.dart';
import '../../core/database/app_database.dart';
import '../../core/models/pattern.dart';
import '../../core/theme/app_colors.dart';
import '../../core/utils/id_generator.dart';
import '../../core/utils/menu_item_watcher.dart';
import '../../core/utils/day_column_engine.dart' show calculateScheduleColumns;
import '../../core/utils/slot_manager.dart';

class _EditableRow {
  final String unitId;
  final String unitType;
  final String unitName;
  final Color unitColor;
  final IconData unitIcon;
  int sortOrder;
  List<bool> slots;
  List<PatternColumn>? customColumns;

  _EditableRow({
    required this.unitId,
    required this.unitType,
    required this.unitName,
    required this.unitColor,
    required this.unitIcon,
    required this.sortOrder,
    required this.slots,
    this.customColumns,
  });
}

class _PatternBlockDrag {
  final int sourceColIndex;
  final int blockIndex;
  final PatternBlock block;
  const _PatternBlockDrag({required this.sourceColIndex, required this.blockIndex, required this.block});
}

class AddPatternScreen extends StatefulWidget {
  final VoidCallback? onPatternCreated;
  const AddPatternScreen({super.key, this.onPatternCreated});

  @override
  State<AddPatternScreen> createState() => _AddPatternScreenState();
}

class _AddPatternScreenState extends State<AddPatternScreen> {
  PatternType _type = PatternType.weekly;
  final _nameCtrl = TextEditingController();
  List<_EditableRow> _rows = [];
  bool _showUnitPicker = false;
  bool _submitting = false;
  final Set<int> _expandedRows = {};

  @override
  void dispose() {
    _nameCtrl.dispose();
    super.dispose();
  }

  List<bool> _defaultSlots() {
    return _type == PatternType.weekly
        ? List.filled(7, false)
        : [false];
  }

  void _switchType(PatternType newType) {
    if (newType == _type) return;
    setState(() {
      _type = newType;
      for (final row in _rows) {
        row.slots = _type == PatternType.weekly
            ? List.filled(7, false)
            : [false];
      }
    });
  }

  void _addUnit(MenuItemEntry item) {
    setState(() {
      _rows.add(_EditableRow(
        unitId: item.id,
        unitType: item.type.name,
        unitName: item.name,
        unitColor: item.color,
        unitIcon: item.icon,
        sortOrder: _rows.length,
        slots: _defaultSlots(),
      ));
      _showUnitPicker = false;
    });
  }

  void _duplicateRow(int index) {
    final src = _rows[index];
    setState(() {
      _rows.insert(index + 1, _EditableRow(
        unitId: src.unitId,
        unitType: src.unitType,
        unitName: src.unitName,
        unitColor: src.unitColor,
        unitIcon: src.unitIcon,
        sortOrder: src.sortOrder,
        slots: List.of(src.slots),
        customColumns: src.customColumns?.map((c) => c.deepCopy()).toList(),
      ));
      _reindex();
    });
  }

  void _deleteRow(int index) {
    setState(() {
      _rows.removeAt(index);
      _reindex();
    });
  }

  void _reindex() {
    for (var i = 0; i < _rows.length; i++) {
      _rows[i].sortOrder = i;
    }
  }

  void _toggleSlot(int rowIndex, int slotIndex) {
    setState(() {
      _rows[rowIndex].slots[slotIndex] = !_rows[rowIndex].slots[slotIndex];
    });
  }

  void _addSlot(int rowIndex) {
    setState(() {
      _rows[rowIndex].slots.add(false);
    });
  }

  void _removeSlot(int rowIndex, int slotIndex) {
    if (_rows[rowIndex].slots.length <= 1) return;
    setState(() {
      _rows[rowIndex].slots.removeAt(slotIndex);
    });
  }

  Future<void> _submit() async {
    if (_nameCtrl.text.trim().isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Kérlek add meg a pattern nevét!')),
      );
      return;
    }
    setState(() => _submitting = true);
    try {
      final pattern = SchedulePattern(
        id: generateId(),
        name: _nameCtrl.text.trim(),
        type: _type,
        rows: _rows.map((r) => PatternRow(
          unitId: r.unitId,
          unitType: r.unitType,
          sortOrder: r.sortOrder,
          slots: List.of(r.slots),
          customColumns: r.customColumns?.map((c) => c.deepCopy()).toList(),
        )).toList(),
      );
      await AppDatabase.instance.addPattern(pattern);
      widget.onPatternCreated?.call();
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

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.background,
      body: SafeArea(
        child: Stack(
          children: [
            Column(
              children: [
                // Header
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                  child: Row(
                    children: [
                      const Expanded(
                        child: Text(
                          'Új pattern',
                          style: TextStyle(fontSize: 20, fontWeight: FontWeight.w700, color: AppColors.text),
                        ),
                      ),
                    ],
                  ),
                ),

                // Content
                Expanded(
                  child: SingleChildScrollView(
                    padding: const EdgeInsets.symmetric(horizontal: 16),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        _label('Név'),
                        _textField(_nameCtrl, 'Pattern neve'),
                        const SizedBox(height: 16),

                        _label('Típus'),
                        _typeToggle(),
                        const SizedBox(height: 20),

                        // Unit rows
                        if (_rows.isNotEmpty) ...[
                          _label('Egységek'),
                          const SizedBox(height: 4),
                          ..._rows.asMap().entries.expand((entry) => [
                            _buildUnitRow(entry.key, entry.value),
                            if (_expandedRows.contains(entry.key))
                              _buildColumnExpand(entry.key),
                          ]),
                        ],

                        const SizedBox(height: 12),
                        _addUnitButton(),

                        const SizedBox(height: 24),
                      ],
                    ),
                  ),
                ),

                // Bottom bar
                _bottomButtons(),
              ],
            ),

            // Unit picker overlay
            if (_showUnitPicker) _unitPickerOverlay(),
          ],
        ),
      ),
    );
  }

  // ── Widgets ───────────────────────────────────────────────────────────────

  Widget _label(String text) => Padding(
    padding: const EdgeInsets.only(top: 8, bottom: 8),
    child: Text(
      text,
      style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: AppColors.text),
    ),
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

  Widget _typeToggle() {
    return Container(
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(100),
      ),
      padding: const EdgeInsets.all(3),
      child: Row(
        children: [
          _typeTab(PatternType.weekly, 'Heti'),
          _typeTab(PatternType.continuous, 'Folyamatos'),
        ],
      ),
    );
  }

  Widget _typeTab(PatternType type, String label) {
    final active = _type == type;
    return Expanded(
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: () => _switchType(type),
        child: active
            ? Container(
                padding: const EdgeInsets.symmetric(vertical: 8),
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(100),
                  gradient: const LinearGradient(
                    colors: [Color(0xFF2ECDC4), Color(0xFF29ABE2)],
                  ),
                ),
                child: Center(
                  child: Text(
                    label,
                    style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: Colors.white),
                  ),
                ),
              )
            : Padding(
                padding: const EdgeInsets.symmetric(vertical: 8),
                child: Center(
                  child: Text(
                    label,
                    style: const TextStyle(fontSize: 13, color: AppColors.textSecondary),
                  ),
                ),
              ),
      ),
    );
  }

  Widget _buildUnitRow(int rowIndex, _EditableRow row) {
    const dayLabels = ['H', 'K', 'Sz', 'Cs', 'P', 'Sz', 'V'];
    final isWeekly = _type == PatternType.weekly;

    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(12),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withOpacity(0.05),
            blurRadius: 6,
            offset: const Offset(0, 2),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // ── Row 1: avatar + name + 3 buttons ──
          Row(children: [
            Container(
              width: 32, height: 32,
              decoration: BoxDecoration(color: row.unitColor, borderRadius: BorderRadius.circular(8)),
              child: Center(child: Icon(row.unitIcon, size: 16, color: Colors.white)),
            ),
            const SizedBox(width: 8),
            Expanded(child: Text(row.unitName,
              style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.text),
              overflow: TextOverflow.ellipsis, maxLines: 1)),
            // Kiosztás
            GestureDetector(
              behavior: HitTestBehavior.opaque,
              onTap: () {
                setState(() {
                  if (_expandedRows.contains(rowIndex)) {
                    _expandedRows.remove(rowIndex);
                  } else {
                    if (_rows[rowIndex].customColumns == null) {
                      final cols = calculateScheduleColumns(_rows[rowIndex].unitId, 0);
                      _rows[rowIndex].customColumns = cols.map((sc) => PatternColumn(
                        blocks: sc.blocks.where((b) => b.skillId != null).map((b) => PatternBlock(
                          skillId: b.skillId!, roleId: b.roleId,
                        )).toList(),
                        assignedWorkerId: sc.assignedWorkerId,
                      )).toList();
                    }
                    _expandedRows.add(rowIndex);
                  }
                });
              },
              child: Container(
                width: 30, height: 30,
                decoration: BoxDecoration(
                  color: _expandedRows.contains(rowIndex) ? AppColors.primary.withOpacity(0.1) : AppColors.background,
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Icon(Icons.view_column_outlined, size: 14,
                  color: _expandedRows.contains(rowIndex) ? AppColors.primary : AppColors.textSecondary),
              ),
            ),
            const SizedBox(width: 4),
            // Duplicate
            GestureDetector(
              onTap: () => _duplicateRow(rowIndex),
              child: Container(
                width: 30, height: 30,
                decoration: BoxDecoration(color: AppColors.background, borderRadius: BorderRadius.circular(8)),
                child: const Icon(Icons.copy, size: 14, color: AppColors.textSecondary),
              ),
            ),
            const SizedBox(width: 4),
            // Delete
            GestureDetector(
              onTap: () => _deleteRow(rowIndex),
              child: Container(
                width: 30, height: 30,
                decoration: BoxDecoration(color: AppColors.background, borderRadius: BorderRadius.circular(8)),
                child: const Icon(Icons.delete_outline, size: 14, color: Color(0xFFE53935)),
              ),
            ),
          ]),
          const SizedBox(height: 8),
          // ── Row 2: pattern slot toggles ──
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(children: [
              ...row.slots.asMap().entries.map((entry) {
                final slotIdx = entry.key;
                final active = entry.value;
                return Padding(
                  padding: const EdgeInsets.only(right: 3),
                  child: Column(mainAxisSize: MainAxisSize.min, children: [
                    if (isWeekly && slotIdx < dayLabels.length)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 2),
                        child: Text(dayLabels[slotIdx], style: const TextStyle(fontSize: 8, color: AppColors.textSecondary)),
                      ),
                    if (!isWeekly)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 2),
                        child: Text('${slotIdx + 1}', style: const TextStyle(fontSize: 8, color: AppColors.textSecondary)),
                      ),
                    GestureDetector(
                      onTap: () => _toggleSlot(rowIndex, slotIdx),
                      onLongPress: !isWeekly ? () => _removeSlot(rowIndex, slotIdx) : null,
                      child: Container(
                        width: 28, height: 28,
                        decoration: BoxDecoration(
                          color: active ? row.unitColor : const Color(0xFFE0E0E0),
                          borderRadius: BorderRadius.circular(6),
                          border: active ? Border.all(color: Colors.white, width: 2) : null,
                        ),
                      ),
                    ),
                  ]),
                );
              }),
              if (!isWeekly)
                GestureDetector(
                  onTap: () => _addSlot(rowIndex),
                  child: Container(
                    width: 28, height: 28,
                    margin: const EdgeInsets.only(top: 12),
                    decoration: BoxDecoration(color: const Color(0xFFE0E0E0), borderRadius: BorderRadius.circular(6)),
                    child: const Icon(Icons.add, size: 16, color: AppColors.textSecondary),
                  ),
                ),
            ]),
          ),
        ],
      ),
    );
  }

  Widget _addUnitButton() {
    return GestureDetector(
      onTap: () => setState(() => _showUnitPicker = true),
      child: Container(
        width: double.infinity,
        padding: const EdgeInsets.symmetric(vertical: 14),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(12),
          gradient: const LinearGradient(colors: [Color(0xFF2ECDC4), Color(0xFF29ABE2)]),
        ),
        child: const Center(
          child: Text(
            '+ Unit hozzáadása',
            style: TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w700,
              color: Colors.white,
            ),
          ),
        ),
      ),
    );
  }

  Widget _unitPickerOverlay() {
    final db = AppDatabase.instance;
    final topLevelItems = buildMenuItems(db).where((e) => e.depth == 0).toList();

    return GestureDetector(
      onTap: () => setState(() => _showUnitPicker = false),
      child: Container(
        color: Colors.black.withOpacity(0.3),
        child: Center(
          child: GestureDetector(
            onTap: () {}, // absorb taps on the card itself
            child: Container(
              margin: const EdgeInsets.symmetric(horizontal: 24),
              padding: const EdgeInsets.all(16),
              constraints: const BoxConstraints(maxHeight: 400),
              decoration: BoxDecoration(
                color: AppColors.surface,
                borderRadius: BorderRadius.circular(16),
                boxShadow: [
                  BoxShadow(
                    color: Colors.black.withOpacity(0.15),
                    blurRadius: 20,
                    offset: const Offset(0, 8),
                  ),
                ],
              ),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      const Expanded(
                        child: Text(
                          'Unit kiválasztása',
                          style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: AppColors.text),
                        ),
                      ),
                      GestureDetector(
                        onTap: () => setState(() => _showUnitPicker = false),
                        child: const Icon(Icons.close, size: 20, color: AppColors.textSecondary),
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  if (topLevelItems.isEmpty)
                    const Padding(
                      padding: EdgeInsets.symmetric(vertical: 20),
                      child: Center(
                        child: Text(
                          'Nincs elérhető egység',
                          style: TextStyle(fontSize: 13, color: AppColors.textSecondary),
                        ),
                      ),
                    )
                  else
                    Flexible(
                      child: ListView.separated(
                        shrinkWrap: true,
                        itemCount: topLevelItems.length,
                        separatorBuilder: (_, __) => const Divider(height: 1, color: Color(0xFFEEEEEE)),
                        itemBuilder: (_, i) {
                          final item = topLevelItems[i];
                          return InkWell(
                            onTap: () => _addUnit(item),
                            borderRadius: BorderRadius.circular(8),
                            child: Padding(
                              padding: const EdgeInsets.symmetric(vertical: 8, horizontal: 4),
                              child: Row(
                                children: [
                                  // Avatar: rounded colored card + white icon (like skill section cards)
                                  Container(
                                    width: 36,
                                    height: 36,
                                    decoration: BoxDecoration(
                                      color: item.color,
                                      borderRadius: BorderRadius.circular(10),
                                    ),
                                    child: Center(child: Icon(item.icon, size: 18, color: Colors.white)),
                                  ),
                                  const SizedBox(width: 10),
                                  Expanded(
                                    child: Text(
                                      item.name,
                                      style: const TextStyle(
                                        fontSize: 14,
                                        fontWeight: FontWeight.w500,
                                        color: AppColors.text,
                                      ),
                                    ),
                                  ),
                                  Text(
                                    item.type.name,
                                    style: const TextStyle(fontSize: 11, color: AppColors.textSecondary),
                                  ),
                                ],
                              ),
                            ),
                          );
                        },
                      ),
                    ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _bottomButtons() {
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
      child: Row(
        children: [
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
                  child: Text(
                    'Mégse',
                    style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600, color: AppColors.text),
                  ),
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
                  gradient: const LinearGradient(
                    colors: [Color(0xFF2ECDC4), Color(0xFF29ABE2)],
                  ),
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
        ],
      ),
    );
  }

  // ── Column expand panel ──────────────────────────────────────────────────

  Widget _buildColumnExpand(int rowIndex) {
    final row = _rows[rowIndex];
    final columns = row.customColumns ?? [];
    return Container(
      margin: const EdgeInsets.only(bottom: 8),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: const Color(0xFFEEEEEE)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(children: [
            const Expanded(child: Text('Oszlopkiosztás',
              style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.textSecondary))),
            GestureDetector(
              behavior: HitTestBehavior.opaque,
              onTap: () => setState(() {
                _rows[rowIndex].customColumns = null;
                _expandedRows.remove(rowIndex);
              }),
              child: const Text('Alapértelmezett', style: TextStyle(fontSize: 11, color: AppColors.textSecondary)),
            ),
          ]),
          const SizedBox(height: 8),
          SizedBox(
            height: 180,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              itemCount: columns.length + 1,
              separatorBuilder: (_, __) => const SizedBox(width: 8),
              itemBuilder: (ctx, i) {
                if (i == columns.length) return _buildAddColumnButton(rowIndex);
                return _buildColumnCard(rowIndex, i);
              },
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildColumnCard(int rowIndex, int colIndex) {
    final col = _rows[rowIndex].customColumns![colIndex];
    return Container(
      width: 120,
      padding: const EdgeInsets.all(8),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: const Color(0xFFDDDDDD)),
      ),
      child: Column(
        children: [
          Text('Oszlop ${colIndex + 1}', style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w600, color: AppColors.textSecondary)),
          const SizedBox(height: 4),
          // Skill blocks — DragTarget + LongPressDraggable
          Expanded(
            child: DragTarget<_PatternBlockDrag>(
              onWillAcceptWithDetails: (d) => d.data.sourceColIndex != colIndex,
              onAcceptWithDetails: (d) {
                setState(() {
                  _rows[rowIndex].customColumns![d.data.sourceColIndex].blocks.removeAt(d.data.blockIndex);
                  _rows[rowIndex].customColumns![colIndex].blocks.add(d.data.block);
                });
              },
              builder: (ctx, candidates, rejected) {
                final isHover = candidates.isNotEmpty;
                return Container(
                  decoration: BoxDecoration(
                    color: isHover ? const Color(0xFFE0F7FA) : Colors.transparent,
                    borderRadius: BorderRadius.circular(6),
                  ),
                  child: ListView(
                    shrinkWrap: true,
                    physics: const NeverScrollableScrollPhysics(),
                    children: col.blocks.asMap().entries.map((entry) {
                      final bIdx = entry.key;
                      final block = entry.value;
                      final skill = AppDatabase.instance.getSkillById(block.skillId);
                      final name = skill?.name ?? 'Törölt';
                      final color = skill != null ? getSkillColor(skill.colorSlot) : Colors.grey;
                      return LongPressDraggable<_PatternBlockDrag>(
                        data: _PatternBlockDrag(sourceColIndex: colIndex, blockIndex: bIdx, block: block),
                        delay: const Duration(milliseconds: 300),
                        feedback: Material(
                          color: Colors.transparent,
                          child: Opacity(
                            opacity: 0.8,
                            child: Container(
                              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                              decoration: BoxDecoration(color: color, borderRadius: BorderRadius.circular(6)),
                              child: Text(name, style: const TextStyle(fontSize: 10, color: Colors.white, decoration: TextDecoration.none)),
                            ),
                          ),
                        ),
                        childWhenDragging: Opacity(opacity: 0.3, child: _skillBlockChip(name, color)),
                        child: _skillBlockChip(name, color),
                      );
                    }).toList(),
                  ),
                );
              },
            ),
          ),
          const Divider(height: 1),
          const SizedBox(height: 4),
          // Worker slot
          GestureDetector(
            behavior: HitTestBehavior.opaque,
            onTap: () => _showWorkerPicker(rowIndex, colIndex),
            child: SizedBox(
              height: 36,
              child: col.assignedWorkerId != null
                  ? _buildAssignedWorker(col.assignedWorkerId!)
                  : const Center(child: Icon(Icons.person_add_outlined, size: 18, color: AppColors.textSecondary)),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildAddColumnButton(int rowIndex) {
    return GestureDetector(
      onTap: () => setState(() {
        _rows[rowIndex].customColumns ??= [];
        _rows[rowIndex].customColumns!.add(PatternColumn(blocks: []));
      }),
      child: Container(
        width: 60,
        decoration: BoxDecoration(
          color: AppColors.surface,
          borderRadius: BorderRadius.circular(10),
          border: Border.all(color: const Color(0xFFDDDDDD)),
        ),
        child: const Center(child: Icon(Icons.add, size: 20, color: AppColors.textSecondary)),
      ),
    );
  }

  Widget _skillBlockChip(String name, Color color) {
    return Container(
      margin: const EdgeInsets.only(bottom: 4),
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: color.withOpacity(0.15),
        borderRadius: BorderRadius.circular(6),
        border: Border.all(color: color.withOpacity(0.3)),
      ),
      child: Text(name, style: TextStyle(fontSize: 10, fontWeight: FontWeight.w600, color: color), maxLines: 1, overflow: TextOverflow.ellipsis),
    );
  }

  Widget _buildAssignedWorker(String workerId) {
    final db = AppDatabase.instance;
    final worker = db.workers.where((w) => w.id == workerId).firstOrNull;
    if (worker == null) return const SizedBox();
    final grad = getWorkerGradient(worker.colorSlot);
    return Row(
      mainAxisAlignment: MainAxisAlignment.center,
      children: [
        Container(
          width: 28, height: 28,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            gradient: LinearGradient(colors: grad),
          ),
          child: Center(child: Icon(getIconData(worker.iconSlot), size: 14, color: Colors.white)),
        ),
        const SizedBox(width: 4),
        Flexible(child: Text(worker.name.split(' ').first, style: const TextStyle(fontSize: 9), maxLines: 1, overflow: TextOverflow.ellipsis)),
      ],
    );
  }

  void _showWorkerPicker(int rowIndex, int colIndex) {
    final col = _rows[rowIndex].customColumns![colIndex];
    final requiredSkills = col.blocks.map((b) => b.skillId).toSet();
    final db = AppDatabase.instance;
    final compatible = db.workers.where((w) {
      return requiredSkills.every((skillId) => w.competencyIds.contains(skillId));
    }).toList();
    final hasWorker = col.assignedWorkerId != null;

    showDialog(
      context: context,
      barrierColor: Colors.black26,
      builder: (ctx) => Dialog(
        backgroundColor: Colors.white,
        alignment: Alignment.center,
        insetPadding: const EdgeInsets.symmetric(horizontal: 32, vertical: 80),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxHeight: 400),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Padding(
                padding: EdgeInsets.fromLTRB(16, 16, 16, 8),
                child: Text('Worker kiválasztása',
                  style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700)),
              ),
              if (hasWorker)
                ListTile(
                  leading: const Icon(Icons.person_remove_outlined, size: 20, color: Color(0xFFE53935)),
                  title: const Text('Eltávolítás', style: TextStyle(fontSize: 13, color: Color(0xFFE53935))),
                  onTap: () {
                    Navigator.pop(ctx);
                    setState(() => _rows[rowIndex].customColumns![colIndex].assignedWorkerId = null);
                  },
                ),
              if (hasWorker) const Divider(height: 1),
              if (compatible.isEmpty)
                const Padding(
                  padding: EdgeInsets.all(24),
                  child: Text('Nincs kompatibilis munkavállaló',
                    style: TextStyle(fontSize: 13, color: AppColors.textSecondary)),
                )
              else
                Flexible(
                  child: ListView.builder(
                    shrinkWrap: true,
                    itemCount: compatible.length,
                    itemBuilder: (_, i) {
                      final w = compatible[i];
                      final grad = getWorkerGradient(w.colorSlot);
                      return ListTile(
                        leading: Container(
                          width: 36, height: 36,
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            gradient: LinearGradient(colors: grad),
                          ),
                          child: Center(child: Icon(getIconData(w.iconSlot), size: 18, color: Colors.white)),
                        ),
                        title: Text(w.name, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600)),
                        onTap: () {
                          Navigator.pop(ctx);
                          setState(() => _rows[rowIndex].customColumns![colIndex].assignedWorkerId = w.id);
                        },
                      );
                    },
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}
