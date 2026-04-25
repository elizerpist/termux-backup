import 'package:flutter/material.dart';
import '../../core/solver/config/solver_config.dart';
import '../../core/solver/config/solver_defaults.dart';
import '../../core/solver/engine/solver_state.dart';
import '../../core/solver/engine/solver_engine.dart';
import '../../core/solver/solution/solution_converter.dart';
import '../../core/solver/solution/solver_solution.dart';
import '../../core/theme/app_colors.dart';
import '../../core/database/app_database.dart';
import '../../core/utils/debug_console.dart';

class SolverSettingsScreen extends StatefulWidget {
  const SolverSettingsScreen({super.key});

  static void show(BuildContext context) {
    Navigator.of(context).push(
      MaterialPageRoute(
        fullscreenDialog: true,
        builder: (_) => const SolverSettingsScreen(),
      ),
    );
  }

  @override
  State<SolverSettingsScreen> createState() => _SolverSettingsScreenState();
}

class _SolverSettingsScreenState extends State<SolverSettingsScreen> {
  late SolverConfig _config;

  @override
  void initState() {
    super.initState();
    _config = AppDatabase.instance.solverConfig;
  }

  bool _benchmarkRunning = false;

  void _updateConfig(SolverConfig newConfig) {
    setState(() => _config = newConfig);
    AppDatabase.instance.saveSolverConfig(newConfig);
  }

  Future<void> _runBenchmark() async {
    setState(() => _benchmarkRunning = true);
    DebugConsole.log('═══ BENCHMARK START ═══');

    final now = DateTime.now();
    final monthKey = '${now.year}-${now.month.toString().padLeft(2, '0')}';
    final constraintConfigs = AppDatabase.instance.solverConstraints;
    final baseConfig = _config;

    // Test configurations: each acceptor + heuristic combos
    final tests = <String, SolverConfig>{
      'HC-off (csak heuristic)': baseConfig.copyWith(
        acceptorType: AcceptorType.off,
        terminationType: TerminationType.time,
        timeLimitSeconds: 5,
        targetMonth: monthKey,
      ),
      'SA (simulated annealing)': baseConfig.copyWith(
        acceptorType: AcceptorType.simulatedAnnealing,
        terminationType: TerminationType.time,
        timeLimitSeconds: 5,
        targetMonth: monthKey,
      ),
      'HC (hill climbing)': baseConfig.copyWith(
        acceptorType: AcceptorType.hillClimbing,
        terminationType: TerminationType.time,
        timeLimitSeconds: 5,
        targetMonth: monthKey,
      ),
      'Tabu search': baseConfig.copyWith(
        acceptorType: AcceptorType.tabuSearch,
        terminationType: TerminationType.time,
        timeLimitSeconds: 5,
        targetMonth: monthKey,
      ),
      'Late acceptance': baseConfig.copyWith(
        acceptorType: AcceptorType.lateAcceptance,
        terminationType: TerminationType.time,
        timeLimitSeconds: 5,
        targetMonth: monthKey,
      ),
      'Great deluge': baseConfig.copyWith(
        acceptorType: AcceptorType.greatDeluge,
        terminationType: TerminationType.time,
        timeLimitSeconds: 5,
        targetMonth: monthKey,
      ),
    };

    for (final entry in tests.entries) {
      final label = entry.key;
      final config = entry.value;

      DebugConsole.log('--- $label ---');

      final input = SolutionConverter.buildInput(
        monthKey: monthKey,
        config: config,
        constraints: constraintConfigs,
      );

      SolverFeedback? lastFeedback;
      final engine = SolverEngine(
        config: config,
        input: input,
        onFeedback: (fb) { if (fb is SolverFeedback) lastFeedback = fb; },
        onLog: DebugConsole.log,
        yieldIntervalMs: 200,
      );

      await engine.solve();

      // Summary line with score
      final fb = lastFeedback;
      if (fb != null) {
        DebugConsole.log('[RESULT] $label → '
            'score=${fb.bestScore?.total.toStringAsFixed(1) ?? "?"} | '
            'steps=${fb.stepCount} | '
            'accepted=${fb.movesAccepted} | '
            'time=${fb.elapsedMs}ms');
      }

      // Yield to UI between tests so progress bar updates
      await Future.delayed(Duration.zero);
      if (mounted) setState(() {});
    }

    DebugConsole.log('═══ BENCHMARK DONE ═══');
    if (mounted) setState(() => _benchmarkRunning = false);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        title: const Text('Motor beállítások'),
        backgroundColor: AppColors.background,
        foregroundColor: AppColors.text,
        elevation: 0,
        scrolledUnderElevation: 0,
        surfaceTintColor: Colors.transparent,
        actions: const [],
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          _buildSectionHeader('Mód'),
          _buildDropdown<SolverMode>(
            label: 'Solver mód',
            value: _config.mode,
            items: SolverMode.values,
            labelFor: (v) => v == SolverMode.monthly ? 'Havi' : 'Napi (újraoptimalizálás)',
            onChanged: (v) => _updateConfig(_config.copyWith(mode: v)),
          ),

          const SizedBox(height: 24),
          _buildSectionHeader('Leállási feltétel'),
          _buildDropdown<TerminationType>(
            label: 'Típus',
            value: _config.terminationType,
            items: TerminationType.values,
            labelFor: (v) => switch (v) {
              TerminationType.time => 'Időlimit',
              TerminationType.stepCount => 'Lépésszám',
              TerminationType.scoreLimit => 'Score cél',
              TerminationType.manual => 'Kézi leállítás',
              TerminationType.composite => 'Összetett (OR)',
            },
            onChanged: (v) => _updateConfig(_config.copyWith(terminationType: v)),
          ),
          if (_config.terminationType == TerminationType.time ||
              _config.terminationType == TerminationType.composite)
            _buildSlider(
              label: 'Időlimit',
              value: _config.timeLimitSeconds.toDouble(),
              min: 5, max: 120, divisions: 23,
              suffix: '${_config.timeLimitSeconds}s',
              onChanged: (v) => _updateConfig(_config.copyWith(timeLimitSeconds: v.round())),
            ),

          const SizedBox(height: 24),
          _buildSectionHeader('Construction Heuristic'),
          _buildDropdown<HeuristicType>(
            label: 'Heurisztika',
            value: _config.heuristicType,
            items: HeuristicType.values,
            labelFor: (v) => switch (v) {
              HeuristicType.ffd => 'FFD (nehéz először)',
              HeuristicType.weakestFit => 'Weakest Fit (legkevésbé terhelt)',
              HeuristicType.strongestFit => 'Strongest Fit (legjobb score)',
              HeuristicType.regretBased => 'Regret-based (legkritikusabb döntés)',
              HeuristicType.combined => 'Combined (FFD + Weakest)',
            },
            onChanged: (v) => _updateConfig(_config.copyWith(heuristicType: v)),
          ),
          _buildDropdown<ScoreCalcMode>(
            label: 'Score számítás',
            value: _config.heuristicScoreMode,
            items: ScoreCalcMode.values,
            labelFor: (v) => v == ScoreCalcMode.full ? 'Full (pontos)' : 'Delta (gyors)',
            onChanged: (v) => _updateConfig(_config.copyWith(heuristicScoreMode: v)),
          ),

          const SizedBox(height: 24),
          _buildSectionHeader('Local Search'),
          _buildDropdown<AcceptorType>(
            label: 'Acceptor',
            value: _config.acceptorType,
            items: AcceptorType.values,
            labelFor: (v) => switch (v) {
              AcceptorType.off => 'Kikapcsolva (csak heuristic)',
              AcceptorType.hillClimbing => 'Hill Climbing (csak javító)',
              AcceptorType.simulatedAnnealing => 'Simulated Annealing',
              AcceptorType.tabuSearch => 'Tabu Search',
              AcceptorType.lateAcceptance => 'Late Acceptance',
              AcceptorType.greatDeluge => 'Great Deluge',
            },
            onChanged: (v) => _updateConfig(_config.copyWith(acceptorType: v)),
          ),
          _buildDropdown<ScoreCalcMode>(
            label: 'Score számítás',
            value: _config.searchScoreMode,
            items: ScoreCalcMode.values,
            labelFor: (v) => v == ScoreCalcMode.full ? 'Full (pontos)' : 'Delta (gyors)',
            onChanged: (v) => _updateConfig(_config.copyWith(searchScoreMode: v)),
          ),

          // Acceptor-specific params
          if (_config.acceptorType == AcceptorType.simulatedAnnealing) ...[
            const SizedBox(height: 12),
            _buildSlider(
              label: 'Kezdő hőmérséklet',
              value: _config.saStartTemp,
              min: 0.1, max: 10.0, divisions: 99,
              suffix: _config.saStartTemp.toStringAsFixed(1),
              onChanged: (v) => _updateConfig(_config.copyWith(saStartTemp: v)),
            ),
            _buildSlider(
              label: 'Hűtési ráta',
              value: _config.saCoolingRate,
              min: 0.9, max: 0.9999, divisions: 999,
              suffix: _config.saCoolingRate.toStringAsFixed(4),
              onChanged: (v) => _updateConfig(_config.copyWith(saCoolingRate: v)),
            ),
          ],
          if (_config.acceptorType == AcceptorType.tabuSearch) ...[
            const SizedBox(height: 12),
            _buildSlider(
              label: 'Tabu méret',
              value: _config.tabuSize.toDouble(),
              min: 1, max: 50, divisions: 49,
              suffix: '${_config.tabuSize}',
              onChanged: (v) => _updateConfig(_config.copyWith(tabuSize: v.round())),
            ),
            _buildSwitch(
              label: 'Aspiration criteria',
              value: _config.tabuAspiration,
              onChanged: (v) => _updateConfig(_config.copyWith(tabuAspiration: v)),
            ),
          ],
          if (_config.acceptorType == AcceptorType.lateAcceptance) ...[
            const SizedBox(height: 12),
            _buildSlider(
              label: 'Queue méret',
              value: _config.lateAcceptanceSize.toDouble(),
              min: 50, max: 2000, divisions: 39,
              suffix: '${_config.lateAcceptanceSize}',
              onChanged: (v) => _updateConfig(_config.copyWith(lateAcceptanceSize: v.round())),
            ),
          ],
          if (_config.acceptorType == AcceptorType.greatDeluge) ...[
            const SizedBox(height: 12),
            _buildSlider(
              label: 'Rain speed',
              value: _config.greatDelugeRainSpeed,
              min: 0.001, max: 1.0, divisions: 100,
              suffix: _config.greatDelugeRainSpeed.toStringAsFixed(3),
              onChanged: (v) => _updateConfig(_config.copyWith(greatDelugeRainSpeed: v)),
            ),
          ],

          const SizedBox(height: 24),
          _buildSectionHeader('Move-ok'),
          ...MoveType.values.map((mt) => _buildSwitch(
            label: switch (mt) {
              MoveType.change => 'ChangeMove (worker csere)',
              MoveType.swap => 'SwapMove (két worker felcserélése)',
              MoveType.pillar => 'PillarMove (több napos csere)',
              MoveType.multiDay => 'MultiDayMove (komplex exchange)',
            },
            value: _config.enabledMoves.contains(mt),
            onChanged: (v) {
              final newSet = Set<MoveType>.from(_config.enabledMoves);
              v ? newSet.add(mt) : newSet.remove(mt);
              if (newSet.isEmpty) return; // legalább 1 kell
              _updateConfig(_config.copyWith(enabledMoves: newSet));
            },
          )),

          const SizedBox(height: 24),
          _buildSectionHeader('Forager'),
          _buildSlider(
            label: 'Accepted count limit',
            value: _config.acceptedCountLimit.toDouble(),
            min: 50, max: 5000, divisions: 99,
            suffix: '${_config.acceptedCountLimit}',
            onChanged: (v) => _updateConfig(_config.copyWith(acceptedCountLimit: v.round())),
          ),
          _buildDropdown<ForagerStrategy>(
            label: 'Stratégia',
            value: _config.foragerStrategy,
            items: ForagerStrategy.values,
            labelFor: (v) => v == ForagerStrategy.bestOfAccepted ? 'Legjobb elfogadott' : 'Első elfogadott',
            onChanged: (v) => _updateConfig(_config.copyWith(foragerStrategy: v)),
          ),

          const SizedBox(height: 24),
          _buildSectionHeader('Feedback'),
          _buildSlider(
            label: 'Feedback intervallum',
            value: _config.feedbackIntervalMs.toDouble(),
            min: 50, max: 2000, divisions: 39,
            suffix: '${_config.feedbackIntervalMs}ms',
            onChanged: (v) => _updateConfig(_config.copyWith(feedbackIntervalMs: v.round())),
          ),
          _buildDropdown<FeedbackLevel>(
            label: 'Részletesség',
            value: _config.feedbackLevel,
            items: FeedbackLevel.values,
            labelFor: (v) => switch (v) {
              FeedbackLevel.minimal => 'Minimális (score + idő)',
              FeedbackLevel.detailed => 'Részletes (+ violations)',
              FeedbackLevel.full => 'Teljes (+ élő solution)',
            },
            onChanged: (v) => _updateConfig(_config.copyWith(feedbackLevel: v)),
          ),

          const SizedBox(height: 24),
          _buildSectionHeader('Reprodukálhatóság'),
          _buildSwitch(
            label: 'Determinisztikus (fix seed)',
            value: _config.randomSeed != null,
            onChanged: (v) => _updateConfig(_config.copyWith(
              randomSeed: v ? 42 : null,
            )),
          ),
          if (_config.randomSeed != null)
            _buildSlider(
              label: 'Random seed',
              value: _config.randomSeed!.toDouble(),
              min: 0, max: 9999, divisions: 9999,
              suffix: '${_config.randomSeed}',
              onChanged: (v) => _updateConfig(_config.copyWith(randomSeed: v.round())),
            ),

          const SizedBox(height: 24),
          // Preset buttons
          _buildSectionHeader('Preset-ek'),
          Row(
            children: [
              Expanded(child: _PresetButton(
                label: 'Lite', icon: Icons.flash_on,
                onTap: () => _updateConfig(SolverDefaults.lite()),
              )),
              const SizedBox(width: 8),
              Expanded(child: _PresetButton(
                label: 'Full', icon: Icons.all_inclusive,
                onTap: () => _updateConfig(SolverDefaults.full()),
              )),
              const SizedBox(width: 8),
              Expanded(child: _PresetButton(
                label: 'Daily', icon: Icons.today,
                onTap: () => _updateConfig(SolverDefaults.daily(targetDate: '')),
              )),
            ],
          ),

          const SizedBox(height: 24),
          _buildSectionHeader('Diagnosztika'),
          _PresetButton(
            label: _benchmarkRunning ? 'Benchmark fut...' : 'Benchmark (5s minden mód)',
            icon: Icons.speed,
            onTap: _benchmarkRunning ? () {} : () => _runBenchmark(),
          ),
          if (_benchmarkRunning)
            const Padding(
              padding: EdgeInsets.only(top: 8),
              child: LinearProgressIndicator(color: Color(0xFF2ECDC4)),
            ),

          const SizedBox(height: 40),
        ],
      ),
    );
  }

  Widget _buildSectionHeader(String title) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Text(title, style: const TextStyle(
        fontSize: 14, fontWeight: FontWeight.w600, color: AppColors.text,
      )),
    );
  }

  Widget _buildDropdown<T>({
    required String label,
    required T value,
    required List<T> items,
    required String Function(T) labelFor,
    required ValueChanged<T> onChanged,
  }) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Row(
        children: [
          SizedBox(width: 130, child: Text(label, style: const TextStyle(fontSize: 12, color: AppColors.textSecondary))),
          Expanded(
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 10),
              decoration: BoxDecoration(
                color: AppColors.surface,
                borderRadius: BorderRadius.circular(8),
                border: Border.all(color: const Color(0xFFE0E0E0)),
              ),
              child: DropdownButton<T>(
                value: value,
                isExpanded: true,
                underline: const SizedBox.shrink(),
                style: const TextStyle(fontSize: 12, color: AppColors.text),
                items: items.map((e) => DropdownMenuItem(value: e, child: Text(labelFor(e)))).toList(),
                onChanged: (v) { if (v != null) onChanged(v); },
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildSlider({
    required String label,
    required double value,
    required double min,
    required double max,
    required int divisions,
    required String suffix,
    required ValueChanged<double> onChanged,
  }) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 4),
      child: Row(
        children: [
          SizedBox(width: 130, child: Text(label, style: const TextStyle(fontSize: 12, color: AppColors.textSecondary))),
          Expanded(
            child: Slider(
              value: value.clamp(min, max),
              min: min, max: max, divisions: divisions,
              activeColor: const Color(0xFF2ECDC4),
              onChanged: onChanged,
            ),
          ),
          SizedBox(width: 50, child: Text(suffix, style: const TextStyle(fontSize: 11, color: AppColors.text))),
        ],
      ),
    );
  }

  Widget _buildSwitch({
    required String label,
    required bool value,
    required ValueChanged<bool> onChanged,
  }) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 4),
      child: Row(
        children: [
          Expanded(child: Text(label, style: const TextStyle(fontSize: 12, color: AppColors.textSecondary))),
          Switch(
            value: value,
            activeColor: const Color(0xFF2ECDC4),
            onChanged: onChanged,
          ),
        ],
      ),
    );
  }
}

class _PresetButton extends StatelessWidget {
  final String label;
  final IconData icon;
  final VoidCallback onTap;
  const _PresetButton({required this.label, required this.icon, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return Material(
      color: AppColors.surface,
      borderRadius: BorderRadius.circular(8),
      child: InkWell(
        borderRadius: BorderRadius.circular(8),
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.symmetric(vertical: 10),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(8),
            border: Border.all(color: const Color(0xFFE0E0E0)),
          ),
          child: Column(
            children: [
              Icon(icon, size: 20, color: const Color(0xFF2ECDC4)),
              const SizedBox(height: 4),
              Text(label, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w500)),
            ],
          ),
        ),
      ),
    );
  }
}
