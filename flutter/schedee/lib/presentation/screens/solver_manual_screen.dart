import 'package:flutter/material.dart';
import '../../core/theme/app_colors.dart';

class SolverManualScreen extends StatefulWidget {
  const SolverManualScreen({super.key});

  static void show(BuildContext context) {
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => const SolverManualScreen(),
      ),
    );
  }

  @override
  State<SolverManualScreen> createState() => _SolverManualScreenState();
}

class _SolverManualScreenState extends State<SolverManualScreen> {
  final PageController _pageController = PageController();
  final ValueNotifier<int> _currentPage = ValueNotifier(0);

  static const int _pageCount = 8;

  @override
  void dispose() {
    _pageController.dispose();
    _currentPage.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        title: const Text('Solver kézikönyv'),
        backgroundColor: AppColors.background,
        foregroundColor: AppColors.text,
        elevation: 0,
        scrolledUnderElevation: 0,
        surfaceTintColor: Colors.transparent,
        actions: [
          Padding(
            padding: const EdgeInsets.only(right: 12),
            child: Center(
              child: ValueListenableBuilder<int>(
                valueListenable: _currentPage,
                builder: (_, page, __) => Text(
                  '${page + 1} / $_pageCount',
                  style: const TextStyle(fontSize: 13, color: AppColors.textSecondary, fontWeight: FontWeight.w500),
                ),
              ),
            ),
          ),
        ],
      ),
      body: Column(
        children: [
          Expanded(
            child: PageView(
              controller: _pageController,
              onPageChanged: (i) => _currentPage.value = i,
              children: [
                _buildPage1Introduction(),
                _buildPage2Mode(),
                _buildPage3Heuristic(),
                _buildPage4LocalSearch(),
                _buildPage5Termination(),
                _buildPage6Moves(),
                _buildPage7Forager(),
                _buildPage8Feedback(),
              ],
            ),
          ),
          _buildPageIndicator(),
        ],
      ),
    );
  }

  // ══════════════════════════════════════════════════════════════════════════
  // Page indicator
  // ══════════════════════════════════════════════════════════════════════════

  Widget _buildPageIndicator() {
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 16),
      color: AppColors.background,
      child: SafeArea(
        top: false,
        child: ValueListenableBuilder<int>(
          valueListenable: _currentPage,
          builder: (_, page, __) => Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: List.generate(_pageCount, (i) {
              final isActive = i == page;
              return GestureDetector(
                onTap: () => _pageController.animateToPage(i, duration: const Duration(milliseconds: 300), curve: Curves.easeInOut),
                child: AnimatedContainer(
                  duration: const Duration(milliseconds: 200),
                  margin: const EdgeInsets.symmetric(horizontal: 4),
                  width: isActive ? 24 : 8,
                  height: 8,
                  decoration: BoxDecoration(
                    color: isActive ? AppColors.primary : AppColors.border,
                    borderRadius: BorderRadius.circular(4),
                  ),
                ),
              );
            }),
          ),
        ),
      ),
    );
  }

  // ══════════════════════════════════════════════════════════════════════════
  // Reusable building blocks
  // ══════════════════════════════════════════════════════════════════════════

  Widget _pageScaffold({required IconData icon, required String title, required List<Widget> children}) {
    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(20, 24, 20, 24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(children: [
            Container(
              width: 44, height: 44,
              decoration: BoxDecoration(
                gradient: const LinearGradient(colors: AppColors.brandGradient),
                borderRadius: BorderRadius.circular(12),
              ),
              child: Icon(icon, color: Colors.white, size: 24),
            ),
            const SizedBox(width: 14),
            Expanded(child: Text(title, style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w700, color: AppColors.text))),
          ]),
          const SizedBox(height: 20),
          ...children,
        ],
      ),
    );
  }

  Widget _body(String text) => Padding(
    padding: const EdgeInsets.only(bottom: 12),
    child: Text(text, style: const TextStyle(fontSize: 15, height: 1.55, color: AppColors.text)),
  );

  Widget _sub(String text) => Padding(
    padding: const EdgeInsets.only(top: 12, bottom: 6),
    child: Text(text, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w600, color: AppColors.text)),
  );

  Widget _card({required String title, required String body, IconData? icon, bool isDefault = false}) {
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: isDefault ? AppColors.primary.withOpacity(0.5) : AppColors.border, width: isDefault ? 1.5 : 1),
        boxShadow: [BoxShadow(color: Colors.black.withOpacity(0.03), blurRadius: 6, offset: const Offset(0, 2))],
      ),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          if (icon != null) ...[Icon(icon, size: 18, color: AppColors.primary), const SizedBox(width: 8)],
          Expanded(child: Row(children: [
            Flexible(child: Text(title, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: AppColors.text))),
            if (isDefault) ...[
              const SizedBox(width: 8),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                decoration: BoxDecoration(color: AppColors.primary.withOpacity(0.12), borderRadius: BorderRadius.circular(6)),
                child: const Text('alap', style: TextStyle(fontSize: 10, fontWeight: FontWeight.w600, color: AppColors.primary)),
              ),
            ],
          ])),
        ]),
        const SizedBox(height: 6),
        Text(body, style: const TextStyle(fontSize: 14, height: 1.5, color: AppColors.textSecondary)),
      ]),
    );
  }

  Widget _tip(String text) => Container(
    margin: const EdgeInsets.only(top: 6, bottom: 12),
    padding: const EdgeInsets.all(14),
    decoration: BoxDecoration(
      color: AppColors.primary.withOpacity(0.06),
      borderRadius: BorderRadius.circular(12),
      border: Border.all(color: AppColors.primary.withOpacity(0.2)),
    ),
    child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
      const Icon(Icons.lightbulb_outline, size: 18, color: AppColors.primary),
      const SizedBox(width: 10),
      Expanded(child: Text(text, style: const TextStyle(fontSize: 13, height: 1.5, color: AppColors.text))),
    ]),
  );

  Widget _stepItem(int n, String title, String desc) => Padding(
    padding: const EdgeInsets.only(bottom: 14),
    child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Container(
        width: 30, height: 30,
        decoration: BoxDecoration(gradient: const LinearGradient(colors: AppColors.brandGradient), borderRadius: BorderRadius.circular(15)),
        child: Center(child: Text('$n', style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: Colors.white))),
      ),
      const SizedBox(width: 12),
      Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(title, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: AppColors.text)),
        const SizedBox(height: 3),
        Text(desc, style: const TextStyle(fontSize: 14, height: 1.45, color: AppColors.textSecondary)),
      ])),
    ]),
  );

  // ── Visual diagram helpers ──

  Widget _workerAvatar(String name, Color color) => Column(
    mainAxisSize: MainAxisSize.min,
    children: [
      CircleAvatar(radius: 16, backgroundColor: color, child: Text(name[0], style: const TextStyle(color: Colors.white, fontSize: 13, fontWeight: FontWeight.w700))),
      const SizedBox(height: 2),
      Text(name, style: const TextStyle(fontSize: 9, color: AppColors.textSecondary)),
    ],
  );

  Widget _miniSchedule({required String label, required List<List<String?>> grid, required List<String> days, required List<Color> workerColors}) {
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: AppColors.border),
      ),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(label, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: AppColors.textSecondary)),
        const SizedBox(height: 8),
        Table(
          border: TableBorder.all(color: AppColors.border.withOpacity(0.5), width: 0.5),
          columnWidths: {0: const FixedColumnWidth(36)},
          children: [
            // Header
            TableRow(children: [
              const SizedBox(height: 24),
              for (var i = 0; i < (grid.isEmpty ? 0 : grid[0].length); i++)
                Container(
                  height: 24,
                  alignment: Alignment.center,
                  color: AppColors.background,
                  child: Text('P${i + 1}', style: const TextStyle(fontSize: 9, fontWeight: FontWeight.w600, color: AppColors.textSecondary)),
                ),
            ]),
            // Rows
            for (var r = 0; r < days.length; r++)
              TableRow(children: [
                Container(
                  height: 28,
                  alignment: Alignment.center,
                  color: AppColors.background,
                  child: Text(days[r], style: const TextStyle(fontSize: 9, fontWeight: FontWeight.w600, color: AppColors.textSecondary)),
                ),
                for (var c = 0; c < grid[r].length; c++)
                  Container(
                    height: 28,
                    alignment: Alignment.center,
                    color: grid[r][c] != null
                        ? workerColors[grid[r][c]!.codeUnitAt(0) % workerColors.length].withOpacity(0.15)
                        : null,
                    child: grid[r][c] != null
                        ? Text(grid[r][c]!, style: TextStyle(fontSize: 10, fontWeight: FontWeight.w600, color: workerColors[grid[r][c]!.codeUnitAt(0) % workerColors.length]))
                        : const Text('-', style: TextStyle(fontSize: 10, color: AppColors.border)),
                  ),
              ]),
          ],
        ),
      ]),
    );
  }

  Widget _beforeAfter({required String beforeLabel, required String afterLabel, required Widget before, required Widget after}) {
    return Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Expanded(child: Column(children: [
        Text(beforeLabel, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: Color(0xFFFF6B6B))),
        const SizedBox(height: 4),
        before,
      ])),
      const Padding(
        padding: EdgeInsets.only(top: 30),
        child: Icon(Icons.arrow_forward, size: 20, color: AppColors.primary),
      ),
      Expanded(child: Column(children: [
        Text(afterLabel, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: Color(0xFF4CAF50))),
        const SizedBox(height: 4),
        after,
      ])),
    ]);
  }

  static const _wColors = [Color(0xFFE57373), Color(0xFF64B5F6), Color(0xFF81C784), Color(0xFFFFB74D)];

  // ══════════════════════════════════════════════════════════════════════════
  // Page 1: Introduction
  // ══════════════════════════════════════════════════════════════════════════

  Widget _buildPage1Introduction() {
    return _pageScaffold(
      icon: Icons.auto_awesome,
      title: 'Mi az a Solver?',
      children: [
        _body('A solver egy optimalizaló algoritmus, ami automatikusan kiosztja a munkavállalókat a pozíciókba a szabályaid alapján.'),
        _sub('Példa: 3 nap, 2 pozíció, 4 worker'),
        Row(mainAxisAlignment: MainAxisAlignment.spaceEvenly, children: [
          _workerAvatar('Anna', _wColors[0]),
          _workerAvatar('Béla', _wColors[1]),
          _workerAvatar('Cili', _wColors[2]),
          _workerAvatar('Dani', _wColors[3]),
        ]),
        const SizedBox(height: 12),
        _miniSchedule(
          label: 'Solver nélkül (kézi)',
          days: ['H', 'K', 'Sz'],
          grid: [['Anna', 'Anna'], ['Anna', null], ['Béla', null]],
          workerColors: _wColors,
        ),
        _miniSchedule(
          label: 'Solver eredmény (optimalizált)',
          days: ['H', 'K', 'Sz'],
          grid: [['Anna', 'Béla'], ['Cili', 'Dani'], ['Anna', 'Cili']],
          workerColors: _wColors,
        ),
        _tip('A solver figyelembe veszi a kompetenciákat, pihenőidőt, max órákat, preferenciákat — mindent ami szabályként be van állítva.'),
        _sub('Hogyan működik? 3 lépés'),
        _stepItem(1, 'Construction Heuristic', 'Felépíti a kiinduló beosztást. A nehéz pozíciókat tölti ki először (ahol kevés kompetens worker van).'),
        _stepItem(2, 'Local Search', 'A kiinduló beosztást ezer+ lépésben javítgatja: cserélget, mozgat, és mindig a jobb megoldást tartja meg.'),
        _stepItem(3, 'Eredmény', 'Megkapod az optimalizált beosztást. Átnézed, elfogadod vagy elutasítod.'),
      ],
    );
  }

  // ══════════════════════════════════════════════════════════════════════════
  // Page 2: Mode
  // ══════════════════════════════════════════════════════════════════════════

  Widget _buildPage2Mode() {
    return _pageScaffold(
      icon: Icons.tune,
      title: 'Mód',
      children: [
        _body('A solver két különböző módban tud dolgozni.'),
        _card(
          title: 'Havi (Monthly)',
          icon: Icons.calendar_month,
          body: 'Az egész hónapot a nulláról optimalizálja.',
        ),
        _miniSchedule(
          label: 'Havi mód: mindent a nulláról épít',
          days: ['H', 'K', 'Sz', 'Cs', 'P'],
          grid: [
            ['?', '?'], ['?', '?'], ['?', '?'], ['?', '?'], ['?', '?'],
          ],
          workerColors: _wColors,
        ),
        _body('Használd ha: új hónapot kezdesz, nincs meglévő beosztás.'),
        const SizedBox(height: 8),
        _card(
          title: 'Napi (Daily) — Újraoptimalizálás',
          icon: Icons.today,
          body: 'Megtartja a meglévő beosztást és a lehető legkevesebb változtatást teszi.',
        ),
        _beforeAfter(
          beforeLabel: 'Meglévő (Anna beteg)',
          afterLabel: 'Újraoptimalizált',
          before: _miniSchedule(
            label: '',
            days: ['H', 'K'],
            grid: [['Anna', 'Béla'], ['Anna', 'Cili']],
            workerColors: _wColors,
          ),
          after: _miniSchedule(
            label: '',
            days: ['H', 'K'],
            grid: [['Dani', 'Béla'], ['Dani', 'Cili']],
            workerColors: _wColors,
          ),
        ),
        _body('Anna helyett Dani kerül be — a többi változatlan marad.'),
        _tip('Havi mód = teljes újraépítés.\nNapi mód = minimális javítás (pl. betegség, csere).'),
      ],
    );
  }

  // ══════════════════════════════════════════════════════════════════════════
  // Page 3: Construction Heuristic
  // ══════════════════════════════════════════════════════════════════════════

  Widget _buildPage3Heuristic() {
    return _pageScaffold(
      icon: Icons.construction,
      title: 'Construction Heuristic',
      children: [
        _body('Az első lépés — felépíti a kiinduló beosztást. Ez határozza meg a keresés startpontját.'),
        _sub('Példa: FFD vs Weakest Fit'),
        _body('3 pozíció, ahol P1-hez csak Anna kompetens, P2-P3-hoz mindenki:'),
        _miniSchedule(
          label: 'FFD: nehéz pozíciót (P1) tölti ki először',
          days: ['H'],
          grid: [['Anna', 'Béla', 'Cili']],
          workerColors: _wColors,
        ),
        _body('P1 = Anna (ő az egyetlen kompetens), P2-P3 = a többiek.'),
        _miniSchedule(
          label: 'Weakest Fit: legkevésbé terheltet választja',
          days: ['H', 'K'],
          grid: [['Anna', 'Béla', 'Cili'], ['Dani', 'Anna', 'Béla']],
          workerColors: _wColors,
        ),
        _body('Mindig azt választja akinek a legkevesebb órája van eddig — egyenletes elosztás.'),
        const SizedBox(height: 8),
        _card(title: 'FFD (First Fit Decreasing)', icon: Icons.sort,
          body: 'Nehéz pozíciókat először. Ha egy pozícióhoz csak 1 worker kompetens, azt tölti ki legelőször. Biztosítja, hogy a szűk keresztmetszetek megoldódnak.'),
        _card(title: 'Weakest Fit', icon: Icons.balance,
          body: 'Mindig a legkevésbé terhelt workert választja. Eredmény: egyenletes munkaterhelés.'),
        _card(title: 'Strongest Fit', icon: Icons.emoji_events,
          body: 'Minden pozícióra kipróbálja az összes workert és a legjobb score-t adót választja. Lassabb, de pontosabb.'),
        _card(title: 'Regret-based', icon: Icons.priority_high,
          body: 'Ahol a legjobb és a 2. legjobb opció között nagy a különbség, ott dönt először. Ha egy pozícióhoz csak 1 jó worker van, azt tölti ki elsőnek.'),
        _card(title: 'Combined (FFD + Weakest)', icon: Icons.join_full, isDefault: true,
          body: 'Pozíciókat nehézség szerint rendezi (FFD), de a worker választásnál a legkevésbé terheltet választja (Weakest). Legjobb kompromisszum.'),
        _tip('Ha nem tudod melyiket válaszd, maradj a Combined-nél.'),
      ],
    );
  }

  // ══════════════════════════════════════════════════════════════════════════
  // Page 4: Local Search
  // ══════════════════════════════════════════════════════════════════════════

  Widget _buildPage4LocalSearch() {
    return _pageScaffold(
      icon: Icons.search,
      title: 'Local Search (Acceptor)',
      children: [
        _body('A második lépés — a kiinduló beosztást javítja ezer+ lépésben. Minden lépésben megpróbál egy kis változtatást, és megnézi javult-e.'),
        _sub('Analógia: hegymászás ködben'),
        Container(
          margin: const EdgeInsets.only(bottom: 16),
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: AppColors.surface,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: AppColors.border),
          ),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            // Visual mountain with stuck point
            const SizedBox(height: 8),
            Center(child: Text(
              '        /\\\n'
              '       /  \\\n'
              '      /    \\       /\\\n'
              '  HC>/      \\     /  \\\n'
              '    /        \\   /    \\\n'
              '   /          \\_/     SA>',
              style: TextStyle(fontSize: 11, fontFamily: 'monospace', color: AppColors.text, height: 1.3),
            )),
            const SizedBox(height: 8),
            const Text('HC = beragadt a helyi csúcson', style: TextStyle(fontSize: 11, color: Color(0xFFFF6B6B))),
            const Text('SA = levonult a völgybe és megtalálta a magasabb csúcsot', style: TextStyle(fontSize: 11, color: Color(0xFF4CAF50))),
          ]),
        ),
        _card(title: 'Hill Climbing', icon: Icons.trending_up,
          body: 'Csak javító lépéseket fogad el — soha nem romlik a beosztás. Gyors, de beragadhat lokális optimumba.\n\nPélda: ha Anna↔Béla csere rosszabb lenne, nem csinálja meg, de lehet hogy Anna↔Cili↔Béla lánc-csere jobb lenne amit HC sosem talál meg.'),
        _card(title: 'Simulated Annealing', icon: Icons.whatshot, isDefault: true,
          body: 'Néha elfogad rosszabb lépéseket is, hogy kiszabaduljon. Az elején gyakrabban (magas hőmérséklet), később ritkábban (lehűl).\n\nPélda: 40%-os eséllyel elfogad egy kicsit rosszabb beosztást, hátha utána jobb irányba tud lépni.'),
        _sub('SA paraméterek'),
        _body('Kezdő hőmérséklet: Magasabb = több kockázat az elején. Ajánlott: 0.5-2.0'),
        _body('Hűtési ráta: Mennyire fokozatosan hűl le.\n'
            '  \u2022 0.9 = agresszív (gyorsan lehűl, kevesebb felfedezés)\n'
            '  \u2022 0.999 = fokozatos (sokáig meleg, alaposabb keresés)\n'
            '  \u2022 0.9999 = nagyon lassú (nagyon alapos, de lassú konvergencia)'),
        _card(title: 'Tabu Search', icon: Icons.do_not_disturb,
          body: 'Megjegyzi az utolsó N lépést és tiltja, hogy visszacsinálja őket. Mindig új irányba keres.\n\nPélda: ha épp Anna→P1-be tette, 7 lépésig nem teheti vissza.'),
        _card(title: 'Late Acceptance', icon: Icons.history,
          body: 'Összehasonlítja a mostani lépést N lépéssel ezelőttivel. Ha jobb mint ami N lépéssel ezelőtt volt, elfogadja.\n\nPélda: queue=400 → "a mostani beosztás jobb mint ami 400 lépéssel ezelőtt volt? Ha igen, OK."'),
        _card(title: 'Great Deluge', icon: Icons.water,
          body: 'Egy vízszintet állít be. Csak vízszint feletti megoldásokat fogad el. A vízszint lassan emelkedik → egyre szigorúbb.\n\nPélda: vízszint=-100 → elfogad mindent -100 felett. Később -50, -20, -5...'),
        _tip('Simulated Annealing a legjobb általános választás. Hill Climbing gyors de beragad. Tabu/Late/Deluge speciális esetekre.'),
      ],
    );
  }

  // ══════════════════════════════════════════════════════════════════════════
  // Page 5: Termination
  // ══════════════════════════════════════════════════════════════════════════

  Widget _buildPage5Termination() {
    return _pageScaffold(
      icon: Icons.timer,
      title: 'Leállási feltétel',
      children: [
        _body('Meghatározza mikor álljon le a solver. Ha a score eléri a 0-t (tökéletes), automatikusan megáll.'),
        _card(title: 'Időlimit', icon: Icons.access_time, isDefault: true,
          body: 'N másodpercig fut, aztán megáll.\n\n'
              '\u2022 5s — teszteléshez, kis problémákhoz\n'
              '\u2022 30s — normál használat (4 worker, 31 nap)\n'
              '\u2022 60s — közepes (10-15 worker)\n'
              '\u2022 120s — komplex (20+ worker, sok szabály)'),
        _sub('Mennyit javít az idő?'),
        Container(
          margin: const EdgeInsets.only(bottom: 12),
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(color: AppColors.surface, borderRadius: BorderRadius.circular(12), border: Border.all(color: AppColors.border)),
          child: const Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('Score javulás az idő függvényében:', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: AppColors.textSecondary)),
            SizedBox(height: 8),
            Text(
              ' 5s  ████████░░░░░░░░░░░░  score: -450\n'
              '10s  ████████████░░░░░░░░  score: -280\n'
              '30s  ████████████████░░░░  score: -120\n'
              '60s  ██████████████████░░  score:  -45\n'
              '120s ████████████████████  score:  -12',
              style: TextStyle(fontSize: 11, fontFamily: 'monospace', height: 1.6, color: AppColors.text),
            ),
          ]),
        ),
        _body('A javulás logaritmikus — az első 30s adja a legtöbb javulást, utána egyre lassabb.'),
        _card(title: 'Lépésszám', icon: Icons.repeat, body: 'Maximum N lépés után megáll. Hasznos ha fix számú lépést akarsz.'),
        _card(title: 'Score cél', icon: Icons.flag, body: 'Ha eléri a beállított score-t, azonnal megáll. Pl: "állj le ha a score eléri a -10-et".'),
        _card(title: 'Kézi', icon: Icons.pan_tool, body: 'Te állítod le. A solver addig fut amíg meg nem nyomod a leállítás gombot.'),
        _card(title: 'Összetett (OR)', icon: Icons.merge_type, body: 'Több feltétel együtt — bármelyik teljesülésekor megáll. Pl: "60s VAGY score=0".'),
        _tip('30s a legtöbb esetben elég. Ha a score nem javul tovább (a PERF logban látod), nem érdemes tovább várni.'),
      ],
    );
  }

  // ══════════════════════════════════════════════════════════════════════════
  // Page 6: Move types
  // ══════════════════════════════════════════════════════════════════════════

  Widget _buildPage6Moves() {
    return _pageScaffold(
      icon: Icons.swap_horiz,
      title: 'Move típusok',
      children: [
        _body('A solver "lépésekben" gondolkodik. Minden lépés egy kis változtatás. A move típus meghatározza MILYEN változtatást próbál.'),
        _sub('ChangeMove — worker csere'),
        _beforeAfter(
          beforeLabel: 'Előtte',
          afterLabel: 'Utána',
          before: _miniSchedule(label: '', days: ['H'], grid: [['Anna', 'Béla']], workerColors: _wColors),
          after: _miniSchedule(label: '', days: ['H'], grid: [['Cili', 'Béla']], workerColors: _wColors),
        ),
        _body('P1-ben Anna helyett Cili. A legegyszerűbb és leggyakoribb lépés.'),
        _sub('SwapMove — két worker helycseréje'),
        _beforeAfter(
          beforeLabel: 'Előtte',
          afterLabel: 'Utána',
          before: _miniSchedule(label: '', days: ['H', 'K'], grid: [['Anna', null], [null, 'Béla']], workerColors: _wColors),
          after: _miniSchedule(label: '', days: ['H', 'K'], grid: [['Béla', null], [null, 'Anna']], workerColors: _wColors),
        ),
        _body('Anna (hétfő) és Béla (kedd) helyet cserélnek — akár különböző napokon is.'),
        _sub('PillarMove — több napos egyszerre csere'),
        _beforeAfter(
          beforeLabel: 'Előtte',
          afterLabel: 'Utána',
          before: _miniSchedule(label: '', days: ['H', 'K', 'Sz'], grid: [['Anna'], ['Anna'], ['Anna']], workerColors: _wColors),
          after: _miniSchedule(label: '', days: ['H', 'K', 'Sz'], grid: [['Béla'], ['Béla'], ['Béla']], workerColors: _wColors),
        ),
        _body('Anna H-K-Sz éjszakáját egyszerre cseréli Bélára. Egy lépésben 3 nap.'),
        _sub('MultiDayMove — komplex több napos csere'),
        _body('Több pozíció, több nap, több worker egyszerre. A legkomplexebb — lassú, de néha ez talál megoldást amit a többi nem.'),
        _tip('Mindig hagyd bekapcsolva: ChangeMove + SwapMove.\nPillarMove + MultiDayMove csak komplex beosztásoknál kell.'),
      ],
    );
  }

  // ══════════════════════════════════════════════════════════════════════════
  // Page 7: Forager
  // ══════════════════════════════════════════════════════════════════════════

  Widget _buildPage7Forager() {
    return _pageScaffold(
      icon: Icons.explore,
      title: 'Forager',
      children: [
        _body('A forager dönti el, hány lehetséges lépést próbáljon ki mielőtt a legjobbat választja.'),
        _sub('Best of Accepted vs First Accepted'),
        Container(
          margin: const EdgeInsets.only(bottom: 12),
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(color: AppColors.surface, borderRadius: BorderRadius.circular(12), border: Border.all(color: AppColors.border)),
          child: const Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('Best of Accepted (alapos):', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.text)),
            SizedBox(height: 4),
            Text(
              'Lépés 1: score -120 (elfogad)\n'
              'Lépés 2: score -115 (elfogad, jobb!)\n'
              'Lépés 3: score -118 (elfogad)\n'
              '→ Lépés 2-t választja (-115)',
              style: TextStyle(fontSize: 12, height: 1.5, fontFamily: 'monospace', color: AppColors.textSecondary),
            ),
            SizedBox(height: 12),
            Text('First Accepted (gyors):', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.text)),
            SizedBox(height: 4),
            Text(
              'Lépés 1: score -120 (elfogad)\n'
              '→ Azonnal végrehajtja (-120)',
              style: TextStyle(fontSize: 12, height: 1.5, fontFamily: 'monospace', color: AppColors.textSecondary),
            ),
          ]),
        ),
        _card(title: 'Best of Accepted', icon: Icons.star,
          body: 'Az összes elfogadott lépés közül a legjobbat választja. Alaposabb, jobb eredmény, de lassabb.'),
        _card(title: 'First Accepted', icon: Icons.bolt, isDefault: true,
          body: 'Az első elfogadott lépést azonnal végrehajtja. 3-5x gyorsabb, sok step/sec. Weben ez az ajánlott mert itt nincs multi-thread.'),
        _sub('Accepted Count Limit'),
        _body('Maximum ennyi elfogadott lépést értékel ki (Best of Accepted módban).\n\n'
            '\u2022 200 — gyors, kevésbé alapos\n'
            '\u2022 800 — normál (alapértelmezett)\n'
            '\u2022 2000 — nagyon alapos, lassú'),
        _tip('Weben a First Accepted a legjobb választás — 60K+ step/30s.\nBest of Accepted natív APK-ban éri meg.'),
      ],
    );
  }

  // ══════════════════════════════════════════════════════════════════════════
  // Page 8: Feedback & Other
  // ══════════════════════════════════════════════════════════════════════════

  Widget _buildPage8Feedback() {
    return _pageScaffold(
      icon: Icons.settings,
      title: 'Feedback és egyéb',
      children: [
        _sub('Feedback intervallum'),
        _body('Milyen gyakran frissüljön a kijelzőn a solver állapota.'),
        _body('\u2022 100-200ms — élő folyamat látható\n'
            '\u2022 500ms — normál (ajánlott)\n'
            '\u2022 1000ms+ — maximális teljesítmény'),
        _sub('Részletesség'),
        _card(title: 'Minimális', icon: Icons.remove,
          body: 'Csak score + idő. A leggyorsabb — nincs solution klónozás.'),
        _card(title: 'Részletes', icon: Icons.list,
          body: 'Score + szabálysértések. Hasznos ha tudni akarod MELYIK szabály nem teljesül.'),
        _card(title: 'Teljes', icon: Icons.grid_on,
          body: 'Mindent mutat + élő beosztás. Leglassabb, mert minden feedback-nél klónozza a teljes megoldást.'),
        _sub('Random seed'),
        _body('Bekapcsolva: mindig ugyanazt az eredményt adja ugyanazzal az inputtal. Teszteléshez és hibakereséshez hasznos.'),
        _sub('Debug Console'),
        _body('A solver futás közben részletes logot ír a Debug Console-ba:\n\n'
            '\u2022 CONFIG: a tényleges beállítások\n'
            '\u2022 PERF: step idő, eval/step, acceptance rate\n'
            '\u2022 CONSTRAINTS: melyik szabályok aktívak\n\n'
            'Elérhető: Settings fogaskerék → Debug Console'),
        _sub('Benchmark'),
        _body('A Motor beállítások alján a "Benchmark" gomb 5 másodperces tesztet futtat minden acceptor típusra, és összehasonlítja az eredményeket a Debug Console-ban.'),
        const SizedBox(height: 16),
        Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            gradient: LinearGradient(colors: [AppColors.primary.withOpacity(0.08), AppColors.primaryEnd.withOpacity(0.08)]),
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: AppColors.primary.withOpacity(0.2)),
          ),
          child: const Column(children: [
            Icon(Icons.check_circle_outline, size: 32, color: AppColors.primary),
            SizedBox(height: 10),
            Text('Készen állsz!', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w700, color: AppColors.text)),
            SizedBox(height: 6),
            Text(
              'Ha bizonytalan vagy, használd az alapértelmezett értékeket — azok a legtöbb esetben jó eredményt adnak.',
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 14, height: 1.5, color: AppColors.textSecondary),
            ),
          ]),
        ),
      ],
    );
  }
}
