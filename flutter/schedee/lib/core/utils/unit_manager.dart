import '../database/app_database.dart';
import 'menu_item_watcher.dart';

/// A Unit is any top-level element in the Role Menu hierarchy.
/// Nesting elements reduces the unit count — a Shift containing a Role
/// containing 2 Skills counts as 1 unit, not 4.
///
/// Unit types mirror MenuItemType: skill, role, shift.
/// Only depth-0 MenuItemEntry items are counted as units.

class UnitEntry {
  final String id;
  final String name;
  final MenuItemType type;

  const UnitEntry({
    required this.id,
    required this.name,
    required this.type,
  });
}

/// Returns the list of top-level units from the current DB state.
/// A unit = any MenuItemEntry with depth == 0.
/// This count determines how many items are available to drop onto calendar days.
List<UnitEntry> buildUnits(AppDatabase db) {
  return buildMenuItems(db)
      .where((e) => e.depth == 0)
      .map((e) => UnitEntry(id: e.id, name: e.name, type: e.type))
      .toList();
}

/// Returns the total unit count (top-level items only).
int countUnits(AppDatabase db) => buildUnits(db).length;
