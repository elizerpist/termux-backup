# Day Card System — Design Spec

**Date:** 2026-03-13
**Status:** Superseded by 2026-03-24 DayCard Overhaul

> **[2026-03-24 UPDATE]** Ez a spec elavult. A rendszer 2 típusra egyszerűsödött (green/red — engedélyező/tiltó), a yellow típus megszűnt. Minden kártya egyedi `colorSlot`-ot kap (7 zöld vagy 7 piros árnyalat). A popup dialógus fullscreen `EditDayCardScreen`-re cserélve. A `yellow_day_avoidance` constraint törölve — a prioritás a constraint pozíciójából jön. Lásd: `docs/superpowers/plans/2026-03-24-daycard-overhaul.md`

---

## Összefoglaló

Egyedi kártyarendszer a workerek napi elérhetőségének és preferenciáinak jelölésére. A fix piros/sárga/zöld rendszer helyett a user tetszőleges számú kártyát hozhat létre 3 típusban (piros/sárga/zöld). A típus határozza meg a constraint viselkedést, a kártya neve a konkrét jelentést.

---

## 1. Adat modell

### DayCard entitás

```dart
class DayCard {
  String id;
  String name;           // "Szabadság", "Szívesen dolgozik"
  DayCardType type;      // red, yellow, green
  int sortOrder;
}

enum DayCardType { red, yellow, green }
```

- Rövidítés: automatikus, a név első 2 betűje nagybetűvel (`Szabadság → SZ`, `Táppénz → TP`)
- Nincs szín választó — a szín a típusból jön (fix zöld/sárga/piros)
- Nincs ikon

### WorkerCardConfig — per-worker óraérték (csak piros kártyáknál)

```
Map<String, Map<String, double>> _workerCardConfigs;
// workerId → { cardId → hours }
// Pl: "anna_id" → { "szabadsag_id" → 8.0, "tappenz_id" → 4.0 }
```

- Csak piros kártyáknál van értéke
- Zöld/sárga kártyáknál nem alkalmazható
- Default érték: `worker.maxMonthlyHours / 20`

### WorkerDayCard — napi kártya hozzárendelés

```
Map<String, Map<String, String>> _workerDayCards;
// workerId → { dateKey → cardId }
// Pl: "anna_id" → { "2026-03-07" → "szabadsag_id", "2026-03-10" → "inkabb_ne_id" }
```

- Egy worker egy naphoz max 1 kártya

### Hive persistence

| Hive key | Tartalom |
|----------|----------|
| `db_day_cards` | Kártya definíciók (List<DayCard>) |
| `db_worker_card_configs` | Worker-kártya óraértékek (piros only) |
| `db_worker_day_cards` | Napi kártya hozzárendelések |

---

## 2. Kártya kezelés UI (Header Card dropdown)

A Header Card fogaskerék dropdown-jában új szekció: **"Nap kártyák"**.

### Kártya létrehozás
- "Új kártya" gomb → dialog:
  - **Név** (szöveges input)
  - **Típus** (3 szegmentált gomb: Zöld / Sárga / Piros)
  - Mentés
- Alapjáraton nincs kártya — a user hozza létre

### Kártya szerkesztés/törlés
- Tap a kártyára → szerkesztés (név, típus)
- Minden kártya jobb felső sarkában törlés gomb
- Törléskor: ha van worker-nap hozzárendelés, figyelmeztetés

### Drag-and-drop sorrendezés
- A kártyák sorrendje módosítható húzással

---

## 3. Worker beállítások (AddWorker/EditWorker)

### "Kártya órák" szekció
- **Csak piros típusú kártyáknál** jelenik meg
- Csak akkor látszik ha léteznek piros kártyák a rendszerben
- Lista a piros kártyákból, mindegyik mellett szám input (órák)
- Default: `worker.maxMonthlyHours / 20`

**Példa:**
```
Kártya órák
┌─────────────────────────────┐
│ Szabadság          [ 8 ] h │
│ Táppénz            [ 4 ] h │
└─────────────────────────────┘
```

### Felhasználás
A solver a worker havi effektív kapacitását így számolja:
```
effektívÓrák = maxMonthlyHours − Σ(piros napok × workerCardConfig[cardId])
```

---

## 4. Worker mini naptár — kártya strip + festés

### Card strip elhelyezés
- Worker header (név sor) **alatt**, naptár **felett**
- Vízszintesen scrollozható
- Sorrend: zöld → sárga → piros (sortOrder-en belül)
- Csak akkor jelenik meg ha léteznek kártyák a rendszerben
- Ha nincs kártya: naptár közvetlenül a header alatt (jelenlegi viselkedés)

### Kártya megjelenés a strip-ben
- Card alakú (nem pill): lekerekített téglalap, szín típus hátterével, név felirattal
- Halvány keret + halvány háttér inaktív állapotban

### Interakció — két mód

**Inaktív mód (nincs kártya kiválasztva):**
- Card-ok halvány kerettel pihennek
- Tap a napcellán = skill chip assign/unassign (jelenlegi viselkedés)

**Festés mód (kártya kiválasztva):**
- Aktív kártya: vastagabb keret + árnyék, többi elhalványul (opacity)
- Tap a napcellán = ráfesti az aktív kártya színét
- Újra tap ugyanarra a napra = törli (toggle)
- Újra tap az aktív kártyára = deselect, vissza inaktív módba

### Napcella megjelenés (F dizájn — csak színes header)

| Kártya típus | Header | Tartalom | Chipek |
|-------------|--------|----------|--------|
| **Zöld** | Zöld háttér, napszám zöld | Chipek változatlanul | Igen |
| **Sárga** | Sárga háttér, napszám sárga | Chipek változatlanul | Igen |
| **Piros** | Piros háttér, napszám piros | Kártya rövidítés (SZ/TP) | Nem — worker nem elérhető |
| **Nincs** | Szürke (jelenlegi) | Chipek változatlanul | Igen |

**Színek:**
- Zöld header: `rgba(76,175,80,0.3)`, szöveg: `#2E7D32`
- Sárga header: `rgba(255,193,7,0.35)`, szöveg: `#F57F17`
- Piros header: `rgba(244,67,54,0.3)`, szöveg: `#C62828`
- Mai nap: `#E8FAF9` háttér, `rgba(0,188,172,0.35)` keret (változatlan)

---

## 5. Constraint integráció

### H4 — Red day (hard, −∞)
- **Módosítás:** `VacationBlock` és `SickLeaveBlock` összevonása → `RedCardBlock`
- Bármely piros típusú DayCard triggereli
- Nem kártyaspecifikus — minden piros kártya egyformán blokkol
- Evaluate: worker napjához piros kártya van rendelve ÉS be van osztva → sértés (−∞)

### S3 — Green day preference (soft)
- **Módosítás:** kártyánként konfigurálható pontszám
- Paraméter: `Map<String, double> cardScores` — cardId → pontszám
- Default: +20 minden zöld kártyához
- Evaluate: worker napjához zöld kártya van rendelve ÉS be van osztva → reward (kártya pontszáma)
- Constraint varázsló: zöld kártyák listája, mindegyikhez egyedi csúszka

**Példa:**
- "Szívesen dolgozik" → +20 (magasabb prioritás)
- "Szívesen túlórázik" → +10 (alacsonyabb prioritás)

### S4 — Yellow day avoidance (soft)
- **Módosítás:** kártyánként konfigurálható pontszám
- Paraméter: `Map<String, double> cardScores` — cardId → pontszám
- Default: −15 minden sárga kártyához
- Evaluate: worker napjához sárga kártya van rendelve ÉS be van osztva → penalty (kártya pontszáma)
- Constraint varázsló: sárga kártyák listája, mindegyikhez egyedi csúszka

### Kapacitás számítás (solver input)
- Nem külön constraint, hanem a solver input kalkuláció része
- Worker havi effektív órák = `maxMonthlyHours − Σ(piros napok × workerCardConfig[cardId])`
- Ezt az `EvenHours` és `EvenOvertime` constraint-ek használják szórás számításnál

### Constraint varázsló bővítés
- S3/S4 konfigurálásánál: kártya lista jelenik meg, mindegyik mellett egyedi pontszám csúszka
- Új kártya létrehozásakor: a meglévő S3/S4 constraint-ek automatikusan default pontszámmal veszik fel

---

## 6. List mode vizualizáció

- A List mode napi soraiban a worker neve mellett: kis színes badge (kártya szín + rövidítés)
- Piros kártyás worker: sor halványabb / áthúzott — jelzi hogy nem elérhető
- Shift/Kanban/Calendar módba nem kell napszín vizualizáció

---

## 7. Ami NEM része ennek a spec-nek

- **Képzés / globális event** — más modell (skill/event + jelenlétigazolás), későbbi feature
- **Worker self-service** — backend fázisban, nem az admin app-ban
- **Jóváhagyási workflow** — backend fázisban
