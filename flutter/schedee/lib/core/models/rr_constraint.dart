enum RRMode { perSlot, perDay, perWeek }

class RRConstraint {
  final String id;
  final List<String> participatingTagIds;
  final RRMode mode;

  const RRConstraint({
    required this.id,
    required this.participatingTagIds,
    required this.mode,
  });

  RRConstraint copyWith({
    List<String>? participatingTagIds,
    RRMode? mode,
  }) =>
      RRConstraint(
        id: id,
        participatingTagIds: participatingTagIds ?? this.participatingTagIds,
        mode: mode ?? this.mode,
      );

  Map<String, dynamic> toJson() => {
        'id': id,
        'participatingTagIds': participatingTagIds,
        'mode': mode.name,
      };

  factory RRConstraint.fromJson(Map<String, dynamic> json) => RRConstraint(
        id: json['id'] as String,
        participatingTagIds: (json['participatingTagIds'] as List?)
                ?.map((e) => e as String)
                .toList() ??
            [],
        mode: RRMode.values.firstWhere(
          (m) => m.name == (json['mode'] as String? ?? 'perDay'),
          orElse: () => RRMode.perDay,
        ),
      );
}
