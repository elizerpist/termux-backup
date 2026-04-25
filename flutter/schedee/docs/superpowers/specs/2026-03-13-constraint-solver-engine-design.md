# Constraint Solver Engine Design

> **[2026-03-24 UPDATE]** A "Sárga nap elkerülés" constraint törölve. DayCard rendszer 2 típusra egyszerűsödött (green/red). A yellow típus és yellow_day_avoidance constraint megszűnt.

**Date:** 2026-03-13
**Status:** Draft

---

## 1. Áttekintés

A Schedee constraint solver egy OptaPlanner-inspirált, Schedee-specifikus heurisztikus motor, ami Dart isolate-ban fut a device-on (offline képes). Két fő feladatot lát el egyszerre:

1. **Skill placement** — skill-ek oszlopokba rendezése (lockolt elemek kivételével)
2. **Worker assignment** — worker-ek optimális beosztása oszlopokhoz

A motor két fázisban dolgozik:
- **Construction Heuristic** — kezdeti megoldás felépítése (First Fit Decreasing + Weakest Fit)
- **Local Search** — iteratív javítás cserékkel (Simulated Annealing, Tabu Search, Late Acceptance)

Két spec fázisban épül:
- **B spec (lite)** — teljes működő motor, időkorláttal
- **C spec (teljes)** — ráépül a B-re, bővített move-ok, acceptor-ok, user-controlled futásidő

---

## 2. Solver módok

### 2.1 Havi mód
- Az egész hónapot egyben optimalizálja
- Globálisan látja az összes napot, workert, constraint-et
- Alkalmas: havi beosztás generálása nulláról

### 2.2 Napi mód (újraoldás)
- Az egész hónapot látja, de a célja a **minimális változtatás**
- Plusz constraint: **Minimális beavatkozás** — minden módosítás az eredeti beosztáshoz képest penalty-t kap
- Alkalmas: betegség, váratlan kiesés kezelése
- Példa: Worker lebetegszik 1-én → a solver lehet hogy csak 1 cserét csinál (akár a 31-ei napot érinti), nem írja újra az egész hónapot

---

## 3. Solver kiindulási állapot

```
Solver input:
  ├── Lockolt oszlopok (Daily Breakdown-ban szerkesztett)
  │     → Érintetlenül átveszi (skill + worker fix, -∞ súly)
  ├── Nem lockolt napok
  │     → Unit-ok (shift/role/skill) már a napokon vannak
  │     → Az oszlopokat a solver számolja újra
  └── Solver feladata:
        1. Oszlopok felépítése (skill placement) a nem lockolt napokon
        2. Worker-ek beosztása az összes nem lockolt oszlopba
        3. Constraint-ek optimalizálása
```

---

## 4. Lock rendszer

### Lock gomb (Daily Breakdown-ban, oszloponként)

**Lock BE + van worker:**
- Skill elrendezés: -∞ (abszolút fix)
- Worker: -∞ (abszolút fix)

**Lock BE + nincs worker:**
- Skill elrendezés: -∞ (abszolút fix)
- Worker-t a solver szabadon oszthat ide

**Lock KI:**
- Skill elrendezés: constraint súly dönt (User skill lock constraint)
- Worker: constraint súly dönt (User worker lock constraint)

A User skill lock és User worker lock két külön constraint, mindkettő saját súllyal. A user a constraint listában pozícionálja és csúszkával állítja az intenzitásukat.

---

## 5. Solver fázisok

### 5.1 Construction Heuristic (1. fázis)

Felépíti a kezdeti megoldást nulláról:

1. **Oszlopok rendezése nehézség szerint** — ahol kevés kompetens worker van, azt csinálja először (First Fit Decreasing)
2. **Worker választás** — mindig a legkevésbé leterhelt kompetens workert választja (Weakest Fit)
3. Egyszer fut végig, minden oszlop kap egy workert (vagy üresen marad ha nincs kompetens)

Eredmény: működő de nem optimális havi beosztás.

### 5.2 Local Search (2. fázis)

Iteratívan javítja a kezdeti megoldást cserékkel:

1. Move kiválasztása (pl. Worker A hétfő col2 → col3)
2. Score kiszámítása (delta-alapú)
3. Acceptor dönt: elfogadja vagy visszavonja
4. Legjobb megoldás megjegyzése (deep copy)
5. Ismétlés

**Move típusok:**

| Move | Mit csinál | Spec |
|------|-----------|------|
| ChangeMove | Worker áthelyezés egy oszlopba | B |
| SwapMove | Két worker megcserélése | B |
| PillarMove | Több nap egyszerre cserélése | C |
| Multi-day move | Összetett többnapos csere | C |

**Acceptor típusok:**

| Acceptor | Viselkedés | Spec |
|----------|-----------|------|
| Simulated Annealing | Eleinte rosszabb cserét is elfogad, később egyre kevesebbet | B |
| Tabu Search | Tiltólistán tartja a közelmúlt cseréit, elkerüli a körbejárást | C |
| Late Acceptance | Összehasonlítja az N lépéssel korábbi score-ral | C |

### 5.3 Legjobb megoldás megjegyzése

A solver közben rosszabb cseréket is elfogadhat (Simulated Annealing). Ezért folyamatosan tárolja az eddigi legjobb megoldást deep copy-val. A Schedee solution mérete kicsi (~150-250 objektum), a deep copy olcsó.

```
Csere #1: score -50 → -45  → Új legjobb! → MENTÉS (deep copy)
Csere #2: score -45 → -47  → Elfogadva (SA), de nem legjobb
Csere #3: score -47 → -40  → Új legjobb! → MENTÉS (deep copy)
Csere #4: score -40 → -55  → Elfogadva (SA), de nem legjobb
...
Vége → visszaadja a -40-es mentést
```

---

## 6. Score engine

### 6.1 Delta-alapú számítás

Minden move után csak az érintett constraint-eket számolja újra, csak az érintett napokon/workereknél:

```
Move: Anna hétfő col2 → Béla hétfő col2

Újraszámolandó:
  ✓ Anna heti/havi óraszáma
  ✓ Béla heti/havi óraszáma
  ✓ Hétfő col2 competency check
  ✓ Anna/Béla szomszédos napjai (pihenőidő)

Kihagyható:
  ✗ Többi worker
  ✗ Többi nap nem érintett oszlopai
  ✗ Nem érintett constraint-ek
```

Teljes újraszámítás: ~10.000 kiértékelés/move
Delta: ~20 kiértékelés/move (500x gyorsabb)

### 6.2 Score struktúra

Nem fix Hard/Medium/Soft hierarchia. A score a constraint lista pozíciójából és csúszkájából számítódik:

```
Score = Σ (pozíció_súly + csúszka_boost) × sértések_száma

pozíció_súly: lépték 5 (1. pozíció = 100, 2. = 95, 3. = 90, ...)
csúszka_boost: 0.00 – 4.99 (user állítja)
```

**Pozíció = abszolút prioritás.** A csúszka soha nem írja felül a pozíció sorrendet:
- 1. pozíció min (100.00) > 2. pozíció max (99.99) — mindig

**Csúszka = finomhangolás csoporton belül.** Csoporton belüli elemek azonos pozíciós súlyt kapnak, a csúszka differenciál közöttük.

**Tiebreaker:** azonos score esetén a listában feljebb lévő constraint nyer.

---

## 7. Motor beállítások menü (user customizálható)

### UI elhelyezés

- **Engine beállítások** (solver motor konfigurálás) → **Header Card fogaskerék dropdown**
- **Constraint szabályok** (constraint lista, varázsló, szabálycsomagok) → **Expanded Bottom Card automatizálás szekció**

### Engine beállítások (Header Card → fogaskerék dropdown)

A user a következőket szabadon állíthatja:

```
Motor beállítások (fogaskerék):
  ├── Mód: Lite (időkorlát) / Teljes (kézi leállítás)
  ├── Időkorlát (ha lite): pl. 5 / 10 / 30 / 60 mp
  ├── Score számítás:
  │     ├── Construction Heuristic: Teljes / Delta
  │     └── Local Search: Teljes / Delta
  ├── Construction Heuristic: First Fit Decreasing / Weakest Fit / kombinált
  ├── Acceptor: Simulated Annealing / Tabu Search / Late Acceptance
  ├── Move típusok: ChangeMove / SwapMove / PillarMove
  └── Hatókör: Havi / Napi
```

Mind a 4 score számítás kombináció elérhető:
1. Construction: Teljes + Local Search: Teljes
2. Construction: Teljes + Local Search: Delta
3. Construction: Delta + Local Search: Teljes
4. Construction: Delta + Local Search: Delta

### Constraint szabályok (Expanded Bottom Card → automatizálás szekció)

```
Automatizálás szekció:
  ├── Constraint lista (flat lista, drag-and-drop rendezés)
  ├── FAB gomb → Constraint varázsló
  ├── Szabálycsomagok: mentés / betöltés
  └── Solver indítás gomb
```

---

## 8. Constraint rendszer

### 8.1 Constraint lista

Flat lista ahol vegyesen vannak **csoportok** és **egyedi constraint-ek**:

```
1. ┌ Group "Kötelező" ──────────────────────┐
   │  Szabadság blokkolás     [csúszka: 80%] │
   │  Táppénz blokkolás       [csúszka: 80%] │  ← egyenrangúak
   │  No time overlap         [csúszka: 100%]│
   └─────────────────────────────────────────┘
2. Zöld nap preferencia        [csúszka: 60%] ← egyedi
3. ┌ Group "Pihenőidő" ────────────────────┐
   │  Kötelező pihenőidő 8h   [csúszka: 80%] │  ← egyenrangúak
   │  Éjszaka utáni rest 11h  [csúszka: 100%]│
   └─────────────────────────────────────────┘
4. Max consecutive days 5       [csúszka: 60%] ← egyedi
5. Weekend fairness             [csúszka: 40%] ← egyedi
```

Szabályok:
- Feljebb = erősebb prioritás
- Csoporton belül egyenrangúak (azonos pozíciós súly, de csúszkájuk különbözhet)
- User szabadon húzogat: fel/le, csoportba/csoportból

### 8.2 Constraint súlyozás

Kettős rendszer:

- **Pozíció** = ABSZOLÚT PRIORITÁS (mi fontosabb mint mi) — automatikusan generált súly a lista pozícióból (lépték 5: 100, 95, 90...)
- **Csúszka** = INTENZITÁS finomhangolás (mennyire büntessen egy sértés) — user állítja (0.00–4.99 boost)

A csúszka **soha nem írja felül** a pozíció sorrendet. A pozíció a domináns, a csúszka csak azonos pozíción belül (csoport) differenciál.

**Tiebreaker:** azonos score esetén a listában feljebb lévő constraint nyer.

Alapból automatikus súlyozás, haladó user felülírhatja kézi számmal.

### 8.3 Nem változtatható constraint típusok

Bizonyos constraint típusok (pl. kötelező pihenőidő) létrehozás után:
- Paraméterei beállíthatók (8h, 11h, stb.)
- Csúszka állítható
- Törölhető
- **Pozíció FIX: mindig a lista tetején, egyenrangúak egymással**

Változtatható típusok szabadon mozgathatók a listában.

### 8.4 Constraint létrehozás (varázsló)

Alapjáraton 0 constraint van. FAB gomb → varázsló → típus kiválasztás → típusnak megfelelő beállítások → hatály (mire terjed ki) → mentés.

Ugyanabból a típusból több is létrehozható (pl. 2 különböző pihenőidő szabály különböző paraméterekkel).

### 8.5 Round-Robin mint constraint

Az RR nem speciális rendszer, hanem egy **pontozható constraint** a listában:
- Súlya/pozíciója határozza meg mennyire erős
- Ha erősebb constraint ellentmond (pl. competency), a solver feladhatja az RR-t azon a napon
- User állítja a súlyát — magas = szinte mindig érvényesül, alacsony = könnyen felülírható

---

## 9. Constraint típusok teljes lista

### Nem változtatható típusok (fix pozíció, lista tetején)

| Típus | Leírás | Paraméterek |
|-------|--------|-------------|
| Kötelező pihenőidő | Shift/skill után N óra pihenő | Óraszám, mely shift-ek/skill-ek után, mely workerekre |
| No time overlap | Két skill nem lehet ugyanabban az oszlopban ha átfedik egymást | — |
| Szabadság blokkolás | Piros napon nem osztható be | — |
| Táppénz blokkolás | Táppénzes napon nem osztható be | — |

### Változtatható típusok (szabadon rendezhető)

**Munkaidő:**

| Típus | Leírás | Paraméterek |
|-------|--------|-------------|
| Max napi műszakhossz | Worker napi oszlopa ne legyen N óránál hosszabb | Max óraszám |
| Max egymást követő napok | Ne dolgozzon N napnál többet egymás után | Max napok |
| Heti pihenőnap garancia | Legyen legalább 1 pihenőnap 7 napos ablakban | — |
| Éjszakás műszak havi limit | Max N éjszakás műszak havonta | Max szám, mely skill-ek számítanak éjszakásnak |
| Éjszaka→reggel tiltás | Éjszakás után másnap reggeli ne legyen | Mely skill-ek éjszakás, mely skill-ek reggeli |
| Műszak típus sorrend tiltás | Bizonyos műszakok nem követhetik egymást | Mely párok tiltottak |

**Elosztás:**

| Típus | Leírás | Paraméterek |
|-------|--------|-------------|
| Egyenlő óraelosztás | Havi rendes órák egyenletesen elosztva | — |
| Egyenlő túlóraelosztás | Túlórák egyenletesen elosztva | — |
| Hétvégi egyenlőség | Hétvégi műszakok egyenletesen elosztva | — |
| Skill rotáció egyensúly | Ne csinálja mindig ugyanazt a skill-t | Mely skill-ekre vonatkozik |
| Heti óraszám egyensúly | Ne legyen egy hét 50h és egy másik 20h | — |
| Egymást követő hétvége mentesség | Ne dolgozzon 2+ hétvégén egymás után | Max egymást követő hétvégék |

**Preferencia:**

| Típus | Leírás | Paraméterek |
|-------|--------|-------------|
| Zöld nap preferencia | Zöld napon lehetőleg beosztva | — |
| Sárga nap elkerülés | Sárga napon lehetőleg ne legyen beosztva | — |
| Műszak típus preferencia | Worker preferált műszak típusai | Worker, műszak típus |

**Worker kapcsolatok:**

| Típus | Leírás | Paraméterek |
|-------|--------|-------------|
| Worker párosítás tiltás | X és Y soha ne dolgozzon egy napon | Worker páros |
| Worker párosítás preferencia | X és Y lehetőleg egy napon dolgozzon | Worker páros |
| Együtt dolgozás (team) | N worker lehetőleg ugyanazon a napon | Worker lista |
| Minimum worker létszám | Legalább N worker betöltve a scope-ban | Minimum szám, scope (unit hierarchia) |

**Layout:**

| Típus | Leírás | Paraméterek |
|-------|--------|-------------|
| User skill lock | Ragaszkodás a user által beállított skill elrendezéshez | — |
| User worker lock | Ragaszkodás a user által beállított worker-hez | — |
| Column continuity | Oszlopon belül ne legyen időbeli gap | — |
| Tag chain continuation | Tag lánc ne szakadjon meg | — |
| Minimális oszlopszám | Minél kevesebb oszlop (= kevesebb worker) | — |
| Árva oszlop büntetés | 1 skill-es oszlop kerülése ha beolvasztható | — |
| Oszlop gap büntetés | Üresjárat büntetése oszlopon belül | — |

**Round-Robin:**

| Típus | Leírás | Paraméterek |
|-------|--------|-------------|
| RR pattern | Tag cserék definiálása | Mely tagek cserélődnek (pl. tag1 ↔ tag2) |
| RR scope | Rotáció gyakorisága | perSlot / perDay / perWeek |

**Napi újraoldás:**

| Típus | Leírás | Paraméterek |
|-------|--------|-------------|
| Minimális beavatkozás | Minél kevesebb változtatás az eredeti beosztáshoz képest | — |

---

## 10. Szabálycsomagok

Nevesített constraint-készletek mentése és betöltése:
- A user összeállítja a constraint listát (típusok, sorrend, csoportok, csúszkák, paraméterek)
- Elmenti néven (pl. "Kórházi alap", "Nyári minimál", "Strict")
- Később betöltheti és alkalmazhatja havi vagy napi szinten
- Több szabálycsomag is létezhet párhuzamosan

---

## 11. Constraint patternek (később definiálandó)

A pattern menüben 3 féle pattern lesz:
1. **Worker nap-szín pattern** — zöld/piros/sárga/táppénz mintázatok
2. **Unit layout pattern** — shift/skill elrendezési minták
3. **Automatizálási pattern** — automatizálási listák

Részletek később kerülnek definiálásra.

---

## 12. Worker napszínek

| Szín | Jelentés | Constraint hatás |
|------|----------|-----------------|
| Piros | Szabadság (tervezett) | Nem változtatható constraint: nem osztható be |
| Táppénz | Betegszabadság | Nem változtatható constraint: nem osztható be |
| Sárga | Szabadnap preferencia | Változtatható constraint: kerülendő |
| Zöld | Preferált munkanap | Változtatható constraint: előnyben |
| Nincs szín | Normál | Semleges, beosztható |

A piros és táppénz között a fő különbség statisztikai: a riportokban külön jelennek meg.

---

## 13. Preview mód

### Solver output

A solver eredménye egy **javaslat**, nem íródik azonnal az adatbázisba.

### Toggle

Lebegő toggle gomb: **[Jelenlegi ↔ Javasolt]**
- Minden view működik preview-ban (Shift/List/Kanban/Worker)
- A user szabadon váltogat a két állapot között
- Úgy böngészheti a javaslatot mintha már éles lenne

### Szerkeszthető preview

A user a preview-ban módosíthat is:
- Worker cserélés
- Skill mozgatás
- Oszlop szerkesztés
- A módosítás a javaslat része lesz

### Elfogadás / Elvetés

- **Elfogad** → a (módosított) javaslat beíródik az adatbázisba, minden view frissül
- **Elvet** → minden marad a régi, javaslat eldobva

---

## 14. Solver futás közbeni visszajelzés

A solver Dart isolate-ban fut, a UI nem változik közben. A user lát:

- **Élő score** — grafikon ahogy a score fokozatosan javul
- **Constraint sértések száma** — csoportonként, élőben csökken
- **Futásidő** és **kipróbált move-ok száma**

### Solver befejezés

**Lite mód:** automatikusan megáll az időkorlát elérésekor, vagy ha N move óta nem javult a score.

**Teljes mód:** a user állítja le manuálisan, amikor elégedett a score-ral.

### Solver eredmény részletezés

- **Score összesítő** — végső score csoportonként
- **Constraint sértés lista** — mely constraint-ek sérültek, mennyivel, mely napokon/workereknél
  - Pl.: "Max consecutive days — Béla, Hétfő-Péntek (5 egymást követő nap, max 4 engedélyezett)"

---

## 15. Team és Team Leader

- **Team** = UI szervezés: worker menüben csoportosítás, szűrés, statisztikákban összesítés
- **Team ≠ constraint** — az "együtt dolgozás" constraint a varázslóban külön hozható létre
- **Team leader badge** = dekoratív + szűrhető a worker listában, nincs solver funkciója

---

## 16. B spec vs C spec — fázisok

### B spec (lite) — első implementáció

```
├── Score engine (delta-alapú, pozíció+csúszka alapú)
├── Constraint rendszer (varázsló, csoportok, flat lista, szabálycsomagok)
├── Összes constraint típus megírva
├── Construction Heuristic (First Fit Decreasing + Weakest Fit)
├── Local Search (Simulated Annealing, időkorláttal)
├── Move-ok (ChangeMove, SwapMove)
├── Solution cloning (deep copy)
├── Havi + napi mód (minimális beavatkozás constraint)
├── Lock rendszer (lock gomb + constraint súlyos lock)
├── Preview mód (toggle, szerkeszthető, elfogad/elvet)
├── Élő score feedback
├── Constraint sértés lista
├── Motor beállítások menü (customizálható)
└── Dart isolate (offline, device-on)
```

### C spec (teljes) — ráépül a B-re

```
├── Minden ami B-ben van ✓
├── + Új acceptor-ok (Tabu Search, Late Acceptance)
├── + Új move típusok (PillarMove, multi-day move)
├── + User-controlled futásidő (indít/leállít)
├── + Haladottabb Construction Heuristic variánsok
└── + Score/progress vizualizáció (részletesebb grafikon)
```

---

## 17. Architektúra áttekintés

```
┌─────────────────────────────────────────────┐
│                   UI Layer                   │
│  Motor beállítások │ Preview mód │ Feedback  │
└────────────┬────────────────────┬────────────┘
             │                    │
             ▼                    ▲
┌────────────────────┐  ┌────────────────────┐
│   Solver Manager   │  │  Solution Store    │
│  (indít/leállít)   │  │  (legjobb megoldás)│
└────────┬───────────┘  └────────▲───────────┘
         │                       │
         ▼                       │
┌────────────────────────────────────────────┐
│            Dart Isolate                     │
│  ┌──────────────────────────────────────┐  │
│  │     Construction Heuristic           │  │
│  │  (FFD + Weakest Fit)                 │  │
│  └──────────────┬───────────────────────┘  │
│                 ▼                           │
│  ┌──────────────────────────────────────┐  │
│  │        Local Search                  │  │
│  │  ┌─────────┐ ┌─────────┐ ┌────────┐ │  │
│  │  │  Move   │→│ Score   │→│Acceptor│ │  │
│  │  │Generator│ │ Engine  │ │        │ │  │
│  │  │         │ │ (delta) │ │(SA/Tabu│ │  │
│  │  │(Change/ │ │         │ │/Late)  │ │  │
│  │  │ Swap/   │ │         │ │        │ │  │
│  │  │ Pillar) │ │         │ │        │ │  │
│  │  └─────────┘ └─────────┘ └────────┘ │  │
│  └──────────────────────────────────────┘  │
│                                            │
│  ┌──────────────────────────────────────┐  │
│  │      Constraint Evaluator            │  │
│  │  (flat lista, csoportok, súlyok)     │  │
│  └──────────────────────────────────────┘  │
└────────────────────────────────────────────┘
```

---

## 18. Minimum worker létszám — részletes specifikáció

### 18.1 Alap koncepció

A "Minimum worker létszám" constraint azt fejezi ki, hogy egy adott scope-ban legalább N betöltött oszlop (= N worker) kell legyen. A solver NEM hoz létre oszlopot — az a user dolga. A solver csak worker-eket oszt be a meglévő oszlopokba.

Ha a scope-ban kevesebb oszlop létezik mint a minimum → constraint sérül, warning. A user ilyenkor vagy rádobja a hiányzó skill-t, vagy csökkenti a min-t.

### 18.2 Scope — unit hierarchia

A scope UI lenyitható unit fán alapul:

```
Constraint: Minimum worker létszám
  Min workers: [2]
  Scope:
    ├── 📦 Reggeli műszak (Shift)     ☑️  ← shift szint
    │    ├── 🔵 Nővér 8-12            ☐   (lenyitható, részletezéshez)
    │    ├── 🔵 Nővér 12-16           ☐
    │    ├── 🟢 Orvos 8-14            ☐
    │    └── 📁 Vizsgáló Role         ☐
    │         ├── 🔴 Vizsgáló 8-12    ☐
    │         └── 🔴 Vizsgáló 12-16   ☐
    ├── 🔵 Nővér 8-20 (standalone)    ☐   (shiften kívüli)
    └── 🟢 Orvos 8-20 (standalone)    ☐
```

Scope szintek:
- **Shift kiválasztva** → "min N worker ezen a shiften belül bármely oszlopra"
- **Shift lenyitva + specifikus skill** → "min N worker azon oszlopokra ahol EZ a skill van a shiften belül"
- **Role kiválasztva** → "min N worker azon oszlopokra ahol ez a role van"
- **Standalone skill** → "min N worker azon oszlopokra ahol ez a skill van"

### 18.3 Több unit a scope-ban = OR

Ha több unit van kijelölve egy constraint-ben, az **OR** (unió):

- Scope: Nővér + Orvos, min 2 → legalább 2 oszlop ahol Nővér VAGY Orvos van legyen betöltve (akár 2 nővér, akár 1+1, akár 2 orvos)

Ha **ÉS** kell (mindkét skill-ből külön-külön minimum), az **2 külön constraint**:
- Constraint A: min 1, scope: Nővér
- Constraint B: min 1, scope: Orvos

### 18.4 Kevert oszlopok

Kevert oszlop = egy oszlopban különböző skill-ek egymás után (pl. Fektető 8-16, Vizsgáló 16-20). A constraint oszlopokat számol, nem skill instance-okat:

```
Oszlop 1: Fektető 8-16, Vizsgáló 16-20  → tartalmaz Fektető-t ÉS Vizsgáló-t
Oszlop 2: Vizsgáló 8-16, Fektető 16-20  → tartalmaz Vizsgáló-t ÉS Fektető-t

Constraint A: min 2, scope: Fektető → 2 oszlopban van Fektető → ✅
Constraint B: min 2, scope: Vizsgáló → 2 oszlopban van Vizsgáló → ✅
Össz: 2 worker, mindkét constraint teljesül.
```

Nem kevert esetben:
```
Oszlop 1: Fektető 8-16, Fektető 16-20  → csak Fektető
Oszlop 2: Vizsgáló 8-16, Vizsgáló 16-20 → csak Vizsgáló

Constraint A: min 2, scope: Fektető → 1 oszlop → ❌ sérül
Constraint B: min 2, scope: Vizsgáló → 1 oszlop → ❌ sérül
```

### 18.5 RR interakció

Ha a user jól rakja le az oszlopokat (kevert), de az RR rotáció szétszedi → staffing constraint sérülhet.

A solver RR rotáció után újra ellenőrzi a constraint-eket. A staffing constraint prioritása (pozíció_súly + csúszka_boost) magasabb mint az RR constraint prioritása → **a solver nem rotál olyan slotot ami staffing constraint-et sértene**.

### 18.6 Optimális vs minimum

A user mindig az **optimális** mennyiséget dobja rá a napra (pl. 3× Nővér). A minimum constraint (min 2) azt mondja: ha nincs elég worker mind a 3-hoz, 2 is elfogadható warning nélkül. A 3. oszlop best-effort — betöltve ha van worker, üresen ha nincs.

---

## 19. Jövőbeli bővítési lehetőségek (nem a solver spec része)

- **AI solver asszisztens** — solver eredmény magyarázata, constraint javaslatok
- **AI app vezérlő** — természetes nyelvi parancsok az app funkcióihoz (Gemini Flash API)
- **Constraint patternek** — worker nap-szín, unit layout, automatizálási minták (külön spec)
