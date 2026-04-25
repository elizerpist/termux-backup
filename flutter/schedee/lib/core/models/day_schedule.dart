import '../utils/id_generator.dart';
import 'breakdown_page.dart';

class ScheduleBlock {
  final String id;
  final String? skillId;
  String? roleId;
  final String? tagId;
  final String name;
  final int startMins;
  final int endMins;
  final int colorSlot;
  final String entityType; // "skill" | "role"
  final int sourceDropIndex;

  ScheduleBlock({
    required this.id,
    this.skillId,
    this.roleId,
    this.tagId,
    required this.name,
    required this.startMins,
    required this.endMins,
    required this.colorSlot,
    required this.entityType,
    required this.sourceDropIndex,
  });

  bool get isOvernight => endMins < startMins;

  bool overlapsWith(ScheduleBlock other) {
    // Normalize overnight blocks to effective end (past midnight)
    final e1 = isOvernight ? endMins + 1440 : endMins;
    final e2 = other.isOvernight ? other.endMins + 1440 : other.endMins;
    return startMins < e2 && e1 > other.startMins;
  }

  /// Handles overnight shifts: if endMins < startMins, it wraps past midnight.
  int get durationMins {
    final diff = endMins - startMins;
    return diff >= 0 ? diff : diff + 1440; // 1440 = 24h in minutes
  }

  Map<String, dynamic> toJson() => {
    'id': id,
    'skillId': skillId,
    'roleId': roleId,
    'tagId': tagId,
    'name': name,
    'startMins': startMins,
    'endMins': endMins,
    'colorSlot': colorSlot,
    'entityType': entityType,
    'sourceDropIndex': sourceDropIndex,
  };

  factory ScheduleBlock.fromJson(Map<String, dynamic> j) => ScheduleBlock(
    id: j['id'] as String? ?? generateId(),
    skillId: j['skillId'] as String?,
    roleId: j['roleId'] as String?,
    tagId: j['tagId'] as String?,
    name: j['name'] as String? ?? '',
    startMins: (j['startMins'] as num?)?.toInt() ?? 0,
    endMins: (j['endMins'] as num?)?.toInt() ?? 0,
    colorSlot: (j['colorSlot'] as num?)?.toInt() ?? 0,
    entityType: j['entityType'] as String? ?? 'skill',
    sourceDropIndex: (j['sourceDropIndex'] as num?)?.toInt() ?? 0,
  );
}

class ScheduleColumn {
  final String id;
  final List<ScheduleBlock> blocks;
  String? assignedWorkerId;
  final String? parentShiftId;
  final int sourceDropIndex;
  String name;
  int? customColorSlot;
  bool locked;
  String? placeholderRoleId; // retained when all blocks removed from a role column

  ScheduleColumn({
    required this.id,
    required this.blocks,
    this.assignedWorkerId,
    this.parentShiftId,
    this.sourceDropIndex = 0,
    this.name = '',
    this.customColorSlot,
    this.locked = false,
    this.placeholderRoleId,
  });

  Map<String, dynamic> toJson() => {
    'id': id,
    'blocks': blocks.map((b) => b.toJson()).toList(),
    'assignedWorkerId': assignedWorkerId,
    'parentShiftId': parentShiftId,
    'sourceDropIndex': sourceDropIndex,
    'name': name,
    'customColorSlot': customColorSlot,
    'locked': locked,
    if (placeholderRoleId != null) 'placeholderRoleId': placeholderRoleId,
  };

  factory ScheduleColumn.fromJson(Map<String, dynamic> j) => ScheduleColumn(
    id: j['id'] as String? ?? generateId(),
    blocks: (j['blocks'] as List?)
        ?.map((b) => ScheduleBlock.fromJson(b as Map<String, dynamic>))
        .toList() ?? [],
    assignedWorkerId: j['assignedWorkerId'] as String?,
    parentShiftId: j['parentShiftId'] as String?,
    sourceDropIndex: (j['sourceDropIndex'] as num?)?.toInt() ?? 0,
    name: j['name'] as String? ?? '',
    customColorSlot: (j['customColorSlot'] as num?)?.toInt(),
    locked: j['locked'] as bool? ?? false,
    placeholderRoleId: j['placeholderRoleId'] as String?,
  );
}

class DropEntry {
  final String unitId;
  final String unitType; // "shift" | "role" | "skill" | "migration"
  final int timestamp;

  const DropEntry({
    required this.unitId,
    required this.unitType,
    required this.timestamp,
  });

  Map<String, dynamic> toJson() => {
    'unitId': unitId,
    'unitType': unitType,
    'timestamp': timestamp,
  };

  factory DropEntry.fromJson(Map<String, dynamic> j) => DropEntry(
    unitId: j['unitId'] as String? ?? '',
    unitType: j['unitType'] as String? ?? 'skill',
    timestamp: (j['timestamp'] as num?)?.toInt() ?? 0,
  );
}

class DaySchedule {
  final String dateKey;
  final List<ScheduleColumn> columns;
  final List<DropEntry> dropHistory;
  String viewMode;
  final List<BreakdownPage> pages;

  DaySchedule({
    required this.dateKey,
    required this.columns,
    required this.dropHistory,
    this.viewMode = 'sum',
    List<BreakdownPage>? pages,
  }) : pages = pages ?? [];

  Map<String, dynamic> toJson() => {
    'dateKey': dateKey,
    'columns': columns.map((c) => c.toJson()).toList(),
    'dropHistory': dropHistory.map((d) => d.toJson()).toList(),
    'viewMode': viewMode,
    'pages': pages.map((p) => p.toJson()).toList(),
  };

  factory DaySchedule.fromJson(Map<String, dynamic> j) => DaySchedule(
    dateKey: j['dateKey'] as String? ?? '',
    columns: (j['columns'] as List?)
        ?.map((c) => ScheduleColumn.fromJson(c as Map<String, dynamic>))
        .toList() ?? <ScheduleColumn>[],
    dropHistory: (j['dropHistory'] as List?)
        ?.map((d) => DropEntry.fromJson(d as Map<String, dynamic>))
        .toList() ?? <DropEntry>[],
    viewMode: j['viewMode'] as String? ?? 'sum',
    pages: (j['pages'] as List?)
        ?.map((p) => BreakdownPage.fromJson(p as Map<String, dynamic>))
        .toList() ?? <BreakdownPage>[],
  );
}
