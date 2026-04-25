import '../utils/id_generator.dart';
import 'day_card.dart';

enum CardPatternType { weekly, continuous }

class CardPattern {
  final String id;
  String name;
  CardPatternType type;
  String cardTypeId; // references DayCard.id (green/yellow/red)
  List<bool> slots; // weekly: 7 elem, continuous: N elem

  CardPattern({
    required this.id,
    required this.name,
    required this.type,
    required this.cardTypeId,
    required this.slots,
  });

  Map<String, dynamic> toJson() => {
    'id': id,
    'name': name,
    'type': type.name,
    'cardTypeId': cardTypeId,
    'slots': slots,
  };

  factory CardPattern.fromJson(Map<String, dynamic> json) => CardPattern(
    id: json['id'] as String,
    name: json['name'] as String,
    type: CardPatternType.values.firstWhere(
      (e) => e.name == json['type'],
      orElse: () => CardPatternType.weekly,
    ),
    cardTypeId: json['cardTypeId'] as String,
    slots: (json['slots'] as List<dynamic>).map((e) => e as bool).toList(),
  );
}
