# Solver Audit Report — 2026-03-17

## 1. Teljesítmény optimalizálás

### Kiinduló állapot
- 2,949 step / 30s (web, Chrome)
- ~10ms/step
- Animáció akadozott

### Elvégzett optimalizálások

| # | Változtatás | Hatás |
|---|---|---|
| 1 | Debug logolás eltávolítása (DebugConsole.log a heurisztikában) | ~600 I/O hívás eliminálva |
| 2 | Per-day caching a DeltaScoreEngine-ben (isDayLocal flag) | Score calc: 31 nap → 1-2 nap/step |
| 3 | _findWorker → cached Map lookup (O(N) → O(1)) | SwapMoveSelector gyorsítás |
| 4 | SolverSolution allokáció eliminálása (reusable _tempSingleDay) | GC nyomás csökkentés |
| 5 | _hasCompetency: allRequiredCompetencyIds shadow variable | Set rebuild eliminálva |
| 6 | Shuffle → random offset iteráció (ChangeMoveSelector) | Lista allokáció eliminálva |
| 7 | SwapMoveSelector: random pair sampling cached col listával | O(n²) → O(1) per próba |
| 8 | Yield interval: 4ms → 200ms (web setTimeout(0) = ~96ms delay!) | CPU kihasználtság: 4% → 93% |
| 9 | Early exit: 0 constraint vagy score=0.0 → azonnali leállás | Felesleges futás eliminálva |

### Végső állapot
- **59,937 step / 30s** (20x gyorsulás)
- ~0.3ms/step
- Animáció smooth

## 2. Acceptor javítások

### Simulated Annealing
**Probléma:** `temp *= coolingRate` minden step-nél → 0.999^60000 ≈ 0 → elfagyás step ~4000-nél.
**Javítás:** Adaptív cooling a tényleges futási idő alapján:
- `progress = stepIndex / estimatedTotalSteps`
- `estimatedTotalSteps = (currentStep / elapsedSec) * timeLimitSec`
- `temperature = startTemp * (1 - progress)^exponent`
- `exponent = (-log(1-coolingRate) / ln10 * 0.5).clamp(0.3, 3.0)`

### Tabu Search
**Probléma:** `move.hashCode` (identity hash) dart2js-en collision → hamis tabu tiltás → 31/8000 accepted.
**Javítás:**
- `tabuKey` getter minden move típusra (content-based string)
- `isAccepted` elfogad oldalirányú és enyhén romló move-okat is (tabu search lényege)

### Benchmark eredmények (5s/mód)

| Mód | Steps | Accepted | Score |
|---|---|---|---|
| HC-off | 0 | 0 | -66,960 |
| SA | 12,883 | 4,202 | -29,760 |
| HC | 15,513 | 6,607 | -29,760 |
| Tabu | 15,307 | 6,426 | -29,760 |
| Late Accept | 15,632 | 6,655 | -29,760 |
| Great Deluge | 15,711 | 6,662 | -29,760 |

## 3. Constraint implementációs audit

### Implementált (14)

| Constraint | Kategória | isDayLocal | evaluateDelta | Scope használat |
|---|---|---|---|---|
| mandatory_rest | fixed | ✗ | ✗ | isWorkerInScope |
| no_time_overlap | fixed | ✓ | ✗ | isWorkerInScope |
| red_card_block | fixed | ✓ | ✗ | isWorkerInScope |
| max_daily_hours | work_time | ✓ | ✗ | isWorkerInScope |
| max_consecutive_days | work_time | ✗ | ✗ | isWorkerInScope |
| weekly_rest_guarantee | work_time | ✗ | ✗ | isWorkerInScope |
| night_shift_monthly_limit | work_time | ✗ | ✗ | isWorkerInScope |
| night_to_morning_ban | work_time | ✗ | ✗ | isWorkerInScope |
| shift_sequence_ban | work_time | ✗ | ✗ | isWorkerInScope |
| max_overtime | work_time | ✗ | ✗ | isWorkerInScope |
| green_day_preference | preference | ✗ | ✓ | NINCS |
| yellow_day_avoidance | preference | ✗ | ✓ | NINCS |
| shift_type_preference | preference | ✗ | ✓ | NINCS |
| worker_pair_ban | worker_rel | ✓ | ✓ | NINCS |
| worker_pair_preference | worker_rel | ✓ | ✓ | NINCS |
| work_together | worker_rel | ✓ | ✓ | NINCS |
| minimum_workers | worker_rel | ✓ | ✓ | NINCS (saját unitIds szűrés) |

### Nem implementált — TODO (20)

**Distribution (7):** even_hours, even_overtime, global_overtime_limit, weekend_fairness, skill_rotation_balance, weekly_hours_balance, consecutive_weekend_off

**Layout (7):** user_skill_lock, user_worker_lock, column_continuity, tag_chain_continuation, minimize_columns, orphan_column_penalty, column_gap_penalty

**Round Robin (2):** rr_pattern, rr_scope

**Reoptimize (1):** minimize_changes

## 4. Scope rendszer anomáliák

### KRITIKUS: isFixed flag halott kód
Az `isFixed: true` flag a constraint definíción **sehol nincs ellenőrizve**.
A fix constraint-ek (mandatory_rest, no_time_overlap, red_card_block) **NEM adódnak hozzá automatikusan** — csak ha a user kézzel létrehozza őket a wizard-ból.

**Hatás:** Ha a user nem ad hozzá fix constraint-eket, a solver:
- Beoszthat egy workert két helyre egyszerre (no_time_overlap hiányzik)
- Nem tartja be a pihenőidőt (mandatory_rest hiányzik)
- Beoszthat piros kártyás napra (red_card_block hiányzik)

### scopedColumns() soha nincs meghívva
A `constraint.dart`-ban van egy komplex scopedColumns() helper (perShift/perSkill/perRole/perTag szűrés), de **egyetlen constraint sem hívja meg**. Minden constraint MINDEN oszlopot végigjár.

### scopedDays() soha nincs meghívva
Cross-day constraint-ek (mandatory_rest, max_consecutive_days, weekly_rest, stb.) MINDEN napot bejárnak, függetlenül a scope-tól.

### perTeam és perDayType scope soha nem ellenőrzött
Definiált enum értékek, de egyetlen constraint sem vizsgálja. Beállíthatók a wizard-ban, de **nincs hatásuk**.

### Preference constraint-ek ignorálják a scope-ot
green_day_preference, yellow_day_avoidance, shift_type_preference — scope mező **teljesen figyelmen kívül marad**. Mindig MINDEN workert vizsgálják.

### Worker relation constraint-ek ignorálják a scope-ot
worker_pair_ban, worker_pair_preference, work_together, minimum_workers — scope mező nincs használva. A szűrés a paraméterekből történik (pairs, workerIds, unitIds).

### Dolgozópár tiltás: nap szintű, nem műszak szintű
Ha két worker különböző műszakban dolgozik ugyanazon a napon (pl. Anna nappalos, Béla éjszakás), az **mégis violation**. A perShift scope NEM szűri az ellenőrzést műszakra.

### Éjszakai műszak: két különböző definíció
- `night_shift_monthly_limit`: éjszakás = block **START** >= nightStartMins
- `night_to_morning_ban`: éjszakás = block **END** <= nightEndBefore
- Két különböző definíció ugyanarra a fogalomra!

## 5. Platform korlátok

### Web (dart4web)
- `dart:isolate` NEM elérhető → solver a main thread-en fut
- `Future.delayed(Duration.zero)` = `setTimeout(0)` ≈ 4-16ms browser delay
- 200ms yield interval szükséges a reasonable throughput-hoz

### Natív APK (jövőbeli)
- Isolate támogatás → külön CPU mag
- Duration.zero yield ≈ 0μs
- Várt teljesítmény: 200-500K step/30s (3-8x a web-es 60K fölött)

## 6. UI változtatások (session során)

- Header dropdown: "Nap kártyák" eltávolítva, "Kézikönyv" hozzáadva
- Constraint card drag: LongPressDraggable → Draggable handle (web kompatibilis)
- Constraint group: drag-in, drag-out, belső reorder működik
- Card/Pattern/Role section: padding, label, empty state egységesítés a worker section-nel
- Constraint wizard: header szín fix, progress indicator gradient, kategória label szín
- Solver settings: header szín fix, manual link eltávolítva
- Pattern section: FAB dim overlay eltávolítva
- "Zöld" kártya → "Preferencia" átnevezés
- Add card dialog: team-stílusú kör szelektorok
- Solver kézikönyv: vizuális diagramok, before/after, worker avatarok
- Constraint kézikönyv: 14 implementált constraint részletes leírása, anomáliák

## 7. Javasolt következő lépések

1. **isFixed constraint-ek automatikus hozzáadása** — a solver indításkor mindig adja hozzá a fix constraint-eket, függetlenül attól, hogy a user létrehozta-e
2. **scopedColumns/scopedDays integráció** — az implementált constraint-ek használják a scope helper-eket
3. **Distribution constraint-ek implementálása** — even_hours a legfontosabb
4. **Layout constraint-ek implementálása** — column_continuity, user_worker_lock
5. **perShift szűrés a worker pair constraint-ekhez** — ne legyen nap szintű
6. **Éjszakai műszak definíció egységesítése** — egy közös logika mindkét constraint-ben
