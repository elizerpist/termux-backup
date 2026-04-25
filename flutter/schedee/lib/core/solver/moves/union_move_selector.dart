import 'dart:math';
import 'move.dart';
import 'move_selector.dart';
import 'change_move.dart';
import 'swap_move.dart';
import 'pillar_move.dart';
import 'multi_day_move.dart';
import '../solution/solver_solution.dart';
import '../solution/solver_column.dart';

// ---------------------------------------------------------------------------
// WeightedSelector — pairs a selector with a probability weight
// ---------------------------------------------------------------------------

class WeightedSelector {
  final IMoveSelector selector;
  final double weight;
  const WeightedSelector({required this.selector, required this.weight});
}

// ---------------------------------------------------------------------------
// UnionMoveSelector — weighted random selection among selectors
// ---------------------------------------------------------------------------

class UnionMoveSelector implements IMoveSelector {
  final List<WeightedSelector> selectors;
  UnionMoveSelector({required this.selectors});

  @override
  Iterable<IMove> generateMoves(SolverSolution solution, dynamic input, Random random) sync* {
    if (selectors.isEmpty) return;
    // Calculate cumulative weights
    final totalWeight = selectors.fold(0.0, (sum, s) => sum + s.weight);
    // Pick a selector based on weight
    final roll = random.nextDouble() * totalWeight;
    double cumulative = 0;
    IMoveSelector? chosen;
    for (final ws in selectors) {
      cumulative += ws.weight;
      if (roll <= cumulative) {
        chosen = ws.selector;
        break;
      }
    }
    chosen ??= selectors.last.selector;
    yield* chosen.generateMoves(solution, input, random);
  }

  @override
  String get name => 'Union(${selectors.map((s) => s.selector.name).join(", ")})';
}

// ---------------------------------------------------------------------------
// ChangeMoveSelector — assign a different worker to a column
// ---------------------------------------------------------------------------

class ChangeMoveSelector implements IMoveSelector {
  @override
  Iterable<IMove> generateMoves(SolverSolution solution, dynamic input, Random random) sync* {
    // Random offset iteration — avoids toList()+shuffle() allocation.
    // With firstAccepted, typically only 1-3 candidates evaluated.
    final dayValues = solution.days.values;
    final dayCount = dayValues.length;
    final workers = input.workers as List;
    final wCount = workers.length;
    final dayStart = random.nextInt(dayCount);

    for (var di = 0; di < dayCount; di++) {
      final day = dayValues.elementAt((dayStart + di) % dayCount);

      final usedToday = <String>{};
      for (final c in day.columns) {
        if (c.assignedWorkerId != null) usedToday.add(c.assignedWorkerId!);
      }

      final colCount = day.columns.length;
      final colStart = random.nextInt(colCount);
      for (var ci = 0; ci < colCount; ci++) {
        final col = day.columns[(colStart + ci) % colCount];
        if (col.workerLocked) continue;

        final wStart = random.nextInt(wCount);
        for (var wi = 0; wi < wCount; wi++) {
          final worker = workers[(wStart + wi) % wCount];
          final wId = worker.id as String;
          if (wId == col.assignedWorkerId) continue;
          if (usedToday.contains(wId)) continue;
          if (!_hasCompetency(worker, col)) continue;
          yield ChangeMove(dayKey: day.dateKey, columnId: col.id, newWorkerId: wId);
        }
      }
    }
  }

  @override
  String get name => 'Change';
}

// ---------------------------------------------------------------------------
// SwapMoveSelector — swap workers between two columns
// ---------------------------------------------------------------------------

class SwapMoveSelector implements IMoveSelector {
  // Cached flat list of swappable columns — rebuilt lazily.
  List<SolverColumn>? _colCache;
  int _lastDayCount = 0;

  @override
  Iterable<IMove> generateMoves(SolverSolution solution, dynamic input, Random random) sync* {
    // Rebuild flat column list only when solution structure changes.
    final dayCount = solution.days.length;
    if (_colCache == null || _lastDayCount != dayCount) {
      _colCache = <SolverColumn>[];
      for (final day in solution.days.values) {
        for (final col in day.columns) {
          if (!col.workerLocked) _colCache!.add(col);
        }
      }
      _lastDayCount = dayCount;
    }

    final cols = _colCache!;
    final n = cols.length;
    if (n < 2) return;

    final wMap = _getWorkerMap(input);

    // Random pair sampling — much cheaper than O(n²) full enumeration.
    // With firstAccepted, usually 1-5 attempts suffice.
    final maxAttempts = n * 4; // enough diversity without exhaustive search
    for (var attempt = 0; attempt < maxAttempts; attempt++) {
      final ai = random.nextInt(n);
      var bi = random.nextInt(n - 1);
      if (bi >= ai) bi++; // ensure bi != ai

      final a = cols[ai];
      final b = cols[bi];
      if (a.assignedWorkerId == null || b.assignedWorkerId == null) continue;
      if (a.assignedWorkerId == b.assignedWorkerId) continue;

      // Cross-day duplicate check
      if (a.dayKey != b.dayKey) {
        // Check if worker B is already on day A (another column)
        final dayA = solution.days[a.dayKey]!;
        if (dayA.columns.any((c) =>
            c.id != a.id && c.assignedWorkerId == b.assignedWorkerId)) continue;
        // Check if worker A is already on day B
        final dayB = solution.days[b.dayKey]!;
        if (dayB.columns.any((c) =>
            c.id != b.id && c.assignedWorkerId == a.assignedWorkerId)) continue;
      }

      // Competency cross-check
      if (!_hasCompetency(wMap[b.assignedWorkerId!], a)) continue;
      if (!_hasCompetency(wMap[a.assignedWorkerId!], b)) continue;

      final move = SwapMove(
        dayKeyA: a.dayKey,
        columnIdA: a.id,
        dayKeyB: b.dayKey,
        columnIdB: b.id,
      )..cacheWorkerIds(a.assignedWorkerId, b.assignedWorkerId);
      yield move;
    }
  }

  @override
  String get name => 'Swap';
}

// ---------------------------------------------------------------------------
// PillarMoveSelector — replace a worker repeated across multiple days
// ---------------------------------------------------------------------------

class PillarMoveSelector implements IMoveSelector {
  @override
  Iterable<IMove> generateMoves(SolverSolution solution, dynamic input, Random random) sync* {
    // Find workers in same position across multiple days
    final workerPositions = <String, List<DayColumnRef>>{};
    for (final day in solution.days.values) {
      for (final col in day.columns) {
        if (col.workerLocked || col.assignedWorkerId == null) continue;
        final key = '${col.assignedWorkerId}:${col.skillIds.join(",")}';
        workerPositions.putIfAbsent(key, () => []).add(
          DayColumnRef(dayKey: day.dateKey, columnId: col.id),
        );
      }
    }
    // Only 2+ day pillars
    final workers = (input.workers as List).toList()..shuffle(random);
    for (final entry in workerPositions.entries) {
      if (entry.value.length < 2) continue;
      final originalWorkerId = entry.key.split(':')[0];
      for (final worker in workers) {
        if (worker.id == originalWorkerId) continue;
        yield PillarMove(
          workerId: originalWorkerId,
          newWorkerId: worker.id,
          columns: entry.value,
        );
      }
    }
  }

  @override
  String get name => 'Pillar';
}

// ---------------------------------------------------------------------------
// MultiDayMoveSelector — cross-day worker reassignment
// ---------------------------------------------------------------------------

class MultiDayMoveSelector implements IMoveSelector {
  @override
  Iterable<IMove> generateMoves(SolverSolution solution, dynamic input, Random random) sync* {
    final dayKeys = solution.days.keys.toList()..shuffle(random);
    if (dayKeys.length < 2) return;
    for (var i = 0; i < dayKeys.length - 1; i++) {
      final dayA = solution.days[dayKeys[i]]!;
      final dayB = solution.days[dayKeys[i + 1]]!;
      final colsA = dayA.columns
          .where((c) => !c.workerLocked && c.assignedWorkerId != null)
          .toList();
      final colsB = dayB.columns
          .where((c) => !c.workerLocked && c.assignedWorkerId != null)
          .toList();
      if (colsA.isEmpty || colsB.isEmpty) continue;
      final a = colsA[random.nextInt(colsA.length)];
      final b = colsB[random.nextInt(colsB.length)];
      yield MultiDayMove(assignments: [
        SingleAssignment(dayKey: dayKeys[i], columnId: a.id, workerId: b.assignedWorkerId),
        SingleAssignment(dayKey: dayKeys[i + 1], columnId: b.id, workerId: a.assignedWorkerId),
      ]);
    }
  }

  @override
  String get name => 'MultiDay';
}

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

/// Cached worker map — built once per solve, O(1) lookup instead of O(N).
Map<String, dynamic>? _workerMapCache;
Set<String>? _workerMapInputId; // identity check to invalidate

Map<String, dynamic> _getWorkerMap(dynamic input) {
  final workers = input.workers as List;
  // Rebuild if input changed (new solve run)
  if (_workerMapCache == null || workers.length != _workerMapCache!.length) {
    _workerMapCache = {for (final w in workers) w.id as String: w};
  }
  return _workerMapCache!;
}

bool _hasCompetency(dynamic worker, SolverColumn col) {
  if (worker == null) return false;
  // Use cached allRequiredCompetencyIds shadow (rebuilt once in recalcShadows).
  final required = col.allRequiredCompetencyIds;
  if (required.isEmpty) return true;
  final competencyIds = worker.competencyIds as List;
  return required.every((skillId) => competencyIds.contains(skillId));
}
