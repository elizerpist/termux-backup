import '../solution/solver_solution.dart';

class RulePack {
  final String id;
  final String name;
  final List<ConstraintConfig> constraints;
  final DateTime createdAt;

  const RulePack({
    required this.id,
    required this.name,
    required this.constraints,
    required this.createdAt,
  });

  Map<String, dynamic> toJson() => {
    'id': id,
    'name': name,
    'constraints': constraints.map((c) => {
      'typeKey': c.typeKey,
      'id': c.id,
      'positionIndex': c.positionIndex,
      'sliderBoost': c.sliderBoost,
      'scope': c.scope,
      'parameters': c.parameters,
    }).toList(),
    'createdAt': createdAt.toIso8601String(),
  };

  factory RulePack.fromJson(Map<String, dynamic> json) => RulePack(
    id: json['id'] as String,
    name: json['name'] as String,
    constraints: (json['constraints'] as List).map((c) => ConstraintConfig(
      typeKey: c['typeKey'] as String,
      id: c['id'] as String,
      positionIndex: c['positionIndex'] as int,
      sliderBoost: (c['sliderBoost'] as num?)?.toDouble() ?? 0.0,
      scope: (c['scope'] as Map<String, dynamic>?) ?? {},
      parameters: (c['parameters'] as Map<String, dynamic>?) ?? {},
    )).toList(),
    createdAt: DateTime.parse(json['createdAt'] as String),
  );
}
