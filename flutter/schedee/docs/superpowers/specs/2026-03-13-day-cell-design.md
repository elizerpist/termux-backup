# Day Cell Design — Brainstorming

**Date:** 2026-03-13
**Status:** Brainstorming (nem végleges)

---

## Jelenlegi állapot

A naptár day cell jelenleg:
- Napszám (felül)
- Színes pöttyök az alján (drop-olt unitok)
- Body terület üres

---

## Felmerült opciók a body területre

### A) Kis unit-sávok
```
┌──────────┐
│ 15       │
│ ▬▬▬▬▬▬  │  ← teal (Délelőtti)
│ ▬▬▬▬▬▬  │  ← narancs (Éjszakai)
│ ▬▬▬▬▬▬  │  ← teal (Délelőtti x2)
└──────────┘
```
Vékony, 3-4px magas, lekerekített, egyszínű sávok. Minden drop-olt unithoz egy sáv. Vizuálisan mutatja a darabszámot. Pöttyök feleslegessé válnak.

### B) Worker-fill badge
```
┌──────────┐
│ 15       │
│          │
│    3/5   │  ← 3 worker betöltve 5-ből
└──────────┘
```
Hány oszlopban van worker vs. hány oszlop van összesen. Esetleg progress-bar vagy heat-map háttér.

### C) Üres marad
A body szándékosan üres. Pöttyök jelzik a unitokat, részletek tap-ra nyíló overlay-ben. "Less is more" megközelítés.

### D) Stacked mini-chip-ek
```
┌──────────┐
│ 15       │
│ Dél      │  ← 8px chip, unit neve rövidítve + szín
│ Éjsz     │
└──────────┘
```
Olvasható de zsúfolt lehet.

### E) Hőtérkép háttér + fill badge
```
┌──────────┐
│ 15       │  ← háttér: piros (20% fill) → zöld (100% fill)
│          │
│    3/5   │
└──────────┘
```
Minimális, háttérszín azonnal mutatja az állapotot.

### F) Mini Gantt
```
┌──────────┐
│ 15       │
│ ██░░██   │  ← oszlopok időtengely mentén
│ ████░░   │
│    3/5   │
└──────────┘
```
Oszlopok mini időcsíkként, kitöltött = van worker, üres = nincs.

### G) Stacked color bar
```
┌──────────┐
│ 15       │
│          │
│ ▓▓▓░░   │  ← egy sáv szegmentálva: 3 kitöltve, 2 üres
└──────────┘
```
Egyetlen vízszintes progress bar, szegmensenként egy oszlop.

### H) Sávok + hőtérkép háttér kombináció
```
┌──────────┐  ← háttér: halvány zöld (80% fill)
│ 15       │
│ ▬▬▬▬▬▬  │  ← teal
│ ▬▬▬▬▬▬  │  ← narancs
└──────────┘
```
Sávok = unitok, háttérszín = fill állapot.

---

## Pöttyök kérdése

Jelenleg a pöttyök unitokat ábrázolnak. Lehetőségek:
- **Pöttyök = unitok** → body-ban mehet a worker fill info
- **Pöttyök = oszlopok** → body-ban mehet a unit info
- **Pöttyök eltűnnek** → sávok átveszik a szerepüket

---

## Multi nézet

A day cell multi nézetű lesz (vertikális swipe vagy dedikált gomb), különböző adatokat mutatva. Részletek később definiálandók.

---

## Event megjelenítés a day cell-ben

Az eventek (meeting, csapatépítő, stb.) a shiftek mellett jelennek meg. Döntés: az eventek a beosztás view-ban maradnak (nem kapnak külön bottom nav gombot).

Felmerült event megjelenítési opciók:

### 1. Layer (szűrő pill)
Event pill a header card-ban szűrőként: shift/event/mindkettő. Day cell-ben eltérő vizuális nyelv (pl. pont + szöveg).

### 2. Timeline szalag
Naptár tetején vékony horizontális szalag az eventekkel.

### 3. Badge a napszámon
Napszám köré karika/ikon ha van event. Tap → popup.

### 4. Google Calendar-stílusú szövegsor
Szöveges sorok a cell-ben, shift sávok felett.

### 5. Oldalsó jelölő (side marker)
Függőleges színes csík a cell bal szélén.

### 6. Dual-pane
Bal: shift naptár, jobb: event lista. Csak tablet/landscape.

**Döntés:** Az eventek a shiftek között jelennek meg a beosztás view-ban (layer megközelítés). A header card-ban az Event pill marad.
