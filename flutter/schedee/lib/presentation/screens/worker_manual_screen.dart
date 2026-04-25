import 'package:flutter/material.dart';
import '../../core/theme/app_colors.dart';

class WorkerManualScreen extends StatelessWidget {
  const WorkerManualScreen({super.key});

  static void show(BuildContext context) {
    Navigator.of(context).push(
      MaterialPageRoute(builder: (_) => const WorkerManualScreen()),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        title: const Text('Munkavallalok'),
        backgroundColor: AppColors.background,
        foregroundColor: AppColors.text,
        elevation: 0,
        scrolledUnderElevation: 0,
        surfaceTintColor: Colors.transparent,
      ),
      body: ListView.builder(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 40),
        itemCount: _sections.length,
        itemBuilder: (ctx, i) => _sections[i],
      ),
    );
  }

  List<Widget> get _sections => [
    // ═══════ WHAT IS A WORKER ═══════
    _HeroCard(title: 'Mi az a worker?', body: 'Egy munkavallaló akit be tudsz osztani a naptar oszlopaiba. '
        'Minden worker-nek van neve, szine, kompetenciai es munkaido beallitasai.'),

    const _SectionTitle('Worker kartya'),
    const _WorkerCardDiagram(),

    // ═══════ PROPERTIES ═══════
    const _SectionTitle('Worker tulajdonsagok'),
    const _PropCard(title: 'Nev', icon: Icons.person, body: 'Keresztnev + csaladnev. Mindketto opcionalis.'),
    const _PropCard(title: 'Avatar', icon: Icons.face, body: 'Szin (gradient) + ikon. Vagy foto (base64 URL).'),
    const _PropCard(title: 'Kompetenciak', icon: Icons.star,
        body: 'Mely skill-ekhez ert a worker. A solver CSAK olyan oszlopba osztja be, '
            'ahol a worker MINDEN szukseges skillel rendelkezik.'),
    const _CompetencyDiagram(),
    const _PropCard(title: 'Havi max orak', icon: Icons.access_time,
        body: 'Max havi munkaora (alap: 160h). A max_overtime constraint ehhez viszonyit.'),
    const _PropCard(title: 'Szabadsag arany', icon: Icons.beach_access,
        body: 'Szazalekos ertek (0-100%). Jelenleg informativ, a solver nem hasznalja kozvetlenul.'),
    const _PropCard(title: 'Tulora', icon: Icons.more_time,
        body: 'Ha engedelyezett: max tulora oraszam. Pl. 20h = a 160h folott max 20h tulorat kaphat.'),

    // ═══════ TEAMS ═══════
    const _SectionTitle('Csapatok (Team)'),
    _HeroCard(title: 'Mi az a Team?', body: 'Vizualis csoportosito container. NINCS logikai szerepe a beosztasban '
        'vagy a solverben. Kizarolag a worker kartya szekcioban rendez.'),
    const _TeamDiagram(),

    const _SectionTitle('Team muveletek'),
    const _OpRow(op: 'Worker \u2192 Worker', desc: 'Ket csapat nelkulit egymasra huzod \u2192 uj csapat (nev + szin).'),
    const _OpRow(op: 'Worker \u2192 Team', desc: 'Workert radobod egy csapatra \u2192 belekerül.'),
    const _OpRow(op: 'Worker kihuzas', desc: 'Csapatbol kihuzod \u2192 csapat nelkuli. 0-1 tag marad \u2192 csapat feloszlik.'),
    const _OpRow(op: 'Csapat szerk.', desc: 'Long press a csapat fejlecen \u2192 nev/szin modositas vagy torles.'),

    // ═══════ MANUAL ASSIGNMENT ═══════
    const _SectionTitle('Kezzi beosztas'),
    _HeroCard(title: 'Hogyan oszd be?', body: 'A worker kartyat a bottom card-bol (alul) long press + drag \u2192 naptar oszlopra.'),
    const _DragDropDiagram(),

    const _SectionTitle('Nezeti modok'),
    const _ViewRow(mode: 'Dots', desc: 'Havi naptar pontokkal. Attekinteshez, nem beosztashoz.'),
    const _ViewRow(mode: 'List', desc: 'Tabla: X=workerek, Y=napok. Oszlopokra huzhatod a workert.'),
    const _ViewRow(mode: 'Kanban', desc: 'Napi nezet: oszlopok kartyakent. Worker avatart kozvetlenul radobhatod.'),
    const _ViewRow(mode: 'Worker', desc: 'Worker-kozpontu: egy worker osszes napja. Drag-drop az oszlopokra.'),

    // ═══════ SOLVER ═══════
    const _SectionTitle('Solver es workerek'),
    const _SolverFlowDiagram(),

    // ═══════ FIELD TABLE ═══════
    const _SectionTitle('Worker mezok'),
    const _FieldTable(),
    const SizedBox(height: 40),
  ];
}

// ─── Hero card ─────────────────────────────────────────────────────────────
class _HeroCard extends StatelessWidget {
  final String title, body;
  const _HeroCard({required this.title, required this.body});
  @override
  Widget build(BuildContext context) => Container(
    margin: const EdgeInsets.only(bottom: 16),
    padding: const EdgeInsets.all(16),
    decoration: BoxDecoration(
      gradient: LinearGradient(colors: [AppColors.primary.withOpacity(0.08), AppColors.primaryEnd.withOpacity(0.08)]),
      borderRadius: BorderRadius.circular(14),
      border: Border.all(color: AppColors.primary.withOpacity(0.3)),
    ),
    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Text(title, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: AppColors.text)),
      const SizedBox(height: 8),
      Text(body, style: const TextStyle(fontSize: 13, height: 1.55, color: AppColors.textSecondary)),
    ]),
  );
}

// ─── Section title ─────────────────────────────────────────────────────────
class _SectionTitle extends StatelessWidget {
  final String title;
  const _SectionTitle(this.title);
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: 24, bottom: 8),
    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Text(title, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700, color: AppColors.text)),
      const SizedBox(height: 6), const Divider(height: 1),
    ]),
  );
}

// ─── Prop card ─────────────────────────────────────────────────────────────
class _PropCard extends StatelessWidget {
  final String title, body;
  final IconData icon;
  const _PropCard({required this.title, required this.icon, required this.body});
  @override
  Widget build(BuildContext context) => Container(
    margin: const EdgeInsets.only(bottom: 10),
    padding: const EdgeInsets.all(14),
    decoration: BoxDecoration(color: AppColors.surface, borderRadius: BorderRadius.circular(12), border: Border.all(color: AppColors.border)),
    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Row(children: [Icon(icon, size: 18, color: AppColors.primary), const SizedBox(width: 8),
        Text(title, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: AppColors.text))]),
      const SizedBox(height: 6),
      Text(body, style: const TextStyle(fontSize: 12, height: 1.5, color: AppColors.textSecondary)),
    ]),
  );
}

// ─── Op row ────────────────────────────────────────────────────────────────
class _OpRow extends StatelessWidget {
  final String op, desc;
  const _OpRow({required this.op, required this.desc});
  @override
  Widget build(BuildContext context) => Container(
    margin: const EdgeInsets.only(bottom: 8),
    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
    decoration: BoxDecoration(color: AppColors.surface, borderRadius: BorderRadius.circular(10), border: Border.all(color: AppColors.border)),
    child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
      SizedBox(width: 100, child: Text(op, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.primary))),
      Expanded(child: Text(desc, style: const TextStyle(fontSize: 12, height: 1.4, color: AppColors.textSecondary))),
    ]),
  );
}

// ─── View row ──────────────────────────────────────────────────────────────
class _ViewRow extends StatelessWidget {
  final String mode, desc;
  const _ViewRow({required this.mode, required this.desc});
  @override
  Widget build(BuildContext context) => Container(
    margin: const EdgeInsets.only(bottom: 8),
    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
    decoration: BoxDecoration(color: AppColors.surface, borderRadius: BorderRadius.circular(10), border: Border.all(color: AppColors.border)),
    child: Row(children: [
      Container(padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
        decoration: BoxDecoration(color: AppColors.primary.withOpacity(0.1), borderRadius: BorderRadius.circular(6)),
        child: Text(mode, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: AppColors.primary))),
      const SizedBox(width: 10),
      Expanded(child: Text(desc, style: const TextStyle(fontSize: 12, color: AppColors.textSecondary))),
    ]),
  );
}

// ─── Worker avatar helper ──────────────────────────────────────────────────
class _Av extends StatelessWidget {
  final String label;
  final Color color;
  final double size;
  const _Av(this.label, this.color, {this.size = 36});
  @override
  Widget build(BuildContext context) => Column(mainAxisSize: MainAxisSize.min, children: [
    CircleAvatar(radius: size / 2, backgroundColor: color,
      child: Icon(Icons.person, size: size * 0.5, color: Colors.white)),
    const SizedBox(height: 3),
    Text(label, style: const TextStyle(fontSize: 9, color: AppColors.textSecondary)),
  ]);
}

// ═══════════════════════════════════════════════════════════════════════════
// GRAPHIC DIAGRAMS
// ═══════════════════════════════════════════════════════════════════════════

// ─── Worker card diagram ───────────────────────────────────────────────────
class _WorkerCardDiagram extends StatelessWidget {
  const _WorkerCardDiagram();
  @override
  Widget build(BuildContext context) => Container(
    margin: const EdgeInsets.only(bottom: 16),
    child: Row(children: [
      // Mock worker card
      Container(
        width: 120, padding: const EdgeInsets.all(10),
        decoration: BoxDecoration(color: AppColors.surface, borderRadius: BorderRadius.circular(12),
          border: Border.all(color: AppColors.border),
          boxShadow: [BoxShadow(color: Colors.black.withOpacity(0.05), blurRadius: 6, offset: const Offset(0, 2))]),
        child: Column(children: [
          Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
            Icon(Icons.drag_indicator, size: 12, color: Colors.grey[300]),
            Icon(Icons.edit_outlined, size: 12, color: Colors.grey[300]),
          ]),
          const SizedBox(height: 4),
          CircleAvatar(radius: 28, backgroundColor: Color(0xFFFF9800),
            child: const Icon(Icons.person, size: 28, color: Colors.white)),
          const SizedBox(height: 6),
          const Text('Kiss Anna', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600)),
          const SizedBox(height: 4),
          Row(mainAxisAlignment: MainAxisAlignment.center, children: [
            Container(width: 8, height: 8, decoration: const BoxDecoration(shape: BoxShape.circle, color: Color(0xFFE57373))),
            const SizedBox(width: 3),
            Container(width: 8, height: 8, decoration: const BoxDecoration(shape: BoxShape.circle, color: Color(0xFF64B5F6))),
          ]),
        ]),
      ),
      const SizedBox(width: 16),
      // Labels
      Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        _label(Icons.drag_indicator, 'Drag handle — huzd at masik csapatba'),
        _label(Icons.edit_outlined, 'Szerkesztes \u2192 worker beallitasok'),
        _label(Icons.person, 'Avatar — szin + ikon (vagy foto)'),
        _label(Icons.circle, 'Kompetencia pontok — szines skill jelzok'),
      ])),
    ]),
  );

  static Widget _label(IconData icon, String text) => Padding(
    padding: const EdgeInsets.only(bottom: 6),
    child: Row(children: [
      Icon(icon, size: 14, color: AppColors.primary),
      const SizedBox(width: 6),
      Expanded(child: Text(text, style: const TextStyle(fontSize: 11, color: AppColors.textSecondary, height: 1.3))),
    ]),
  );
}

// ─── Competency check diagram ──────────────────────────────────────────────
class _CompetencyDiagram extends StatelessWidget {
  const _CompetencyDiagram();
  @override
  Widget build(BuildContext context) => Container(
    margin: const EdgeInsets.only(bottom: 12),
    padding: const EdgeInsets.all(14),
    decoration: BoxDecoration(color: AppColors.surface, borderRadius: BorderRadius.circular(12), border: Border.all(color: AppColors.border)),
    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      const Text('Kompetencia check pelda', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.text)),
      const SizedBox(height: 8),
      // Column header
      Container(
        padding: const EdgeInsets.all(8),
        decoration: BoxDecoration(color: const Color(0xFFE3F2FD), borderRadius: BorderRadius.circular(8)),
        child: const Row(children: [
          Icon(Icons.view_column, size: 16, color: Color(0xFF1976D2)),
          SizedBox(width: 6),
          Text('Oszlop: Nover + Labor', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: Color(0xFF1976D2))),
          Spacer(),
          Text('Kell: {Nover, Labor}', style: TextStyle(fontSize: 10, color: Color(0xFF1976D2))),
        ]),
      ),
      const SizedBox(height: 10),
      // Workers
      _compRow(const _Av('Anna', Color(0xFFFF9800), size: 28), '{Nover, Labor}', true),
      _compRow(const _Av('Bela', Color(0xFF64B5F6), size: 28), '{Nover}', false),
      _compRow(const _Av('Cili', Color(0xFF81C784), size: 28), '{Labor}', false),
    ]),
  );

  static Widget _compRow(Widget av, String skills, bool ok) => Padding(
    padding: const EdgeInsets.only(bottom: 6),
    child: Row(children: [
      SizedBox(width: 50, child: av),
      const SizedBox(width: 8),
      Expanded(child: Text(skills, style: const TextStyle(fontSize: 11, fontFamily: 'monospace', color: AppColors.textSecondary))),
      Icon(ok ? Icons.check_circle : Icons.cancel, size: 18, color: ok ? const Color(0xFF4CAF50) : const Color(0xFFE57373)),
      const SizedBox(width: 4),
      Text(ok ? 'OK' : 'Nem', style: TextStyle(fontSize: 10, fontWeight: FontWeight.w600, color: ok ? const Color(0xFF4CAF50) : const Color(0xFFE57373))),
    ]),
  );
}

// ─── Team diagram ──────────────────────────────────────────────────────────
class _TeamDiagram extends StatelessWidget {
  const _TeamDiagram();
  @override
  Widget build(BuildContext context) => Container(
    margin: const EdgeInsets.only(bottom: 12),
    padding: const EdgeInsets.all(14),
    decoration: BoxDecoration(color: AppColors.surface, borderRadius: BorderRadius.circular(12), border: Border.all(color: AppColors.border)),
    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      // Team 1
      _teamBox('Nappali csapat', const Color(0xFFFF9800), [
        const _Av('Anna', Color(0xFFFF9800), size: 32),
        const _Av('Bela', Color(0xFF64B5F6), size: 32),
        const _Av('Cili', Color(0xFF81C784), size: 32),
      ]),
      const SizedBox(height: 8),
      // Team 2
      _teamBox('Ejszakai csapat', const Color(0xFF7C4DFF), [
        const _Av('Dani', Color(0xFFFFB74D), size: 32),
        const _Av('Edit', Color(0xFFE57373), size: 32),
      ]),
      const SizedBox(height: 8),
      // No team
      const Text('Csapat nelkul:', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: AppColors.textSecondary)),
      const SizedBox(height: 4),
      const Row(children: [_Av('Feri', Color(0xFF4FC3F7), size: 32), SizedBox(width: 12), _Av('Gizi', Color(0xFFAED581), size: 32)]),
      const SizedBox(height: 10),
      // Warning
      Container(
        padding: const EdgeInsets.all(8),
        decoration: BoxDecoration(color: const Color(0xFFFFF8E1), borderRadius: BorderRadius.circular(8)),
        child: const Row(children: [
          Icon(Icons.info_outline, size: 14, color: Color(0xFFFF9800)),
          SizedBox(width: 6),
          Expanded(child: Text('A csapat NEM jelent muszak-beosztast! Anna a "Nappali"-ban attol meg beoszthato ejszakara.',
              style: TextStyle(fontSize: 11, color: Color(0xFF795548)))),
        ]),
      ),
    ]),
  );

  static Widget _teamBox(String name, Color color, List<Widget> members) => Container(
    padding: const EdgeInsets.all(10),
    decoration: BoxDecoration(
      borderRadius: BorderRadius.circular(10),
      border: Border.all(color: color.withOpacity(0.4)),
      color: color.withOpacity(0.05),
    ),
    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Row(children: [
        Icon(Icons.folder_outlined, size: 14, color: color),
        const SizedBox(width: 4),
        Text(name, style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: color)),
      ]),
      const SizedBox(height: 8),
      Row(children: members.map((m) => Padding(padding: const EdgeInsets.only(right: 12), child: m)).toList()),
    ]),
  );
}

// ─── Drag-drop diagram ─────────────────────────────────────────────────────
class _DragDropDiagram extends StatelessWidget {
  const _DragDropDiagram();
  @override
  Widget build(BuildContext context) => Container(
    margin: const EdgeInsets.only(bottom: 12),
    padding: const EdgeInsets.all(14),
    decoration: BoxDecoration(color: AppColors.surface, borderRadius: BorderRadius.circular(12), border: Border.all(color: AppColors.border)),
    child: Column(children: [
      // Bottom card
      Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
        decoration: BoxDecoration(color: AppColors.background, borderRadius: BorderRadius.circular(10), border: Border.all(color: AppColors.border)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Text('Bottom card', style: TextStyle(fontSize: 9, color: AppColors.textSecondary)),
          const SizedBox(height: 4),
          Row(children: [
            Container(padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
              decoration: BoxDecoration(color: const Color(0xFFFF9800).withOpacity(0.15), borderRadius: BorderRadius.circular(6), border: Border.all(color: const Color(0xFFFF9800), width: 1.5)),
              child: const Row(mainAxisSize: MainAxisSize.min, children: [
                Icon(Icons.person, size: 14, color: Color(0xFFFF9800)),
                SizedBox(width: 4),
                Text('Anna', style: TextStyle(fontSize: 10, fontWeight: FontWeight.w600, color: Color(0xFFFF9800))),
              ])),
            const SizedBox(width: 6),
            _miniWorker('Bela', const Color(0xFF64B5F6)),
            const SizedBox(width: 6),
            _miniWorker('Cili', const Color(0xFF81C784)),
          ]),
        ]),
      ),
      const SizedBox(height: 6),
      const Icon(Icons.arrow_downward, size: 20, color: AppColors.primary),
      const Text('long press + drag', style: TextStyle(fontSize: 9, color: AppColors.primary)),
      const SizedBox(height: 6),
      // Calendar column
      Container(
        width: 100, padding: const EdgeInsets.all(8),
        decoration: BoxDecoration(color: const Color(0xFFE8F5E9), borderRadius: BorderRadius.circular(10), border: Border.all(color: const Color(0xFF4CAF50).withOpacity(0.5))),
        child: Column(children: [
          const Text('Nover nappal', style: TextStyle(fontSize: 10, fontWeight: FontWeight.w600, color: Color(0xFF2E7D32))),
          const Text('08:00-20:00', style: TextStyle(fontSize: 9, color: Color(0xFF4CAF50))),
          const SizedBox(height: 6),
          CircleAvatar(radius: 14, backgroundColor: const Color(0xFFFF9800),
            child: const Icon(Icons.person, size: 14, color: Colors.white)),
          const SizedBox(height: 2),
          const Text('Anna', style: TextStyle(fontSize: 9, fontWeight: FontWeight.w600)),
        ]),
      ),
    ]),
  );

  static Widget _miniWorker(String name, Color color) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
    decoration: BoxDecoration(color: color.withOpacity(0.1), borderRadius: BorderRadius.circular(6)),
    child: Row(mainAxisSize: MainAxisSize.min, children: [
      Icon(Icons.person, size: 14, color: color),
      const SizedBox(width: 4),
      Text(name, style: TextStyle(fontSize: 10, color: color)),
    ]),
  );
}

// ─── Solver flow diagram ───────────────────────────────────────────────────
class _SolverFlowDiagram extends StatelessWidget {
  const _SolverFlowDiagram();
  @override
  Widget build(BuildContext context) => Container(
    margin: const EdgeInsets.only(bottom: 12),
    padding: const EdgeInsets.all(14),
    decoration: BoxDecoration(color: AppColors.surface, borderRadius: BorderRadius.circular(12), border: Border.all(color: AppColors.border)),
    child: Column(children: [
      // Input
      _flowBox('Solver input', const Color(0xFF1976D2), [
        'Workers: [Anna, Bela, Cili, Dani]',
        'Oszlopok: 31 nap x N oszlop',
        'Constraints: user szabalyok',
      ]),
      const Icon(Icons.arrow_downward, size: 18, color: AppColors.textSecondary),
      const SizedBox(height: 4),
      // Fix rule
      Container(
        width: double.infinity, padding: const EdgeInsets.all(8),
        decoration: BoxDecoration(color: AppColors.primary.withOpacity(0.08), borderRadius: BorderRadius.circular(8),
          border: Border.all(color: AppColors.primary.withOpacity(0.3))),
        child: const Row(mainAxisAlignment: MainAxisAlignment.center, children: [
          Icon(Icons.shield_outlined, size: 14, color: AppColors.primary),
          SizedBox(width: 6),
          Text('1 worker / 1 oszlop / nap + kompetencia', style: TextStyle(fontSize: 10, fontWeight: FontWeight.w600, color: AppColors.primary)),
        ]),
      ),
      const SizedBox(height: 4),
      const Icon(Icons.arrow_downward, size: 18, color: AppColors.textSecondary),
      const SizedBox(height: 4),
      // Steps
      _flowStep('1', 'Heuristic', 'Kiindulo beosztas epites'),
      _flowStep('2', 'Local Search', 'Javitgatas (1000+ lepes)'),
      const SizedBox(height: 4),
      const Icon(Icons.arrow_downward, size: 18, color: AppColors.textSecondary),
      const SizedBox(height: 4),
      // Output
      _flowBox('Eredmeny', const Color(0xFF4CAF50), ['Optimalizalt beosztas', 'Elfogad / Elutasit']),
    ]),
  );

  static Widget _flowBox(String title, Color color, List<String> items) => Container(
    width: double.infinity, margin: const EdgeInsets.only(bottom: 4), padding: const EdgeInsets.all(10),
    decoration: BoxDecoration(color: color.withOpacity(0.08), borderRadius: BorderRadius.circular(8), border: Border.all(color: color.withOpacity(0.3))),
    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Text(title, style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: color)),
      ...items.map((i) => Text('\u2022 $i', style: const TextStyle(fontSize: 10, color: AppColors.textSecondary))),
    ]),
  );

  static Widget _flowStep(String n, String title, String desc) => Padding(
    padding: const EdgeInsets.only(bottom: 4),
    child: Row(children: [
      CircleAvatar(radius: 12, backgroundColor: AppColors.primary,
        child: Text(n, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: Colors.white))),
      const SizedBox(width: 8),
      Text(title, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.text)),
      const SizedBox(width: 6),
      Expanded(child: Text(desc, style: const TextStyle(fontSize: 11, color: AppColors.textSecondary))),
    ]),
  );
}

// ─── Field table ───────────────────────────────────────────────────────────
class _FieldTable extends StatelessWidget {
  const _FieldTable();
  static const _rows = [
    ['Mezo', 'Tipus', 'Alap', 'Hasznalja'],
    ['firstName', 'String?', '-', 'Megjelenes'],
    ['lastName', 'String?', '-', 'Megjelenes'],
    ['colorSlot', 'int', '0', 'Avatar szin'],
    ['iconSlot', 'int', '1', 'Avatar ikon'],
    ['competencyIds', 'List', '[]', 'Solver + UI szures'],
    ['maxMonthlyHours', 'int', '160', 'max_overtime'],
    ['vacationPct', 'double', '1.0', 'Informativ'],
    ['overtimeAllowed', 'bool', 'false', 'max_overtime'],
    ['maxOvertimeHours', 'int', '0', 'max_overtime'],
  ];
  @override
  Widget build(BuildContext context) => Container(
    decoration: BoxDecoration(color: AppColors.surface, borderRadius: BorderRadius.circular(12), border: Border.all(color: AppColors.border)),
    clipBehavior: Clip.antiAlias,
    child: Table(
      border: TableBorder.symmetric(inside: BorderSide(color: AppColors.border.withOpacity(0.5), width: 0.5)),
      columnWidths: const {0: FlexColumnWidth(2.2), 1: FlexColumnWidth(1.3), 2: FlexColumnWidth(1), 3: FlexColumnWidth(2.2)},
      children: _rows.asMap().entries.map((e) {
        final h = e.key == 0;
        return TableRow(
          decoration: h ? BoxDecoration(color: AppColors.background) : null,
          children: e.value.map((c) => Padding(
            padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 5),
            child: Text(c, style: TextStyle(fontSize: 10, fontWeight: h ? FontWeight.w600 : FontWeight.normal,
                fontFamily: h ? null : 'monospace', color: h ? AppColors.text : AppColors.textSecondary)),
          )).toList(),
        );
      }).toList(),
    ),
  );
}
