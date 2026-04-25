# Daily Breakdown Menu Design

**Date:** 2026-03-14
**Status:** Draft — kód verifikáció szükséges

---

## Összefoglaló

A Daily Breakdown overlay átdolgozása: oszlopkezelés, lock rendszer, egyedi oszlopszínek/nevek, két nézeti mód (sum + tagolt), és a Role/Tag/Shift interakciós szabályok tisztázása.

---

## 1. Két nézeti mód

### SUM mode
- Minden oszlop egymás mellett, egyetlen folyamatos időtengelyen
- Horizontálisan scrollozható (InteractiveViewer, zoom/pan)
- A jelenlegi daily breakdown overlay logikája

### TAGOLT mode (alapértelmezett)
- Blokkok (shift / standalone unit) egymás alatt, saját időtengellyel
- Azonos tagek **vertikálisan igazítva** shiftek/blokkok között (azonos horizontális pozíció)
- Standard oszlopszélesség minden oszlopra
- User tetszőleges számú **oldalt** hozhat létre
- Blokkokat drag-gel oldalakra rendezheti
- Egy oldalon **több blokk** is lehet
- Shiftek együtt mozognak oldalak között
- Role elemei együtt mozognak
- Standalone oszlopok szabadon mozgathatók
- Oldalak hozzáadhatók / törölhetők / átnevezhetők
- Swipe navigáció oldalak között

---

## 2. Oszlop felépítése (felülről lefelé)

```
┌─────────────┐
│   🔒 Lock   │  ← lakat gomb (toggle)
├─────────────┤
│ Oszlopnév   │  ← user által megadott név
│ ████████    │  ← egyedi oszlopszín (független skill/tag/shift színektől)
├─────────────┤
│  👤 Worker  │  ← avatar + név, vagy üres slot
├─────────────┤
│             │
│ Skill blokk │  ← tag/role/shift keretekkel
│ Skill blokk │
│ Skill blokk │
│             │
└─────────────┘
```

### Oszlop tulajdonságok
- **Egyedi név**: user adja, szabadon szerkeszthető
- **Egyedi szín**: user választja, független a skill/tag/shift színektől
- **Lock gomb**: worker avatar felett
- **Worker slot**: egy worker rendelhető hozzá

---

## 3. Lock rendszer

### Lock gomb (oszloponként, worker avatar felett)

**Lock BE + van worker:**
- Skill elrendezés: fix (-∞ súly a constraint solverben)
- Worker: fix (-∞ súly)

**Lock BE + nincs worker:**
- Skill elrendezés: fix (-∞ súly)
- Worker: solver szabadon oszthat ide

**Lock KI:**
- Skill elrendezés: constraint súly dönt
- Worker: constraint súly dönt

---

## 4. Deploy szabályok (erősségi sorrend)

A napi breakdown megnyitásakor az alap deploy történik (RR nélkül, az constraint solver része):

1. **Shift határ** — legmagasabb prioritás, semmilyen szabály nem törheti át
2. **Role kötés** — egy role = egy oszlop = egy worker
3. **Tag csoportosítás** — azonos tag = azonos oszlop (DE csak azonos kontextuson belül: shiften belül VAGY shiften kívül)
4. **Minimum oszlopszám** — lehető legkevesebb oszlop, DE nem törheti át 1-2-3 szabályokat

### Tag vs Shift konfliktus

Ha tag1 skill A **shiftben** van, és tag1 skill B **shiften kívül**:
- NEM kerülnek egy oszlopba
- Shift határ erősebb
- Külön tag1 oszlopok keletkeznek (egy shiften belül, egy shiften kívül)
- Ha több tag1 skill van shiften kívül, azok együtt lesznek a kinti tag1 oszlopban

---

## 5. Shift szabályok

- Shift = zárt határ
- Skill **NEM húzható KI** a shiftből
- Shiften kívüli skill **NEM húzható BE** a shiftbe
- Shift **bővíthető**: üres oszlop beszúrható mellé, HA a szomszéd pozíció üres
- Ha a szomszéd pozícióban skill/oszlop van → NEM bővíthető
- Az egész shift **együtt mozog** (minden oszlopa + workere)
- Shiften belül a skillek szabadon átrendezhetők
- Shift oszlop törölhető egyenként (shift oszlopszáma csökken)
- Egész shift törölhető (minden oszlopa eltűnik)

---

## 6. Role szabályok

A Role egy keret (frame) — a benne lévő skillek egyenként látszanak, saját színükkel és időtartamukkal.

### Role shiftben
- Csak **shiften belüli** skillekkel customizálható
- Shiften kívüli skill NEM húzható be

### Role shiften kívül
- Elemek kidobhatók / bedobhatók, de csak **shiften kívüli elemek**

### Role törlés
- Role keret törölhető → a benne lévő skillek **szétbomlanak** külön blokkokká

### Role és RR
- A Role-on belüli **tages** skillek részt vesznek az RR-ben (tag-jüket követik)
- A Role-on belüli **tag nélküli** skillek column-fixed-ek (mindig a Role oszlopában maradnak)

---

## 7. Skill összevonás szabályok

- **Nem átfedő** skillek (pl. 8-12 és 12-16): kézzel összeolvaszthatók egy oszlopba (drag)
- **Átfedő** skillek (pl. 8-12 és 10-14): NEM olvaszthatók össze kézzel — csak Role mappába dobva kerülhetnek egy oszlopba

---

## 8. Oszlop műveletek

### Üres oszlop beszúrása
- Bárhova beszúrható
- Shift mellé csak ha szomszéd pozíció üres

### Oszlop mozgatás
- Egész oszlop (worker + skill blokkok) áthúzható másik pozícióba
- **Shiften belüli** oszlop → csak shiften belül mozgatható
- **Shiften kívüli** oszlop → csak shiften kívül mozgatható
- Egész shift egyszerre mozgatható

### Törlés (4 szintű)
1. **1 skill** — oszlopból törölhető
2. **Oszlop** — shiften belüli is törölhető (shift oszlopszáma csökken)
3. **Egész shift** — minden oszlopa + workere eltűnik
4. **Role keret** — szétbomlik, skillek külön blokkokká válnak

---

## 9. Vizuális referenciák

A brainstorming során készült HTML mockupok:
- `docs/superpowers/brainstorming-daily-breakdown.html` — Tag/Role/RR vizualizáció (7 lap)
- `/tmp/breakdown-layout.html` — Layout módok és szabályok vizualizáció (7 lap)

---

## 10. VERIFIKÁCIÓ SZÜKSÉGES — jelenlegi kód vs. design

Az alábbi pontokon a jelenlegi kód eltérhet a fenti design-tól. Implementáció előtt ellenőrizni kell:

### 10.1 Tag rendszer
- [ ] `_greedySchedule()` valóban tag alapján csoportosít-e? (Phase 1: tag group → same column)
- [ ] Tag overlap megengedett-e azonos tagon belül? (spec szerint igen)
- [ ] Tag csoportosítás tényleg csak azonos kontextuson belül működik-e (shift belül vs kívül)?
- [ ] `getSkillTagId()` minden skill-re elérhető-e?

### 10.2 Role rendszer
- [ ] `_unitToBlocks()` jelenleg EGY atomi blokkot hoz létre Role-hoz — ezt át kell dolgozni, hogy egyedi skill blokkokat hozzon létre `roleId`-vel megjelölve
- [ ] A Role jelenleg `entityType: 'role'` és `tagId: null` — a benne lévő skillek tag-jei elvesznek
- [ ] A `_BlockChip` renderelés jelenleg egyetlen chipet rajzol Role-hoz — át kell írni keret + belső skillek ábrázolásra

### 10.3 Deploy logika
- [ ] A `calculateScheduleColumns()` figyelembe veszi-e a shift határokat? (jelenlegi kód: egy shift összes elemét egyben dolgozza fel — de mi van ha standalone skill is van a napon?)
- [ ] A minimum oszlopszám szabály nem töri-e át a shift/role/tag szabályokat?
- [ ] Több unit (shift + standalone) egymás utáni deploy-ja helyes-e? (appendolás a meglévő oszlopokhoz)

### 10.4 Oszlop modell
- [ ] `ScheduleColumn`-ból hiányzik: `name`, `colorSlot`, `locked` mező — hozzá kell adni
- [ ] JSON serialization frissítése
- [ ] Migration: régi DaySchedule adatok konvertálása (default értékek)

### 10.5 RR solver
- [ ] Az `RRSolver.applyPerSlotRR()` figyelembe veszi-e a Role keretben lévő tages és tag nélküli skilleket?
- [ ] Column-fixed viselkedés (tag nélküli skill Role-ban) implementálva van-e?
- [ ] A jelenlegi RR solver Role blokkokat nem látja (tagId=null) — ez változni fog ha a Role-t átdolgozzuk

### 10.6 Tagolt mode
- [ ] Teljes új feature — nincs jelenlegi kód
- [ ] Szükséges: oldal modell (DaySchedule-on belül?), blokk→oldal hozzárendelés, tag alignment logika

---

## Következő lépés

1. Kód verifikáció (10. pont)
2. Implementációs terv írása (writing-plans skill)
