import '../utils/id_generator.dart';

enum PatternType { weekly, continuous }

// ---------------------------------------------------------------------------
// PatternBlock — a single skill reference within a custom column layout
// ---------------------------------------------------------------------------

class PatternBlock {
  final String skillId;
  final String? roleId;

  PatternBlock({required this.skillId, this.roleId});

  Map<String, dynamic> toJson() => {
    'skillId': skillId,
    if (roleId != null) 'roleId': roleId,
  };

  factory PatternBlock.fromJson(Map<String, dynamic> json) => PatternBlock(
    skillId: json['skillId'] as String,
    roleId: json['roleId'] as String?,
  );
}

// ---------------------------------------------------------------------------
// PatternColumn — one column in a custom layout (blocks + optional worker)
// ---------------------------------------------------------------------------

class PatternColumn {
  List<PatternBlock> blocks;
  String? assignedWorkerId;

  PatternColumn({required this.blocks, this.assignedWorkerId});

  Map<String, dynamic> toJson() => {
    'blocks': blocks.map((b) => b.toJson()).toList(),
    if (assignedWorkerId != null) 'assignedWorkerId': assignedWorkerId,
  };

  factory PatternColumn.fromJson(Map<String, dynamic> json) => PatternColumn(
    blocks: (json['blocks'] as List<dynamic>)
        .map((e) => PatternBlock.fromJson(e as Map<String, dynamic>))
        .toList(),
    assignedWorkerId: json['assignedWorkerId'] as String?,
  );

  PatternColumn deepCopy() => PatternColumn(
    blocks: blocks.map((b) => PatternBlock(skillId: b.skillId, roleId: b.roleId)).toList(),
    assignedWorkerId: assignedWorkerId,
  );
}

// ---------------------------------------------------------------------------
// PatternRow — one unit row in a pattern (slots + optional custom columns)
// ---------------------------------------------------------------------------

class PatternRow {
  String unitId;
  String unitType; // 'shift' | 'role' | 'skill'
  int sortOrder;
  List<bool> slots; // weekly: 7 elem (H-V), continuous: N elem
  List<PatternColumn>? customColumns; // null = default (calculateScheduleColumns)

  PatternRow({
    required this.unitId,
    required this.unitType,
    required this.sortOrder,
    required this.slots,
    this.customColumns,
  });

  Map<String, dynamic> toJson() => {
    'unitId': unitId,
    'unitType': unitType,
    'sortOrder': sortOrder,
    'slots': slots,
    if (customColumns != null) 'customColumns': customColumns!.map((c) => c.toJson()).toList(),
  };

  factory PatternRow.fromJson(Map<String, dynamic> json) => PatternRow(
    unitId: json['unitId'] as String,
    unitType: json['unitType'] as String,
    sortOrder: (json['sortOrder'] as num?)?.toInt() ?? 0,
    slots: (json['slots'] as List<dynamic>).map((e) => e as bool).toList(),
    customColumns: json['customColumns'] != null
        ? (json['customColumns'] as List<dynamic>)
            .map((e) => PatternColumn.fromJson(e as Map<String, dynamic>))
            .toList()
        : null,
  );
}

// ---------------------------------------------------------------------------
// SchedulePattern — a reusable pattern (weekly or continuous)
// ---------------------------------------------------------------------------

class SchedulePattern {
  final String id;
  String name;
  PatternType type;
  List<PatternRow> rows;

  SchedulePattern({
    required this.id,
    required this.name,
    required this.type,
    required this.rows,
  });

  Map<String, dynamic> toJson() => {
    'id': id,
    'name': name,
    'type': type.name,
    'rows': rows.map((r) => r.toJson()).toList(),
  };

  factory SchedulePattern.fromJson(Map<String, dynamic> json) => SchedulePattern(
    id: json['id'] as String,
    name: json['name'] as String,
    type: PatternType.values.firstWhere(
      (e) => e.name == json['type'],
      orElse: () => PatternType.weekly,
    ),
    rows: (json['rows'] as List<dynamic>)
        .map((e) => PatternRow.fromJson(e as Map<String, dynamic>))
        .toList(),
  );
}
