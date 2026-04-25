import 'package:flutter/material.dart';
import '../../core/solver/constraints/constraint.dart';
import '../../core/solver/constraints/constraint_definition.dart';
import '../../core/solver/constraints/constraint_registry.dart';
import '../../core/solver/engine/solver_state.dart';
import '../../core/database/app_database.dart';
import '../../core/theme/app_colors.dart';

/// 4-step constraint wizard:
/// 1. Type selection (category grouped)
/// 2. Parameter configuration (ParameterDef driven)
/// 3. Scope selection (global / perWorker / perShift / perDayType)
/// 4. Summary + Mode (penalty/reward) → OK / Cancel
///
/// Returns the created [Constraint] or null if cancelled.
class ConstraintWizardScreen extends StatefulWidget {
  /// If editing an existing constraint, pass it here
  final Constraint? existing;

  const ConstraintWizardScreen({super.key, this.existing});

  /// Show as full-screen dialog for NEW constraint. Returns created Constraint or null.
  static Future<Constraint?> show(BuildContext context) {
    return Navigator.of(context).push<Constraint?>(
      MaterialPageRoute(
        fullscreenDialog: true,
        builder: (_) => const ConstraintWizardScreen(),
      ),
    );
  }

  /// Show for EDITING existing constraint. Returns updated Constraint or null.
  static Future<Constraint?> edit(BuildContext context, Constraint existing) {
    return Navigator.of(context).push<Constraint?>(
      MaterialPageRoute(
        fullscreenDialog: true,
        builder: (_) => ConstraintWizardScreen(existing: existing),
      ),
    );
  }

  @override
  State<ConstraintWizardScreen> createState() => _ConstraintWizardScreenState();
}

class _ConstraintWizardScreenState extends State<ConstraintWizardScreen> {
  int _step = 0; // 0=type, 1=params, 2=scope, 3=summary
  bool get _isEditing => widget.existing != null;

  // Step 1 result
  ConstraintDefinition? _selectedDef;

  // Step 2 result
  Map<String, dynamic> _parameters = {};

  // Step 3 result — multi-scope
  Set<ScopeType> _activeScopeTypes = {};
  Map<ScopeType, Set<String>> _scopeTargetMap = {};

  // Mode (set in summary step)
  ConstraintMode _mode = ConstraintMode.penalty;

  // Custom name
  final TextEditingController _customNameCtrl = TextEditingController();

  @override
  void initState() {
    super.initState();
    if (_isEditing) {
      final c = widget.existing!;
      _selectedDef = ConstraintRegistry.allDefinitions
          .where((d) => d.typeKey == c.typeKey)
          .firstOrNull;
      _parameters = Map.from(c.parameters);
      // Load multi-scope
      for (final entry in c.scope.scopes.entries) {
        if (entry.key != ScopeType.global && entry.value.isNotEmpty) {
          _activeScopeTypes.add(entry.key);
          _scopeTargetMap[entry.key] = Set.from(entry.value);
        }
      }
      _mode = c.mode;
      _customNameCtrl.text = (c.parameters['customName'] as String?) ?? '';
      // Skip type selection, go to params (or scope if no params)
      _step = (_selectedDef?.parameterDefs.isNotEmpty == true) ? 1 : 2;
    }
  }

  @override
  void dispose() {
    _customNameCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        title: Text(_isEditing ? '${_selectedDef?.name ?? "Szabály"} szerkesztése' : _stepTitle),
        backgroundColor: AppColors.background,
        foregroundColor: AppColors.text,
        elevation: 0,
        scrolledUnderElevation: 0,
        surfaceTintColor: Colors.transparent,
        leading: _step == 0
            ? IconButton(icon: const Icon(Icons.close), onPressed: () => Navigator.pop(context))
            : IconButton(icon: const Icon(Icons.arrow_back), onPressed: _goBack),
      ),
      body: Column(
        children: [
          // Progress indicator
          _buildProgressBar(),
          // Content
          Expanded(child: _buildStepContent()),
        ],
      ),
    );
  }

  String get _stepTitle => switch (_step) {
    0 => 'Szabály típus',
    1 => 'Paraméterek',
    2 => 'Hatály',
    3 => 'Összefoglaló',
    _ => '',
  };

  Widget _buildProgressBar() {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
      child: Row(
        children: List.generate(4, (i) {
          final isActive = i <= _step;
          final isCurrent = i == _step;
          return Expanded(
            child: Container(
              height: 4,
              margin: const EdgeInsets.symmetric(horizontal: 2),
              decoration: BoxDecoration(
                gradient: isActive
                    ? const LinearGradient(
                        colors: [Color(0xFF2ECDC4), Color(0xFF29ABE2)],
                        begin: Alignment.centerLeft, end: Alignment.centerRight,
                      )
                    : null,
                color: isActive ? null : const Color(0xFFE0E0E0),
                borderRadius: BorderRadius.circular(2),
              ),
            ),
          );
        }),
      ),
    );
  }

  Widget _buildStepContent() {
    return switch (_step) {
      0 => _buildTypeSelection(),
      1 => _buildParameterConfig(),
      2 => _buildScopeSelection(),
      3 => _buildSummary(),
      _ => const SizedBox.shrink(),
    };
  }

  void _goBack() {
    if (_step > 0) setState(() => _step--);
  }

  void _goNext() {
    if (_step < 3) setState(() => _step++);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // STEP 0: Type Selection
  // ═══════════════════════════════════════════════════════════════════════════

  Widget _buildTypeSelection() {
    final allDefs = ConstraintRegistry.allDefinitions.toList();
    final categoryMap = <String, List<ConstraintDefinition>>{};
    for (final def in allDefs) {
      categoryMap.putIfAbsent(def.category, () => []).add(def);
    }

    return ListView(
      padding: const EdgeInsets.all(16),
      children: categoryMap.entries.map((entry) {
        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Padding(
              padding: const EdgeInsets.only(top: 12, bottom: 6),
              child: Text(
                _categoryLabel(entry.key),
                style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: AppColors.text),
              ),
            ),
            ...entry.value.map((def) => _TypeTile(
              def: def,
              isSelected: _selectedDef?.typeKey == def.typeKey,
              onTap: () {
                setState(() {
                  _selectedDef = def;
                  _parameters = Map.from(def.defaultParameters);
                });
                // Ha nincs paramétere → skip step 1
                if (def.parameterDefs.isEmpty) {
                  setState(() => _step = 2); // jump to scope
                } else {
                  _goNext();
                }
              },
            )),
          ],
        );
      }).toList(),
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // STEP 1: Parameter Configuration
  // ═══════════════════════════════════════════════════════════════════════════

  Widget _buildParameterConfig() {
    final def = _selectedDef!;
    return Column(
      children: [
        // Header
        Padding(
          padding: const EdgeInsets.all(16),
          child: Row(
            children: [
              const Icon(Icons.tune, size: 20, color: Color(0xFF6C63FF)),
              const SizedBox(width: 8),
              Expanded(
                child: Text(def.name, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600)),
              ),
            ],
          ),
        ),
        // Parameter fields
        Expanded(
          child: ListView(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            children: def.parameterDefs.map((pd) => _buildParameterField(pd)).toList(),
          ),
        ),
        // Next button
        _buildNextButton(),
      ],
    );
  }

  Widget _buildParameterField(ParameterDef pd) {
    final value = _parameters[pd.key] ?? pd.defaultValue;

    return Padding(
      padding: const EdgeInsets.only(bottom: 16),
      child: switch (pd.type) {
        ParameterType.int_ => _buildIntField(pd, value),
        ParameterType.double_ => _buildDoubleField(pd, value),
        ParameterType.bool_ => _buildBoolField(pd, value),
        ParameterType.string => _buildStringField(pd, value),
        ParameterType.intList || ParameterType.stringList => _buildListField(pd, value),
        ParameterType.map => _buildMapField(pd, value),
      },
    );
  }

  Widget _buildIntField(ParameterDef pd, dynamic value) {
    final intVal = (value as num?)?.toInt() ?? (pd.defaultValue as num?)?.toInt() ?? 0;
    final minVal = (pd.min ?? 0).toDouble();
    final maxVal = (pd.max ?? 100).toDouble();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(pd.label, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w500, color: AppColors.text)),
        const SizedBox(height: 4),
        Row(
          children: [
            Expanded(
              child: Slider(
                value: intVal.toDouble().clamp(minVal, maxVal),
                min: minVal,
                max: maxVal,
                divisions: (maxVal - minVal).round().clamp(1, 200),
                activeColor: const Color(0xFF2ECDC4),
                onChanged: (v) => setState(() => _parameters[pd.key] = v.round()),
              ),
            ),
            SizedBox(
              width: 50,
              child: Text(
                '$intVal',
                style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600),
                textAlign: TextAlign.center,
              ),
            ),
          ],
        ),
      ],
    );
  }

  Widget _buildDoubleField(ParameterDef pd, dynamic value) {
    final dblVal = (value as num?)?.toDouble() ?? (pd.defaultValue as num?)?.toDouble() ?? 0.0;
    final minVal = (pd.min ?? 0).toDouble();
    final maxVal = (pd.max ?? 100).toDouble();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(pd.label, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w500, color: AppColors.text)),
        const SizedBox(height: 4),
        Row(
          children: [
            Expanded(
              child: Slider(
                value: dblVal.clamp(minVal, maxVal),
                min: minVal,
                max: maxVal,
                divisions: ((maxVal - minVal) * 10).round().clamp(1, 500),
                activeColor: const Color(0xFF2ECDC4),
                onChanged: (v) => setState(() => _parameters[pd.key] = v),
              ),
            ),
            SizedBox(
              width: 50,
              child: Text(
                dblVal.toStringAsFixed(1),
                style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600),
                textAlign: TextAlign.center,
              ),
            ),
          ],
        ),
      ],
    );
  }

  Widget _buildBoolField(ParameterDef pd, dynamic value) {
    final boolVal = value as bool? ?? pd.defaultValue as bool? ?? false;
    return Row(
      children: [
        Expanded(child: Text(pd.label, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w500))),
        Switch(
          value: boolVal,
          activeColor: const Color(0xFF2ECDC4),
          onChanged: (v) => setState(() => _parameters[pd.key] = v),
        ),
      ],
    );
  }

  Widget _buildStringField(ParameterDef pd, dynamic value) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(pd.label, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w500)),
        const SizedBox(height: 4),
        TextFormField(
          initialValue: (value as String?) ?? '',
          decoration: InputDecoration(
            border: OutlineInputBorder(borderRadius: BorderRadius.circular(8)),
            contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            isDense: true,
          ),
          style: const TextStyle(fontSize: 13),
          onChanged: (v) => _parameters[pd.key] = v,
        ),
      ],
    );
  }

  Widget _buildListField(ParameterDef pd, dynamic value) {
    // Simple placeholder — lists will be handled with specific pickers
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(pd.label, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w500)),
        const SizedBox(height: 4),
        Container(
          width: double.infinity,
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: AppColors.surface,
            borderRadius: BorderRadius.circular(8),
            border: Border.all(color: const Color(0xFFE0E0E0)),
          ),
          child: Text(
            value is List ? '${value.length} elem kiválasztva' : 'Nincs kiválasztva',
            style: const TextStyle(fontSize: 12, color: AppColors.textSecondary),
          ),
        ),
      ],
    );
  }

  Widget _buildMapField(ParameterDef pd, dynamic value) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(pd.label, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w500)),
        const SizedBox(height: 4),
        Container(
          width: double.infinity,
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: AppColors.surface,
            borderRadius: BorderRadius.circular(8),
            border: Border.all(color: const Color(0xFFE0E0E0)),
          ),
          child: Text(
            value is Map ? '${value.length} beállítás' : 'Nincs beállítva',
            style: const TextStyle(fontSize: 12, color: AppColors.textSecondary),
          ),
        ),
      ],
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // STEP 2: Scope Selection
  // ═══════════════════════════════════════════════════════════════════════════

  void _toggleScopeType(ScopeType type) {
    setState(() {
      if (_activeScopeTypes.contains(type)) {
        _activeScopeTypes.remove(type);
        _scopeTargetMap.remove(type);
      } else {
        _activeScopeTypes.add(type);
        _scopeTargetMap[type] ??= {};
      }
    });
  }

  void _toggleScopeTarget(ScopeType type, String id) {
    setState(() {
      final ids = _scopeTargetMap[type] ??= {};
      if (ids.contains(id)) { ids.remove(id); } else { ids.add(id); }
    });
  }

  Widget _buildScopeSelection() {
    final db = AppDatabase.instance;
    final isGlobal = _activeScopeTypes.isEmpty;

    Widget scopeRow(ScopeType type, IconData icon, String label, String subtitle, List<_PickerItem> items) {
      final isActive = _activeScopeTypes.contains(type);
      return Column(
        children: [
          _ScopeOption(
            icon: icon,
            label: label,
            subtitle: subtitle,
            isSelected: isActive,
            onTap: () => _toggleScopeType(type),
          ),
          if (isActive)
            _buildMultiTargetPicker(type: type, items: items),
          const SizedBox(height: 8),
        ],
      );
    }

    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.all(16),
          child: Text(
            'Kire/mire vonatkozzon a szabály?\nTöbb scope is választható (AND logika).',
            style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500),
          ),
        ),
        Expanded(
          child: ListView(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            children: [
              // Global
              _ScopeOption(
                icon: Icons.public,
                label: 'Globális',
                subtitle: 'Minden worker-re, minden napra',
                isSelected: isGlobal,
                onTap: () => setState(() {
                  _activeScopeTypes.clear();
                  _scopeTargetMap.clear();
                }),
              ),
              const SizedBox(height: 8),

              scopeRow(ScopeType.perWorker, Icons.person, 'Worker-ek', 'Csak a kiválasztott workerekre',
                db.workers.map((w) => _PickerItem(id: w.id, label: w.name)).toList()),
              scopeRow(ScopeType.perShift, Icons.schedule, 'Műszak', 'Csak a kiválasztott műszakokban',
                db.shifts.map((s) => _PickerItem(id: s.id, label: s.name)).toList()),
              scopeRow(ScopeType.perSkill, Icons.build, 'Skill', 'Csak a kiválasztott skill-ekre',
                db.skills.map((s) => _PickerItem(id: s.id, label: s.name)).toList()),
              scopeRow(ScopeType.perRole, Icons.group_work, 'Role', 'Csak a kiválasztott role-okra',
                db.roles.map((r) => _PickerItem(id: r.id, label: r.name)).toList()),
              scopeRow(ScopeType.perTag, Icons.label_outline, 'Tag', 'Csak a kiválasztott tag-ekre',
                db.tags.map((t) => _PickerItem(id: t.id, label: t.name)).toList()),
              scopeRow(ScopeType.perTeam, Icons.groups, 'Team', 'Csak a kiválasztott team tagjainak',
                db.teams.map((t) => _PickerItem(id: t.id, label: t.name)).toList()),
              scopeRow(ScopeType.perDayType, Icons.calendar_today, 'Nap típus', 'Hétköznap / hétvége',
                [_PickerItem(id: 'weekday', label: 'Hétköznap'), _PickerItem(id: 'weekend', label: 'Hétvége')]),
            ],
          ),
        ),
        _buildNextButton(),
      ],
    );
  }

  Widget _buildTargetPicker({required List<_PickerItem> items}) {
    // Legacy — unused now, kept for compat
    return _buildMultiTargetPicker(type: ScopeType.global, items: items);
  }

  Widget _buildMultiTargetPicker({required ScopeType type, required List<_PickerItem> items}) {
    final selectedIds = _scopeTargetMap[type] ?? {};
    return Container(
      margin: const EdgeInsets.only(left: 32, top: 4, bottom: 4),
      padding: const EdgeInsets.all(8),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: const Color(0xFFE0E0E0)),
      ),
      child: Wrap(
        spacing: 6,
        runSpacing: 6,
        children: items.map((item) {
          final selected = selectedIds.contains(item.id);
          return FilterChip(
            label: Text(item.label, style: TextStyle(fontSize: 11, color: selected ? Colors.white : AppColors.text)),
            selected: selected,
            selectedColor: const Color(0xFF2ECDC4),
            checkmarkColor: Colors.white,
            backgroundColor: const Color(0xFFF5F5F5),
            onSelected: (v) => _toggleScopeTarget(type, item.id),
          );
        }).toList(),
      ),
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // STEP 3: Summary + Mode
  // ═══════════════════════════════════════════════════════════════════════════

  Widget _buildSummary() {
    final def = _selectedDef!;
    final supportsDual = def.supportedModes.contains(ConstraintMode.dual);
    final supportsReward = def.supportedModes.contains(ConstraintMode.reward) || supportsDual;

    return Column(
      children: [
        Expanded(
          child: ListView(
            padding: const EdgeInsets.all(16),
            children: [
              // Custom name
              const Text('Egyedi név (opcionális)', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600)),
              const SizedBox(height: 8),
              TextField(
                controller: _customNameCtrl,
                decoration: InputDecoration(
                  hintText: def.name,
                  hintStyle: const TextStyle(color: AppColors.textSecondary, fontSize: 13),
                  filled: true,
                  fillColor: AppColors.surface,
                  border: OutlineInputBorder(borderRadius: BorderRadius.circular(100), borderSide: const BorderSide(color: Color(0xFFDDDDDD))),
                  enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(100), borderSide: const BorderSide(color: Color(0xFFDDDDDD))),
                  contentPadding: const EdgeInsets.symmetric(horizontal: 18, vertical: 10),
                ),
              ),
              const Divider(height: 24),

              // Type
              _SummaryRow(label: 'Típus', value: def.name),
              _SummaryRow(label: 'Kategória', value: _categoryLabel(def.category)),
              const Divider(height: 24),

              // Parameters
              if (def.parameterDefs.isNotEmpty) ...[
                const Text('Paraméterek', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600)),
                const SizedBox(height: 8),
                ...def.parameterDefs.map((pd) {
                  final val = _parameters[pd.key];
                  return _SummaryRow(
                    label: pd.label,
                    value: val is double ? val.toStringAsFixed(1) : '$val',
                  );
                }),
                const Divider(height: 24),
              ],

              // Scope
              _SummaryRow(label: 'Hatály', value: _scopeLabel),
              ..._scopeTargetMap.entries.where((e) => e.value.isNotEmpty).map((e) =>
                _SummaryRow(label: _scopeTypeLabels[e.key] ?? e.key.name, value: '${e.value.length} elem')),
              const Divider(height: 24),

              // Mode selection
              const Text('Mód', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600)),
              const SizedBox(height: 8),
              _ModeOption(
                icon: Icons.remove_circle_outline,
                color: const Color(0xFFFF6B6B),
                label: 'Büntetés',
                subtitle: 'Negatív pont ha a szabály sérül',
                isSelected: _mode == ConstraintMode.penalty,
                onTap: () => setState(() => _mode = ConstraintMode.penalty),
              ),
              if (supportsReward) ...[
                const SizedBox(height: 6),
                _ModeOption(
                  icon: Icons.add_circle_outline,
                  color: const Color(0xFF4CAF50),
                  label: 'Jutalom',
                  subtitle: 'Pozitív pont ha a szabály teljesül',
                  isSelected: _mode == ConstraintMode.reward,
                  onTap: () => setState(() => _mode = ConstraintMode.reward),
                ),
              ],
              if (supportsDual) ...[
                const SizedBox(height: 6),
                _ModeOption(
                  icon: Icons.swap_vert,
                  color: const Color(0xFF6C63FF),
                  label: 'Mindkettő',
                  subtitle: 'Büntetés ha sérül + jutalom ha teljesül',
                  isSelected: _mode == ConstraintMode.dual,
                  onTap: () => setState(() => _mode = ConstraintMode.dual),
                ),
              ],
            ],
          ),
        ),

        // OK / Cancel buttons
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
          child: Row(
            children: [
              Expanded(
                child: OutlinedButton(
                  onPressed: () => Navigator.pop(context, null),
                  style: OutlinedButton.styleFrom(
                    padding: const EdgeInsets.symmetric(vertical: 14),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                    side: const BorderSide(color: Color(0xFFE0E0E0)),
                  ),
                  child: const Text('MÉGSE', style: TextStyle(color: AppColors.textSecondary)),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                flex: 2,
                child: DecoratedBox(
                  decoration: BoxDecoration(
                    gradient: const LinearGradient(
                      colors: [Color(0xFF2ECDC4), Color(0xFF29ABE2)],
                      begin: Alignment.centerLeft, end: Alignment.centerRight,
                    ),
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: ElevatedButton.icon(
                    onPressed: _createConstraint,
                    icon: const Icon(Icons.check),
                    label: const Text('HOZZÁADÁS'),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: Colors.transparent,
                      shadowColor: Colors.transparent,
                      foregroundColor: Colors.white,
                      padding: const EdgeInsets.symmetric(vertical: 14),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }

  static const _scopeTypeLabels = {
    ScopeType.global: 'Globális',
    ScopeType.perWorker: 'Worker-ek',
    ScopeType.perShift: 'Műszak',
    ScopeType.perSkill: 'Skill',
    ScopeType.perRole: 'Role',
    ScopeType.perTeam: 'Team',
    ScopeType.perTag: 'Tag',
    ScopeType.perDayType: 'Nap típus',
  };

  String get _scopeLabel {
    if (_activeScopeTypes.isEmpty) return 'Globális (mindenre)';
    return _activeScopeTypes.map((t) => _scopeTypeLabels[t] ?? t.name).join(' + ');
  }

  void _createConstraint() {
    final def = _selectedDef!;
    // Build multi-scope
    final scopesMap = <ScopeType, Set<String>>{};
    for (final type in _activeScopeTypes) {
      final ids = _scopeTargetMap[type];
      if (ids != null && ids.isNotEmpty) scopesMap[type] = Set.from(ids);
    }
    final scope = ConstraintScope(scopes: scopesMap);

    // Save custom name into parameters
    final customName = _customNameCtrl.text.trim();
    if (customName.isNotEmpty) {
      _parameters['customName'] = customName;
    } else {
      _parameters.remove('customName');
    }

    final constraint = ConstraintRegistry.create(
      def.typeKey,
      id: _isEditing ? widget.existing!.id : '${def.typeKey}_${DateTime.now().millisecondsSinceEpoch}',
      positionIndex: _isEditing ? widget.existing!.positionIndex : 0,
      sliderBoost: 0.0,
      parameters: _parameters,
      scope: scope,
    );

    if (constraint != null) {
      constraint.mode = _mode;
    }

    Navigator.pop(context, constraint);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // Shared widgets
  // ═══════════════════════════════════════════════════════════════════════════

  Widget _buildNextButton() {
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
      child: SizedBox(
        width: double.infinity,
        child: DecoratedBox(
          decoration: BoxDecoration(
            gradient: const LinearGradient(
              colors: [Color(0xFF2ECDC4), Color(0xFF29ABE2)],
              begin: Alignment.centerLeft, end: Alignment.centerRight,
            ),
            borderRadius: BorderRadius.circular(12),
          ),
          child: ElevatedButton(
            onPressed: _goNext,
            style: ElevatedButton.styleFrom(
              backgroundColor: Colors.transparent,
              shadowColor: Colors.transparent,
              foregroundColor: Colors.white,
              padding: const EdgeInsets.symmetric(vertical: 14),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
            ),
            child: const Text('TOVÁBB'),
          ),
        ),
      ),
    );
  }

  String _categoryLabel(String cat) => switch (cat) {
    'fixed' => 'Fix szabályok',
    'work_time' => 'Munkaidő',
    'distribution' => 'Elosztás',
    'preference' => 'Preferencia',
    'worker_relations' => 'Worker kapcsolatok',
    'layout' => 'Layout',
    'round_robin' => 'Round Robin',
    'reoptimize' => 'Újraoptimalizálás',
    _ => cat,
  };
}

// ═════════════════════════════════════════════════════════════════════════════
// Helper widgets
// ═════════════════════════════════════════════════════════════════════════════

class _TypeTile extends StatelessWidget {
  final ConstraintDefinition def;
  final bool isSelected;
  final VoidCallback onTap;

  const _TypeTile({required this.def, required this.isSelected, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return Card(
      color: Colors.white,
      surfaceTintColor: Colors.white,
      elevation: 0.5,
      margin: const EdgeInsets.only(bottom: 6),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(10),
        side: isSelected
            ? const BorderSide(color: Color(0xFF2ECDC4), width: 2)
            : BorderSide.none,
      ),
      child: ListTile(
        dense: true,
        contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 2),
        title: Text(def.name, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w500)),
        subtitle: Text(def.description, style: const TextStyle(fontSize: 10, color: AppColors.textSecondary)),
        trailing: Icon(
          Icons.arrow_forward_ios,
          size: 14,
          color: isSelected ? const Color(0xFF2ECDC4) : const Color(0xFFCCCCCC),
        ),
        onTap: onTap,
      ),
    );
  }
}

class _ScopeOption extends StatelessWidget {
  final IconData icon;
  final String label;
  final String subtitle;
  final bool isSelected;
  final VoidCallback onTap;

  const _ScopeOption({
    required this.icon,
    required this.label,
    required this.subtitle,
    required this.isSelected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Material(
      color: isSelected ? const Color(0xFF6C63FF).withOpacity(0.08) : AppColors.surface,
      borderRadius: BorderRadius.circular(10),
      child: InkWell(
        borderRadius: BorderRadius.circular(10),
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(10),
            border: Border.all(
              color: isSelected ? const Color(0xFF6C63FF) : const Color(0xFFE0E0E0),
              width: isSelected ? 2 : 1,
            ),
          ),
          child: Row(
            children: [
              Icon(icon, size: 20, color: isSelected ? const Color(0xFF6C63FF) : AppColors.textSecondary),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(label, style: TextStyle(
                      fontSize: 13, fontWeight: FontWeight.w600,
                      color: isSelected ? const Color(0xFF6C63FF) : AppColors.text,
                    )),
                    Text(subtitle, style: const TextStyle(fontSize: 10, color: AppColors.textSecondary)),
                  ],
                ),
              ),
              if (isSelected)
                const Icon(Icons.check_circle, size: 20, color: Color(0xFF6C63FF)),
            ],
          ),
        ),
      ),
    );
  }
}

class _SummaryRow extends StatelessWidget {
  final String label;
  final String value;

  const _SummaryRow({required this.label, required this.value});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 120,
            child: Text(label, style: const TextStyle(fontSize: 12, color: AppColors.textSecondary)),
          ),
          Expanded(
            child: Text(value, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w500)),
          ),
        ],
      ),
    );
  }
}

class _ModeOption extends StatelessWidget {
  final IconData icon;
  final Color color;
  final String label;
  final String subtitle;
  final bool isSelected;
  final VoidCallback onTap;

  const _ModeOption({
    required this.icon,
    required this.color,
    required this.label,
    required this.subtitle,
    required this.isSelected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Material(
      color: isSelected ? color.withOpacity(0.08) : AppColors.surface,
      borderRadius: BorderRadius.circular(10),
      child: InkWell(
        borderRadius: BorderRadius.circular(10),
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(10),
            border: Border.all(
              color: isSelected ? color : const Color(0xFFE0E0E0),
              width: isSelected ? 2 : 1,
            ),
          ),
          child: Row(
            children: [
              Icon(icon, size: 20, color: isSelected ? color : AppColors.textSecondary),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(label, style: TextStyle(
                      fontSize: 13, fontWeight: FontWeight.w600,
                      color: isSelected ? color : AppColors.text,
                    )),
                    Text(subtitle, style: const TextStyle(fontSize: 10, color: AppColors.textSecondary)),
                  ],
                ),
              ),
              if (isSelected)
                Icon(Icons.check_circle, size: 20, color: color),
            ],
          ),
        ),
      ),
    );
  }
}

class _PickerItem {
  final String id;
  final String label;
  const _PickerItem({required this.id, required this.label});
}
