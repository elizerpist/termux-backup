# Calendar Grid Multi-Mode Design

**Date:** 2026-03-14
**Status:** Approved
**Replaces:** `2026-03-13-day-cell-design.md` (korábbi brainstorming — ez a végleges design)

---

## Összefoglaló

A calendar grid napcellái 4 különböző nézeti módot támogatnak, pull-down gesztussal válthatók. Minden módban paging, double-tap fast card, és long-press breakdown támogatott.

---

## 1. Nézeti módok (ciklikus)

### A) Dots + Events (alapértelmezett)
- **Alul**: unit pöttyök (szín = unit szín, max 5, overflow truncated)
- **Body**: event pill-ek (gradient szín, event név, max 2 + "+N" overflow)
- **Paging**: ha több tartalom → "1/2" szám jobb alsó sarok, tap-re lapoz

### B) Heatmap + Fill Badge
- **Háttérszín**: betöltöttség szint
  - Zöld (#50b060): 80-100% betöltött
  - Sárga (#e8a040): 40-79%
  - Piros (#e06040): 0-39%
- **Badge**: jobb alsó sarok, "3/5" (betöltött oszlopok / összes oszlop)
- Nem mutatja az egyedi unitokat — összesített nézet

### C) Unit Pill Progress Bar
- Minden unit = 1 pill (8px magas, kerekített)
- **0 worker**: szürke pill (rgba(128,128,128, 0.15))
- **≥1 worker**: unit szín jelenik meg, progress bar mutatja a betöltöttséget:
  - Betöltött rész: full opacity szín
  - Betöltetlen rész: félig átlátszó szín (opacity 0.3)
- **Paging**: ha nem fér el minden pill → "1/2"

### D) Mini Bars
- Oszloponként 1 vékony bar (flex: 1, min 3px)
- **Magasság** = betöltöttség % (0% = min 3px dashed border, 100% = teljes)
- **Szín** = oszlop szín (customColorSlot → resolveColumnPrimaryColor, egyébként unit szín)
- **0 worker oszlop**: dashed szürke border, nincs kitöltés
- Sok oszlop is elfér (vékony barok egymás mellett)

---

## 2. Interakciók

| Gesztus | Akció |
|---------|-------|
| **Tap** | Page cycle (1/2 → 2/2 → 1/2...) — ha több oldal van |
| **Double tap** | Fast Assignment Card megnyílik |
| **Pull-down** | Mode switch (A→B→C→D→A ciklikus) |
| **Long-press** | Full Daily Breakdown overlay megnyílik |

### Tap vs Double Tap megkülönböztetés
- Első tap után ~250ms várakozás
- Ha 250ms-on belül jön második tap → double tap (fast card)
- Ha nem → single tap (page cycle)

---

## 3. Paging

- **Jelölés**: "1/2" szám a cella jobb alsó sarkában (kis szürke szöveg)
- **Nem dot, hanem szám** — kompaktabb
- Minden mode-ban van paging ha a tartalom nem fér el:
  - A) Events: max 2 pill per page
  - C) Unit Pills: max 3-4 pill per page (cella magasságtól függ)
  - B) és D) általában 1 oldalas (összesített nézet)

---

## 4. Mode Switch Animáció

### Pull-Down Mechanizmus (roster app mintájára)

**Konstansok:**
```
PULL_TRIGGER = 54px     // ennyi húzás kell a váltáshoz
PULL_VISUAL_MAX = 81px  // maximális vizuális elmozdulás
```

**Pull fázisok:**

1. **Nyugalmi állapot** (0px) — pill láthatatlan a header card mögött
2. **Pull közben** (0→54px):
   - Grid translateY lefelé (1:1 a húzással)
   - Pill előbukkan a header card alól
   - Pill border stroke rajzolódik: 0% → 100% (progress = pullDistance / PULL_TRIGGER)
   - Pill szöveg: a **következő mód neve** (pl. "Heatmap")
   - Szöveg szín: teal → fehér (progress 0.93→0.97 interpoláció)
3. **Extra pull** (54→81px):
   - Pill scale up: 1.0 → 1.35x
   - Pill háttér fill kitöltődik (gradient)
4. **Release — trigger elérve (≥54px)**:
   - Pill + grid spring back (damping: 20, stiffness: 280)
   - **Cell ripple** indul
5. **Release — trigger NEM elérve (<54px)**:
   - Pill + grid spring back
   - Nincs mode váltás

### Pill Vizuális

- **Méret**: 80×30px, borderRadius: 15px
- **Stroke**: 3px, gradient (#2ECDC4 → #29ABE2)
- **Path rajzolás**: alul-közepéről indul, két félkörben rajzolódik (CustomPaint + PathMetric)
- **Fill**: gradient kitöltés (activated state, opacity 0→1 a 0.95 progress felett)
- **Scale**: 1.0 → 1.35x az extra phase-ben
- **Pozíció**: header card alja + 10px, vízszintesen középre igazítva

### Cell Ripple Átmenet

- **Trigger után** indul a ripple
- **Bal felső sarokból** terjed jobbra-lefelé
- **Sebesség**: ~400ms a teljes grid
- **Cella átmenet**: ahol a ripple hullám áthalad:
  - Rövid highlight flash (teal, 50ms)
  - Régi tartalom → új tartalom crossfade (100ms)
- **Ripple distance**: Manhattan distance alapján (row + col index), ~50ms/cella delay

### Gesture Prioritás

- **Vertical pull** (>5px lefelé, <20px horizontálisan) → mode switch
- **Horizontal swipe** (>20px horizontálisan) → hónap váltás (MonthCarousel)
- **Nincs interferencia**: a failOffsetX biztosítja

---

## 5. Pull-Down és PageView együttélés

A jelenlegi MonthCarousel horizontal PageView-t használ. A pull-down gesture a vertical irányra reagál:

- **GestureDetector/Listener** a calendar grid-en: vertical pan detection
- **failOffsetX: [-20, 20]** — ha horizontálisan mozdul 20px+, a carousel veszi át
- **activeOffsetY: [5, ∞]** — 5px lefelé kell az aktiváláshoz
- Ez a roster app-ban bevált minta (Gesture.Exclusive)

---

## 6. Vizuális referenciák

- `docs/superpowers/brainstorming-calendar-modes.html` — összes mode mockup + animáció fázisok
- Roster app: `~/androidapps/roster/src/components/PullModeIndicator.js` — pill animáció referencia
- Roster app: `~/androidapps/roster/src/components/CalendarCarousel.js` — pull gesture referencia

---

## 7. Adatszámítás módok szerint

### A) Dots + Events
- Unit pöttyök: `getDayColumns(dateKey)` → unique parentShiftId-k / standalone blokkok → szín
- Event pillek: `getEventsForDate(dateKey)` → event szín + név

### B) Heatmap
- Összes oszlop: `getDayColumns(dateKey).length`
- Betöltött oszlopok: `.where((c) => c.assignedWorkerId != null).length`
- Százalék: betöltött / összes
- Szín: ≥80% → zöld, ≥40% → sárga, <40% → piros

### C) Unit Pills
- Unitok: unique parentShiftId-k + standalone oszlopok
- Unit betöltöttség: unit oszlopai közül hány van betöltve / összes
- Szín: unit szín (shift/skill gradient)
- Progress: betöltött/összes arány

### D) Mini Bars
- Oszlopok: `getDayColumns(dateKey)`
- Bar magasság: assignedWorkerId != null → 100%, null → 0%
- Bar szín: `resolveColumnPrimaryColor(col)`
