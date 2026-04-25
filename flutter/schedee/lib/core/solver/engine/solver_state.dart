/// Solver lifecycle state.
enum SolverState { idle, running, paused, completed, error }

/// Result of hard-constraint feasibility check.
enum SolverResult { feasible, infeasible }

/// Report listing which pinned constraints could not be satisfied.
class InfeasibilityReport {
  final List<String> constraintIds;
  final List<String> constraintNames;
  final String description;

  const InfeasibilityReport({
    required this.constraintIds,
    required this.constraintNames,
    required this.description,
  });
}

/// Scheduling granularity mode.
enum SolverMode { monthly, daily }

/// Initial solution construction heuristics.
enum HeuristicType { ffd, weakestFit, strongestFit, regretBased, combined }

/// Move acceptor strategy (local-search meta-heuristic).
enum AcceptorType {
  off,
  hillClimbing,
  simulatedAnnealing,
  tabuSearch,
  lateAcceptance,
  greatDeluge,
}

/// Neighbourhood move types.
enum MoveType { change, swap, pillar, multiDay }

/// Score calculation granularity.
enum ScoreCalcMode { full, delta }

/// Termination condition type.
enum TerminationType { time, stepCount, scoreLimit, manual, composite }

/// Forager selection strategy among accepted moves.
enum ForagerStrategy { bestOfAccepted, firstAccepted }

/// Verbosity level for solver progress feedback.
enum FeedbackLevel { minimal, detailed, full }

/// Scope of a constraint or objective function.
enum ScopeType {
  global,
  perShift,
  perWorker,
  perSkill,
  perRole,
  perTeam,
  perTag,
  perDayType,
}
