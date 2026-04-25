class Team {
  final String id;
  final String name;
  final int colorSlot;
  final int sortOrder;

  const Team({
    required this.id,
    required this.name,
    required this.colorSlot,
    required this.sortOrder,
  });

  Team copyWith({String? name, int? colorSlot, int? sortOrder}) => Team(
    id: id,
    name: name ?? this.name,
    colorSlot: colorSlot ?? this.colorSlot,
    sortOrder: sortOrder ?? this.sortOrder,
  );

  Map<String, dynamic> toJson() => {
    'id': id,
    'name': name,
    'colorSlot': colorSlot,
    'sortOrder': sortOrder,
  };

  factory Team.fromJson(Map<String, dynamic> json) => Team(
    id: json['id'] as String,
    name: json['name'] as String,
    colorSlot: (json['colorSlot'] as num?)?.toInt() ?? 0,
    sortOrder: (json['sortOrder'] as num?)?.toInt() ?? 0,
  );
}
