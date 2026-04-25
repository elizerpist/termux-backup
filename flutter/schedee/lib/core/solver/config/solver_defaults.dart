import '../engine/solver_state.dart';
import 'solver_config.dart';

/// Pre-built [SolverConfig] presets for the three canonical use-cases.
class SolverDefaults {
  SolverDefaults._();

  /// Quick monthly solve — time-capped at 30 s with a simulated-annealing
  /// acceptor and lightweight move set.  Suitable for UI-triggered solves
  /// where the user expects a result within half a minute.
  static SolverConfig lite({String? targetMonth}) => SolverConfig(
        mode: SolverMode.monthly,
        targetMonth: targetMonth,

        // Termination
        terminationType: TerminationType.time,
        timeLimitSeconds: 30,
        stepCountLimit: 10000,
        scoreLimitTarget: 0.0,

        // Construction heuristic
        heuristicType: HeuristicType.ffd,
        heuristicScoreMode: ScoreCalcMode.full,

        // Local search
        acceptorType: AcceptorType.simulatedAnnealing,
        searchScoreMode: ScoreCalcMode.delta,

        // Acceptor parameters
        saStartTemp: 1.0,
        saCoolingRate: 0.999,
        tabuSize: 7,
        tabuAspiration: true,
        lateAcceptanceSize: 400,
        greatDelugeRainSpeed: 0.01,

        // Move selector — lightweight: only change + swap
        moveWeights: const {
          MoveType.change: 0.4,
          MoveType.swap: 0.3,
          MoveType.pillar: 0.2,
          MoveType.multiDay: 0.1,
        },
        enabledMoves: const {MoveType.change, MoveType.swap},

        // Forager — firstAccepted stops at first improving move → much faster steps
        acceptedCountLimit: 200,
        foragerStrategy: ForagerStrategy.firstAccepted,

        // Reproducibility
        randomSeed: null,

        // Feedback — minimal avoids expensive solution cloning every tick;
        // completion feedback always includes bestSolution regardless.
        feedbackIntervalMs: 500,
        feedbackLevel: FeedbackLevel.minimal,
      );

  /// Full uncapped monthly solve — runs until the user manually stops it or
  /// until a composite condition is met.  All move types are enabled for
  /// thorough exploration.
  static SolverConfig full({String? targetMonth}) => SolverConfig(
        mode: SolverMode.monthly,
        targetMonth: targetMonth,

        // Termination — manual; caller decides when to stop
        terminationType: TerminationType.manual,
        timeLimitSeconds: 300,  // safety upper-bound even in manual mode
        stepCountLimit: 100000,
        scoreLimitTarget: 0.0,

        // Construction heuristic
        heuristicType: HeuristicType.combined,
        heuristicScoreMode: ScoreCalcMode.full,

        // Local search — SA with more aggressive cooling for deeper exploration
        acceptorType: AcceptorType.simulatedAnnealing,
        searchScoreMode: ScoreCalcMode.delta,

        // Acceptor parameters
        saStartTemp: 2.0,
        saCoolingRate: 0.9995,
        tabuSize: 10,
        tabuAspiration: true,
        lateAcceptanceSize: 800,
        greatDelugeRainSpeed: 0.005,

        // Move selector — all move types enabled
        moveWeights: const {
          MoveType.change: 0.4,
          MoveType.swap: 0.3,
          MoveType.pillar: 0.2,
          MoveType.multiDay: 0.1,
        },
        enabledMoves: const {
          MoveType.change,
          MoveType.swap,
          MoveType.pillar,
          MoveType.multiDay,
        },

        // Forager
        acceptedCountLimit: 1600,
        foragerStrategy: ForagerStrategy.bestOfAccepted,

        // Reproducibility
        randomSeed: null,

        // Feedback
        feedbackIntervalMs: 500,
        feedbackLevel: FeedbackLevel.detailed,
      );

  /// Fast single-day re-optimisation — time-capped at 10 s with first-accepted
  /// foraging for near-instant incremental improvements.
  static SolverConfig daily({required String targetDate}) => SolverConfig(
        mode: SolverMode.daily,
        targetDate: targetDate,

        // Termination — short time limit suitable for live re-scheduling
        terminationType: TerminationType.time,
        timeLimitSeconds: 10,
        stepCountLimit: 5000,
        scoreLimitTarget: 0.0,

        // Construction heuristic — regret-based suits single-day problems
        heuristicType: HeuristicType.regretBased,
        heuristicScoreMode: ScoreCalcMode.full,

        // Local search — hill-climbing is fast for small neighbourhoods
        acceptorType: AcceptorType.hillClimbing,
        searchScoreMode: ScoreCalcMode.delta,

        // Acceptor parameters (SA/tabu/LA params kept at safe defaults even
        // though hill-climbing ignores most of them)
        saStartTemp: 0.5,
        saCoolingRate: 0.99,
        tabuSize: 5,
        tabuAspiration: true,
        lateAcceptanceSize: 100,
        greatDelugeRainSpeed: 0.02,

        // Move selector — change + swap sufficient for daily scope
        moveWeights: const {
          MoveType.change: 0.5,
          MoveType.swap: 0.5,
          MoveType.pillar: 0.0,
          MoveType.multiDay: 0.0,
        },
        enabledMoves: const {MoveType.change, MoveType.swap},

        // Forager — first-accepted is faster for tight time budgets
        acceptedCountLimit: 200,
        foragerStrategy: ForagerStrategy.firstAccepted,

        // Reproducibility
        randomSeed: null,

        // Feedback — minimal overhead for snappy UI response
        feedbackIntervalMs: 100,
        feedbackLevel: FeedbackLevel.minimal,
      );
}
