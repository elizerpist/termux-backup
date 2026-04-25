# Bottom Navigation & Header Card Pillek — Brainstorming

**Date:** 2026-03-13
**Status:** Brainstorming (nem végleges)

---

## Bottom Navigation (5 gomb)

```
[Beosztás] [Attendance] [Pihenőszoba] [Értesítések] [Statisztika]
```

Ez a **boss app**. A workerek külön appot kapnak.

---

## 1. Beosztás (Schedule)

### Header card pillek:
```
[Calendar] [List] [Kanban] [Worker] [Event]
```

**Calendar** — Havi naptár grid, day cell-ek shift sávokkal/pöttyökkel, drag-drop unitok
**List** — Sorok = napok, jobb oldalt container column (unit pill-ek + column pill-ek), worker assignment
**Kanban** — Grid: Y = napok, X = unit típusok, kártyák instance-ekkel és slotokkal
**Worker** — Worker lista expandable mini-naptárakkal, oszlop párosítás
**Event** — Eventek kezelése (meeting, csapatépítő, stb.), worker meghívás

### Bottom card (expanded):
- Unit lista (shift/role/skill drag-drop)
- Automatizálás szekció:
  - Constraint lista (flat lista, drag-and-drop rendezés)
  - FAB → Constraint varázsló
  - Szabálycsomagok mentés/betöltés
  - Solver indítás gomb

### Header card fogaskerék dropdown:
- Engine beállítások (mód, score számítás, heuristic, acceptor, move-ok)
- Műszaknapló (audit log)

---

## 2. Attendance

### Header card pillek:
```
[Dashboard] [Jelenlét] [Jelenlét térkép] [Műszaknapló]
```

**Dashboard** — Mai nap összefoglaló:
- Ki dolgozik most, ki hiányzik
- Attendance státusz (megjelent / nem jelent meg / késik)
- Nyitott kérelmek száma
- Constraint sértés figyelmeztetések
- Gyors számok (mai worker szám, betöltöttség %)

**Jelenlét** — Jelenlét kezelés:
- QR kód generálás (amit a worker leolvas)
- Mai jelenlét lista (kik olvasták le, mikor)
- Hiányzók listája
- Késések
- Kézi jelölés (ha QR nem működik)

**Jelenlét térkép** — Havi jelenlét áttekintés:
- Worker × nap mátrix (megjelent / hiányzott / késett / táppénz)
- Havi összesítés workerenként (jelenlét %)
- Trendek (ki hiányzik sokat)

**Műszaknapló** — Audit log:
- Beosztás változások (ki módosított mit, mikor)
- Solver futások és eredmények
- Constraint sértések history
- Export

---

## 3. Pihenőszoba

### Header card pillek:
```
[Shift Marketplace] [Chat] [???] [???]
```

**Shift Marketplace** — Műszak csere piactér:
- Workerek felajánlják a műszakjukat
- Más workerek elfogadhatják
- Boss jóváhagyás (automatikus vagy manuális)
- Solver futtatás jóváhagyás után (ha befolyásolja a beosztást)

**Chat** — Kommunikáció:
- Boss ↔ worker üzenetváltás
- Csoportos chat (csapatonként)
- Gyors kérdések, koordináció

### További pill ötletek:
- **Kérelmek** — Szabadság/táppénz kérelem beadása és státusz kezelés
- **Faliújság** — Boss hirdetményei, közlemények (egyirányú, nem chat)
- **Csapatom** — Ki van ma műszakban, elérhetőségek
- **Szavazás/Felmérés** — Boss szavazást indít (pl. "melyik hétvégén jöttök szívesen?")

---

## 4. Értesítések (Notifications)

### Header card pillek:
```
[Összes] [Beosztás] [Kérelmek] [Rendszer]
```

**Összes** — Minden notification időrendben
**Beosztás** — Beosztás változások, solver eredmények, constraint sértések
**Kérelmek** — Csere/szabadság kérelmeknél jóváhagyás/elutasítás akciógombokkal
**Rendszer** — Attendance figyelmeztetések, app értesítések, rendszerüzenetek

---

## 5. Statisztika

### Header card pillek:
```
[Worker] [Shift] [???] [???]
```

**Worker** — Worker szintű statisztikák:
- Havi/heti óraszám
- Túlóra
- Jelenlét %
- Skill eloszlás
- Összehasonlítás workerek között

**Shift** — Műszak szintű statisztikák:
- Betöltöttség (%)
- Skill lefedettség
- Napi/heti trendek

### További pill ötletek:
- **Attendance** — Jelenlét statisztika (hiányzás %, késés %, trendek)
- **Constraint** — Solver teljesítmény, constraint sértés trendek, szabálycsomag összehasonlítás
- **Költség** — Bérköltség, túlóra költség, havi/heti breakdown
- **Trend** — Időbeli trendek (havi összehasonlítás, szezonalitás)
- **Export** — Riport generálás (PDF, Excel)
