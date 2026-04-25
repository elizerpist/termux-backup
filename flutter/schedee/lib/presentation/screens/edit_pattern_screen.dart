import 'package:flutter/material.dart';
import '../../core/database/app_database.dart';
import '../../core/models/pattern.dart';
import '../../core/theme/app_colors.dart';
import '../../core/utils/menu_item_watcher.dart';
import '../../core/utils/slot_manager.dart';
import '../../core/utils/day_column_engine.dart' show calculateScheduleColumns;

// ── Helper: one editable row in the pattern grid ────────────────────────────
class _EditableRow {
  String unitId;
  String unitType; // 'shift' | 'role' | 'skill'
  String displayName;
  Color color;
  IconData icon;
  List<bool> slots;
  List<PatternColumn>? customColumns;

  _EditableRow({
    required this.unitId,
    required this.unitType,
    required this.displayName,
    required this.color,
    required this.icon,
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

// ─────────────────────────────────────────────────────────────────────────────
class EditPatternScreen extends StatefulWidget {
  final String patternId;
  final VoidCallback? onPatternUpdated;

  const EditPatternScreen({
    super.key,
    required this.patternId,
    this.onPatternUpdated,
  });

  @override
  State<EditPatternScreen> createState() => _EditPatternScreenState();
}

class _EditPatternScreenState extends State<EditPatternScreen> {
  final _nameCtrl = TextEditingController();
  PatternType _type = PatternType.weekly;
  List<_EditableRow> _rows = [];
  bool _submitting = false;
  bool _loaded = false;
  final Set<int> _expandedRows = {};

  // Day labels for weekly view
  static const _weekDays = ['H', 'K', 'Sz', 'Cs', 'P', 'Szo', 'V'];

  @override
  void initState() {
    super.initState();
    _loadPattern();
  }

  void _loadPattern() {
    final db = AppDatabase.instance;
    final pattern = db.patterns.cast<SchedulePattern?>().firstWhere(
      (p) => p!.id == widget.patternId,
      orElse: () => null,
    );
    if (pattern == null) return;

    _nameCtrl.text = pattern.name;
    _type = pattern.type;
    _rows = pattern.rows.map((r) {
      // Resolve display info from DB
      String name = '?';
      Color color = AppColors.textSecondary;
      IconData icon = Icons.help_outline;

      if (r.unitType == 'skill') {
        final skill = db.getSkillById(r.unitId);
        if (skill != null) {
          name = skill.name;
          color = getSkillColor(skill.colorSlot);
          icon = getIconData(skill.iconSlot);
        }
      } else if (r.unitType == 'role') {
        final role = db.getRoleById(r.unitId);
        if (role != null) {
          name = role.name;
          color = getRoleColor(role.colorSlot);
          icon = Icons.folder_outlined;
        }
      } else if (r.unitType == 'shift') {
        final shift = db.getShiftById(r.unitId);
        if (shift != null) {
          name = shift.name;
          color = getShiftColor(shift.colorSlot);
          icon = Icons.folder_outlined;
        }
      }

      return _EditableRow(
        unitId: r.unitId,
        unitType: r.unitType,
        displayName: name,
        color: color,
        icon: icon,
        slots: List<bool>.from(r.slots),
        customColumns: r.customColumns?.map((c) => c.deepCopy()).toList(),
      );
    }).toList();

    setState(() => _loaded = true);
  }

  @override
  void dispose() {
    _nameCtrl.dispose();
    super.dispose();
  }

  // ── Slot count for the current type ─────────────────────────────────────
  int get _slotCount => _type == PatternType.weekly ? 7 : (_rows.isNotEmpty ? _rows.first.slots.length : 7);

  // ── Add a unit row via bottom sheet ─────────────────────────────────────
  void _addRow() {
    final menuItems = buildMenuItems(AppDatabase.instance);
    final usedIds = _rows.map((r) => r.unitId).toSet();

    showModalBottomSheet(
      context: context,
      backgroundColor: AppColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(16)),
      ),
      builder: (ctx) {
        final available = menuItems.where((m) => !usedIds.contains(m.id)).toList();
        if (available.isEmpty) {
          return const Padding(
            padding: EdgeInsets.all(32),
            child: Center(
              child: Text('Nincs elérhető egység',
                  style: TextStyle(fontSize: 14, color: AppColors.textSecondary)),
            ),
          );
        }
        return ListView.separated(
          shrinkWrap: true,
          padding: const EdgeInsets.symmetric(vertical: 12),
          itemCount: available.length,
          separatorBuilder: (_, __) => const Divider(height: 1, indent: 56),
          itemBuilder: (_, i) {
            final item = available[i];
            return ListTile(
              leading: Container(
                width: 36,
                height: 36,
                decoration: BoxDecoration(
                  color: item.color,
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Icon(item.icon, size: 18, color: Colors.white),
              ),
              title: Text(item.name,
                  style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600)),
              contentPadding: EdgeInsets.only(left: 16.0 + item.depth * 20, right: 16),
              onTap: () {
                Navigator.pop(ctx);
                setState(() {
                  _rows.add(_EditableRow(
                    unitId: item.id,
                    unitType: item.type.name, // 'skill' | 'role' | 'shift'
                    displayName: item.name,
                    color: item.color,
                    icon: item.icon,
                    slots: List.filled(_slotCount, false),
                  ));
                });
              },
            );
          },
        );
      },
    );
  }

  // ── Remove a row ────────────────────────────────────────────────────────
  void _removeRow(int index) {
    setState(() => _rows.removeAt(index));
  }

  // ── Toggle a single slot ────────────────────────────────────────────────
  void _toggleSlot(int rowIdx, int slotIdx) {
    setState(() => _rows[rowIdx].slots[slotIdx] = !_rows[rowIdx].slots[slotIdx]);
  }

  // ── Add / remove day columns (for continuous type) ──────────────────────
  void _addDay() {
    setState(() {
      for (final row in _rows) {
        row.slots.add(false);
      }
    });
  }

  void _removeLastDay() {
    if (_slotCount <= 1) return;
    setState(() {
      for (final row in _rows) {
        row.slots.removeLast();
      }
    });
  }

  // ── Save ────────────────────────────────────────────────────────────────
  Future<void> _submit() async {
    if (_nameCtrl.text.trim().isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Kérlek add meg a pattern nevét!')),
      );
      return;
    }
    if (_rows.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Adj hozzá legalább egy sort!')),
      );
      return;
    }
    setState(() => _submitting = true);
    try {
      final updated = SchedulePattern(
        id: widget.patternId,
        name: _nameCtrl.text.trim(),
        type: _type,
        rows: _rows.asMap().entries.map((e) => PatternRow(
          unitId: e.value.unitId,
          unitType: e.value.unitType,
          sortOrder: e.key,
          slots: e.value.slots,
          customColumns: e.value.customColumns?.map((c) => c.deepCopy()).toList(),
        )).toList(),
      );
      await AppDatabase.instance.updatePattern(updated);
      widget.onPatternUpdated?.call();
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

  // ── Delete pattern ──────────────────────────────────────────────────────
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
    await AppDatabase.instance.deletePattern(widget.patternId);
    widget.onPatternUpdated?.call();
    if (mounted) Navigator.of(context).pop();
  }

  // ═════════════════════════════════════════════════════════════════════════
  //  BUILD
  // ═════════════════════════════════════════════════════════════════════════
  @override
  Widget build(BuildContext context) {
    if (!_loaded) {
      return const Scaffold(body: Center(child: CircularProgressIndicator()));
    }
    return Scaffold(
      backgroundColor: AppColors.background,
      body: SafeArea(
        child: Column(
          children: [
            // ── Header ──────────────────────────────────────────────────
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
              child: Row(children: [
                const Expanded(
                  child: Text('Pattern szerkesztése',
                      style: TextStyle(
                          fontSize: 18,
                          fontWeight: FontWeight.w700,
                          color: AppColors.text)),
                ),
                GestureDetector(
                  onTap: _delete,
                  child: const Icon(Icons.delete_outline, size: 24, color: Colors.red),
                ),
              ]),
            ),

            // ── Body ────────────────────────────────────────────────────
            Expanded(
              child: SingleChildScrollView(
                padding: const EdgeInsets.symmetric(horizontal: 16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    // Name
                    _label('Név'),
                    _textField(_nameCtrl, 'Pattern neve'),

                    // Type selector
                    _label('Típus'),
                    _typeSelector(),

                    // Continuous: day count controls
                    if (_type == PatternType.continuous) ...[
                      const SizedBox(height: 12),
                      _dayStepper(),
                    ],

                    // Grid
                    const SizedBox(height: 16),
                    _slotGrid(),

                    // Add row button
                    const SizedBox(height: 12),
                    _addRowButton(),

                    const SizedBox(height: 24),
                  ],
                ),
              ),
            ),

            // ── Bottom bar ──────────────────────────────────────────────
            _bottomButtons(),
          ],
        ),
      ),
    );
  }

  // ── Pattern type toggle ─────────────────────────────────────────────────
  Widget _typeSelector() {
    return Row(children: [
      _typePill('Heti', PatternType.weekly),
      const SizedBox(width: 8),
      _typePill('Folyamatos', PatternType.continuous),
    ]);
  }

  Widget _typePill(String label, PatternType type) {
    final selected = _type == type;
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: () {
        if (_type == type) return;
        setState(() {
          _type = type;
          final newCount = type == PatternType.weekly ? 7 : _slotCount;
          for (final row in _rows) {
            if (row.slots.length < newCount) {
              row.slots.addAll(List.filled(newCount - row.slots.length, false));
            } else if (row.slots.length > newCount) {
              row.slots = row.slots.sublist(0, newCount);
            }
          }
        });
      },
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(20),
          gradient: selected
              ? const LinearGradient(colors: AppColors.brandGradient)
              : null,
          color: selected ? null : const Color(0xFFEEEEEE),
        ),
        child: Text(label,
            style: TextStyle(
              fontSize: 13,
              fontWeight: FontWeight.w600,
              color: selected ? Colors.white : AppColors.textSecondary,
            )),
      ),
    );
  }

  // ── Day count stepper (continuous only) ─────────────────────────────────
  Widget _dayStepper() {
    return Row(children: [
      const Text('Napok száma:',
          style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: AppColors.text)),
      const SizedBox(width: 12),
      GestureDetector(
        onTap: _removeLastDay,
        child: Container(
          width: 32, height: 32,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            color: _slotCount <= 1 ? const Color(0xFFEEEEEE) : AppColors.primary.withOpacity(0.15),
          ),
          child: Icon(Icons.remove, size: 18,
              color: _slotCount <= 1 ? AppColors.textSecondary : AppColors.primary),
        ),
      ),
      Padding(
        padding: const EdgeInsets.symmetric(horizontal: 12),
        child: Text('$_slotCount',
            style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: AppColors.text)),
      ),
      GestureDetector(
        onTap: _addDay,
        child: Container(
          width: 32, height: 32,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            color: AppColors.primary.withOpacity(0.15),
          ),
          child: const Icon(Icons.add, size: 18, color: AppColors.primary),
        ),
      ),
    ]);
  }

  // ── Slot grid: header + rows ────────────────────────────────────────────
  Widget _slotGrid() {
    final count = _slotCount;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        // Header row (day labels)
        Row(children: [
          const SizedBox(width: 100), // label column
          ...List.generate(count, (i) {
            final label = _type == PatternType.weekly ? _weekDays[i] : '${i + 1}';
            return Expanded(
              child: Center(
                child: Text(label,
                    style: const TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w700,
                        color: AppColors.textSecondary)),
              ),
            );
          }),
          const SizedBox(width: 28), // space for delete icon
        ]),
        const SizedBox(height: 4),

        // Data rows
        ..._rows.asMap().entries.expand((entry) {
          final rowIdx = entry.key;
          final row = entry.value;
          return [
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 2),
            child: Row(children: [
              // Unit label — rounded colored card + white icon
              SizedBox(
                width: 100,
                child: Row(children: [
                  Container(
                    width: 24, height: 24,
                    decoration: BoxDecoration(
                      color: row.color,
                      borderRadius: BorderRadius.circular(6),
                    ),
                    child: Icon(row.icon, size: 12, color: Colors.white),
                  ),
                  const SizedBox(width: 4),
                  Expanded(
                    child: Text(row.displayName,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w600,
                            color: row.color)),
                  ),
                ]),
              ),
              // Slot toggles
              ...List.generate(count, (slotIdx) {
                final active = row.slots[slotIdx];
                return Expanded(
                  child: GestureDetector(
                    onTap: () => _toggleSlot(rowIdx, slotIdx),
                    child: Container(
                      margin: const EdgeInsets.all(1),
                      height: 28,
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(4),
                        color: active ? row.color : const Color(0xFFEEEEEE),
                      ),
                      child: active
                          ? const Icon(Icons.check, size: 14, color: Colors.white)
                          : null,
                    ),
                  ),
                );
              }),
              // Kiosztás button
              GestureDetector(
                behavior: HitTestBehavior.opaque,
                onTap: () {
                  setState(() {
                    if (_expandedRows.contains(rowIdx)) {
                      _expandedRows.remove(rowIdx);
                    } else {
                      if (_rows[rowIdx].customColumns == null) {
                        final cols = calculateScheduleColumns(_rows[rowIdx].unitId, 0);
                        _rows[rowIdx].customColumns = cols.map((sc) => PatternColumn(
                          blocks: sc.blocks.where((b) => b.skillId != null).map((b) => PatternBlock(
                            skillId: b.skillId!,
                            roleId: b.roleId,
                          )).toList(),
                          assignedWorkerId: sc.assignedWorkerId,
                        )).toList();
                      }
                      _expandedRows.add(rowIdx);
                    }
                  });
                },
                child: SizedBox(
                  width: 28, height: 28,
                  child: Icon(Icons.view_column_outlined, size: 14,
                    color: _expandedRows.contains(rowIdx) ? AppColors.primary : AppColors.textSecondary),
                ),
              ),
              // Delete row
              GestureDetector(
                onTap: () => _removeRow(rowIdx),
                child: const SizedBox(
                  width: 28,
                  height: 28,
                  child: Icon(Icons.close, size: 14, color: AppColors.textSecondary),
                ),
              ),
            ]),
          ),
          if (_expandedRows.contains(rowIdx))
            _buildColumnExpand(rowIdx),
          ];
        }),
      ],
    );
  }

  // ── Add row button ──────────────────────────────────────────────────────
  Widget _addRowButton() {
    return GestureDetector(
      onTap: _addRow,
      child: Container(
        width: double.infinity,
        padding: const EdgeInsets.symmetric(vertical: 14),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(12),
          gradient: const LinearGradient(colors: [Color(0xFF2ECDC4), Color(0xFF29ABE2)]),
        ),
        child: const Center(
          child: Text('+ Sor hozzáadása',
              style: TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w700,
                  color: Colors.white)),
        ),
      ),
    );
  }

  // ── Bottom bar: Mégse + Mentés + Törlés ─────────────────────────────────
  Widget _bottomButtons() {
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
      child: Row(children: [
        // Mégse (cancel)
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
                    style: TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.w600,
                        color: AppColors.text)),
              ),
            ),
          ),
        ),
        const SizedBox(width: 8),
        // Mentés (save)
        Expanded(
          child: GestureDetector(
            onTap: _submitting ? null : _submit,
            child: Container(
              padding: const EdgeInsets.symmetric(vertical: 14),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(24),
                gradient: const LinearGradient(
                    colors: [Color(0xFF2ECDC4), Color(0xFF29ABE2)]),
              ),
              child: Center(
                child: Text(
                  _submitting ? 'Mentés...' : 'Mentés',
                  style: const TextStyle(
                      fontSize: 16,
                      fontWeight: FontWeight.w600,
                      color: Colors.white),
                ),
              ),
            ),
          ),
        ),
      ]),
    );
  }

  // ── Shared widgets ──────────────────────────────────────────────────────
  Widget _label(String text) => Padding(
    padding: const EdgeInsets.only(top: 16, bottom: 8),
    child: Text(text,
        style: const TextStyle(
            fontSize: 14, fontWeight: FontWeight.w600, color: AppColors.text)),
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
          borderSide: const BorderSide(color: Color(0xFFDDDDDD))),
      enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(100),
          borderSide: const BorderSide(color: Color(0xFFDDDDDD))),
      contentPadding: const EdgeInsets.symmetric(horizontal: 18, vertical: 12),
    ),
  );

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
