# Constraint Solver Rules — Teljes szabálykészlet

> **[2026-03-24 UPDATE]** A "Sárga nap elkerülés" (yellow_day_avoidance) constraint törölve. DayCard yellow típus megszűnt, csak green (engedélyező) és red (tiltó) létezik.

**Date:** 2026-03-14
**Status:** Authoritative (ez az egyetlen igazság forrás a constraint szabályokhoz)

> A PROJECT.md korábbi H/M/S tier rendszere és fix penalty számok (H10=−70, stb.) **elavultak**. Ez a fájl a végleges rendszert tartalmazza: flat lista, pozíció + csúszka alapú score.

---

## 1. Score rendszer

```
Score = Σ (pozíció_súly + csúszka_boost) × sértések_száma
```

- **pozíció_súly**: lépték 5 (1. pozíció = 100, 2. = 95, 3. = 90, ...)
- **csúszka_boost**: 0.00 – 4.99 (user állítja)
- A csúszka **soha nem írja felül** a pozíció sorrendet: 1. pozíció min (100.00) > 2. pozíció max (99.99)
- **Tiebreaker**: azonos score esetén a listában feljebb lévő constraint nyer
- Csoporton belüli elemek azonos pozíciós súlyt kapnak, a csúszka differenciál közöttük

### Lista felépítés

```
Flat lista, vegyesen csoportok és egyedi constraint-ek:

1. ┌ Csoport "Kötelező" ──────────────────────┐
   │  Szabadság blokkolás     [csúszka: ████░] │
   │  Táppénz blokkolás       [csúszka: ████░] │  ← egyenrangúak (azonos pozíció_súly)
   │  No time overlap         [csúszka: █████] │
   └────────────────────────────────────────────┘
2. Zöld nap preferencia        [csúszka: ███░░] ← egyedi
3. ┌ Csoport "Pihenőidő" ─────────────────────┐
   │  Kötelező pihenőidő 8h   [csúszka: ████░] │
   │  Éjszaka utáni rest 11h  [csúszka: █████] │
   └────────────────────────────────────────────┘
4. Max consecutive days 5       [csúszka: ███░░]
5. Weekend fairness             [csúszka: ██░░░]
```

- Feljebb = erősebb prioritás
- User szabadon húzogat: fel/le, csoportba/csoportból

---

## 2. Constraint kategóriák

### 2.1 Nem változtatható (fix pozíció — mindig a lista tetején, egyenrangúak)

Ezek létrehozás után fix pozícióban maradnak. Paramétereik és csúszkájuk állítható, törölhetők, de pozíciójuk nem mozgatható.

| Constraint | Leírás | Paraméterek |
|------------|--------|-------------|
| **Kötelező pihenőidő** | Shift/skill után N óra pihenő kötelező | Óraszám, mely shift-ek/skill-ek után, mely workerekre |
| **No time overlap** | Két skill nem lehet ugyanabban az oszlopban ha átfedik egymást (kivéve: same tag vagy same Role) | — |
| **Szabadság blokkolás** | Piros típusú DayCard-os napon nem osztható be worker | — |
| **Táppénz blokkolás** | Táppénz típusú DayCard-os napon nem osztható be worker | — |

### 2.2 Változtatható (szabadon rendezhető a listában)

#### Munkaidő

| Constraint | Leírás | Paraméterek |
|------------|--------|-------------|
| **Max napi műszakhossz** | Worker napi oszlopa ne legyen N óránál hosszabb | Max óraszám (pl. 12) |
| **Max egymást követő napok** | Ne dolgozzon N napnál többet egymás után | Max napok (pl. 5) |
| **Heti pihenőnap garancia** | Legyen legalább 1 pihenőnap 7 napos gördülő ablakban | — |
| **Éjszakás műszak havi limit** | Max N éjszakás műszak havonta | Max szám, mely skill-ek számítanak éjszakásnak |
| **Éjszaka→reggel tiltás** | Éjszakás után másnap reggeli ne legyen | Mely skill-ek éjszakás, mely skill-ek reggeli |
| **Műszak típus sorrend tiltás** | Bizonyos műszakok nem követhetik egymást | Tiltott párok listája |
| **Max túlóra per worker** | Worker-specifikus túlóra limit (a worker havi órakereten felüli órák). Az intervallum állítható: 1 havi, 3 havi átlag, vagy egyéni periódus — pl. 3 havi átlagban max 20h/hó | Max túlóra óraszám, intervallum (1/3/N hónap). Scope: per worker |

#### Elosztás

| Constraint | Leírás | Paraméterek |
|------------|--------|-------------|
| **Egyenlő óraelosztás** | Havi rendes órák egyenletesen elosztva workerek között | — |
| **Egyenlő túlóraelosztás** | Túlórák egyenletesen elosztva workerek között (nem limitál, csak egyenletesen oszt) | — |
| **Globális túlóra limit** | Az összes worker összesített túlórája ne haladja meg a havi összórakeret X%-át. Intervallum állítható (1/3/N hónap átlag) | X% (pl. 15%), intervallum |
| **Hétvégi egyenlőség** | Hétvégi műszakok egyenletesen elosztva | — |
| **Skill rotáció egyensúly** | Ne csinálja mindig ugyanazt a skill-t egy worker | Mely skill-ekre vonatkozik |
| **Heti óraszám egyensúly** | Ne legyen egy hét 50h és egy másik 20h | — |
| **Egymást követő hétvége mentesség** | Ne dolgozzon N+ hétvégén egymás után | Max egymást követő hétvégék |

#### Preferencia

| Constraint | Leírás | Paraméterek |
|------------|--------|-------------|
| **Zöld nap preferencia** | Zöld DayCard-os napon lehetőleg beosztva | Per-card konfigurálható score |
| **Sárga nap elkerülés** | Sárga DayCard-os napon lehetőleg ne legyen beosztva | Per-card konfigurálható score |
| **Műszak típus preferencia** | Worker preferált műszak típusai figyelembevétele | Worker, műszak típus |

#### Worker kapcsolatok

| Constraint | Leírás | Paraméterek |
|------------|--------|-------------|
| **Worker párosítás tiltás** | X és Y soha ne dolgozzon egy napon | Worker páros |
| **Worker párosítás preferencia** | X és Y lehetőleg egy napon dolgozzon | Worker páros |
| **Együtt dolgozás (team)** | N worker lehetőleg ugyanazon a napon | Worker lista |
| **Minimum worker létszám** | Legalább N worker betöltve a scope-ban | Minimum szám, scope (unit hierarchia) |

#### Layout

| Constraint | Leírás | Paraméterek |
|------------|--------|-------------|
| **User skill lock** | Ragaszkodás a user által beállított skill elrendezéshez | — |
| **User worker lock** | Ragaszkodás a user által beállított worker-hez | — |
| **Column continuity** | Oszlopon belül ne legyen időbeli gap | — |
| **Tag chain continuation** | Tag lánc ne szakadjon meg oszlopon belül | — |
| **Minimális oszlopszám** | Minél kevesebb oszlop (= kevesebb worker) | — |
| **Árva oszlop büntetés** | 1 skill-es oszlop kerülése ha beolvasztható | — |
| **Oszlop gap büntetés** | Üresjárat büntetése oszlopon belül | — |

#### Round-Robin

| Constraint | Leírás | Paraméterek |
|------------|--------|-------------|
| **RR pattern** | Tag cserék definiálása | Mely tagek cserélődnek (pl. tag1 ↔ tag2) |
| **RR scope** | Rotáció gyakorisága | perSlot / perDay / perWeek |

#### Napi újraoldás

| Constraint | Leírás | Paraméterek |
|------------|--------|-------------|
| **Minimális beavatkozás** | Minél kevesebb változtatás az eredeti beosztáshoz képest (napi újraoldás módban) | — |

---

## 3. Rule Scope — hatály rendszer

Minden constraint-hez scope rendelhető, ami meghatározza MIRE vonatkozik:

| Scope | Mire vonatkozik |
|-------|-----------------|
| **Global** | Minden nap, minden worker, minden shift |
| **Per shift type** | Csak adott shift típusnál |
| **Per worker** | Csak 1 konkrét workerre |
| **Per skill** | Csak adott skill-t tartalmazó oszlopokra |
| **Per role** | Csak adott role-t tartalmazó oszlopokra |
| **Per team** | Csak adott csapat tagjaira |
| **Per day type** | Hétköznap / hétvége / ünnepnap |

Scope-ok kombinálhatók: pl. "worker X hétvégén" vagy "skill Y shift Z-ben".

---

## 4. Minimum worker létszám — részletes szabályok

### 4.1 Alap koncepció

A constraint azt fejezi ki: "a scope-ban legalább N betöltött oszlop (= N worker) kell legyen". A solver NEM hoz létre oszlopot — az a user dolga. Ha a scope-ban kevesebb oszlop létezik mint a minimum → constraint sérül, warning.

### 4.2 Scope — unit hierarchia UI

A scope lenyitható unit fán alapul:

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

| Scope szint | Jelentés |
|-------------|----------|
| Shift kiválasztva | Min N worker ezen a shiften belül bármely oszlopra |
| Shift lenyitva + skill | Min N worker azon oszlopokra ahol EZ a skill van a shiften belül |
| Role kiválasztva | Min N worker azon oszlopokra ahol ez a role van |
| Standalone skill | Min N worker azon oszlopokra ahol ez a skill van |

### 4.3 Több unit = OR

Több kijelölt unit = **unió** (OR):

- Scope: Nővér + Orvos, min 2 → legalább 2 oszlop ahol Nővér **VAGY** Orvos van legyen betöltve (akár 2 nővér, akár 1+1, akár 2 orvos)

**ÉS** kapcsolathoz **2 külön constraint** kell:
- Constraint A: min 1, scope: Nővér
- Constraint B: min 1, scope: Orvos

### 4.4 Kevert oszlopok

Kevert oszlop = egy oszlopban különböző skill-ek egymás után (pl. Fektető 8-16, Vizsgáló 16-20). A constraint **oszlopokat** számol, nem skill instance-okat:

```
Kevert:
  Oszlop 1: Fektető 8-16, Vizsgáló 16-20  → tartalmaz Fektető-t ÉS Vizsgáló-t
  Oszlop 2: Vizsgáló 8-16, Fektető 16-20  → tartalmaz mindkettőt

  Constraint A: min 2, scope: Fektető → 2 oszlop ✅
  Constraint B: min 2, scope: Vizsgáló → 2 oszlop ✅
  Összesen: 2 worker kell.

Nem kevert:
  Oszlop 1: Fektető 8-16, Fektető 16-20  → csak Fektető
  Oszlop 2: Vizsgáló 8-16, Vizsgáló 16-20 → csak Vizsgáló

  Constraint A: min 2, scope: Fektető → 1 oszlop ❌
  Constraint B: min 2, scope: Vizsgáló → 1 oszlop ❌
```

### 4.5 Tag-alapú oszlop kompetencia szabály

**A worker beoszthatósága mindig a ténylegesen oszlopra dobott skillekre alapul, nem a tag által teoretikusan kapcsolt skillekre.**

Részletes szabályok:

1. **Csak a napra dobott skillek számítanak.** Ha egy tag 3 skillt köt össze (pl. A, B, G), de az adott napra csak A és B van rádobva (a shift csak A-t és B-t tartalmazza), akkor G irreleváns — nem számít bele az oszlop block-jaiba és nem befolyásolja a kompetencia ellenőrzést.

2. **Kompetencia ellenőrzés oszlop block-jai alapján.** Az `_isCompatible` és `assignWorkerToScheduleColumn` mindig a `ScheduleColumn.blocks` tényleges tartalmát ellenőrzi. Ha egy oszlop 2 blockot tartalmaz (pl. fektető 8-12, fektető 12-16), a worker mindkettőre kompetens kell legyen.

3. **RR rotáció után újraellenőrzés.** Ha a round-robin felcseréli a skilleket az oszlopok között, a worker beoszthatósága az ÚJ oszlop-tartalom alapján értékelődik:
   - **Példa:** Oszlop1: fektető 8-12, fektető 12-16. Oszlop2: vizsgáló 8-12, vizsgáló 12-16. Worker kompetenciája: fektető 8-12, vizsgáló 12-16. → Egyik oszlopra sem osztható be. DE ha RR felcserél: Oszlop1: fektető 8-12, vizsgáló 12-16 → worker beosztható!

4. **A column engine (`_unitToBlocks` + `_greedySchedule`) kizárólag a ténylegesen dropolt unit skilljeiből épít blockokat.** Tag-alapú összevonás (Phase 1 `_greedySchedule`) csak azon blockok között történik, amelyek ténylegesen a dropolt unit-ból származnak — sosem ad hozzá skill-t ami nincs a unit-ban.

### 4.6 RR interakció

Ha az RR rotáció szétszedi a kevert oszlopokat → staffing constraint sérülhet. A solver RR után újra ellenőrzi a constraint-eket. A staffing constraint pozíció_súly-a magasabb → **a solver nem rotál olyan slotot ami staffing constraint-et sértene**.

### 4.6 Optimális vs minimum

A user mindig az **optimális** mennyiséget dobja rá (pl. 3× Nővér). A minimum constraint (min 2) azt mondja: ha nincs elég worker mind a 3-hoz, 2 is elfogadható warning nélkül. A 3. oszlop best-effort.

---

## 5. Constraint létrehozás (varázsló)

- Alapjáraton 0 constraint van
- FAB gomb → varázsló → típus kiválasztás → paraméterek → scope (hatály) → mentés
- Ugyanabból a típusból több is létrehozható (pl. 2 különböző pihenőidő szabály különböző paraméterekkel)

---

## 6. Szabálycsomagok

Nevesített constraint-készletek mentése és betöltése:
- User összeállítja a constraint listát (típusok, sorrend, csoportok, csúszkák, paraméterek)
- Elmenti néven (pl. "Kórházi alap", "Nyári minimál", "Strict")
- Később betöltheti és alkalmazhatja

---

## 7. Ajánlott minimál konfiguráció

Új user-nek ajánlott kiindulás (~80% fedezet):

**Nem változtatható (automatikusan aktív):**
- Kötelező pihenőidő
- No time overlap
- Szabadság blokkolás
- Táppénz blokkolás

**Változtatható (ajánlott aktiválás):**
- Max napi műszakhossz (12h)
- Éjszakás műszak havi limit
- Egyenlő óraelosztás
- Egyenlő túlóraelosztás
- Zöld nap preferencia
- Sárga nap elkerülés
