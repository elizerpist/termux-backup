import 'package:flutter/material.dart';
import '../../core/theme/app_colors.dart';

class ConstraintManualScreen extends StatelessWidget {
  const ConstraintManualScreen({super.key});

  static void show(BuildContext context) {
    Navigator.of(context).push(
      MaterialPageRoute(builder: (_) => const ConstraintManualScreen()),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        title: const Text('Constraint szabalyok'),
        backgroundColor: AppColors.background,
        foregroundColor: AppColors.text,
        elevation: 0,
        scrolledUnderElevation: 0,
        surfaceTintColor: Colors.transparent,
      ),
      body: ListView.builder(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 40),
        itemCount: _items.length,
        itemBuilder: (ctx, i) => _items[i],
      ),
    );
  }

  List<Widget> get _items => [
          // ══════════════════════════════════════════════════════════════
          // FUNDAMENTAL RULE
          // ══════════════════════════════════════════════════════════════
          _fundamentalRule(),

          // ══════════════════════════════════════════════════════════════
          // Overview
          // ══════════════════════════════════════════════════════════════
          _infoBox(
            'Scope tipusok',
            'global \u2014 minden workerre/napra\n'
            'perWorker \u2014 csak a kivalasztott workerekre\n'
            'perShift \u2014 csak egy adott muszakra\n'
            'perSkill \u2014 csak egy adott skillre\n'
            'perRole \u2014 csak egy adott role-ra\n'
            'perTeam \u2014 csak egy csapatra\n'
            'perTag \u2014 csak egy tag-re\n'
            'perDayType \u2014 nap tipus szerint',
          ),
          _infoBox(
            'Implementacios allapot',
            'Implementalt: 14 constraint (alap + work_time + preference + worker_relations)\n'
            'Nem implementalt (TODO): 20 constraint (distribution + layout + round_robin + reoptimize)\n\n'
            'A TODO constraintek a wizard-ban megjelennek, de nem ertekelik ki \u2014 score-juk mindig 0.',
          ),

          // ══════════════════════════════════════════════════════════════
          // ALAP CONSTRAINTEK
          // ══════════════════════════════════════════════════════════════
          _section('Alap constraintek', 'Ezek az app alap szabalyaira epulnek. A user hozza letre, mint barmelyik masikat.'),

          _entry(
            name: 'Kotelezo pihenoido',
            key: 'mandatory_rest',
            status: _Status.implemented,
            logic: 'Ket egymast koveto nap kozott szamitja a pihenoidot:\n'
                'rest = (1440 - mai_utolso_block_veg) + holnapi_elso_block_kezdet\n\n'
                'Ha rest < restHours * 60 \u2192 violation, penalty = hianyzo percek.',
            params: ['restHours: Pihenoido oraban (alap: 11, min: 6, max: 24)'],
            scopeUsage: 'isWorkerInScope() \u2014 csak perWorker scope szuri a workereket.',
            scopeAnomaly: 'NEM hasznalja scopedDays()-t \u2192 MINDEN napot bejar, fuggetlen a scope-tol. '
                'perShift/perSkill scope-ok beallithatok de NINCS HATASUK.',
            example: 'Anna 20:00-ig dolgozik (endMins=1200). Masnap 06:00-kor kezd (startMins=360).\n'
                'Rest = (1440-1200) + 360 = 600 perc = 10h.\n'
                'restHours=11 \u2192 violation, penalty = 60 perc.',
            isDayLocal: false,
            hasDelta: false,
            modes: 'penalty',
          ),

          _entry(
            name: 'Idoatfedes tiltas',
            key: 'no_time_overlap',
            status: _Status.implemented,
            logic: 'Egy napon belul minden worker-hez osszegyujti az oszlopait.\n'
                'Minden oszlop-parra: aStart < bEnd && bStart < aEnd?\n'
                'Ha igen \u2192 atfedes, penalty = atfedo percek.\n\n'
                'FONTOS: ez a constraint KETSZER bunteti ugyanazt amit az alapszabaly '
                '(1 worker / 1 oszlop) mar ki kellene zarjon. Hasznald ha expliciten '
                'az idoatfedest akarod buntetni, pl. ha 2 oszlop idosavja nem fed at '
                'de a worker megis mindkettobe be van osztva (kulonbozo idosavok).',
            params: [],
            scopeUsage: 'isWorkerInScope()',
            scopeAnomaly: 'NEM hasznalja scopedColumns()-t. perShift/perSkill NINCS HATASA.',
            example: 'Anna: "Nover nappal" (08:00-20:00) es "Labor" (10:00-14:00).\n'
                'Ha mindkettoben van \u2192 violation, penalty = 240 perc atfedes.',
            isDayLocal: true,
            hasDelta: false,
            modes: 'penalty',
          ),

          _entry(
            name: 'Piros kartya tiltas',
            key: 'red_card_block',
            status: _Status.implemented,
            logic: 'Beolvassa input.dayCards-bol a piros tipusu kartyakat (red/vacation/sick/unavailable).\n'
                'Ha a worker-nek piros kartyaja van az adott napon ES be van osztva \u2192 violation.\n'
                'Penalty: 1000.0 (nagyon magas buntetes).',
            params: [],
            scopeUsage: 'isWorkerInScope()',
            scopeAnomaly: 'perShift/perSkill NINCS HATASA.',
            example: 'Bela marcius 15-re "Szabadsag" piros kartya \u2192 ha be van osztva, penalty = 1000.',
            isDayLocal: true,
            hasDelta: false,
            modes: 'penalty',
          ),

          // ══════════════════════════════════════════════════════════════
          // WORK TIME
          // ══════════════════════════════════════════════════════════════
          _section('Munkaido szabalyok', 'Napi/heti/havi munkaido korlatokat ellenorzo szabalyok.'),

          _entry(
            name: 'Max napi oraszam',
            key: 'max_daily_hours',
            status: _Status.implemented,
            logic: 'Naponkent osszegzi a worker osszes oszlopanak totalMins erteket.\n'
                'Ha osszeg > maxHours * 60 \u2192 violation, penalty = tullepes percben.',
            params: ['maxHours: Max ora/nap (alap: 12, min: 4, max: 24)'],
            scopeUsage: 'isWorkerInScope() \u2014 perWorker scope-pal worker-enkent eltero limit.',
            scopeAnomaly: 'NEM hasznalja scopedColumns()-t. perShift scope NINCS HATASA \u2014 '
                'nem csak a kivalasztott muszak orait szamolja, hanem MINDET.',
            example: 'maxHours=8, Anna napi osszes oszlop: 12h (720 perc).\n'
                '720 > 480 \u2192 violation, penalty = 240 perc.',
            isDayLocal: true,
            hasDelta: false,
            modes: 'penalty',
          ),

          _entry(
            name: 'Max egymas kovet napok',
            key: 'max_consecutive_days',
            status: _Status.implemented,
            logic: 'Worker-enkent vegigjar MINDEN napot datumsorrendben.\n'
                'Streak szamlalo: dolgozik \u2192 streak++, kulonben reset.\n'
                'Ha streak > maxDays \u2192 minden tullepo napra 1.0 penalty.',
            params: ['maxDays: Max egymast koveto nap (alap: 6, min: 1, max: 14)'],
            scopeUsage: 'isWorkerInScope()',
            scopeAnomaly: 'NEM hasznalja scopedDays()-t. perShift/perSkill NINCS HATASA.',
            example: 'maxDays=5. Anna: H-K-Sz-Cs-P-Szo (6 nap streak).\n'
                'Szo-n streak=6 > 5 \u2192 penalty = 1.0.',
            isDayLocal: false,
            hasDelta: false,
            modes: 'penalty',
          ),

          _entry(
            name: 'Heti pihenonap garancia',
            key: 'weekly_rest_guarantee',
            status: _Status.implemented,
            logic: '7 napos csuszó ablakokban vizsgalja a szabad napokat.\n'
                'Ha restDays < freeDaysPerWeek \u2192 penalty = kulonbseg.\n'
                'Csak teljes 7 napos ablakokat nez (honap szelen csonka kihagyva).',
            params: ['freeDaysPerWeek: Min szabad nap/het (alap: 1, min: 1, max: 7)'],
            scopeUsage: 'isWorkerInScope()',
            scopeAnomaly: 'perShift/perSkill NINCS HATASA.',
            example: 'freeDaysPerWeek=2. Anna hete: 6 munkanap, 1 szabad.\n'
                'restDays=1 < 2 \u2192 penalty = 1.0.',
            isDayLocal: false,
            hasDelta: false,
            modes: 'penalty',
          ),

          _entry(
            name: 'Ejszakai muszak havi korlat',
            key: 'night_shift_monthly_limit',
            status: _Status.implemented,
            logic: 'Ejszakas oszlop = BARMELY block startMins >= nightStartMins.\n'
                'Worker-enkent szamolja. Ha szam > max \u2192 penalty = tullepes.',
            params: [
              'maxNightShifts: Max ejszaka/ho (alap: 8, min: 0, max: 31)',
              'nightStartMins: Ejszaka hatara (alap: 1320 = 22:00)',
            ],
            scopeUsage: 'isWorkerInScope()',
            scopeAnomaly: 'Ejszaka = block START >= nightStartMins. Egy 20:00-08:00 muszak '
                'NEM szamit ejszakasnak ha nightStartMins=1320, mert start=1200 < 1320.\n'
                'Allitsd 1200-ra (20:00) ha a 20 oras kezdest is ejszakanak akarod.',
            example: 'nightStartMins=1320. "Nover ejszaka" start=1200 (20:00) \u2192 NEM ejszakas!\n'
                'Csak 22:00+ kezdesu oszlopok szamitanak.',
            isDayLocal: false,
            hasDelta: false,
            modes: 'penalty',
          ),

          _entry(
            name: 'Ejszaka utani reggeli tiltas',
            key: 'night_to_morning_ban',
            status: _Status.implemented,
            logic: 'Ket terkep:\n'
                '1. workerNightDays: worker azon napjai ahol a muszak KORAN ER VEGET (maxEnd <= nightEndBefore)\n'
                '2. workerMorningDays: worker azon napjai ahol KORAN KEZD (minStart < morningStartBefore)\n\n'
                'Ha tegnap "ejszaka" ES ma "reggel" \u2192 violation.',
            params: [
              'nightEndBefore: Ejszaka vege perc (alap: 360 = 06:00)',
              'morningStartBefore: Reggeli hatar perc (alap: 720 = 12:00)',
            ],
            scopeUsage: 'isWorkerInScope()',
            scopeAnomaly: '"Ejszaka" itt = KORAN VEGZODO muszak (pl. hajnali 6 elott). '
                'Ez MASKEPP definialja az ejszakat mint a night_shift_monthly_limit '
                '(az a start idot nezi, ez a befejezest)!',
            example: 'Anna tegnap 22:00-06:00 (maxEnd=360 <= 360) \u2192 ejszakas.\n'
                'Ma 08:00-kor kezd (480 < 720) \u2192 reggeles.\n'
                'Ejszaka utan reggel \u2192 violation.',
            isDayLocal: false,
            hasDelta: false,
            modes: 'penalty',
          ),

          _entry(
            name: 'Muszaksorrend tiltas',
            key: 'shift_sequence_ban',
            status: _Status.implemented,
            logic: 'Tiltott muszak-parok: [[shiftA, shiftB], ...].\n'
                'Ha i. napon worker parentShiftId==shiftA ES i+1. napon ==shiftB \u2192 violation.\n'
                'Csak 2 elemu sorozatokat kezel.',
            params: ['bannedSequences: Tiltott shift ID parok'],
            scopeUsage: 'isWorkerInScope()',
            scopeAnomaly: 'Csak 2 elemu sorozat. 3+ elemu NEM mukodik.',
            example: 'Tiltott: ["ejszaka", "reggel"]. Anna tegnap ejszakas, ma reggeles \u2192 violation.',
            isDayLocal: false,
            hasDelta: false,
            modes: 'penalty',
          ),

          _entry(
            name: 'Max tulora',
            key: 'max_overtime',
            status: _Status.implemented,
            logic: 'totalMins = havi osszes oszlop percben\n'
                'contractedMins = worker.maxMonthlyHours * 60\n'
                'overtime = max(0, totalMins - contractedMins)\n'
                'maxOT = worker.maxOvertimeHours * 60\n'
                'Ha overtime > maxOT \u2192 penalty = tullepes.',
            params: [],
            scopeUsage: 'isWorkerInScope()',
            scopeAnomaly: 'Parameterek a WORKER adatlapjarol jonnek, nem a constraint-bol.',
            example: 'Anna: 160h/ho, max 20h tulora. Havi ossz: 190h.\n'
                'OT=30h > 20h \u2192 penalty = 600 perc.',
            isDayLocal: false,
            hasDelta: false,
            modes: 'penalty',
          ),

          // ══════════════════════════════════════════════════════════════
          // PREFERENCE
          // ══════════════════════════════════════════════════════════════
          _section('Preferencia szabalyok', 'Worker kivanysagok. Reward/dual modban is hasznalhatok.'),

          _entry(
            name: 'Preferencia nap',
            key: 'green_day_preference',
            status: _Status.implemented,
            logic: 'Ha worker-nek preferencia (zold) kartya van egy napon DE nincs beosztva \u2192 violation.\n'
                'Penalty: workerCardConfigs sulyertek (alap: 1.0).\n'
                'calculateScore: basePenalty * (1.0 + sliderBoost).',
            params: [],
            scopeUsage: 'NEM hasznal SEMMILYEN scope helpert.',
            scopeAnomaly: 'Scope mezo teljesen figyelmen kivul marad. Mindig MINDEN workert vizsgalja.',
            example: 'Anna preferencia kartyat tett szerdara, de nincs beosztva \u2192 violation.',
            isDayLocal: false,
            hasDelta: true,
            modes: 'penalty / reward / dual',
          ),

          _entry(
            name: 'Muszak tipus preferencia',
            key: 'shift_type_preference',
            status: _Status.implemented,
            logic: 'Ha a worker parentShiftId-ja NINCS a preferalt shift listajaban \u2192 violation.',
            params: ['workerShiftPrefs: Worker \u2192 preferalt shift ID-k'],
            scopeUsage: 'NEM hasznal scope helpert.',
            scopeAnomaly: 'Scope NINCS HATASA.',
            example: 'Anna preferalja "nappal"-t. Be van osztva "ejszaka"-ra \u2192 violation.',
            isDayLocal: false,
            hasDelta: true,
            modes: 'penalty / reward / dual',
          ),

          // ══════════════════════════════════════════════════════════════
          // WORKER RELATIONS
          // ══════════════════════════════════════════════════════════════
          _section('Worker kapcsolatok', 'Parok, csapatok, minimum letszam.'),

          _entry(
            name: 'Dolgozo par tiltas',
            key: 'worker_pair_ban',
            status: _Status.implemented,
            logic: 'Ha MINDKET worker be van osztva ugyanarra a napra \u2192 violation.',
            params: ['pairs: Tiltott parok listaja'],
            scopeUsage: 'NEM hasznal scope helpert.',
            scopeAnomaly: 'NAP szintu, NEM muszak szintu! Ha Anna nappalos es Bela ejszakas '
                'ugyanazon a napon \u2192 MEGIS violation. perShift scope NEM szur.',
            example: 'Anna-Bela tiltott. Hetfon mindketto be van osztva (kulonbozo oszlopban) \u2192 violation.',
            isDayLocal: true,
            hasDelta: true,
            modes: 'penalty',
          ),

          _entry(
            name: 'Dolgozo par preferencia',
            key: 'worker_pair_preference',
            status: _Status.implemented,
            logic: 'Ha PONTOSAN EGY worker van beosztva a parbol (XOR) \u2192 violation.\n'
                'Mindketto vagy egyik sem = OK.',
            params: ['pairs: Preferalt parok'],
            scopeUsage: 'NEM hasznal scope helpert.',
            scopeAnomaly: 'NAP szintu. perShift NINCS HATASA.',
            example: 'Anna-Cili preferalt. Hetfon csak Anna van \u2192 violation.',
            isDayLocal: true,
            hasDelta: true,
            modes: 'penalty / reward / dual',
          ),

          _entry(
            name: 'Egyutt dolgozas',
            key: 'work_together',
            status: _Status.implemented,
            logic: 'Ha 0 < csoporttagok szama < minTogether \u2192 penalty = kulonbseg.\n'
                'Ha senki sincs beosztva (0) \u2192 OK.',
            params: ['workerIds: Csoporttagok', 'minTogether: Minimum (alap: 2)'],
            scopeUsage: 'NEM hasznal scope helpert.',
            scopeAnomaly: 'Scope NINCS HATASA.',
            example: 'workerIds=[Anna,Bela,Cili], min=2. Hetfon csak Anna \u2192 penalty = 1.',
            isDayLocal: true,
            hasDelta: true,
            modes: 'penalty',
          ),

          _entry(
            name: 'Minimum dolgozok',
            key: 'minimum_workers',
            status: _Status.implemented,
            logic: 'unitType + unitIds szures:\n'
                '  shift: col.parentShiftId \u2208 unitIds\n'
                '  skill: col.skillIds \u2229 unitIds \u2260 \u2205\n'
                '  role: block.roleId \u2208 unitIds\n\n'
                'filledCount = hany illeszkedobe van worker.\n'
                'Ha filledCount < minCount \u2192 penalty = kulonbseg.',
            params: ['minCount: Min dolgozok (alap: 2)', 'unitIds: Egyseg ID-k', 'unitType: shift/skill/role'],
            scopeUsage: 'Sajat szures (unitType+unitIds), NEM a scope rendszert hasznalja.',
            scopeAnomaly: 'A scope mezonek NINCS HATASA. A szures kizarolag a parameterekbol.',
            example: '"nappal_shift" min 3 worker. Hetfon 2 van kitoltve \u2192 penalty = 1.',
            isDayLocal: true,
            hasDelta: true,
            modes: 'penalty',
          ),

          // ══════════════════════════════════════════════════════════════
          // NOT IMPLEMENTED
          // ══════════════════════════════════════════════════════════════
          _section('Nem implementalt szabalyok', 'A wizard-ban megjelennek, de score-juk mindig 0.'),

          _todoSection('Elosztas (distribution)', [
            'even_hours \u2014 Egyenlo oraelosztas',
            'even_overtime \u2014 Egyenlo tulora elosztas',
            'global_overtime_limit \u2014 Globalis tulora korlat',
            'weekend_fairness \u2014 Hetvegi igazsagossag',
            'skill_rotation_balance \u2014 Keszseg rotacio',
            'weekly_hours_balance \u2014 Heti ora egyensuly',
            'consecutive_weekend_off \u2014 Egymas koveto hetvegek',
          ]),
          _todoSection('Layout', [
            'user_skill_lock \u2014 Keszseg rogzites',
            'user_worker_lock \u2014 Dolgozo rogzites',
            'column_continuity \u2014 Oszlop folyamatossag',
            'tag_chain_continuation \u2014 Tag lanc folytatas',
            'minimize_columns \u2014 Oszlopok minimalizalasa',
            'orphan_column_penalty \u2014 Arva oszlop buntetes',
            'column_gap_penalty \u2014 Oszlop hezag buntetes',
          ]),
          _todoSection('Korrotacio', ['rr_pattern \u2014 Korrotacio minta', 'rr_scope \u2014 Korrotacio hatokor']),
          _todoSection('Ujraoptimalizalas', ['minimize_changes \u2014 Valtozasok minimalizalasa']),

          // ══════════════════════════════════════════════════════════════
          // ANOMALIES
          // ══════════════════════════════════════════════════════════════
          _section('Anomaliak osszefoglalas', 'Scope/implementacios problemak.'),

          _anomalyCard('scopedColumns() es scopedDays() soha nincs hasznalva',
            'A constraint.dart-ban van komplex scope szuro logika, de egyetlen constraint sem hivja meg. '
            'Minden constraint MINDEN oszlopot/napot vegigjar.'),
          _anomalyCard('perTeam es perDayType scope soha nem ellenorzott',
            'Definialt enum ertekek, de semmilyen hatasa nincs beallitani oket.'),
          _anomalyCard('Preference es worker relation constraintek ignoraljak a scope-ot',
            'A scope mezo teljesen figyelmen kivul marad. Mindig minden workert vizsgaljak.'),
          _anomalyCard('Dolgozo par tiltas: nap szintu, nem muszak szintu',
            'Ha ket worker kulonbozo muszakban van ugyanazon a napon, az MEGIS violation.'),
          _anomalyCard('Ejszakai muszak: ket kulonbozo definicio',
            'night_shift_monthly_limit: ejszaka = block START >= nightStartMins\n'
            'night_to_morning_ban: ejszaka = block END <= nightEndBefore\n'
            'Ugyanaz a fogalom, maskepp szamolva.'),

    const SizedBox(height: 40),
  ];

  // ── Fundamental rule ──

  Widget _fundamentalRule() {
    return Container(
      margin: const EdgeInsets.only(bottom: 16),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        gradient: LinearGradient(colors: [AppColors.primary.withOpacity(0.08), AppColors.primaryEnd.withOpacity(0.08)]),
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppColors.primary.withOpacity(0.3)),
      ),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Icon(Icons.shield_outlined, size: 22, color: AppColors.primary),
          const SizedBox(width: 8),
          const Text('Az egyetlen fix szabaly', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: AppColors.text)),
        ]),
        const SizedBox(height: 10),
        const Text(
          'Egy worker egy napon belul csak 1 oszlopba oszthato be.',
          style: TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: AppColors.text, height: 1.5),
        ),
        const SizedBox(height: 8),
        const Text(
          'Ez az app es a solver egyetlen beepitett korlatozasa. Minden mas szabalyt a user hoz letre constraint-kent.',
          style: TextStyle(fontSize: 13, color: AppColors.textSecondary, height: 1.5),
        ),
        const SizedBox(height: 12),
        const Text('Reszletek:', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.text)),
        const SizedBox(height: 4),
        _bulletPoint('Egy "nap" = a napcellaban levo oszlop(ok) idosavja, nem feltetlen 0-24h'),
        _bulletPoint('Egy oszlop tobb skill-t tartalmazhat (multiskill oszlop: role vagy tag alapu)'),
        _bulletPoint('Ha a worker BARMELY skill-re nem kompetens az oszlopban, NEM oszthato be'),
        _bulletPoint('Az oszlop lehet atnyulo (pl. 20:00-08:00), ilyenkor a napcellahoz tartozik ahol indul'),
        _bulletPoint('Shift = gyujtomappa, csoportosit, a kiosztasi szabalyban irrelevans'),
        _bulletPoint('Role = multiskill oszlop: tobb skill egy oszlopban'),
        _bulletPoint('Tag = csoportosito cimke a skillekre, szinten irrelevans a kiosztasban'),
        const SizedBox(height: 12),
        Container(
          padding: const EdgeInsets.all(10),
          decoration: BoxDecoration(
            color: AppColors.surface,
            borderRadius: BorderRadius.circular(8),
          ),
          child: const Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('Pelda:', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: AppColors.primary)),
            SizedBox(height: 4),
            Text(
              'Hetfo: 3 oszlop letezik\n'
              '  P1: "Nover nappal" (08-20) \u2014 Anna\n'
              '  P2: "Nover ejszaka" (20-08) \u2014 Bela\n'
              '  P3: "Labor" (10-14) \u2014 ?\n\n'
              'Anna mar P1-ben van \u2192 P3-ba NEM oszthato (1 worker / 1 oszlop / nap).\n'
              'Cili nem kompetens "Labor" skillre \u2192 P3-ba NEM oszthato.\n'
              'Dani kompetens es nincs oszlopban \u2192 P3-ba oszthato.',
              style: TextStyle(fontSize: 12, fontFamily: 'monospace', height: 1.5, color: AppColors.text),
            ),
          ]),
        ),
      ]),
    );
  }

  Widget _bulletPoint(String text) => Padding(
    padding: const EdgeInsets.only(top: 3),
    child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
      const Text('\u2022 ', style: TextStyle(fontSize: 13, color: AppColors.primary)),
      Expanded(child: Text(text, style: const TextStyle(fontSize: 12, height: 1.4, color: AppColors.textSecondary))),
    ]),
  );

  // ── Building blocks ──

  Widget _section(String title, String subtitle) => Padding(
    padding: const EdgeInsets.only(top: 28, bottom: 8),
    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Text(title, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700, color: AppColors.text)),
      const SizedBox(height: 2),
      Text(subtitle, style: const TextStyle(fontSize: 12, color: AppColors.textSecondary, height: 1.4)),
      const SizedBox(height: 8),
      const Divider(height: 1),
    ]),
  );

  Widget _infoBox(String title, String body) => Container(
    margin: const EdgeInsets.only(bottom: 10),
    padding: const EdgeInsets.all(14),
    decoration: BoxDecoration(
      color: AppColors.primary.withOpacity(0.06),
      borderRadius: BorderRadius.circular(12),
      border: Border.all(color: AppColors.primary.withOpacity(0.2)),
    ),
    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Text(title, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: AppColors.primary)),
      const SizedBox(height: 6),
      Text(body, style: const TextStyle(fontSize: 12, height: 1.5, color: AppColors.text)),
    ]),
  );

  Widget _entry({
    required String name, required String key, required _Status status,
    required String logic, required List<String> params,
    required String scopeUsage, required String? scopeAnomaly,
    required String example, required bool isDayLocal, required bool hasDelta, required String modes,
  }) {
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: scopeAnomaly != null ? const Color(0xFFFFB74D) : AppColors.border),
      ),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Expanded(child: Text(name, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: AppColors.text))),
          if (isDayLocal) _tag('dayLocal', const Color(0xFF4CAF50)),
          if (hasDelta) _tag('delta', const Color(0xFF2196F3)),
        ]),
        Text(key, style: const TextStyle(fontSize: 10, fontFamily: 'monospace', color: AppColors.textSecondary)),
        Text('Modok: $modes', style: const TextStyle(fontSize: 10, color: AppColors.textSecondary)),
        const SizedBox(height: 8),
        const Text('Logika:', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: AppColors.text)),
        const SizedBox(height: 2),
        Text(logic, style: const TextStyle(fontSize: 12, height: 1.45, color: AppColors.textSecondary)),
        if (params.isNotEmpty) ...[
          const SizedBox(height: 8),
          const Text('Parameterek:', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: AppColors.text)),
          for (final p in params) Padding(padding: const EdgeInsets.only(left: 8, top: 2), child: Text('\u2022 $p', style: const TextStyle(fontSize: 12, color: AppColors.textSecondary))),
        ],
        const SizedBox(height: 8),
        const Text('Scope hasznalat:', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: AppColors.text)),
        const SizedBox(height: 2),
        Text(scopeUsage, style: const TextStyle(fontSize: 12, color: AppColors.textSecondary)),
        if (scopeAnomaly != null) ...[
          const SizedBox(height: 6),
          Container(
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(color: const Color(0xFFFFF3E0), borderRadius: BorderRadius.circular(8), border: Border.all(color: const Color(0xFFFFB74D).withOpacity(0.5))),
            child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              const Icon(Icons.warning_amber, size: 14, color: Color(0xFFFF9800)),
              const SizedBox(width: 6),
              Expanded(child: Text(scopeAnomaly, style: const TextStyle(fontSize: 11, height: 1.4, color: Color(0xFF795548)))),
            ]),
          ),
        ],
        const SizedBox(height: 8),
        Container(
          padding: const EdgeInsets.all(10),
          decoration: BoxDecoration(color: AppColors.primary.withOpacity(0.05), borderRadius: BorderRadius.circular(8)),
          child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Text('Pl: ', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: AppColors.primary)),
            Expanded(child: Text(example, style: const TextStyle(fontSize: 11, height: 1.4, color: AppColors.text))),
          ]),
        ),
      ]),
    );
  }

  Widget _tag(String label, Color color) => Container(
    margin: const EdgeInsets.only(left: 4),
    padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
    decoration: BoxDecoration(color: color.withOpacity(0.12), borderRadius: BorderRadius.circular(4)),
    child: Text(label, style: TextStyle(fontSize: 9, fontWeight: FontWeight.w600, color: color)),
  );

  Widget _todoSection(String title, List<String> items) => Container(
    margin: const EdgeInsets.only(bottom: 10),
    padding: const EdgeInsets.all(14),
    decoration: BoxDecoration(color: AppColors.surface, borderRadius: BorderRadius.circular(12), border: Border.all(color: AppColors.border)),
    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Row(children: [const Icon(Icons.hourglass_empty, size: 16, color: AppColors.textSecondary), const SizedBox(width: 6), Text(title, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: AppColors.text))]),
      const SizedBox(height: 6),
      for (final item in items) Padding(padding: const EdgeInsets.only(top: 2), child: Text('\u2022 $item', style: const TextStyle(fontSize: 12, color: AppColors.textSecondary))),
    ]),
  );

  Widget _anomalyCard(String title, String body) => Container(
    margin: const EdgeInsets.only(bottom: 10),
    padding: const EdgeInsets.all(14),
    decoration: BoxDecoration(color: const Color(0xFFFFF3E0), borderRadius: BorderRadius.circular(12), border: Border.all(color: const Color(0xFFFFB74D).withOpacity(0.5))),
    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Row(children: [const Icon(Icons.warning_amber, size: 16, color: Color(0xFFFF9800)), const SizedBox(width: 6), Expanded(child: Text(title, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: Color(0xFF795548))))]),
      const SizedBox(height: 6),
      Text(body, style: const TextStyle(fontSize: 12, height: 1.45, color: Color(0xFF795548))),
    ]),
  );
}

enum _Status { implemented, todo }
