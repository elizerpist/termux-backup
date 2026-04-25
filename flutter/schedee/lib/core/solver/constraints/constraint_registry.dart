import 'constraint.dart';
import 'constraint_definition.dart';

/// Registry for creating constraint instances by their type key.
///
/// Concrete constraint types register themselves here via [register].
/// The SolverEngine calls [create] to instantiate constraints from config.
class ConstraintRegistry {
  static final Map<String, ConstraintDefinition> _definitions = {};

  // ── Registration ─────────────────────────────────────────────────────────

  /// Register a [ConstraintDefinition] (preferred — includes metadata).
  static void register(ConstraintDefinition definition) {
    _definitions[definition.typeKey] = definition;
  }

  /// Register a raw factory function by type key (legacy / low-level).
  static void registerFactory(String typeKey, ConstraintFactory factory) {
    _definitions[typeKey] = ConstraintDefinition(
      typeKey: typeKey,
      name: typeKey,
      description: '',
      category: 'uncategorised',
      iconName: 'default',
      factory: ({
        required String id,
        required int positionIndex,
        required ConstraintScope scope,
        required double sliderBoost,
        required Map<String, dynamic> parameters,
      }) =>
          factory(
            id: id,
            positionIndex: positionIndex,
            sliderBoost: sliderBoost,
            parameters: parameters,
          ),
    );
  }

  // ── Lookup ────────────────────────────────────────────────────────────────

  /// Look up the [ConstraintDefinition] for a type key, or null if not found.
  static ConstraintDefinition? definition(String typeKey) =>
      _definitions[typeKey];

  /// All registered definitions, ordered by registration.
  static Iterable<ConstraintDefinition> get allDefinitions =>
      _definitions.values;

  // ── Instantiation ─────────────────────────────────────────────────────────

  /// Create a constraint instance from its type key and parameters.
  /// Returns null if the type key is not registered.
  static Constraint? create(
    String typeKey, {
    required String id,
    required int positionIndex,
    required double sliderBoost,
    required Map<String, dynamic> parameters,
    ConstraintScope? scope,
  }) {
    final def = _definitions[typeKey];
    if (def == null) return null;
    return def.build(
      id: id,
      positionIndex: positionIndex,
      scope: scope ?? ConstraintScope.global(),
      sliderBoost: sliderBoost,
      parameters: parameters,
    );
  }

  // ── Query ─────────────────────────────────────────────────────────────────

  /// Check if a type key is registered.
  static bool has(String typeKey) => _definitions.containsKey(typeKey);

  /// List all registered type keys.
  static Iterable<String> get registeredKeys => _definitions.keys;
}

/// Factory function signature for creating constraints (legacy typedef).
typedef ConstraintFactory = Constraint Function({
  required String id,
  required int positionIndex,
  required double sliderBoost,
  required Map<String, dynamic> parameters,
});
