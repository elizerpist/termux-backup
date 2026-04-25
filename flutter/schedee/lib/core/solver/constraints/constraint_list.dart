import 'constraint.dart';

// ---------------------------------------------------------------------------
// ConstraintGroup — a named group of constraints sharing the same position
// ---------------------------------------------------------------------------

class ConstraintGroup {
  final String id;
  String name;
  int colorSlot;
  bool isPinned;
  final List<Constraint> members;

  ConstraintGroup({
    required this.id,
    required this.name,
    this.colorSlot = 9,
    this.isPinned = false,
    List<Constraint>? members,
  }) : members = members ?? [];
}

// ---------------------------------------------------------------------------
// ConstraintList — ordered, mutable list of constraints and groups
// ---------------------------------------------------------------------------

/// Manages an ordered list of [Constraint] and [ConstraintGroup] items.
///
/// - Items can be either a standalone [Constraint] or a [ConstraintGroup].
/// - Groups share the same position weight (truly equal priority).
/// - [add]: appends a constraint and reindexes.
/// - [remove]: removes by id (from standalone or group), reindexes.
/// - [reorder]: moves an item by index and reindexes.
/// - [createGroup]: merges two items into a new group.
/// - [toggleEnabled]: toggles a constraint on/off without deletion.
/// - [setMode]: changes the scoring mode of a constraint.
class ConstraintList {
  // Items can be either a Constraint or a ConstraintGroup
  final List<dynamic> _items = []; // Constraint | ConstraintGroup

  List<dynamic> get items => List.unmodifiable(_items);

  /// Items that are pinned (hard constraints).
  List<dynamic> get pinnedItems =>
      _items.where((item) => item is ConstraintGroup ? item.isPinned : (item as Constraint).isPinned).toList();

  /// Items that are not pinned (soft/recommended constraints).
  List<dynamic> get unpinnedItems =>
      _items.where((item) => item is ConstraintGroup ? !item.isPinned : !(item as Constraint).isPinned).toList();

  /// Move item to correct section: pinned items before unpinned items.
  /// Pinned → end of pinned section. Unpinned → start of unpinned section.
  void moveToSection(dynamic item) {
    _items.remove(item);
    final isPinned = item is ConstraintGroup ? item.isPinned : (item as Constraint).isPinned;
    if (isPinned) {
      // Insert at end of pinned section (before first unpinned item)
      final firstUnpinnedIdx = _items.indexWhere((i) =>
        i is ConstraintGroup ? !i.isPinned : !(i as Constraint).isPinned);
      if (firstUnpinnedIdx < 0) {
        _items.add(item); // all pinned
      } else {
        _items.insert(firstUnpinnedIdx, item);
      }
    } else {
      // Insert at start of unpinned section (after last pinned item)
      final lastPinnedIdx = _items.lastIndexWhere((i) =>
        i is ConstraintGroup ? i.isPinned : (i as Constraint).isPinned);
      _items.insert(lastPinnedIdx + 1, item);
    }
    _reindex();
  }

  /// All active constraints (flattened, enabled only).
  List<Constraint> get allEnabled {
    final result = <Constraint>[];
    for (final item in _items) {
      if (item is Constraint && item.enabled) {
        result.add(item);
      } else if (item is ConstraintGroup) {
        result.addAll(item.members.where((c) => c.enabled));
      }
    }
    return result;
  }

  /// All constraints (flattened, including disabled).
  List<Constraint> get all {
    final result = <Constraint>[];
    for (final item in _items) {
      if (item is Constraint) {
        result.add(item);
      } else if (item is ConstraintGroup) {
        result.addAll(item.members);
      }
    }
    return result;
  }

  int get length => all.length;

  void add(Constraint constraint) {
    _items.add(constraint);
    _reindex();
  }

  void remove(String constraintId) {
    _items.removeWhere((item) {
      if (item is Constraint) return item.id == constraintId;
      if (item is ConstraintGroup) {
        item.members.removeWhere((c) => c.id == constraintId);
        return item.members.isEmpty; // remove empty group
      }
      return false;
    });
    _reindex();
  }

  /// Reorder items (cards or groups as whole blocks).
  void reorder(int oldIndex, int newIndex) {
    final item = _items.removeAt(oldIndex);
    _items.insert(newIndex, item);
    _reindex();
  }

  /// Create a group from two items at the given indices.
  void createGroup(String name, int indexA, int indexB, {int colorSlot = 9}) {
    final a = _items.removeAt(indexA > indexB ? indexA : indexB);
    final b = _items.removeAt(indexA > indexB ? indexB : indexA);
    final members = <Constraint>[];
    if (a is Constraint) {
      members.add(a);
    } else if (a is ConstraintGroup) {
      members.addAll(a.members);
    }
    if (b is Constraint) {
      members.add(b);
    } else if (b is ConstraintGroup) {
      members.addAll(b.members);
    }
    final group = ConstraintGroup(
      id: 'group_${DateTime.now().millisecondsSinceEpoch}',
      name: name,
      colorSlot: colorSlot,
      members: members,
    );
    _items.insert(indexA > indexB ? indexB : indexA, group);
    _reindex();
  }

  /// Insert a pre-built group directly (used when loading from DB).
  void insertGroup(ConstraintGroup group) {
    _items.add(group);
    _reindex();
  }

  /// Add constraint to an existing group.
  void addToGroup(String groupId, Constraint constraint) {
    _items.removeWhere(
        (item) => item is Constraint && item.id == constraint.id);
    for (final item in _items) {
      if (item is ConstraintGroup && item.id == groupId) {
        item.members.add(constraint);
        break;
      }
    }
    _reindex();
  }

  /// Remove constraint from group (becomes standalone after the group).
  /// If [autoDissolve] is true and only 1 member remains, the group dissolves.
  void removeFromGroup(String groupId, String constraintId, {bool autoDissolve = true}) {
    for (int i = 0; i < _items.length; i++) {
      final item = _items[i];
      if (item is ConstraintGroup && item.id == groupId) {
        final c = item.members.firstWhere((c) => c.id == constraintId);
        item.members.remove(c);
        if (item.members.isEmpty) {
          _items[i] = c;
        } else if (autoDissolve && item.members.length == 1) {
          final remaining = item.members.first;
          _items[i] = remaining;
          _items.insert(i + 1, c);
        } else {
          _items.insert(i + 1, c);
        }
        break;
      }
    }
    _reindex();
  }

  /// Dissolve groups with 0-1 members into standalones.
  void dissolveSmallGroups() {
    for (int i = _items.length - 1; i >= 0; i--) {
      final item = _items[i];
      if (item is ConstraintGroup && item.members.length == 1) {
        _items[i] = item.members.first;
      } else if (item is ConstraintGroup && item.members.isEmpty) {
        _items.removeAt(i);
      }
    }
    _reindex();
  }

  /// Toggle enabled/disabled for a constraint by id.
  void toggleEnabled(String constraintId) {
    for (final c in all) {
      if (c.id == constraintId) {
        c.enabled = !c.enabled;
        break;
      }
    }
  }

  /// Set the scoring mode for a constraint by id.
  void setMode(String constraintId, ConstraintMode mode) {
    for (final c in all) {
      if (c.id == constraintId) {
        c.mode = mode;
        break;
      }
    }
  }

  /// Recalculate positionIndex for all constraints.
  /// Group members share the same index (equal priority).
  void _reindex() {
    int index = 0;
    for (final item in _items) {
      if (item is Constraint) {
        item.positionIndex = index;
        index++;
      } else if (item is ConstraintGroup) {
        for (final c in item.members) {
          c.positionIndex = index; // all group members get SAME index
        }
        index++;
      }
    }
  }
}
