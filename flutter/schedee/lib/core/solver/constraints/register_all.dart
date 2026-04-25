import 'constraint_registry.dart';
import 'constraint_definition.dart';
import 'constraint.dart';

// Fixed
import 'fixed/mandatory_rest.dart';
import 'fixed/no_time_overlap.dart';
import 'fixed/red_card_block.dart';

// Work Time
import 'work_time/max_daily_hours.dart';
import 'work_time/max_consecutive_days.dart';
import 'work_time/weekly_rest_guarantee.dart';
import 'work_time/night_shift_monthly_limit.dart';
import 'work_time/night_to_morning_ban.dart';
import 'work_time/shift_sequence_ban.dart';
import 'work_time/max_overtime.dart';

// Distribution
import 'distribution/even_hours.dart';
import 'distribution/even_overtime.dart';
import 'distribution/global_overtime_limit.dart';
import 'distribution/weekend_fairness.dart';
import 'distribution/skill_rotation_balance.dart';
import 'distribution/weekly_hours_balance.dart';
import 'distribution/consecutive_weekend_off.dart';

// Preference
import 'preference/green_day_preference.dart';
import 'preference/shift_type_preference.dart';

// Worker Relations
import 'worker_relations/worker_pair_ban.dart';
import 'worker_relations/worker_pair_preference.dart';
import 'worker_relations/work_together.dart';
import 'worker_relations/minimum_workers.dart';

// Layout
import 'layout/user_skill_lock.dart';
import 'layout/user_worker_lock.dart';
import 'layout/column_continuity.dart';
import 'layout/tag_chain_continuation.dart';
import 'layout/minimize_columns.dart';
import 'layout/orphan_column_penalty.dart';
import 'layout/column_gap_penalty.dart';

// Round Robin
import 'round_robin/rr_pattern.dart';
import 'round_robin/rr_scope.dart';

// Reoptimize
import 'reoptimize/minimize_changes.dart';

void registerAllConstraints() {
  // ── Fixed (isFixed: true — always enforced, not softened by slider) ────────

  ConstraintRegistry.register(ConstraintDefinition(
    typeKey: 'mandatory_rest',
    name: 'Kötelező pihenőidő',
    description: 'Műszakok között minimum pihenőidő',
    category: 'fixed',
    iconName: 'rest',
    isFixed: true,
    parameterDefs: [
      ParameterDef(
        key: 'restHours',
        label: 'Pihenőidő (óra)',
        type: ParameterType.int_,
        defaultValue: 11,
        min: 6,
        max: 24,
      ),
    ],
    factory: ({
      required String id,
      required int positionIndex,
      required ConstraintScope scope,
      required double sliderBoost,
      required Map<String, dynamic> parameters,
    }) =>
        MandatoryRest(
          id: id,
          positionIndex: positionIndex,
          scope: scope,
          sliderBoost: sliderBoost,
          parameters: parameters,
        ),
  ));

  ConstraintRegistry.register(ConstraintDefinition(
    typeKey: 'no_time_overlap',
    name: 'Időátfedés tiltás',
    description: 'Egy worker nem lehet két helyen egyszerre',
    category: 'fixed',
    iconName: 'overlap',
    isFixed: true,
    factory: ({
      required String id,
      required int positionIndex,
      required ConstraintScope scope,
      required double sliderBoost,
      required Map<String, dynamic> parameters,
    }) =>
        NoTimeOverlap(
          id: id,
          positionIndex: positionIndex,
          scope: scope,
          sliderBoost: sliderBoost,
          parameters: parameters,
        ),
  ));

  ConstraintRegistry.register(ConstraintDefinition(
    typeKey: 'red_card_block',
    name: 'Piros kártya tiltás',
    description: 'Piros kártyás napon ne dolgozzon',
    category: 'fixed',
    iconName: 'block',
    isFixed: true,
    factory: ({
      required String id,
      required int positionIndex,
      required ConstraintScope scope,
      required double sliderBoost,
      required Map<String, dynamic> parameters,
    }) =>
        RedCardBlock(
          id: id,
          positionIndex: positionIndex,
          scope: scope,
          sliderBoost: sliderBoost,
          parameters: parameters,
        ),
  ));

  // ── Work Time ─────────────────────────────────────────────────────────────

  ConstraintRegistry.register(ConstraintDefinition(
    typeKey: 'max_daily_hours',
    name: 'Max napi óraszám',
    description: 'Napi maximum munkaidő',
    category: 'work_time',
    iconName: 'clock',
    parameterDefs: [
      ParameterDef(
        key: 'maxHours',
        label: 'Max óraszám',
        type: ParameterType.int_,
        defaultValue: 12,
        min: 4,
        max: 24,
      ),
    ],
    factory: ({
      required String id,
      required int positionIndex,
      required ConstraintScope scope,
      required double sliderBoost,
      required Map<String, dynamic> parameters,
    }) =>
        MaxDailyHours(
          id: id,
          positionIndex: positionIndex,
          scope: scope,
          sliderBoost: sliderBoost,
          parameters: parameters,
        ),
  ));

  ConstraintRegistry.register(ConstraintDefinition(
    typeKey: 'max_consecutive_days',
    name: 'Max egymást követő napok',
    description: 'Egymást követő munkanapok maximuma',
    category: 'work_time',
    iconName: 'calendar_streak',
    parameterDefs: [
      ParameterDef(
        key: 'maxDays',
        label: 'Max napok száma',
        type: ParameterType.int_,
        defaultValue: 6,
        min: 1,
        max: 14,
      ),
    ],
    factory: ({
      required String id,
      required int positionIndex,
      required ConstraintScope scope,
      required double sliderBoost,
      required Map<String, dynamic> parameters,
    }) =>
        MaxConsecutiveDays(
          id: id,
          positionIndex: positionIndex,
          scope: scope,
          sliderBoost: sliderBoost,
          parameters: parameters,
        ),
  ));

  ConstraintRegistry.register(ConstraintDefinition(
    typeKey: 'weekly_rest_guarantee',
    name: 'Heti pihenőnap garancia',
    description: 'Minimum pihenőnapok száma hetente',
    category: 'work_time',
    iconName: 'weekend',
    parameterDefs: [
      ParameterDef(
        key: 'freeDaysPerWeek',
        label: 'Pihenőnapok heti száma',
        type: ParameterType.int_,
        defaultValue: 1,
        min: 1,
        max: 7,
      ),
    ],
    factory: ({
      required String id,
      required int positionIndex,
      required ConstraintScope scope,
      required double sliderBoost,
      required Map<String, dynamic> parameters,
    }) =>
        WeeklyRestGuarantee(
          id: id,
          positionIndex: positionIndex,
          scope: scope,
          sliderBoost: sliderBoost,
          parameters: parameters,
        ),
  ));

  ConstraintRegistry.register(ConstraintDefinition(
    typeKey: 'night_shift_monthly_limit',
    name: 'Éjszakai műszak havi korlát',
    description: 'Éjszakai műszakok maximuma havonta',
    category: 'work_time',
    iconName: 'night',
    parameterDefs: [
      ParameterDef(
        key: 'maxNightShifts',
        label: 'Max éjszakai műszak',
        type: ParameterType.int_,
        defaultValue: 8,
        min: 0,
        max: 31,
      ),
      ParameterDef(
        key: 'nightStartMins',
        label: 'Éjszaka kezdete (perc)',
        type: ParameterType.int_,
        defaultValue: 1320,
        min: 0,
        max: 1439,
      ),
    ],
    factory: ({
      required String id,
      required int positionIndex,
      required ConstraintScope scope,
      required double sliderBoost,
      required Map<String, dynamic> parameters,
    }) =>
        NightShiftMonthlyLimit(
          id: id,
          positionIndex: positionIndex,
          scope: scope,
          sliderBoost: sliderBoost,
          parameters: parameters,
        ),
  ));

  ConstraintRegistry.register(ConstraintDefinition(
    typeKey: 'night_to_morning_ban',
    name: 'Éjszaka utáni reggeli tiltás',
    description: 'Éjszakai műszak után reggeli tiltva',
    category: 'work_time',
    iconName: 'sunrise_ban',
    parameterDefs: [
      ParameterDef(
        key: 'nightEndBefore',
        label: 'Éjszaka vége előtt (perc)',
        type: ParameterType.int_,
        defaultValue: 360,
        min: 0,
        max: 720,
      ),
      ParameterDef(
        key: 'morningStartBefore',
        label: 'Reggeli kezdete előtt (perc)',
        type: ParameterType.int_,
        defaultValue: 720,
        min: 0,
        max: 1439,
      ),
    ],
    factory: ({
      required String id,
      required int positionIndex,
      required ConstraintScope scope,
      required double sliderBoost,
      required Map<String, dynamic> parameters,
    }) =>
        NightToMorningBan(
          id: id,
          positionIndex: positionIndex,
          scope: scope,
          sliderBoost: sliderBoost,
          parameters: parameters,
        ),
  ));

  ConstraintRegistry.register(ConstraintDefinition(
    typeKey: 'shift_sequence_ban',
    name: 'Műszaksorrend tiltás',
    description: 'Meghatározott műszaksorrendek tiltása',
    category: 'work_time',
    iconName: 'sequence_ban',
    parameterDefs: [
      ParameterDef(
        key: 'bannedSequences',
        label: 'Tiltott sorrend listák',
        type: ParameterType.stringList,
        defaultValue: <String>[],
      ),
    ],
    factory: ({
      required String id,
      required int positionIndex,
      required ConstraintScope scope,
      required double sliderBoost,
      required Map<String, dynamic> parameters,
    }) =>
        ShiftSequenceBan(
          id: id,
          positionIndex: positionIndex,
          scope: scope,
          sliderBoost: sliderBoost,
          parameters: parameters,
        ),
  ));

  ConstraintRegistry.register(ConstraintDefinition(
    typeKey: 'max_overtime',
    name: 'Max túlóra',
    description: 'Maximum túlóra dolgozónként (worker adatból)',
    category: 'work_time',
    iconName: 'overtime',
    factory: ({
      required String id,
      required int positionIndex,
      required ConstraintScope scope,
      required double sliderBoost,
      required Map<String, dynamic> parameters,
    }) =>
        MaxOvertime(
          id: id,
          positionIndex: positionIndex,
          scope: scope,
          sliderBoost: sliderBoost,
          parameters: parameters,
        ),
  ));

  // ── Distribution ──────────────────────────────────────────────────────────

  ConstraintRegistry.register(ConstraintDefinition(
    typeKey: 'even_hours',
    name: 'Egyenlő óraelosztás',
    description: 'Munkaidő egyenletes elosztása dolgozók között',
    category: 'distribution',
    iconName: 'balance',
    factory: ({
      required String id,
      required int positionIndex,
      required ConstraintScope scope,
      required double sliderBoost,
      required Map<String, dynamic> parameters,
    }) =>
        EvenHours(
          id: id,
          positionIndex: positionIndex,
          scope: scope,
          sliderBoost: sliderBoost,
          parameters: parameters,
        ),
  ));

  ConstraintRegistry.register(ConstraintDefinition(
    typeKey: 'even_overtime',
    name: 'Egyenlő túlóra elosztás',
    description: 'Túlóra egyenletes elosztása dolgozók között',
    category: 'distribution',
    iconName: 'balance_overtime',
    factory: ({
      required String id,
      required int positionIndex,
      required ConstraintScope scope,
      required double sliderBoost,
      required Map<String, dynamic> parameters,
    }) =>
        EvenOvertime(
          id: id,
          positionIndex: positionIndex,
          scope: scope,
          sliderBoost: sliderBoost,
          parameters: parameters,
        ),
  ));

  ConstraintRegistry.register(ConstraintDefinition(
    typeKey: 'global_overtime_limit',
    name: 'Globális túlóra korlát',
    description: 'Összes túlóra maximális aránya',
    category: 'distribution',
    iconName: 'limit',
    parameterDefs: [
      ParameterDef(
        key: 'maxPercentage',
        label: 'Max százalék (%)',
        type: ParameterType.double_,
        defaultValue: 15.0,
        min: 0,
        max: 100,
      ),
    ],
    factory: ({
      required String id,
      required int positionIndex,
      required ConstraintScope scope,
      required double sliderBoost,
      required Map<String, dynamic> parameters,
    }) =>
        GlobalOvertimeLimit(
          id: id,
          positionIndex: positionIndex,
          scope: scope,
          sliderBoost: sliderBoost,
          parameters: parameters,
        ),
  ));

  ConstraintRegistry.register(ConstraintDefinition(
    typeKey: 'weekend_fairness',
    name: 'Hétvégi igazságosság',
    description: 'Hétvégi műszakok igazságos elosztása',
    category: 'distribution',
    iconName: 'weekend_fair',
    factory: ({
      required String id,
      required int positionIndex,
      required ConstraintScope scope,
      required double sliderBoost,
      required Map<String, dynamic> parameters,
    }) =>
        WeekendFairness(
          id: id,
          positionIndex: positionIndex,
          scope: scope,
          sliderBoost: sliderBoost,
          parameters: parameters,
        ),
  ));

  ConstraintRegistry.register(ConstraintDefinition(
    typeKey: 'skill_rotation_balance',
    name: 'Készség rotáció egyensúly',
    description: 'Készség-specifikus szerepek egyenletes elosztása',
    category: 'distribution',
    iconName: 'skill_rotation',
    factory: ({
      required String id,
      required int positionIndex,
      required ConstraintScope scope,
      required double sliderBoost,
      required Map<String, dynamic> parameters,
    }) =>
        SkillRotationBalance(
          id: id,
          positionIndex: positionIndex,
          scope: scope,
          sliderBoost: sliderBoost,
          parameters: parameters,
        ),
  ));

  ConstraintRegistry.register(ConstraintDefinition(
    typeKey: 'weekly_hours_balance',
    name: 'Heti óra egyensúly',
    description: 'Heti munkaidő egyenletes elosztása',
    category: 'distribution',
    iconName: 'weekly_balance',
    factory: ({
      required String id,
      required int positionIndex,
      required ConstraintScope scope,
      required double sliderBoost,
      required Map<String, dynamic> parameters,
    }) =>
        WeeklyHoursBalance(
          id: id,
          positionIndex: positionIndex,
          scope: scope,
          sliderBoost: sliderBoost,
          parameters: parameters,
        ),
  ));

  ConstraintRegistry.register(ConstraintDefinition(
    typeKey: 'consecutive_weekend_off',
    name: 'Egymást követő hétvégék korlátja',
    description: 'Egymást követő dolgozott hétvégék maximuma',
    category: 'distribution',
    iconName: 'weekend_limit',
    parameterDefs: [
      ParameterDef(
        key: 'maxConsecutiveWorkedWeekends',
        label: 'Max egymást követő dolgozott hétvégék',
        type: ParameterType.int_,
        defaultValue: 2,
        min: 1,
        max: 8,
      ),
    ],
    factory: ({
      required String id,
      required int positionIndex,
      required ConstraintScope scope,
      required double sliderBoost,
      required Map<String, dynamic> parameters,
    }) =>
        ConsecutiveWeekendOff(
          id: id,
          positionIndex: positionIndex,
          scope: scope,
          sliderBoost: sliderBoost,
          parameters: parameters,
        ),
  ));

  // ── Preference ────────────────────────────────────────────────────────────

  ConstraintRegistry.register(ConstraintDefinition(
    typeKey: 'green_day_preference',
    name: 'Preferencia nap',
    description: 'Preferált napokon való beosztás előnyben',
    category: 'preference',
    iconName: 'green_card',
    factory: ({
      required String id,
      required int positionIndex,
      required ConstraintScope scope,
      required double sliderBoost,
      required Map<String, dynamic> parameters,
    }) =>
        GreenDayPreference(
          id: id,
          positionIndex: positionIndex,
          scope: scope,
          sliderBoost: sliderBoost,
          parameters: parameters,
        ),
  ));

  ConstraintRegistry.register(ConstraintDefinition(
    typeKey: 'shift_type_preference',
    name: 'Műszak típus preferencia',
    description: 'Dolgozónkénti műszaktípus preferenciák figyelembevétele',
    category: 'preference',
    iconName: 'shift_pref',
    parameterDefs: [
      ParameterDef(
        key: 'workerShiftPrefs',
        label: 'Dolgozó műszak preferenciák',
        type: ParameterType.map,
        defaultValue: <String, dynamic>{},
      ),
    ],
    factory: ({
      required String id,
      required int positionIndex,
      required ConstraintScope scope,
      required double sliderBoost,
      required Map<String, dynamic> parameters,
    }) =>
        ShiftTypePreference(
          id: id,
          positionIndex: positionIndex,
          scope: scope,
          sliderBoost: sliderBoost,
          parameters: parameters,
        ),
  ));

  // ── Worker Relations ───────────────────────────────────────────────────────

  ConstraintRegistry.register(ConstraintDefinition(
    typeKey: 'worker_pair_ban',
    name: 'Dolgozópár tiltás',
    description: 'Meghatározott dolgozópárok ne dolgozzanak együtt',
    category: 'worker_relations',
    iconName: 'pair_ban',
    parameterDefs: [
      ParameterDef(
        key: 'pairs',
        label: 'Tiltott párok',
        type: ParameterType.stringList,
        defaultValue: <String>[],
      ),
    ],
    factory: ({
      required String id,
      required int positionIndex,
      required ConstraintScope scope,
      required double sliderBoost,
      required Map<String, dynamic> parameters,
    }) =>
        WorkerPairBan(
          id: id,
          positionIndex: positionIndex,
          scope: scope,
          sliderBoost: sliderBoost,
          parameters: parameters,
        ),
  ));

  ConstraintRegistry.register(ConstraintDefinition(
    typeKey: 'worker_pair_preference',
    name: 'Dolgozópár preferencia',
    description: 'Meghatározott dolgozópárok együtt dolgozhassanak',
    category: 'worker_relations',
    iconName: 'pair_pref',
    parameterDefs: [
      ParameterDef(
        key: 'pairs',
        label: 'Preferált párok',
        type: ParameterType.stringList,
        defaultValue: <String>[],
      ),
    ],
    factory: ({
      required String id,
      required int positionIndex,
      required ConstraintScope scope,
      required double sliderBoost,
      required Map<String, dynamic> parameters,
    }) =>
        WorkerPairPreference(
          id: id,
          positionIndex: positionIndex,
          scope: scope,
          sliderBoost: sliderBoost,
          parameters: parameters,
        ),
  ));

  ConstraintRegistry.register(ConstraintDefinition(
    typeKey: 'work_together',
    name: 'Együtt dolgozás',
    description: 'Adott dolgozók minimálisan együtt legyenek beosztva',
    category: 'worker_relations',
    iconName: 'together',
    parameterDefs: [
      ParameterDef(
        key: 'workerIds',
        label: 'Dolgozó azonosítók',
        type: ParameterType.stringList,
        defaultValue: <String>[],
      ),
      ParameterDef(
        key: 'minTogether',
        label: 'Minimum együtt (db)',
        type: ParameterType.int_,
        defaultValue: 2,
        min: 2,
        max: 20,
      ),
    ],
    factory: ({
      required String id,
      required int positionIndex,
      required ConstraintScope scope,
      required double sliderBoost,
      required Map<String, dynamic> parameters,
    }) =>
        WorkTogether(
          id: id,
          positionIndex: positionIndex,
          scope: scope,
          sliderBoost: sliderBoost,
          parameters: parameters,
        ),
  ));

  ConstraintRegistry.register(ConstraintDefinition(
    typeKey: 'minimum_workers',
    name: 'Minimum dolgozók',
    description: 'Minimum dolgozók száma adott egységben',
    category: 'worker_relations',
    iconName: 'min_workers',
    parameterDefs: [
      ParameterDef(
        key: 'minCount',
        label: 'Minimum dolgozók',
        type: ParameterType.int_,
        defaultValue: 2,
        min: 1,
        max: 50,
      ),
      ParameterDef(
        key: 'unitIds',
        label: 'Egység azonosítók',
        type: ParameterType.stringList,
        defaultValue: <String>[],
      ),
      ParameterDef(
        key: 'unitType',
        label: 'Egység típusa',
        type: ParameterType.string,
        defaultValue: 'shift',
      ),
    ],
    factory: ({
      required String id,
      required int positionIndex,
      required ConstraintScope scope,
      required double sliderBoost,
      required Map<String, dynamic> parameters,
    }) =>
        MinimumWorkers(
          id: id,
          positionIndex: positionIndex,
          scope: scope,
          sliderBoost: sliderBoost,
          parameters: parameters,
        ),
  ));

  // ── Layout ────────────────────────────────────────────────────────────────

  ConstraintRegistry.register(ConstraintDefinition(
    typeKey: 'user_skill_lock',
    name: 'Felhasználói készség rögzítés',
    description: 'Felhasználó által rögzített készség-beosztás',
    category: 'layout',
    iconName: 'lock_skill',
    factory: ({
      required String id,
      required int positionIndex,
      required ConstraintScope scope,
      required double sliderBoost,
      required Map<String, dynamic> parameters,
    }) =>
        UserSkillLock(
          id: id,
          positionIndex: positionIndex,
          scope: scope,
          sliderBoost: sliderBoost,
          parameters: parameters,
        ),
  ));

  ConstraintRegistry.register(ConstraintDefinition(
    typeKey: 'user_worker_lock',
    name: 'Felhasználói dolgozó rögzítés',
    description: 'Felhasználó által rögzített dolgozó-beosztás',
    category: 'layout',
    iconName: 'lock_worker',
    factory: ({
      required String id,
      required int positionIndex,
      required ConstraintScope scope,
      required double sliderBoost,
      required Map<String, dynamic> parameters,
    }) =>
        UserWorkerLock(
          id: id,
          positionIndex: positionIndex,
          scope: scope,
          sliderBoost: sliderBoost,
          parameters: parameters,
        ),
  ));

  ConstraintRegistry.register(ConstraintDefinition(
    typeKey: 'column_continuity',
    name: 'Oszlop folyamatosság',
    description: 'Ugyanaz a dolgozó maradjon az oszlopban napokon át',
    category: 'layout',
    iconName: 'column_cont',
    factory: ({
      required String id,
      required int positionIndex,
      required ConstraintScope scope,
      required double sliderBoost,
      required Map<String, dynamic> parameters,
    }) =>
        ColumnContinuity(
          id: id,
          positionIndex: positionIndex,
          scope: scope,
          sliderBoost: sliderBoost,
          parameters: parameters,
        ),
  ));

  ConstraintRegistry.register(ConstraintDefinition(
    typeKey: 'tag_chain_continuation',
    name: 'Tag lánc folytatás',
    description: 'Tag-alapú oszlopláncok folytatása egymást követő napokon',
    category: 'layout',
    iconName: 'tag_chain',
    factory: ({
      required String id,
      required int positionIndex,
      required ConstraintScope scope,
      required double sliderBoost,
      required Map<String, dynamic> parameters,
    }) =>
        TagChainContinuation(
          id: id,
          positionIndex: positionIndex,
          scope: scope,
          sliderBoost: sliderBoost,
          parameters: parameters,
        ),
  ));

  ConstraintRegistry.register(ConstraintDefinition(
    typeKey: 'minimize_columns',
    name: 'Oszlopok minimalizálása',
    description: 'Felesleges extra oszlopok büntetése',
    category: 'layout',
    iconName: 'minimize_col',
    factory: ({
      required String id,
      required int positionIndex,
      required ConstraintScope scope,
      required double sliderBoost,
      required Map<String, dynamic> parameters,
    }) =>
        MinimizeColumns(
          id: id,
          positionIndex: positionIndex,
          scope: scope,
          sliderBoost: sliderBoost,
          parameters: parameters,
        ),
  ));

  ConstraintRegistry.register(ConstraintDefinition(
    typeKey: 'orphan_column_penalty',
    name: 'Árva oszlop büntetés',
    description: 'Elszigetelt napokon megjelenő oszlopok büntetése',
    category: 'layout',
    iconName: 'orphan_col',
    factory: ({
      required String id,
      required int positionIndex,
      required ConstraintScope scope,
      required double sliderBoost,
      required Map<String, dynamic> parameters,
    }) =>
        OrphanColumnPenalty(
          id: id,
          positionIndex: positionIndex,
          scope: scope,
          sliderBoost: sliderBoost,
          parameters: parameters,
        ),
  ));

  ConstraintRegistry.register(ConstraintDefinition(
    typeKey: 'column_gap_penalty',
    name: 'Oszlop hézag büntetés',
    description: 'Nagy időrés büntetése egymást követő műszakok között az oszlopon belül',
    category: 'layout',
    iconName: 'column_gap',
    parameterDefs: [
      ParameterDef(
        key: 'maxGapMins',
        label: 'Max hézag (perc)',
        type: ParameterType.int_,
        defaultValue: 60,
        min: 0,
        max: 480,
      ),
    ],
    factory: ({
      required String id,
      required int positionIndex,
      required ConstraintScope scope,
      required double sliderBoost,
      required Map<String, dynamic> parameters,
    }) =>
        ColumnGapPenalty(
          id: id,
          positionIndex: positionIndex,
          scope: scope,
          sliderBoost: sliderBoost,
          parameters: parameters,
        ),
  ));

  // ── Round Robin ───────────────────────────────────────────────────────────

  ConstraintRegistry.register(ConstraintDefinition(
    typeKey: 'rr_pattern',
    name: 'Körrotáció minta',
    description: 'Körrotációs beosztási minta alkalmazása',
    category: 'round_robin',
    iconName: 'rr_pattern',
    factory: ({
      required String id,
      required int positionIndex,
      required ConstraintScope scope,
      required double sliderBoost,
      required Map<String, dynamic> parameters,
    }) =>
        RrPattern(
          id: id,
          positionIndex: positionIndex,
          scope: scope,
          sliderBoost: sliderBoost,
          parameters: parameters,
        ),
  ));

  ConstraintRegistry.register(ConstraintDefinition(
    typeKey: 'rr_scope',
    name: 'Körrotáció hatókör',
    description: 'Körrotációs csoport hatókörének meghatározása',
    category: 'round_robin',
    iconName: 'rr_scope',
    factory: ({
      required String id,
      required int positionIndex,
      required ConstraintScope scope,
      required double sliderBoost,
      required Map<String, dynamic> parameters,
    }) =>
        RrScope(
          id: id,
          positionIndex: positionIndex,
          scope: scope,
          sliderBoost: sliderBoost,
          parameters: parameters,
        ),
  ));

  // ── Reoptimize ────────────────────────────────────────────────────────────

  ConstraintRegistry.register(ConstraintDefinition(
    typeKey: 'minimize_changes',
    name: 'Változások minimalizálása',
    description: 'Újraoptimalizáláskor a meglévő beosztástól való eltérés minimalizálása',
    category: 'reoptimize',
    iconName: 'min_changes',
    factory: ({
      required String id,
      required int positionIndex,
      required ConstraintScope scope,
      required double sliderBoost,
      required Map<String, dynamic> parameters,
    }) =>
        MinimizeChanges(
          id: id,
          positionIndex: positionIndex,
          scope: scope,
          sliderBoost: sliderBoost,
          parameters: parameters,
        ),
  ));
}
