# Shift Break (Ebédszünet) — Design Spec

**Dátum:** 2026-03-19

## Összefoglaló

Szünet (break) támogatás a ShiftGroup szintjén. A szünet opcionális, fix időpontú, és a daily breakdown-ban vizuálisan megjelenik horizontális csíkként. A munkaidő (oszlop start/end) nem változik — a szünet levonásként jelenik meg a statisztikáknál (későbbi feature).

## Döntések

- **Break entitás helye:** ShiftGroup property (nem column, nem day, nem global)
- **Indoklás:** A shift a természetes csoportosító; ez ösztönzi a user-t, hogy skill-eket shift-be szervezze. RR (round robin) esetén is működik — a skill-ek forognak, de a szünet fix időpontú.
- **Beleszámít-e a munkaidőbe:** Ha beleszámít, nincs értelme trackelni → a break feature lényege a levonás. A "beleszámít" toggle a statisztikák feature-nél lesz releváns.
- **Standalone skill-ek:** Nem kapnak break-et. Ha break kell, a user shift-be rakja.

## Modell változás

### ShiftGroup

Két új opcionális mező:

```dart
final int? breakStartMins;    // pl. 720 = 12:00, null = nincs szünet
final int? breakDurationMins;  // pl. 30 (percben)
```

- Mindkettő `null` → nincs szünet (alapértelmezett)
- Ha az egyik be van állítva, a másik is kötelező
- Hive persistence: meglévő `toJson`/`fromJson` bővítése

## UI

### Shift szerkesztő screen

- Új opcionális szekció: **Szünet**
- Toggle: ki/be
- Bekapcsolva: időpont picker (start) + időtartam picker (perc)

### Daily Breakdown vizuál

- Horizontális csík a shift-hez tartozó oszlopokon keresztül
- Pozíció: `breakStartMins` alapján
- Magasság: `breakDurationMins` alapján (arányosan a többi blokkhoz)
- Stílus: shift színe halványan, dashed/vonalkázott minta — megkülönböztethető a skill blokkoktól

## Solver / Statisztikák (későbbi feature)

- `effektívMins = column.totalMins - breakDurationMins`
- Csak azoknál az oszlopoknál, ahol `parentShiftId` break-es shift-re mutat
- A solver constraint-ek (max_daily_hours, even_hours stb.) majd konfigurálhatóvá válnak: bruttó vagy nettó munkaidővel számoljanak

## Pattern kompatibilitás

Nincs változtatás szükséges — a pattern shift-et referál, a shift tartalmazza a break adatokat, automatikusan öröklődik.

## Érintett fájlok

- `lib/core/models/shift_group.dart` — modell bővítés
- `lib/core/database/app_database.dart` — persistence
- `lib/presentation/screens/daily_breakdown_overlay.dart` — vizuális csík renderelés
- Shift szerkesztő screen (add/edit shift) — UI szünet beállítás
