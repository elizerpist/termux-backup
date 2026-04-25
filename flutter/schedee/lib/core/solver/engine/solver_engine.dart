import 'dart:math';
import 'solver_state.dart';
import '../config/solver_config.dart';
import '../solution/solver_solution.dart';
import '../solution/solver_column.dart';
import '../solution/solution_cloner.dart';
import '../solution/solution_converter.dart';
import '../score/score.dart';
import '../score/score_engine.dart';
import '../score/full_score_engine.dart';
import '../score/delta_score_engine.dart';
import '../moves/move.dart';
import '../moves/move_selector.dart';
import '../moves/union_move_selector.dart';
import '../heuristic/heuristic.dart';
import '../heuristic/first_fit_decreasing.dart';
import '../heuristic/weakest_fit.dart';
import '../heuristic/strongest_fit.dart';
import '../heuristic/regret_based.dart';
import '../heuristic/combined_heuristic.dart';
import '../acceptor/acceptor.dart';
import '../acceptor/hill_climbing.dart';
import '../acceptor/simulated_annealing.dart';
import '../acceptor/tabu_search.dart';
import '../acceptor/late_acceptance.dart';
import '../acceptor/great_deluge.dart';
import '../forager/forager.dart';
import '../forager/default_forager.dart';
import '../termination/termination.dart';
import '../termination/time_termination.dart';
import '../termination/step_termination.dart';
import '../termination/score_termination.dart';
import '../termination/manual_termination.dart';
import '../termination/composite_termination.dart';
import '../constraints/constraint.dart';
import '../constraints/constraint_registry.dart';

class SolverEngine {
  final SolverConfig config;
  final dynamic input; // SolverInput
  final void Function(dynamic) onFeedback;
  final void Function(String) onLog;
  final Random _random;

  /// How often to yield to the event loop (ms).
  /// Main thread: 8ms (smooth 60fps animation).
  /// Isolate: 200ms (only needed for command processing).
  final int yieldIntervalMs;

  late IHeuristic _heuristic;
  late IAcceptor _acceptor;
  late IMoveSelector _moveSelector;
  late IForager _forager;
  late IScoreEngine _scoreEngine;
  late ITermination _termination;
  late List<Constraint> _constraints;

  SolverSolution? _currentSolution;
  SolverSolution? _bestSolution;
  Score _bestScore = Score.empty();

  bool _paused = false;
  bool _stopped = false;
  int _stepCount = 0;
  int _movesEvaluated = 0;
  int _movesAccepted = 0;
  final Stopwatch _stopwatch = Stopwatch();
  int _lastFeedbackMs = 0;
  int _lastYieldMs = 0;

  SolverEngine({
    required this.config,
    required this.input,
    required this.onFeedback,
    this.onLog = print,
    Random? random,
    this.yieldIntervalMs = 8,
  }) : _random = random ??
            (config.randomSeed != null
                ? Random(config.randomSeed)
                : Random());

  // ── Build all strategy objects from config ────────────────────────────────

  void _buildStrategies() {
    // Build constraints from input.constraints (List<ConstraintConfig>)
    _constraints = [];
    final constraintConfigs = input.constraints as List;
    for (final cc in constraintConfigs) {
      final constraint = ConstraintRegistry.create(
        cc.typeKey as String,
        id: cc.id as String,
        positionIndex: cc.positionIndex as int,
        sliderBoost: (cc.sliderBoost as num).toDouble(),
        parameters: cc.parameters as Map<String, dynamic>,
        scope: ConstraintScope.fromMap(cc.scope as Map<String, dynamic>),
      );
      if (constraint != null) {
        constraint.isPinned = (cc.isPinned as bool?) ?? false;
        _constraints.add(constraint);
      }
    }

    // Heuristic
    _heuristic = switch (config.heuristicType) {
      HeuristicType.ffd => FirstFitDecreasing(),
      HeuristicType.weakestFit => WeakestFit(),
      HeuristicType.strongestFit => StrongestFit(),
      HeuristicType.regretBased => RegretBased(),
      HeuristicType.combined => CombinedHeuristic(),
    };

    // Acceptor
    _acceptor = switch (config.acceptorType) {
      AcceptorType.off => HillClimbing(), // placeholder, won't be used
      AcceptorType.hillClimbing => HillClimbing(),
      AcceptorType.simulatedAnnealing => SimulatedAnnealing(
          startTemp: config.saStartTemp,
          coolingRate: config.saCoolingRate,
        ),
      AcceptorType.tabuSearch => TabuSearch(
          tabuSize: config.tabuSize,
          aspiration: config.tabuAspiration,
        ),
      AcceptorType.lateAcceptance => LateAcceptance(
          queueSize: config.lateAcceptanceSize,
        ),
      AcceptorType.greatDeluge => GreatDeluge(
          rainSpeed: config.greatDelugeRainSpeed,
        ),
    };

    // Move selector — weighted union of enabled move types
    final selectors = config.enabledMoves.map((type) {
      return WeightedSelector(
        selector: switch (type) {
          MoveType.change => ChangeMoveSelector(),
          MoveType.swap => SwapMoveSelector(),
          MoveType.pillar => PillarMoveSelector(),
          MoveType.multiDay => MultiDayMoveSelector(),
        },
        weight: config.moveWeights[type] ?? 0.25,
      );
    }).toList();
    _moveSelector = UnionMoveSelector(selectors: selectors);

    // Forager
    _forager = DefaultForager(
      acceptedCountLimit: config.acceptedCountLimit,
      strategy: config.foragerStrategy,
    );

    // Score engine
    _scoreEngine = switch (config.searchScoreMode) {
      ScoreCalcMode.full => FullScoreEngine(_constraints, input),
      ScoreCalcMode.delta => DeltaScoreEngine(_constraints, input),
    };

    // Termination
    _termination = _buildTermination();
  }

  ITermination _buildTermination() {
    return switch (config.terminationType) {
      TerminationType.time => TimeTermination(
          timeLimitSeconds: config.timeLimitSeconds,
        ),
      TerminationType.stepCount => StepTermination(
          maxSteps: config.stepCountLimit,
        ),
      TerminationType.scoreLimit => ScoreTermination(
          targetScore: config.scoreLimitTarget,
        ),
      TerminationType.manual => ManualTermination(),
      TerminationType.composite => CompositeTermination([
          TimeTermination(timeLimitSeconds: config.timeLimitSeconds),
          StepTermination(maxSteps: config.stepCountLimit),
          ManualTermination(),
        ]),
    };
  }

  // ── Main solver loop ──────────────────────────────────────────────────────

  Future<void> solve() async {
    try {
      _stopwatch.start();
      _buildStrategies();

      // ── Config dump for debugging ─────────────────────────────────────
      onLog('[Solver] ═══════════════════════════════════════');
      onLog('[Solver] CONFIG: ${config.mode.name} | '
          'termination=${config.terminationType.name} | '
          'timeLimit=${config.timeLimitSeconds}s | '
          'stepLimit=${config.stepCountLimit}');
      onLog('[Solver] HEURISTIC: ${config.heuristicType.name} | '
          'scoreMode=${config.heuristicScoreMode.name}');
      onLog('[Solver] SEARCH: acceptor=${config.acceptorType.name} | '
          'scoreMode=${config.searchScoreMode.name} | '
          'forager=${config.foragerStrategy.name}');
      if (config.acceptorType == AcceptorType.simulatedAnnealing) {
        onLog('[Solver] SA: startTemp=${config.saStartTemp} | '
            'coolingRate=${config.saCoolingRate}');
      }
      onLog('[Solver] MOVES: ${config.enabledMoves.map((m) => m.name).join(', ')} | '
          'acceptedLimit=${config.acceptedCountLimit}');
      onLog('[Solver] FEEDBACK: interval=${config.feedbackIntervalMs}ms | '
          'level=${config.feedbackLevel.name}');
      onLog('[Solver] YIELD: ${yieldIntervalMs}ms');
      onLog('[Solver] CONSTRAINTS (${_constraints.length}):');
      for (final c in _constraints) {
        onLog('[Solver]   ${c.typeKey} [${c.id.substring(0, 8)}...] '
            'dayLocal=${c.isDayLocal} scope=${c.scope.isGlobal ? 'global' : c.scope.activeTypes.map((t) => t.name).join('+')} '
            'enabled=${c.enabled}');
      }
      onLog('[Solver] DAYS: ${(input.initialSolution as Map).length} | '
          'WORKERS: ${(input.workers as List).length}');
      onLog('[Solver] ═══════════════════════════════════════');

      // ── Phase 1: Construction Heuristic ─────────────────────────────────
      _sendFeedback(SolverState.running);
      await Future.delayed(Duration.zero); // yield to UI

      _currentSolution = SolutionConverter.fromInput(input);

      _currentSolution = _heuristic.build(
        _currentSolution!,
        input,
        _scoreEngine,
        _random,
      );

      // Recalc all shadows after heuristic
      for (final day in _currentSolution!.days.values) {
        for (final col in day.columns) {
          col.recalcShadows();
        }
      }

      _bestScore = _scoreEngine.calculateFull(_currentSolution!, input);
      _currentSolution!.score = _bestScore;
      _bestSolution = SolutionCloner.deepCopy(_currentSolution!);
      _sendFeedback(SolverState.running);
      await Future.delayed(Duration.zero); // yield to UI

      // ── Feasibility verification: check pinned (hard) constraints ──────
      final pinnedConstraints = _constraints.where((c) => c.isPinned && c.enabled).toList();
      if (pinnedConstraints.isNotEmpty) {
        bool hasPinnedViolation = false;
        for (final pc in pinnedConstraints) {
          final violations = pc.evaluate(_bestSolution!, input);
          if (violations.isNotEmpty) {
            hasPinnedViolation = true;
            break;
          }
        }

        if (hasPinnedViolation) {
          onLog('[Solver] Pinned constraint violation detected — running local search for infeasibility detection');
          // Run local search with isPinned multiplier active in calculateScore
          await _runLocalSearch();

          // Re-check pinned constraints after optimization
          final infeasiblePairs = <({String id, String name, int posIdx})>[];
          for (final pc in pinnedConstraints) {
            final violations = pc.evaluate(_bestSolution!, input);
            if (violations.isNotEmpty) {
              infeasiblePairs.add((id: pc.id, name: pc.displayName, posIdx: pc.positionIndex));
            }
          }

          if (_bestSolution != null) {
            _bestSolution!.breakdown = _scoreEngine.getBreakdown(_bestSolution!, input);
          }

          if (infeasiblePairs.isNotEmpty) {
            // Sort by positionIndex descending (lowest priority = violated first)
            infeasiblePairs.sort((a, b) => b.posIdx.compareTo(a.posIdx));
            onLog('[Solver] INFEASIBLE: ${infeasiblePairs.map((p) => p.name).join(', ')}');
            _sendFeedback(SolverState.completed,
              result: SolverResult.infeasible,
              infeasibilityReport: InfeasibilityReport(
                constraintIds: infeasiblePairs.map((p) => p.id).toList(),
                constraintNames: infeasiblePairs.map((p) => p.name).toList(),
                description: '${infeasiblePairs.length} rögzített szabály nem teljesíthető egyszerre.',
              ),
            );
            return; // Solver stops, UI decides via bottom sheet
          }
          // All pinned constraints satisfied after optimization
          onLog('[Solver] All pinned constraints satisfied after local search');
          _sendFeedback(SolverState.completed, result: SolverResult.feasible);
          return;
        }
      }

      // ── Phase 2: Local Search (skip if acceptor is off) ───────────────
      await _runLocalSearch();

      // ── Completed ─────────────────────────────────────────────────────────
      if (_bestSolution != null) {
        _bestSolution!.breakdown =
            _scoreEngine.getBreakdown(_bestSolution!, input);
      }
      _sendFeedback(SolverState.completed, result: pinnedConstraints.isNotEmpty ? SolverResult.feasible : null);
    } catch (e, stack) {
      _sendFeedback(SolverState.error, errorMessage: '$e\n$stack');
    } finally {
      _stopwatch.stop();
    }
  }

  // ── Termination check ───────────────────────────────────────────────────

  bool _shouldStop() {
    final ctx = TerminationContext(
      elapsedMs: _stopwatch.elapsedMilliseconds,
      stepCount: _stepCount,
      currentScore: _currentSolution?.score ?? Score.empty(),
      bestScore: _bestScore,
      manualStopRequested: _stopped,
    );
    return _termination.shouldTerminate(ctx);
  }

  // ── Shadow variable refresh ─────────────────────────────────────────────

  void _updateShadows(IMove move) {
    for (final dayKey in move.affectedDayKeys) {
      final day = _currentSolution!.days[dayKey];
      if (day == null) continue;
      for (final col in day.columns) {
        col.recalcShadows();
      }
    }
  }

  // ── Feedback throttling ─────────────────────────────────────────────────

  bool _shouldSendFeedback() {
    final now = _stopwatch.elapsedMilliseconds;
    if (now - _lastFeedbackMs >= config.feedbackIntervalMs) {
      _lastFeedbackMs = now;
      return true;
    }
    return false;
  }

  void _sendFeedback(SolverState state, {
    String? errorMessage,
    SolverResult? result,
    InfeasibilityReport? infeasibilityReport,
  }) {
    _lastFeedbackMs = _stopwatch.elapsedMilliseconds;
    // Always include bestSolution on completion (regardless of feedbackLevel)
    // so the UI can display the result. During running, respect feedbackLevel
    // to avoid expensive solution cloning on every feedback tick.
    final includeSolution = state == SolverState.completed ||
        config.feedbackLevel == FeedbackLevel.full;
    onFeedback(SolverFeedback(
      state: state,
      currentScore: _currentSolution?.score ?? Score.empty(),
      bestScore: _bestScore,
      breakdown: state == SolverState.completed
          ? _scoreEngine.getBreakdown(
              _bestSolution ?? _currentSolution!, input)
          : null,
      bestSolution: includeSolution ? _bestSolution : null,
      elapsedMs: _stopwatch.elapsedMilliseconds,
      movesEvaluated: _movesEvaluated,
      movesAccepted: _movesAccepted,
      stepCount: _stepCount,
      errorMessage: errorMessage,
      result: result,
      infeasibilityReport: infeasibilityReport,
    ));
  }

  // ── Local Search (extracted for reuse in feasibility detection) ─────────

  Future<void> _runLocalSearch() async {
    int _debugMoveTotalUs = 0;
    int _debugScoreTotalUs = 0;
    int _debugSamples = 0;
    final _debugSw = Stopwatch();

    if (config.acceptorType == AcceptorType.off) {
      // Skip local search — only use heuristic result
    } else if (_constraints.isEmpty) {
      onLog('[Solver] No constraints — skipping local search');
    } else if (_bestScore.total >= 0.0) {
      onLog('[Solver] Perfect score after heuristic — skipping local search');
    } else while (!_shouldStop()) {
      if (_paused) {
        _sendFeedback(SolverState.paused);
        while (_paused && !_stopped) {
          await Future.delayed(const Duration(milliseconds: 50));
        }
        if (_stopped) break;
        _sendFeedback(SolverState.running);
      }

      if (_stopped) break;

      _debugSw.reset(); _debugSw.start();
      final candidates = _moveSelector.generateMoves(
        _currentSolution!,
        input,
        _random,
      );

      final selectedMove = _forager.selectMove(
        candidates,
        _currentSolution!,
        _scoreEngine,
        _acceptor,
        _bestScore,
        _bestScore,
        _random,
      );
      _debugSw.stop();
      _debugMoveTotalUs += _debugSw.elapsedMicroseconds;

      _movesEvaluated += _forager.lastEvaluatedCount;

      _debugSw.reset(); _debugSw.start();
      if (selectedMove != null) {
        selectedMove.execute(_currentSolution!);
        _updateShadows(selectedMove);

        final newScore =
            _scoreEngine.calculate(_currentSolution!, selectedMove);
        _currentSolution!.score = newScore;

        _acceptor.recordMove(selectedMove, newScore);
        _acceptor.recordScore(newScore);

        if (newScore.isBetterThan(_bestScore)) {
          _bestScore = newScore;
          _bestSolution = SolutionCloner.deepCopy(_currentSolution!);
          _bestSolution!.score = _bestScore;
          if (_bestScore.total >= 0.0) {
            onLog('[Solver] Perfect score reached at step $_stepCount — stopping');
            _movesAccepted++;
            break;
          }
        }

        _movesAccepted++;
      }
      _debugSw.stop();
      _debugScoreTotalUs += _debugSw.elapsedMicroseconds;

      _stepCount++;
      _debugSamples++;

      if (_debugSamples == 500) {
        final avgMove = _debugMoveTotalUs ~/ _debugSamples;
        final avgScore = _debugScoreTotalUs ~/ _debugSamples;
        final avgTotal = avgMove + avgScore;
        final evalPerStep = _movesEvaluated / _stepCount;
        onLog('[Solver] PERF @step $_stepCount: '
            'moveGen+forager=${avgMove}μs | '
            'execute+score=${avgScore}μs | '
            'total=${avgTotal}μs | '
            'eval/step=${evalPerStep.toStringAsFixed(1)} | '
            'accepted=$_movesAccepted/${_stepCount}');
        _debugMoveTotalUs = 0;
        _debugScoreTotalUs = 0;
        _debugSamples = 0;
      }
      final elapsedSec = _stopwatch.elapsedMilliseconds / 1000.0;
      final estimatedTotalSteps = elapsedSec > 0.5
          ? (_stepCount / elapsedSec * config.timeLimitSeconds).round()
          : config.stepCountLimit;
      _acceptor.stepEnded(_stepCount, estimatedTotalSteps);

      if (_shouldSendFeedback()) {
        _sendFeedback(SolverState.running);
      }
      final _now = _stopwatch.elapsedMilliseconds;
      if (_now - _lastYieldMs >= yieldIntervalMs) {
        _lastYieldMs = _stopwatch.elapsedMilliseconds;
        await Future.delayed(Duration.zero);
      }
    }
  }

  // ── Command handling ────────────────────────────────────────────────────

  void _handleCommand(dynamic message) {
    if (message is SolverCommand) {
      switch (message.type) {
        case SolverCommandType.pause:
          _paused = true;
        case SolverCommandType.resume:
          _paused = false;
        case SolverCommandType.stop:
          _stopped = true;
          _paused = false;
        default:
          break;
      }
    }
  }

  /// Public entry point for testing — forwards to internal handler.
  void handleCommand(SolverCommand command) => _handleCommand(command);
}
