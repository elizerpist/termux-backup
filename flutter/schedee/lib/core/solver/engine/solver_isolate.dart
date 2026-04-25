import 'dart:async';
import 'dart:isolate';
import 'solver_engine.dart';
import 'solver_state.dart';
import '../config/solver_config.dart';
import '../solution/solver_solution.dart';
import '../score/score.dart';
import '../constraints/register_all.dart';
import '../../utils/debug_console.dart';

// ---------------------------------------------------------------------------
// Message envelope sent to the solver isolate.
// All fields are plain Dart objects — safe for SendPort.send().
// ---------------------------------------------------------------------------

class _SolverInit {
  final dynamic input;
  final SolverConfig config;
  final SendPort feedbackPort;
  const _SolverInit({
    required this.input,
    required this.config,
    required this.feedbackPort,
  });
}

// ---------------------------------------------------------------------------
// Top-level entry point for the solver isolate.
// Must be top-level (not a closure) for Isolate.spawn.
// ---------------------------------------------------------------------------

void _solverIsolateEntry(_SolverInit init) {
  // Static state is per-isolate — re-register all constraint factories.
  registerAllConstraints();

  final commandPort = ReceivePort();
  // Send command port back so the main isolate can send pause/stop/resume.
  init.feedbackPort.send(commandPort.sendPort);

  final engine = SolverEngine(
    config: init.config,
    input: init.input,
    onFeedback: (feedback) => init.feedbackPort.send(feedback),
    onLog: print, // Isolate: no DebugConsole, use stdout
    yieldIntervalMs: 200, // Isolate: only yield for command processing
  );

  // Listen for commands (pause/resume/stop).
  commandPort.listen((message) {
    if (message is SolverCommand) {
      engine.handleCommand(message);
    }
  });

  // Run solver — yields every 200ms so commandPort can process messages.
  engine.solve().then((_) {
    commandPort.close();
  });
}

// ---------------------------------------------------------------------------
// SolverIsolate — spawns a real Isolate, falls back to main thread on web.
// ---------------------------------------------------------------------------

class SolverIsolate {
  StreamController<dynamic>? _feedbackController;
  Isolate? _isolate;
  SendPort? _commandPort;
  SolverEngine? _mainThreadEngine; // fallback only

  /// Spawn solver — real Isolate on native, main-thread fallback on web/error.
  static Future<SolverIsolate> spawn(dynamic input, SolverConfig config) async {
    final instance = SolverIsolate();
    instance._feedbackController = StreamController<dynamic>.broadcast();

    final receivePort = ReceivePort();

    try {
      instance._isolate = await Isolate.spawn(
        _solverIsolateEntry,
        _SolverInit(
          input: input,
          config: config,
          feedbackPort: receivePort.sendPort,
        ),
        debugName: 'SolverIsolate',
      );

      DebugConsole.log('[Solver] Isolate spawned OK');

      receivePort.listen((message) {
        if (message is SendPort) {
          instance._commandPort = message;
        } else {
          instance._feedbackController?.add(message);
        }
      });
    } catch (e, stack) {
      // Isolate.spawn failed — fall back to main thread.
      DebugConsole.log('[Solver] Isolate FAILED: $e');
      DebugConsole.log('[Solver] Fallback to main thread');
      receivePort.close();
      return _spawnMainThread(instance, input, config);
    }

    return instance;
  }

  /// Fallback: run solver on the main thread with optimised yielding.
  /// Uses Duration.zero (not 1ms) + 4ms interval for maximum speed
  /// while still giving the framework a chance to render.
  static Future<SolverIsolate> _spawnMainThread(
      SolverIsolate instance, dynamic input, SolverConfig config) async {
    DebugConsole.log('[Solver] Running on MAIN THREAD (yield=200ms)');
    instance._feedbackController ??= StreamController<dynamic>.broadcast();

    final engine = SolverEngine(
      config: config,
      input: input,
      onFeedback: (feedback) => instance._feedbackController?.add(feedback),
      onLog: DebugConsole.log, // Main thread: use on-screen debug console
      // Web: Duration.zero = setTimeout(0) ≈ 4-16ms browser delay.
      // 200ms batch → ~5 yields/sec, solver gets ~93% CPU.
      yieldIntervalMs: 200,
    );
    instance._mainThreadEngine = engine;

    engine.solve().catchError((e, stack) {
      instance._feedbackController?.add(SolverFeedback(
        state: SolverState.error,
        currentScore: Score.empty(),
        elapsedMs: 0,
        movesEvaluated: 0,
        movesAccepted: 0,
        stepCount: 0,
        errorMessage: '$e\n$stack',
      ));
    });

    return instance;
  }

  /// Stream of feedback from the solver.
  Stream<dynamic> get rawStream => _feedbackController!.stream;

  /// Send command to the solver (via Isolate port or direct call).
  void send(SolverCommand command) {
    if (_commandPort != null) {
      _commandPort!.send(command);
    } else {
      _mainThreadEngine?.handleCommand(command);
    }
  }

  void pause() => send(SolverCommand(type: SolverCommandType.pause));
  void resume() => send(SolverCommand(type: SolverCommandType.resume));
  void stop() => send(SolverCommand(type: SolverCommandType.stop));

  void setCommandPort(dynamic port) {}

  void dispose() {
    _feedbackController?.close();
    _isolate?.kill(priority: Isolate.immediate);
    _isolate = null;
    _commandPort = null;
    _mainThreadEngine = null;
  }
}
