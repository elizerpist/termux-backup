import 'constraint.dart';

// ---------------------------------------------------------------------------
// ParameterType — the data type of a single constraint parameter
// ---------------------------------------------------------------------------

enum ParameterType {
  int_,
  double_,
  bool_,
  string,
  intList,
  stringList,
  map,
}

// ---------------------------------------------------------------------------
// ParameterDef — schema for one parameter of a constraint
// ---------------------------------------------------------------------------

class ParameterDef {
  final String key;
  final String label;
  final ParameterType type;
  final dynamic defaultValue;
  final num? min;
  final num? max;

  const ParameterDef({
    required this.key,
    required this.label,
    required this.type,
    this.defaultValue,
    this.min,
    this.max,
  });
}

// ---------------------------------------------------------------------------
// ConstraintDefinitionFactory — factory function for ConstraintDefinition
// ---------------------------------------------------------------------------

typedef ConstraintDefinitionFactory = Constraint Function({
  required String id,
  required int positionIndex,
  required ConstraintScope scope,
  required double sliderBoost,          // kept for backward compat, ignored
  required Map<String, dynamic> parameters,
});

// ---------------------------------------------------------------------------
// ConstraintDefinition — metadata + factory for a constraint type
// ---------------------------------------------------------------------------

class ConstraintDefinition {
  final String typeKey;
  final String name;
  final String description;
  final String category;
  final String iconName;
  final bool isFixed;
  final List<ParameterDef> parameterDefs;
  final ConstraintDefinitionFactory factory;
  final Set<ConstraintMode> supportedModes;   // NEW — which modes this type supports

  const ConstraintDefinition({
    required this.typeKey,
    required this.name,
    required this.description,
    required this.category,
    required this.iconName,
    this.isFixed = false,
    this.parameterDefs = const [],
    required this.factory,
    this.supportedModes = const {ConstraintMode.penalty},
  });

  /// Build a [Constraint] from runtime parameters.
  Constraint build({
    required String id,
    required int positionIndex,
    required ConstraintScope scope,
    required double sliderBoost,          // kept for backward compat, ignored
    required Map<String, dynamic> parameters,
  }) =>
      factory(
        id: id,
        positionIndex: positionIndex,
        scope: scope,
        sliderBoost: sliderBoost,
        parameters: parameters,
      );

  /// Build a map of default parameter values from [parameterDefs].
  Map<String, dynamic> get defaultParameters => {
        for (final p in parameterDefs) p.key: p.defaultValue,
      };
}
