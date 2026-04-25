# Kanban Mode Design

**Date:** 2026-03-12
**Purpose:** Beosztás-szerkesztő (B) + Kapacitástervező (C) nézet a Header Card-ban

## Overview

A Kanban mode egy grid alapú munkafelület, ahol a user shift unit-okat dob napokra, majd workereket oszt be slotokba. A nézet a központosított DaySchedule adatmodellre épül — minden változás azonnal tükröződik a többi view-ban (Calendar, List, Worker, Daily Breakdown).

## 0. Adatmodell leképezés

### Meglévő adatmodell (day_schedule.dart)

A centralizált scheduling már implementálva van. Minden view (Shift/Calendar, List, Worker, Daily Breakdown) ugyanazt a `DaySchedule`-t olvassa és írja az `AppDatabase`-en keresztül. A Kanban mode is erre épül — **nem hoz létre saját adatréteget**.

**Meglévő osztályok:**
- `DaySchedule` — egy nap teljes beosztása (`dateKey`, `columns: List<ScheduleColumn>`, `dropHistory: List<DropEntry>`)
- `ScheduleColumn` — egy oszlop/slot (`id`, `blocks: List<ScheduleBlock>`, `assignedWorkerId?`, `parentShiftId?`)
- `ScheduleBlock` — egy időblokk az oszlopon belül (`skillId?`, `roleId?`, `startMins`, `endMins`, `colorSlot`, `sourceDropIndex`)
- `DropEntry` — egy drop event (`unitId`, `unitType: "shift"|"role"|"skill"`, `timestamp`)

**Meglévő AppDatabase API:**
- `addUnitToDaySchedule(dateKey, unitId)` — unit rádobása napra (greedy schedule → ScheduleColumn-ok)
- `assignWorkerToScheduleColumn(dateKey, columnId, workerId)` — worker beosztása (competency check-kel)
- `removeShiftColumns(dateKey, parentShiftId)` — shift instance összes oszlopának törlése
- `removeScheduleColumn(dateKey, columnId)` — egyetlen oszlop törlése
- `clearDaySchedule(dateKey)` — nap teljes törlése
- `getDaySchedule(dateKey)` / `getDayColumns(dateKey)` — lekérdezés
- `_save()` → `notifyListeners()` → minden view azonnal frissül

### Terminológia → Kód mapping

| Spec fogalom | Kód osztály / mező | Leírás |
|---|---|---|
| **Unit típus (X oszlop)** | A `DropEntry.unitId` által hivatkozott shift/role/skill entitás. Shift esetén = `parentShiftId` a `ScheduleColumn`-on. | Egy X tengely oszlop = egy konkrét shift (vagy role/skill ha standalone) |
| **Instance** | `ScheduleColumn`-ok csoportja azonos `parentShiftId`-vel és `sourceDropIndex`-szel | Egy kártyán belüli tab = egy drop event eredményeként létrejött oszlopok |
| **Slot** | `ScheduleColumn` | Egy slot = egy ScheduleColumn. `assignedWorkerId != null` → feltöltött, `null` → üres (drop target) |
| **Orphan oszlop** | `ScheduleColumn` ahol `parentShiftId == null` | Standalone skill/role, vagy shiftből kihúzott elem → "Egyedi" oszlopban jelenik meg |

### Instance azonosítás

Egy instance = azon `ScheduleColumn`-ok csoportja amelyek:
1. Ugyanahhoz a `dateKey`-hez tartoznak
2. Ugyanazt a `parentShiftId`-t viselik
3. Ugyanazt a `sourceDropIndex`-et viselik (a `ScheduleBlock.sourceDropIndex` már létezik — ez a `DropEntry` sorszáma a `dropHistory`-ban)

**Megjegyzés:** A `sourceDropIndex` jelenleg a `ScheduleBlock`-on van, nem a `ScheduleColumn`-on. A Kanban mode-hoz a csoportosításhoz az oszlop szintjén is szükséges. Két lehetőség:
1. A `ScheduleColumn`-ra is rákerül egy `sourceDropIndex` mező (egyszerűbb query)
2. Az oszlop első block-jának `sourceDropIndex`-éből deriváljuk (nem kell model változás, de fragilis)

**Ajánlott:** opció 1 — `ScheduleColumn`-ra felvenni `sourceDropIndex` mezőt.

### Inicializáció (Kanban megnyitáskor)

```
1. allDaySchedules.entries.where(dateKey startsWith "$year-$month-")
2. Minden napra: columns csoportosítása (parentShiftId, sourceDropIndex) alapján → instance-ek
3. Distinct parentShiftId értékek összegyűjtése → X tengely oszlopok
4. Ha bármelyik napra létezik parentShiftId == null oszlop → "Egyedi" oszlop is megjelenik
```

### Kanban műveletek → AppDatabase hívások

| Kanban művelet | AppDatabase metódus |
|---|---|
| Tap üres kártya / unit drop napra | `addUnitToDaySchedule(dateKey, unitId)` |
| Worker drop slotba | `assignWorkerToScheduleColumn(dateKey, columnId, workerId)` |
| Instance deaktiválás (shift) | `removeShiftColumns(dateKey, parentShiftId)` — **szűrve sourceDropIndex-re** (új overload kell) |
| Instance deaktiválás (orphan) | `removeScheduleColumn(dateKey, columnId)` |
| [+] új instance | `addUnitToDaySchedule(dateKey, unitId)` (ugyanaz a unitId, új dropIndex) |

## 1. Grid struktúra

### Tengelyek
- **Y tengely (sorok):** Napok (1–31), vertikálisan scrollozható
- **X tengely (oszlopok):** Unit típusok + 1 fix "Egyedi" gyűjtőoszlop, horizontálisan scrollozható

### Sticky fejlécek
- **Bal oszlop (sticky):** Nap neve (rövidítve: Hét, Kedd, Sze...) + nap száma. Hétköznapok és hétvégék vizuálisan megkülönböztetettek.
- **Felső fejléc (sticky):** Unit típus neve + ikon (a shift saját ikonja/színe). Az "Egyedi" oszlop mindig utolsó.
- **Bal felső sarok (origin cell):** Fix pozíció, üres vagy hónap neve/éve.
- **Scroll:** Két irányú szabad scroll, sticky fejlécek a saját tengelyükön fixek.

### Oszlop láthatóság
- Alapból minden unit típus megjelenik az X tengelyen
- Ha egy unit típushoz az adott hónapban egyetlen nap sincs instance rádobva → az oszlop **teljesen eltűnik**
- Amikor a user rádobja az első instance-t → az oszlop megjelenik (animált beszúrás)
- Amikor az utolsó instance-t is törli → az oszlop eltűnik (animált eltávolítás)
- Oszlop sorrend: a rendszerbeli sorrend (bottom card), "Egyedi" mindig utolsó

## 2. Kártya anatómia

### Aktív kártya (van legalább 1 instance)

```
┌─────────────────────────────┐
│  [①] [②] [+]      ■■□ 66% │  ← instance tab-ok + aggregált progress bar
├─────────────────────────────┤
│                             │
│  ┌──────┐  ┌──────┐        │
│  │Worker│  │      │  1/3   │  ← slotok (üres = drop target)
│  │ Anna │  │      │        │
│  └──────┘  └──────┘        │
│          ● ○ ○              │  ← page dot indicator
│                             │
└─────────────────────────────┘
```

**Elemek:**
- **Fejléc sor:** Instance tab-ok [①][②][+] bal oldalt, aggregált progress bar jobb oldalt
- **Tartalom:** Az aktív instance slotjai, horizontális swipe-pal lapozható
- **Page indicator:** Dot-ok jelzik hány oldal / melyiken vagyunk
- **Slot:** Üres = drop target (worker-nek), feltöltött = worker neve/ikonja

### Üres kártya (nincs instance)

```
┌ ─ ─ ─ ─ ─ ─ ─ ─ ┐
   tap to activate    ← kisebb, halvány, dashed border
└ ─ ─ ─ ─ ─ ─ ─ ─ ┘
```

- Tap → az adott oszlop ShiftGroup-jából létrehoz egy DropEntry-t + a hozzá tartozó ScheduleColumn-okat (ugyanaz mint a bottom card-ról drag). Az instance alapértelmezett slotszáma a ShiftGroup greedy schedule eredménye.
- Drop target (bottom card-ról unit-ot húz rá — ugyanaz a hatás)

### Progress bar
- Aggregált az összes instance összes slotjára (slot = ScheduleColumn, feltöltött = assignedWorkerId != null)
- Példa: Instance 1 = 3/3 (3 slot, mind feltöltve), Instance 2 = 0/2 (2 slot, mind üres) → progress bar = 3/5 = 60%
- A slotszám instance-enként eltérhet (a greedy schedule eredménye határozza meg)

## 3. Instance kezelés

### Instance tab interakciók

| Gesztus | Hatás |
|---------|-------|
| Tap [①] | Váltás arra az instance-ra (annak slotjai jelennek meg) |
| Tap [+] | Új instance hozzáadása arra a napra (duplikáció) |
| Long press [①] | Deaktiválás |

### Deaktiválás logika
- Ha az instance-ben **nincs worker** → azonnal törlődik
- Ha az instance-ben **van worker** → confirm dialog: "Biztosan törlöd? A worker beosztása is megszűnik."
- Törlés hatása központosított → minden view azonnal tükrözi

### Sok instance (5+)
- A tab sor horizontálisan scrollozhatóvá válik
- A [+] gomb mindig látható (jobb szélen fixelve)

## 4. Navigációs tengelyek és gesture kezelés

Két navigációs dimenzió egyetlen kártyán:
- **Horizontális swipe:** Slot paging (egy instance-on belül lapozás az oszlopok/slotok között)
- **Instance tab tap:** Instance váltás (melyik shift instance-t nézzük)

### Gesture disambiguation (kártyán belüli swipe vs grid scroll)

A kártyán belüli horizontális swipe és a grid horizontális scrollja ütközhet. Megoldás:
- **Kártyán belüli swipe:** Akkor aktiválódik, ha a gesztus a kártya tartalom területén indul (a slot zónában). A kártya `GestureDetector`/`PageView` elnyeli a horizontális gesztust.
- **Grid scroll:** Akkor aktiválódik, ha a gesztus a kártyák közötti üres területen vagy a sticky fejlécen indul.
- **Vertikális scroll:** Mindig a grid szintjén értelmezett (napok scrollozása), kártyák nem nyelik el.

## 5. Egyedi oszlop

Az "Egyedi" oszlop speciális — ide kerül minden, ami a Daily Breakdown-ban a konvencionális unit struktúrán kívülre került (orphan oszlopok).

### Mikor keletkezik tartalom
- User a Daily Breakdown-ban kihúz egy elemet egy shiftbox-ból → orphan oszlop
- Ez a Kanban "Egyedi" oszlopában jelenik meg instance-ként

### Viselkedés
- Minden instance = 1 orphan oszlop = 1 slot (nincs paging)
- Instance tab-ok száma = adott nap orphan oszlopainak száma
- [+] gomb: új üres egyedi oszlopot hoz létre arra a napra
- Long press tab → törlés (confirm dialog ha van worker)

### Csonka shift
Ha a user egy 6 oszlopos shiftből kihúz 2 elemet:
- A shift kártya a saját oszlopában marad, de **4 slottal** (csonka)
- A 2 kihúzott elem az Egyedi oszlopban jelenik meg **2 instance-ként**
- A progress bar mindkét kártyán frissül

## 6. Központosított szinkron (DaySchedule)

### Kanban → többi view

| Művelet Kanban-ban | Hatás |
|---------------------|-------|
| Tap üres kártya → instance aktiválás | Daily Breakdown-ban megjelenik a shiftbox |
| Worker drop a slotba | Calendar/List/Worker view-ban is beosztva |
| Long press tab → instance deaktivál | Daily Breakdown-ból eltűnik az a shiftbox |
| [+] gomb → új instance | Daily Breakdown-ban új shiftbox jelenik meg |

### Többi view → Kanban

| Művelet máshol | Hatás Kanban-ban |
|----------------|------------------|
| Shiftbox rádobás (Daily Breakdown) | Instance tab megjelenik |
| Oszlop kihúzás shift-ből | Egyedi oszlopban új instance |
| Worker beosztás | Slot-ban megjelenik a worker |
| Shiftbox törlés | Instance tab eltűnik |

## 7. Unit/Worker assign workflow

1. Bottom card-ról húz **unit-ot** a nap sorára → kártya megjelenik slotokkal
2. Bottom card-ról húz **worker-t** a slot-ba → worker beosztva
3. Tap üres kártyára → instance aktiválódik (alternatív módszer)

## 8. Edge case-ek

| Eset | Kezelés |
|------|---------|
| Üres hónap | Csak bal nap oszlop, nincs unit oszlop, nincs Egyedi sem |
| Hónap váltás | Grid újratöltődik, oszlopok újraszámolódnak |
| Unit típus törlése rendszerből | Confirm dialog, oszlop + összes instance + worker beosztás törlődik |
| 5+ instance egy kártyán | Tab sor horizontálisan scrollozható, [+] fix jobb szélen |

## 9. Teljesítmény

- Csak viewport-ban látható kártyák renderelődnek (lazy building)
- Scroll közben kártyák újrahasználódnak (recycle)
- DaySchedule változásra csak érintett cellák frissülnek
