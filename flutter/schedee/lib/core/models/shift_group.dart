// ShiftGroup = a named folder that can contain Skills and RoleGroups.
// Its time range is auto-derived from contained items.
class ShiftGroup {
  final String id;
  final String name;
  final int colorSlot;
  final int sortOrder;
  final List<ShiftBreak> breaks;

  const ShiftGroup({
    required this.id,
    required this.name,
    required this.colorSlot,
    required this.sortOrder,
    this.breaks = const [],
  });

  ShiftGroup copyWith({
    String? name,
    int? colorSlot,
    int? sortOrder,
    List<ShiftBreak>? breaks,
  }) {
    return ShiftGroup(
      id: id,
      name: name ?? this.name,
      colorSlot: colorSlot ?? this.colorSlot,
      sortOrder: sortOrder ?? this.sortOrder,
      breaks: breaks ?? this.breaks,
    );
  }

  Map<String, dynamic> toJson() => {
    'id': id,
    'name': name,
    'colorSlot': colorSlot,
    'sortOrder': sortOrder,
    'breaks': breaks.map((b) => b.toJson()).toList(),
  };

  factory ShiftGroup.fromJson(Map<String, dynamic> json) {
    // Migration: handle old single-break fields
    List<ShiftBreak> breaks = [];
    if (json['breaks'] != null) {
      breaks = (json['breaks'] as List)
          .map((b) => ShiftBreak.fromJson(b as Map<String, dynamic>))
          .toList();
    } else if (json['breakStartMins'] != null && json['breakDurationMins'] != null) {
      breaks = [ShiftBreak(
        startMins: (json['breakStartMins'] as num).toInt(),
        durationMins: (json['breakDurationMins'] as num).toInt(),
      )];
    }
    return ShiftGroup(
      id: json['id'] as String,
      name: json['name'] as String? ?? '',
      colorSlot: (json['colorSlot'] as num?)?.toInt() ?? 0,
      sortOrder: (json['sortOrder'] as num?)?.toInt() ?? 0,
      breaks: breaks,
    );
  }
}

class ShiftBreak {
  final int startMins;   // e.g. 720 = 12:00
  final int durationMins; // e.g. 30

  const ShiftBreak({
    required this.startMins,
    required this.durationMins,
  });

  Map<String, dynamic> toJson() => {
    'startMins': startMins,
    'durationMins': durationMins,
  };

  factory ShiftBreak.fromJson(Map<String, dynamic> json) => ShiftBreak(
    startMins: (json['startMins'] as num?)?.toInt() ?? 0,
    durationMins: (json['durationMins'] as num?)?.toInt() ?? 30,
  );
}
