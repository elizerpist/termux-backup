import '../utils/id_generator.dart';

class BreakdownPage {
  final String id;
  String name;
  final List<String> blockGroupIds;

  BreakdownPage({
    required this.id,
    this.name = '',
    required this.blockGroupIds,
  });

  Map<String, dynamic> toJson() => {
    'id': id,
    'name': name,
    'blockGroupIds': blockGroupIds,
  };

  factory BreakdownPage.fromJson(Map<String, dynamic> j) => BreakdownPage(
    id: j['id'] as String? ?? generateId(),
    name: j['name'] as String? ?? '',
    blockGroupIds: (j['blockGroupIds'] as List?)
        ?.map((e) => e as String)
        .toList() ?? <String>[],
  );
}
