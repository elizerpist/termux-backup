import '../engine/solver_state.dart';

/// Plain Old Dart Object holding all configuration for a single solver run.
/// Immutable; use [copyWith] to derive modified variants.
/// Serialised via [toJson]/[fromJson] for Hive persistence and isolate transfer.
class SolverConfig {
  // ── Mode ──────────────────────────────────────────────────────────────────
  final SolverMode mode;
  final String? targetMonth; // "2026-03"
  final String? targetDate;  // "2026-03-16"
  final List<String> excludedWorkerIds;

  // ── Termination ───────────────────────────────────────────────────────────
  final TerminationType terminationType;
  final int timeLimitSeconds;
  final int stepCountLimit;
  final double scoreLimitTarget;

  // ── Construction Heuristic ────────────────────────────────────────────────
  final HeuristicType heuristicType;
  final ScoreCalcMode heuristicScoreMode;

  // ── Local Search ──────────────────────────────────────────────────────────
  final AcceptorType acceptorType;
  final ScoreCalcMode searchScoreMode;

  // ── Acceptor Parameters ───────────────────────────────────────────────────
  final double saStartTemp;
  final double saCoolingRate;
  final int tabuSize;
  final bool tabuAspiration;
  final int lateAcceptanceSize;
  final double greatDelugeRainSpeed;

  // ── Move Selector ─────────────────────────────────────────────────────────
  final Map<MoveType, double> moveWeights;
  final Set<MoveType> enabledMoves;

  // ── Forager ───────────────────────────────────────────────────────────────
  final int acceptedCountLimit;
  final ForagerStrategy foragerStrategy;

  // ── Reproducibility ───────────────────────────────────────────────────────
  final int? randomSeed;

  // ── Feedback ──────────────────────────────────────────────────────────────
  final int feedbackIntervalMs;
  final FeedbackLevel feedbackLevel;

  const SolverConfig({
    // Mode
    this.mode = SolverMode.monthly,
    this.targetMonth,
    this.targetDate,
    this.excludedWorkerIds = const [],

    // Termination
    this.terminationType = TerminationType.time,
    this.timeLimitSeconds = 30,
    this.stepCountLimit = 10000,
    this.scoreLimitTarget = 0.0,

    // Construction heuristic
    this.heuristicType = HeuristicType.combined,
    this.heuristicScoreMode = ScoreCalcMode.full,

    // Local search
    this.acceptorType = AcceptorType.simulatedAnnealing,
    this.searchScoreMode = ScoreCalcMode.delta,

    // Acceptor parameters
    this.saStartTemp = 1.0,
    this.saCoolingRate = 0.999,
    this.tabuSize = 7,
    this.tabuAspiration = true,
    this.lateAcceptanceSize = 400,
    this.greatDelugeRainSpeed = 0.01,

    // Move selector
    this.moveWeights = const {
      MoveType.change: 0.4,
      MoveType.swap: 0.3,
      MoveType.pillar: 0.2,
      MoveType.multiDay: 0.1,
    },
    this.enabledMoves = const {MoveType.change, MoveType.swap},

    // Forager
    this.acceptedCountLimit = 800,
    this.foragerStrategy = ForagerStrategy.bestOfAccepted,

    // Reproducibility
    this.randomSeed,

    // Feedback
    this.feedbackIntervalMs = 250,
    this.feedbackLevel = FeedbackLevel.full,
  });

  // ── copyWith ──────────────────────────────────────────────────────────────

  SolverConfig copyWith({
    SolverMode? mode,
    Object? targetMonth = _absent,
    Object? targetDate = _absent,
    List<String>? excludedWorkerIds,
    TerminationType? terminationType,
    int? timeLimitSeconds,
    int? stepCountLimit,
    double? scoreLimitTarget,
    HeuristicType? heuristicType,
    ScoreCalcMode? heuristicScoreMode,
    AcceptorType? acceptorType,
    ScoreCalcMode? searchScoreMode,
    double? saStartTemp,
    double? saCoolingRate,
    int? tabuSize,
    bool? tabuAspiration,
    int? lateAcceptanceSize,
    double? greatDelugeRainSpeed,
    Map<MoveType, double>? moveWeights,
    Set<MoveType>? enabledMoves,
    int? acceptedCountLimit,
    ForagerStrategy? foragerStrategy,
    Object? randomSeed = _absent,
    int? feedbackIntervalMs,
    FeedbackLevel? feedbackLevel,
  }) {
    return SolverConfig(
      mode: mode ?? this.mode,
      targetMonth: identical(targetMonth, _absent)
          ? this.targetMonth
          : targetMonth as String?,
      targetDate: identical(targetDate, _absent)
          ? this.targetDate
          : targetDate as String?,
      excludedWorkerIds: excludedWorkerIds ?? this.excludedWorkerIds,
      terminationType: terminationType ?? this.terminationType,
      timeLimitSeconds: timeLimitSeconds ?? this.timeLimitSeconds,
      stepCountLimit: stepCountLimit ?? this.stepCountLimit,
      scoreLimitTarget: scoreLimitTarget ?? this.scoreLimitTarget,
      heuristicType: heuristicType ?? this.heuristicType,
      heuristicScoreMode: heuristicScoreMode ?? this.heuristicScoreMode,
      acceptorType: acceptorType ?? this.acceptorType,
      searchScoreMode: searchScoreMode ?? this.searchScoreMode,
      saStartTemp: saStartTemp ?? this.saStartTemp,
      saCoolingRate: saCoolingRate ?? this.saCoolingRate,
      tabuSize: tabuSize ?? this.tabuSize,
      tabuAspiration: tabuAspiration ?? this.tabuAspiration,
      lateAcceptanceSize: lateAcceptanceSize ?? this.lateAcceptanceSize,
      greatDelugeRainSpeed: greatDelugeRainSpeed ?? this.greatDelugeRainSpeed,
      moveWeights: moveWeights ?? this.moveWeights,
      enabledMoves: enabledMoves ?? this.enabledMoves,
      acceptedCountLimit: acceptedCountLimit ?? this.acceptedCountLimit,
      foragerStrategy: foragerStrategy ?? this.foragerStrategy,
      randomSeed: identical(randomSeed, _absent)
          ? this.randomSeed
          : randomSeed as int?,
      feedbackIntervalMs: feedbackIntervalMs ?? this.feedbackIntervalMs,
      feedbackLevel: feedbackLevel ?? this.feedbackLevel,
    );
  }

  // ── toJson ────────────────────────────────────────────────────────────────

  Map<String, dynamic> toJson() {
    return {
      'mode': mode.name,
      'targetMonth': targetMonth,
      'targetDate': targetDate,
      'excludedWorkerIds': excludedWorkerIds,
      'terminationType': terminationType.name,
      'timeLimitSeconds': timeLimitSeconds,
      'stepCountLimit': stepCountLimit,
      'scoreLimitTarget': scoreLimitTarget,
      'heuristicType': heuristicType.name,
      'heuristicScoreMode': heuristicScoreMode.name,
      'acceptorType': acceptorType.name,
      'searchScoreMode': searchScoreMode.name,
      'saStartTemp': saStartTemp,
      'saCoolingRate': saCoolingRate,
      'tabuSize': tabuSize,
      'tabuAspiration': tabuAspiration,
      'lateAcceptanceSize': lateAcceptanceSize,
      'greatDelugeRainSpeed': greatDelugeRainSpeed,
      'moveWeights': moveWeights.map(
        (k, v) => MapEntry(k.name, v),
      ),
      'enabledMoves': enabledMoves.map((e) => e.name).toList(),
      'acceptedCountLimit': acceptedCountLimit,
      'foragerStrategy': foragerStrategy.name,
      'randomSeed': randomSeed,
      'feedbackIntervalMs': feedbackIntervalMs,
      'feedbackLevel': feedbackLevel.name,
    };
  }

  // ── fromJson ──────────────────────────────────────────────────────────────

  factory SolverConfig.fromJson(Map<String, dynamic> json) {
    return SolverConfig(
      mode: SolverMode.values.byName(json['mode'] as String),
      targetMonth: json['targetMonth'] as String?,
      targetDate: json['targetDate'] as String?,
      excludedWorkerIds: (json['excludedWorkerIds'] as List<dynamic>? ?? [])
          .map((e) => e as String)
          .toList(),
      terminationType:
          TerminationType.values.byName(json['terminationType'] as String),
      timeLimitSeconds: json['timeLimitSeconds'] as int,
      stepCountLimit: json['stepCountLimit'] as int,
      scoreLimitTarget: (json['scoreLimitTarget'] as num).toDouble(),
      heuristicType:
          HeuristicType.values.byName(json['heuristicType'] as String),
      heuristicScoreMode:
          ScoreCalcMode.values.byName(json['heuristicScoreMode'] as String),
      acceptorType: AcceptorType.values.byName(json['acceptorType'] as String),
      searchScoreMode:
          ScoreCalcMode.values.byName(json['searchScoreMode'] as String),
      saStartTemp: (json['saStartTemp'] as num).toDouble(),
      saCoolingRate: (json['saCoolingRate'] as num).toDouble(),
      tabuSize: json['tabuSize'] as int,
      tabuAspiration: json['tabuAspiration'] as bool,
      lateAcceptanceSize: json['lateAcceptanceSize'] as int,
      greatDelugeRainSpeed: (json['greatDelugeRainSpeed'] as num).toDouble(),
      moveWeights: (json['moveWeights'] as Map<String, dynamic>).map(
        (k, v) => MapEntry(
          MoveType.values.byName(k),
          (v as num).toDouble(),
        ),
      ),
      enabledMoves: (json['enabledMoves'] as List<dynamic>)
          .map((e) => MoveType.values.byName(e as String))
          .toSet(),
      acceptedCountLimit: json['acceptedCountLimit'] as int,
      foragerStrategy:
          ForagerStrategy.values.byName(json['foragerStrategy'] as String),
      randomSeed: json['randomSeed'] as int?,
      feedbackIntervalMs: json['feedbackIntervalMs'] as int,
      feedbackLevel:
          FeedbackLevel.values.byName(json['feedbackLevel'] as String),
    );
  }

  @override
  String toString() => 'SolverConfig(mode: $mode, '
      'termination: $terminationType, '
      'acceptor: $acceptorType, '
      'timeLimitSeconds: $timeLimitSeconds)';
}

// Sentinel object used to distinguish "not provided" from explicit null
// in nullable copyWith parameters.
const Object _absent = Object();
