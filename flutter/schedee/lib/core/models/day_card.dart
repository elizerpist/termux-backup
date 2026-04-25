import 'package:flutter/material.dart';
import '../utils/slot_manager.dart';

enum DayCardType { green, red }

/// Central day card color resolver — ALL card color usage should reference this.
class DayCardColors {
  /// Solid primary color based on type + colorSlot.
  static Color solid(DayCardType type, [int colorSlot = 0]) =>
      getDayCardSlotColor(type.name, colorSlot);

  /// Dark text color for labels/abbreviations.
  static Color text(DayCardType type, [int colorSlot = 0]) {
    final base = solid(type, colorSlot);
    return Color.lerp(base, const Color(0xFF000000), 0.30)!;
  }

  /// Light background tint.
  static Color bgTint(DayCardType type, [int colorSlot = 0]) =>
      solid(type, colorSlot).withOpacity(0.10);

  /// Medium opacity for borders.
  static Color border(DayCardType type, [int colorSlot = 0]) =>
      solid(type, colorSlot).withOpacity(0.35);

  /// Veil overlay for cells.
  static Color veil(DayCardType type, [int colorSlot = 0]) =>
      solid(type, colorSlot).withOpacity(0.22);
}

class DayCard {
  final String id;
  final String name;
  final DayCardType type;
  final int colorSlot;
  final int sortOrder;

  const DayCard({
    required this.id,
    required this.name,
    required this.type,
    this.colorSlot = 0,
    required this.sortOrder,
  });

  /// Auto-generated abbreviation: first 2 chars uppercased.
  String get abbreviation {
    if (name.isEmpty) return '';
    final clean = name.trim();
    if (clean.length <= 2) return clean.toUpperCase();
    return clean.substring(0, 2).toUpperCase();
  }

  /// Convenience: resolved solid color for this card.
  Color get color => DayCardColors.solid(type, colorSlot);

  DayCard copyWith({
    String? name,
    DayCardType? type,
    int? colorSlot,
    int? sortOrder,
  }) {
    return DayCard(
      id: id,
      name: name ?? this.name,
      type: type ?? this.type,
      colorSlot: colorSlot ?? this.colorSlot,
      sortOrder: sortOrder ?? this.sortOrder,
    );
  }

  Map<String, dynamic> toJson() => {
    'id': id,
    'name': name,
    'type': type.name,
    'colorSlot': colorSlot,
    'sortOrder': sortOrder,
  };

  factory DayCard.fromJson(Map<String, dynamic> json) => DayCard(
    id: json['id'] as String,
    name: json['name'] as String,
    type: DayCardType.values.firstWhere(
      (t) => t.name == json['type'],
      orElse: () => DayCardType.green, // yellow → green migration
    ),
    colorSlot: (json['colorSlot'] as num?)?.toInt() ?? 0,
    sortOrder: (json['sortOrder'] as num?)?.toInt() ?? 0,
  );
}
