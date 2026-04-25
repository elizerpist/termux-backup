import 'package:flutter/foundation.dart';
import 'solver_isolate.dart';
import 'solver_state.dart';
import '../config/solver_config.dart';
import '../solution/solver_solution.dart';
import '../score/score.dart';

class SolverController extends ChangeNotifier {
  SolverIsolate? _isolate;
  SolverState _state = SolverState.idle;
  SolverFeedback? _lastFeedback;
  SolverConfig _config;

  SolverController(this._config);

  SolverState get state => _state;
  SolverFeedback? get lastFeedback => _lastFeedback;
  SolverConfig get config => _config;
  bool get isRunning => _state == SolverState.running;
  bool get isPaused => _state == SolverState.paused;
  bool get isIdle => _state == SolverState.idle;

  void updateConfig(SolverConfig newConfig) {
    _config = newConfig;
    notifyListeners();
  }

  Future<void> start(dynamic input) async {
    if (_state == SolverState.running || _state == SolverState.paused) return;

    _isolate?.dispose();
    _isolate = await SolverIsolate.spawn(input, _config);
    _state = SolverState.running;
    _lastFeedback = null;
    notifyListeners();

    _isolate!.rawStream.listen((message) {
      if (message is SolverFeedback) {
        _lastFeedback = message;
        _state = message.state;
        notifyListeners();
      }
    }, onError: (error) {
      _state = SolverState.error;
      notifyListeners();
    }, onDone: () {
      if (_state == SolverState.running) {
        _state = SolverState.completed;
        notifyListeners();
      }
    });
  }

  void pause() {
    if (_state != SolverState.running) return;
    _isolate?.pause();
  }

  void resume() {
    if (_state != SolverState.paused) return;
    _isolate?.resume();
  }

  void stop() {
    _isolate?.stop();
  }

  void reset() {
    _isolate?.dispose();
    _isolate = null;
    _state = SolverState.idle;
    _lastFeedback = null;
    notifyListeners();
  }

  @override
  void dispose() {
    _isolate?.dispose();
    super.dispose();
  }
}
