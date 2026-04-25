// RoleGroup = a named folder that groups Skills together.
// Its startTime/endTime are auto-derived from contained skills.
class RoleGroup {
  final String id;
  final String name;
  final int colorSlot;
  final int sortOrder;

  const RoleGroup({
    required this.id,
    required this.name,
    required this.colorSlot,
    required this.sortOrder,
  });

  RoleGroup copyWith({String? name, int? colorSlot, int? sortOrder}) {
    return RoleGroup(
      id: id,
      name: name ?? this.name,
      colorSlot: colorSlot ?? this.colorSlot,
      sortOrder: sortOrder ?? this.sortOrder,
    );
  }

  Map<String, dynamic> toJson() => {
    'id': id,
    'name': name,
    'colorSlot': colorSlot,
    'sortOrder': sortOrder,
  };

  factory RoleGroup.fromJson(Map<String, dynamic> json) => RoleGroup(
    id: json['id'] as String,
    name: json['name'] as String? ?? '',
    colorSlot: (json['colorSlot'] as num?)?.toInt() ?? 0,
    sortOrder: (json['sortOrder'] as num?)?.toInt() ?? 0,
  );
}
