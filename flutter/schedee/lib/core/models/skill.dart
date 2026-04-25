class Skill {
  final String id;
  final String name;
  final String startTime; // HH:mm
  final String endTime;   // HH:mm
  final int colorSlot;
  final int iconSlot;
  final String? groupTag;
  final String? tagId;
  final bool is24h;

  const Skill({
    required this.id,
    required this.name,
    required this.startTime,
    required this.endTime,
    required this.colorSlot,
    required this.iconSlot,
    this.groupTag,
    this.tagId,
    this.is24h = false,
  });

  Skill copyWith({
    String? name,
    String? startTime,
    String? endTime,
    int? colorSlot,
    int? iconSlot,
    Object? groupTag = _skillSentinel,
    Object? tagId = _skillSentinel,
    bool? is24h,
  }) {
    return Skill(
      id: id,
      name: name ?? this.name,
      startTime: startTime ?? this.startTime,
      endTime: endTime ?? this.endTime,
      colorSlot: colorSlot ?? this.colorSlot,
      iconSlot: iconSlot ?? this.iconSlot,
      groupTag: groupTag == _skillSentinel ? this.groupTag : groupTag as String?,
      tagId: tagId == _skillSentinel ? this.tagId : tagId as String?,
      is24h: is24h ?? this.is24h,
    );
  }

  Map<String, dynamic> toJson() => {
    'id': id,
    'name': name,
    'startTime': startTime,
    'endTime': endTime,
    'colorSlot': colorSlot,
    'iconSlot': iconSlot,
    'groupTag': groupTag,
    'tagId': tagId,
    'is24h': is24h,
  };

  factory Skill.fromJson(Map<String, dynamic> json) => Skill(
    id: json['id'] as String,
    name: json['name'] as String? ?? '',
    startTime: json['startTime'] as String? ?? '08:00',
    endTime: json['endTime'] as String? ?? '16:00',
    colorSlot: (json['colorSlot'] as num?)?.toInt() ?? 0,
    iconSlot: (json['iconSlot'] as num?)?.toInt() ?? 1,
    groupTag: json['groupTag'] as String?,
    tagId: json['tagId'] as String?,
    is24h: json['is24h'] as bool? ?? false,
  );
}

// Sentinel for nullable copyWith
const Object _skillSentinel = Object();
