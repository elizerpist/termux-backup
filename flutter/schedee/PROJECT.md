# PROJECT.md

## Application Overview

This project is a shift scheduling application built with Flutter.

The application is designed for environments where work responsibilities are defined by time-based skill blocks, such as hospitals, emergency departments, logistics centers, or production environments.

The system schedules workers based on skills, time ranges, and grouped responsibilities.

The app automatically calculates non-overlapping columns of work requirements and assigns workers who possess the required competencies.

---

## Core Scheduling Model

The scheduling system is built around four core entities:

**Skill → Tag → Role → Shift Layout**

- **Skill** — the atomic, indivisible work unit (location + competency + time range)
- **Tag** — rotational identity: determines which column a skill belongs to and how it participates in round-robin
- **Role** — spatial binding: forces skills into the same column (same worker), independent of rotation
- **Shift** — container that holds skills and roles for a day's scheduling

---

## Skill (Smallest Unit)

A Skill is the smallest scheduling unit.

A skill represents:
- a location or responsibility
- a required competency
- a time range

Example skills:
- Emergency Room Bed 8–12
- Emergency Room Bed 12–16
- Emergency Room Bed 16–20
- Examination Room 8–12
- Examination Room 12–16
- Examination Room 16–20

Each skill contains:
- name
- start time
- end time
- required competency
- color
- optional folder/category
- optional tag (see Tag System)

Skills are created by the user in the Skill Management interface.

The user can organize skills into folders (for example a "Shift" folder), but the folder structure itself does not determine scheduling logic.

---

## Tag System

### Definition

A **Tag** is a label assigned to individual skills. The tag serves two purposes:

1. **Column identity** — skills sharing the same tag are placed into the same column
2. **Round-robin identity** — skills with the same tag participate in RR rotation as a group

> **A Tag megmondja HOGYAN viselkedik a skill a rotáció során (cserélődik-e, és kivel).**

### Key Properties

- A tag is a lightweight label — not a folder or container
- A skill can have **one tag** (or none)
- Multiple skills sharing the same tag form a **column group**
- Tags are created and managed in the Tag Management UI
- Tags have: id, name, colorSlot, sortOrder

### Tag and Column Assignment

When skills are dropped onto a day:
- Skills with the **same tag** → placed into the **same column**
- Skills with **no tag** → auto-arranged by the solver into available columns
- Skills with **different tags** → placed into **different columns**

### Tag Overlap Rules

**Standalone skills (not in a Role):**
- Skills sharing a tag that **overlap in time** are placed in the **same column**
- One worker performs both skills simultaneously (parallel responsibilities)
- This is equivalent to Role behavior, but the skills also share RR identity

**Skills inside a Role:**
- Skills inside a Role can have tags (tags are active inside Roles)
- Overlapping skills in the same Role can share the same tag
- See "Role and Tag Interaction" section for detailed behavior

### Example — Tag-Based Column Arrangement

Skills: Fektető 8–12, 12–16, 16–20 (tag1), Vizsgáló 8–12, 12–16, 16–20 (tag2)

```
         Column 1 (tag1)    Column 2 (tag2)
 8–12:   Fektető            Vizsgáló
12–16:   Fektető            Vizsgáló
16–20:   Fektető            Vizsgáló
```

### Example — Tag with Overlapping Standalone Skills

Skills: Fektető 8–12 (tag1), Admin 8–12 (tag1) — both tag1, overlapping

```
         Column 1 (tag1)
 8–12:   Fektető + Admin    ← one worker does both simultaneously
```

This is functionally equivalent to placing them in a Role, with one difference: both participate in RR (see Round-Robin section).

---

## Role (Spatial Binding)

### Definition

A **Role** is a folder/group of skills that are bound to the **same column** (same worker).

> **A Role megmondja HOVA kerül a skill (oszlop). Az oszlop-kötést a rotációs identitástól függetlenül biztosítja.**

### Key Properties

- A Role maps to **one column** = one worker position
- A Role can contain skills that **overlap in time** (parallel responsibilities for one worker)
- A Role can contain **gaps** (user-controlled composition)
- One Role → One Worker. A single worker is always assigned to the entire role.
- The Role is an **atomic unit** in the UI: it moves as one block, the solver cannot split it.

### When is a Role needed?

A Role is **only necessary** when skills in the same column need **different tag configurations**:

| Scenario | Role needed? | Why? |
|----------|-------------|------|
| Taged skill + untagged skill in same column | **YES** | Column-fixed: untagged skill stays, tagged skill rotates |
| Skills with different RR tags in same column | **YES** | Different RR constraints, one column |
| All skills same tag | **NO** | Tag alone handles column binding |
| No tags at all, static | **NO** | Auto-arrange handles it |

### Role and Tag Interaction

Skills inside a Role can optionally have tags. The **tag determines RR behavior**, the **Role determines column binding**:

| Skill in Role | Has tag? | Column | RR behavior |
|---------------|----------|--------|-------------|
| Tagged | Yes | Role's column | Moves with tag during RR |
| Untagged | No | Role's column | **Fixed** — stays in column regardless of RR |

This separation of concerns is the Role's unique capability. Without a Role, a skill's tag determines BOTH its column AND its RR behavior — they cannot be separated.

### Example — Column-Fixed Behavior (only possible with Role)

Role: {Vizsgáló 8–12(**tag2**), Vizsgáló 12–16(**tag2**), Vizsgáló 16–20(**tag2**), Admin 8–12(**—**), Admin 12–16(**—**)}

RR constraint: tag1 ↔ tag2

```
         Column 1 (Worker A)         Column 2 (Worker B)
 8–12:   Fektető (tag1)              Vizsgáló (tag2) + Admin (fixed)
12–16:   Vizsgáló (tag2)             Fektető (tag1) + Admin (fixed)     ← Vizsg swapped, Admin stayed!
16–20:   Fektető (tag1)              Vizsgáló (tag2)
```

Admin is **always Worker B** — column-fixed. Vizsgáló rotates freely with Fektető. This behavior is **impossible without a Role**.

### Example — Different RR Constraints in Same Column

Role: {Vizsgáló 8–12(**tag2**), Vizsgáló 12–16(**tag2**), Vizsgáló 16–20(**tag2**), Admin 8–12(**tag3**), Admin 12–16(**tag3**)}

RR1: tag1 ↔ tag2 (Fektető ↔ Vizsgáló)
RR2: tag3 ↔ tag4 (Admin ↔ Őrző)

Vizsgáló participates in RR1, Admin participates in RR2. Both start in the same column (Role binding) but rotate independently with their respective RR partners.

### Role Movement Rules

- The system always moves a Role as a single atomic unit — it never splits a Role's contents automatically.
- Skills cannot be extracted from a Role by the system. Only the user can restructure Role contents.
- A Role can be dropped onto a standalone Skill to extend a column.
- An empty Role cannot exist. A Role is created when the user drops one Skill onto another.

---

## Shift Layout

A Shift Layout is the daily structure where skills and roles are placed into time columns.

The layout is calculated automatically.

The application places skills into columns, where:
- each column represents a continuous work lane
- skills inside the same column must not overlap in time **unless** they share a tag or are in the same Role

Each column represents one worker position.

---

## Automatic Column Calculation

The system automatically calculates the minimum number of columns required to place all skills without time conflicts.

Rules:
- Skills cannot overlap inside the same column **unless** explicitly bound (same tag or same Role)
- The system always tries to minimize the total column count
- Tag-based grouping takes priority: same tag → same column
- Role-based grouping takes priority: same Role → same column
- If a new skill is created that overlaps existing skills, a new column may be generated

Example:

Existing skills: 8–12, 12–16, 16–20 → fit into one column.

New skill: 6–13 → overlaps with multiple existing skills → must be placed into a new column.

---

## Worker Assignment

Workers have competencies.

Workers can only be assigned to columns where they satisfy the requirements.

For a column assignment: worker must have competencies for every skill contained in that column.

For a role assignment: worker must have competencies for all skills inside the role group.

**After round-robin rotation**, the solver re-validates worker eligibility. If a worker cannot cover all required competencies in their column after rotation, the solver warns the user.

---

## Visualization

The application will visualize the shift layout as:
- vertical time columns
- stacked skill blocks
- grouped role blocks

Future UI views:
- Calendar View
- List View
- Kanban View

All views must rely on the same centralized scheduling logic.

---

## Centralized Logic

All core logic must be centralized and reusable.

Examples:
- SkillLayoutEngine
- ColumnCalculationService
- WorkerEligibilityService
- SkillColorService
- TagManager

UI components must never implement scheduling logic. They should only render the output of the scheduling services.

---

## Color System

Skills, roles, tags, and workers use colors for visual identification.

Color logic must be centralized. If a color changes, the change must propagate across all views automatically.

All components must use a shared color service.

---

## Data Access

All data must be accessed through repositories.

Examples:
- SkillRepository
- RoleRepository
- WorkerRepository
- ShiftRepository
- TagRepository

Views must never query raw data directly.

---

## Design Philosophy

Key principles:
- centralized logic
- reusable components
- minimal duplication
- predictable data flow
- clear separation between UI and scheduling logic

The scheduling engine should always remain independent from UI components.

---

## App Operating Principles (Detailed)

### 1. Skill — The Atomic Unit

A **Skill** is the smallest, indivisible unit of the scheduling system.

Every skill has:
- a **start time** and an **end time**
- a name and a required competency
- an optional **tag** (rotational identity)

Skills are the building blocks of everything else in the system.

---

### 2. Tag — Rotational Identity

A **Tag** defines which column a skill belongs to and how it participates in round-robin rotation.

Key rules:
- **1 tag = 1 column** — all skills with the same tag are placed in the same column
- Tags are **active everywhere** — on standalone skills and inside Roles
- Overlapping skills with the same tag → one column, one worker does both simultaneously
- A skill without a tag is either auto-arranged (standalone) or column-fixed (inside a Role)

The tag does NOT determine column binding independently of RR — it serves both purposes simultaneously. To separate column binding from RR identity, a **Role** is needed.

---

### 3. Role — Spatial Binding

A **Role** is a folder/group of skills that are assigned to **one worker** (one column).

Key rules:
- A Role can contain skills that **overlap in time** (parallel responsibilities)
- A Role can contain skills with **different tags** or **no tags**
- Tagged skills in a Role → participate in their tag's RR
- Untagged skills in a Role → **column-fixed** (stay with the worker)
- The Role provides **column binding independent of rotational identity**

The Role is needed when:
1. **Column-fixed behavior**: tagged + untagged skills in the same column
2. **Multi-RR binding**: skills from different RR constraints in the same column

---

### 4. Shift — The Container

A **Shift** is a folder/container that holds Skills and Roles.

- A Shift can contain **unlimited** skills and roles.
- The **start time of a Shift** is automatically determined as the earliest start time among all its skills.
- The **end time of a Shift** is automatically determined as the latest end time among all its skills.
- The user does not set the Shift's time range manually — it is always derived automatically.

---

### 5. Column Calculation — Minimum Non-Overlapping Columns

When skills are placed inside a Shift, the system automatically arranges them into **columns**.

Rules:
- Skills that **overlap in time** cannot be placed in the same column **unless** they share a tag or are in the same Role.
- The system always aims for the **minimum number of columns** needed.
- Within a column, the system tries to **avoid gaps** — columns should be as continuous as possible.
- Tag-grouped skills are placed together first.
- Role-grouped skills are placed together first.
- The number of columns required equals the **number of workers needed** for that shift.

**Example A — 6 skills, 2 columns (tag-based):**

| Column 1 (tag1)  | Column 2 (tag2)  |
|-------------------|-------------------|
| Fektető 8–12      | Vizsgáló 8–12     |
| Fektető 12–16     | Vizsgáló 12–16    |
| Fektető 16–20     | Vizsgáló 16–20    |

**Example B — 10 skills, 3 columns:**

| Column 1 (tag1)  | Column 2 (tag2)  | Column 3 (tag3) |
|-------------------|-------------------|-----------------|
| Fektető 8–12      | Vizsgáló 8–12     | Őrző 8–11       |
| Fektető 12–16     | Vizsgáló 12–16    | Őrző 11–14      |
| Fektető 16–20     | Vizsgáló 16–20    | Őrző 14–17      |
|                    |                    | Őrző 17–20      |

---

### 6. Hierarchy Within a Shift

The strict hierarchy inside a Shift is:

```
Shift
 └── Role (optional grouping — spatial binding)
      └── Skill (atomic unit, optional tag — rotational identity)
```

Skills can be placed directly into a Shift, or grouped into Roles first.

Roles can then be placed into the Shift just like individual skills.

---

### 7. Worker Assignment

**Workers** have a set of competencies (skills they are qualified to perform).

Assignment rules:

- To assign a worker to a **Role**: the worker must be qualified for **every skill** inside that Role.
- To assign a worker to a **Column**: the worker must be qualified for **every skill** in that column.
- A worker can only be placed where they satisfy **all** skill requirements — partial qualification is not sufficient.
- After **round-robin rotation**, the solver re-checks eligibility for the post-rotation column contents.

**Example:**
If a column contains Fektető 8–12, Fektető 12–16, and Fektető 16–20, the worker must have the Fektető competency.
If a Role contains both Fektető 8–12 and Vizsgáló 8–12, the worker must have both Fektető and Vizsgáló competencies.

---

### 8. Summary of Key Rules

| Rule | Description |
|------|-------------|
| Skill is atomic | Every work unit has a fixed start and end time |
| Tag = rotational identity | Same tag → same column, same RR group |
| Role = spatial binding | Same Role → same column, independent of tag/RR |
| Tag active in Role | Skills inside a Role can have tags (active, not suppressed) |
| Overlap allowed if bound | Overlapping skills in same tag or same Role → one column, one worker |
| Column-fixed via Role | Untagged skill in a Role stays in the column during RR |
| Shift time is automatic | Derived from earliest/latest skill times |
| Columns = workers needed | Minimum columns = minimum staffing requirement |
| Minimize gaps | Column continuity is always preferred |
| Minimize columns | Fewer columns = fewer workers needed |
| Worker eligibility | Worker must qualify for every skill in the assigned role/column |

---

## Role Menu & Data Model

### Storage

Every element (Skill, Role, Shift, Tag) is stored in the **Hive database** with:
- a globally unique generated ID
- name
- color slot
- all element-specific properties

Every element is **unique** — no duplicates are allowed. Uniqueness is enforced by the generated ID.

Elements can be **linked** to each other (e.g., a Skill placed inside a Role, a Role placed inside a Shift, a Tag assigned to a Skill).

---

### Unit System

The Role Menu displays all top-level elements as **units**.

A unit is any top-level element visible in the menu:
- a standalone Skill = 1 unit
- a Role (containing skills) = 1 unit
- an empty Shift folder = 1 unit
- a Shift containing roles/skills = 1 unit

**Key rule: nesting reduces the unit count.**

Example progression:

| State | Units |
|-------|-------|
| 3 standalone skills | 3 units |
| User drops Skill A onto Skill B → Role created | 2 units (1 Role + 1 Skill) |
| User drops the Role into an empty Shift folder | 2 units (1 Shift{Role{2 Skills}} + 1 Skill) |
| User drops the remaining Skill into the Shift | 1 unit (1 Shift{Role{2 Skills} + Skill}) |

**An empty Role cannot exist.** There is no "Add New Role" button. A Role is only created when the user drops one Skill onto another Skill. This means a Role always contains at least 2 skills at creation.

An empty Shift folder **can** exist (created explicitly by the user).

---

### Dropping Units onto Days

Units from the Role Menu can be dropped onto **calendar days**.

- A day can receive **multiple units**: e.g., one Shift unit + several extra Role units + individual Skill units.
- All units dropped onto a day together form the full set of skills to schedule for that day.

**Column calculation order:**
1. First, the system calculates columns for the **contents of each Shift unit** independently, according to the column rules.
2. Then, all remaining units (extra Roles, individual Skills) are arranged into additional columns.
3. All columns are placed **side by side**. The contents of a Shift are never mixed with elements outside it.
4. **Tag-based grouping** is applied: skills with the same tag are grouped into the same column.
5. **Role-based grouping** is applied: skills in the same Role are grouped into the same column.

---

### User Customization of Columns

The **first column arrangement is always automatic**.

After the automatic arrangement, the user can freely customize:
- move a Skill from one column to another
- move a Skill into a new column
- rearrange Roles within the Shift

**User modifications are locked** — once the user adjusts a column, that column's layout is treated as fixed and the system will not touch it again.

When **new units are dropped onto a day that already has a layout**:
- The system recalculates placement only for the newly added elements.
- Only units the user has **not yet modified** are eligible for automatic repositioning.
- Units the user has manually arranged remain fixed.

---

## Round-Robin System

### Definition

Round-robin (RR) is a **constraint-level mechanism** that rotates skills between columns on a per-slot or per-day basis. The goal is to distribute different responsibilities across workers over time.

### RR Constraint Configuration

An RR constraint defines:
- **Participating tags** — which tags swap with each other (e.g., tag1 ↔ tag2 ↔ tag3)
- Multiple independent RR constraints can coexist (e.g., RR1: tag1 ↔ tag2, RR2: tag3 ↔ tag4)

### How RR Works

The solver swaps tagged skills between columns at **time slot boundaries**:

**Example — 2 tags, per-slot rotation:**

```
         Column 1 (Worker A)   Column 2 (Worker B)
 8–12:   Fektető (tag1)        Vizsgáló (tag2)
12–16:   Vizsgáló (tag2)       Fektető (tag1)        ← swapped
16–20:   Fektető (tag1)        Vizsgáló (tag2)        ← swapped back
```

Worker A: Fektető 8–12 → Vizsgáló 12–16 → Fektető 16–20
Worker B: Vizsgáló 8–12 → Fektető 12–16 → Vizsgáló 16–20

### RR and Skill Behavior (Tag + Role Interaction)

The behavior of a skill during RR depends on its tag and Role membership:

| Skill situation | Has tag? | RR behavior |
|-----------------|----------|-------------|
| Standalone, tagged | Yes | **Swappable** — moves with its tag |
| Standalone, no tag | No | **Auto-arranged** — not part of RR |
| In Role, tagged | Yes | **Swappable** — moves with its tag, can leave Role's column |
| In Role, no tag | No | **Column-fixed** — stays in Role's column regardless of RR |

### Per-Slot RR Constraint: Time Alignment

Per-slot rotation can only occur at time boundaries where **all skills in both tags have a boundary**. If a skill spans across a potential swap point, the swap is blocked at that point.

**Example — aligned slots (per-slot RR works):**

```
Fektető:    |████ 8–12 ████|████ 12–16 ████|████ 16–20 ████|
Vizsgáló:   |████ 8–12 ████|████ 12–16 ████|████ 16–20 ████|
Boundaries:              12              16
→ Swaps possible at 12 and 16 ✅
```

**Example — non-aligned slots (per-slot RR blocked):**

```
Fektető:    |████ 8–12 ████|████ 12–16 ████|████ 16–20 ████|
Admin:      |███ 8–11 ███|███ 11–14 ███|███ 14–17 ███|███ 17–20 ███|
Boundaries:            11  12  14  16  17
→ No shared boundary where ALL skills can swap → per-slot RR blocked
→ Rotation only between days
```

### RR with Role — Column-Fixed Example

Role: {Vizsgáló(**tag2**), Admin(**no tag**)}
RR: tag1 ↔ tag2

```
         Column 1 (Worker A)           Column 2 (Worker B)
 8–12:   Fektető (tag1)                Vizsgáló (tag2) + Admin (fixed)
12–16:   Vizsgáló (tag2)               Fektető (tag1) + Admin (fixed)    ← Vizsg moved, Admin stayed!
16–20:   Fektető (tag1)                Vizsgáló (tag2)
```

Admin is **always Worker B**. This is only possible because the Role binds Admin to the column without giving it an RR identity.

### RR with Role — Multi-RR Example

Role: {Vizsgáló(**tag2**), Admin(**tag3**)}
RR1: tag1 ↔ tag2, RR2: tag3 ↔ tag4

Vizsgáló participates in RR1, Admin participates in RR2 — both in the same column initially (Role binding), but rotating with different partners.

### RR Validation

- After RR rotation, the solver checks worker eligibility for the post-rotation column contents
- If no worker can cover all competencies in a mixed column, the solver falls back to grouped arrangement and warns
- Non-aligned time slots that bridge swap boundaries block per-slot rotation for that skill

---

## Constraint Solver Architecture

The scheduling engine is a **heuristic constraint solver**.

> **⚠️ ELAVULT SZEKCIÓ:** Az alábbi H/M/S tier rendszer és fix penalty számok elavultak. A végleges constraint rendszer flat listát használ pozíció+csúszka alapú score-ral. Lásd: **`docs/superpowers/specs/2026-03-14-constraint-solver-rules.md`** — ez az egyetlen igazság forrás a constraint szabályokhoz.

### Rule Priority

Rules are ordered in a **priority list**. The higher a rule appears in the list, the greater its priority during solving.

- The user can create **multiple instances** of any rule type.
- Rules can be **hierarchized** — ordered relative to each other.
- The solver processes rules in priority order, satisfying higher-priority rules first before attempting lower-priority ones.

---

### Hard Constraints (non-negotiable, always enforced)

These are **always active** — they cannot be disabled:

| # | Constraint | Penalty | Description |
|---|------------|---------|-------------|
| H1 | Minimum columns | — | Use the fewest columns possible (= fewest workers needed) |
| H2 | Optimal column composition | — | Prefer columns where a single worker can cover all required skills |
| H3 | No time overlap within a column | −∞ | Two skills in the same column must never overlap in time **unless** they share a tag or are in the same Role |
| H11 | Tag column binding | −100 | Skills sharing the same tag must be placed in the same column |
| H12 | Shift isolation | −70 | Skills inside a Shift are never mixed into columns with skills outside that Shift |
| H13 | User locked layout | −∞ | Any column or assignment the user has manually modified is immutable |
| H14 | Role atomicity | −∞ | The system always moves a Role as a single unit. Untagged skills inside a Role cannot be extracted by the solver. Tagged skills can move with their RR group. |

Additional hard constraints the user can activate:

| # | Constraint | Penalty | Description |
|---|------------|---------|-------------|
| H4 | Red card = no assignment | −∞ | A worker with any red-type DayCard on a day cannot be scheduled on that day. DayCards are user-defined (e.g., "Szabadság", "Táppénz"). See day-card-system-design.md |
| H5 | Rest period enforcement | −90 | After a defined shift or skill, a worker cannot be scheduled for at least N hours |
| H6 | Minimum daily rest between shifts | −90 | Worker must have at least N hours off between the end of one shift and start of the next |
| H7 | Maximum monthly hours | −80 | Worker cannot exceed their defined monthly hour cap |
| H8 | Required skill qualification | −80 | Worker can only be assigned to a column/role if they hold every required skill |
| H9 | Shift separation rules | −75 | Certain shift types cannot follow each other (e.g., night shift cannot be followed by morning shift the next day) |
| H10 | Minimum workers per shift | −70 | A shift must have at least N workers assigned before it is considered valid |

---

### Medium Constraints ("ugly but legal")

Medium constraints sit between hard and soft. Violating them does not break the schedule, but produces a result that is operationally uncomfortable or legally borderline. The solver penalizes violations heavily but does not reject the schedule outright.

All medium constraints are **off by default** and must be activated by the user.

| # | Constraint | Penalty | Description |
|---|------------|---------|-------------|
| M1 | Rest period between shifts | −50 | Worker should have at least N hours off after a shift ends before the next begins. Weaker than H6 — H6 is absolute, M1 is a strong preference. |
| M2 | Max daily shift length | −50 | Warn and penalize if a single worker's column exceeds 12 hours in one day |
| M3 | Max consecutive working days | −40 | Penalize if a worker is scheduled more than N days in a row without a day off |
| M4 | Weekly rest guarantee | −40 | Worker should have at least one full day off per 7-day rolling window |
| M5 | Night shift frequency limit | −35 | Limit how many night shifts a worker can have per month |
| M6 | Night-to-morning transition penalty | −30 | Penalize scheduling a morning shift directly after a night shift, even if H9 is not activated |
| M7 | Column gap penalty | −10 per hour | Penalize gaps within a column (idle time within a worker's assigned day) |
| M8 | Single-skill orphan column | −20 | Penalize a column that contains only one skill if another column could absorb it |
| M9 | Team separation | −25 | Penalize when team members are split across different days without necessity |
| M10 | Uneven weekend load | −20 | Penalize if the same worker covers weekends significantly more than others over the month |
| M11 | Skill monopoly | −15 | Penalize if the same worker is assigned to the same skill type more than N times per week |
| M12 | Partially locked column disturbance | −50 | Penalize if the solver moves a unit that is adjacent to a user-modified layout segment |
| M13 | Tag chain continuation | −20 | Penalize if a column breaks a tag chain mid-sequence |
| M14 | Experience mismatch | −15 | Penalize columns where all workers are junior with no senior present |

---

### Soft Constraints (preferred, not mandatory)

These are satisfied on a best-effort basis, after hard and medium constraints are met.

Constraints marked **[ON]** are active without explicit user configuration. All others are off by default.

Priority stars indicate recommended solver weight (⭐⭐⭐⭐⭐ = highest impact on worker satisfaction).

| # | Constraint | Default | Priority | Description |
|---|------------|---------|----------|-------------|
| S1 | Even overtime distribution | **ON** | ⭐⭐⭐⭐⭐ | Distribute overtime hours as evenly as possible across workers |
| S2 | Even hour distribution | **ON** | ⭐⭐⭐⭐⭐ | Distribute monthly regular hours as evenly as possible across workers |
| S3 | Green card preference | OFF | ⭐⭐⭐⭐ | If a worker has a green-type DayCard on a day, reward scheduling them. Per-card configurable score (e.g., "Szívesen dolgozik" +20, "Szívesen túlórázik" +10). See day-card-system-design.md |
| S4 | Yellow card avoidance | OFF | ⭐⭐⭐⭐ | If a worker has a yellow-type DayCard on a day, penalize scheduling them. Per-card configurable score. See day-card-system-design.md |
| S5 | Weekend fairness | OFF | ⭐⭐⭐⭐ | Distribute weekend shifts evenly across workers over the month |
| S6 | Column continuity | OFF | ⭐⭐⭐ | Prefer columns without internal time gaps |
| S7 | Team cohesion | OFF | ⭐⭐⭐ | Workers in the same team should be scheduled on the same days when possible |
| S8 | Round-Robin pattern | OFF | ⭐⭐⭐ | Apply per-slot or per-day rotation between tagged skill groups |
| S9 | Skill rotation balance | OFF | ⭐⭐ | Avoid assigning the same worker to the same skill every day |
| S10 | Consecutive shift limit | OFF | ⭐⭐ | Soft cap on consecutive working days |
| S11 | Worker preference for shift type | OFF | ⭐⭐ | Workers can declare preferred shift types; match when possible |
| S12 | Minimize column count per day | OFF | ⭐⭐ | When multiple arrangements are equally valid, prefer fewer total columns |
| S13 | Prefer fully covered columns | OFF | ⭐⭐ | Prefer arrangements where every column has a qualified worker available |
| S14 | Team lead presence | OFF | ⭐ | If a team has a designated lead, prefer including them in the shift |
| S15 | Experience balance | OFF | ⭐ | Avoid columns where all assigned workers are junior |
| S16 | Avoid isolated single-skill columns | OFF | ⭐ | If a column contains only one skill and another column could absorb it, prefer the merged layout |

---

### Rule Scope

Every rule has a defined **scope**:

| Scope | Applies to |
|-------|------------|
| Global | All days, all workers, all shifts |
| Per shift type | Only when a specific shift type is involved |
| Per worker | Only applies to one specific worker |
| Per skill | Only applies to columns containing a specific skill |
| Per team | Only applies to members of a defined team |
| Per day type | Weekday / weekend / holiday |

Scopes can be combined. A rule can be scoped to "worker X on weekends only" or "skill Y in shift type Z".

---

### Teams

Workers can be grouped into **Teams**.

- Team members are preferably scheduled on the same day (soft constraint S7).
- A team can have a designated lead.
- Team membership does not restrict worker eligibility — it only influences scheduling preference.

---

### Solver Priority Ordering

The solver evaluates constraints in strict priority order. Each violation carries a numeric penalty. The solver seeks the arrangement that minimizes total penalty.

```
TIER 1 — HARD (absolute blocks, schedule rejected if violated)
  H13  User locked layout         penalty: −∞
  H14  Role atomicity             penalty: −∞
  H4   Red card (any red DayCard)  penalty: −∞
  H3   No time overlap            penalty: −∞ (unless same tag or same Role)
  H11  Tag column binding         penalty: −100
  H8   Required skill qual.       penalty: −80
  H12  Shift isolation            penalty: −70

TIER 2 — MEDIUM (heavy penalty, schedule still emitted with warning)
  M1   Rest period                penalty: −50
  M2   Max daily 12h              penalty: −50
  M12  Partially locked disturbance penalty: −50
  M4   Weekly rest                penalty: −40
  M3   Max consecutive days       penalty: −40
  M9   Team separation            penalty: −25
  M5   Night shift frequency      penalty: −35
  M6   Night→morning transition   penalty: −30
  M13  Tag chain break            penalty: −20
  M10  Uneven weekend load        penalty: −20
  M8   Orphan column              penalty: −20
  M11  Skill monopoly             penalty: −15
  M14  Experience mismatch        penalty: −15
  M7   Column gap                 penalty: −10/hr

TIER 3 — SOFT (preferences, best-effort)
  S1   Even overtime distribution score: stddev × −10
  S2   Even hour distribution    score: stddev × −5
  S3   Green card match           score: per-card configurable (default +20)
  S4   Yellow card violation      score: per-card configurable (default −15)
  S5   Weekend fairness           score: stddev × −8
  S6   Column continuity          score: +20 continuous / −10 gap
  S7   Team cohesion              score: +10 per matched pair
  S8   Round-Robin pattern        score: +15 per correct slot
  S9–S16  (lower weight, configurable)
```

---

### Dart Data Model — Skill

```dart
class Skill {
  String id;
  String name;
  DateTime start;
  DateTime end;
  String competencyId;   // 1 skill = 1 competency (unique)
  String? tagId;         // null = no tag; shared tagId = same column + same RR group
  String? colorSlot;
}
```

### Dart Data Model — Tag

```dart
class Tag {
  String id;
  String name;
  int colorSlot;
  int sortOrder;
}
```

### Dart Data Model — RoundRobinConstraint

```dart
class RoundRobinConstraint {
  String id;
  List<String> participatingTagIds;  // tags that swap with each other
  RRMode mode;                       // perSlot, perDay, perWeek
}

enum RRMode { perSlot, perDay, perWeek }
```

---

### Automatic Full-Month Scheduling

The solver can generate a complete month's schedule automatically.

Process:
1. User defines the days (drops units onto calendar days).
2. User configures the rule set, priorities, and RR constraints.
3. Solver runs in three passes: Hard → Medium → Soft.
4. Output: a full month schedule with all columns assigned to workers.
5. Any constraint violation at Medium level is surfaced as a warning in the UI, not a rejection.

The user can still manually override any assignment after the solver runs. Manual overrides are locked and not touched by subsequent solver runs.

**Recommended minimal activation for acceptable results:**
- Hard: H1, H2, H3, H11, H12, H13, H14 (always on) + H8 (activate)
- Medium: M1, M2, M5 (covers ~80% of operational complaints)
- Soft: S1, S2, S3, S4 (covers ~80% of worker satisfaction)

---

## Tag and Role — Complete Behavior Matrix

### Standalone Skills (no Role)

| Skill A tag | Skill B tag | Overlap? | Behavior |
|-------------|-------------|----------|----------|
| tag1 | tag1 | No | Same column, sequential |
| tag1 | tag1 | Yes | Same column, one worker does both simultaneously |
| tag1 | tag2 | — | Different columns |
| tag1 | — | — | tag1 skill in tag1 column, untagged skill auto-arranged |
| — | — | — | Both auto-arranged |

### Skills Inside a Role

| Skill tag | RR active? | Behavior |
|-----------|-----------|----------|
| Has tag (in RR) | Yes | **Swappable** — moves with tag during RR |
| No tag | — | **Column-fixed** — stays in Role's column |
| Tag X (in RR1) + Tag Y (in RR2) in same Role | Yes | Both move with their respective RR, can split from Role column |

### When is a Role necessary?

| Goal | Tag alone? | Role needed? |
|------|-----------|-------------|
| Skills in same column, same RR | ✅ Same tag | ❌ |
| Skills in same column, no RR | ✅ Same tag (no RR constraint) | ❌ |
| Column-fixed: some skills rotate, others stay | ❌ | **✅ YES** |
| Different RR constraints, same column | ❌ | **✅ YES** |
| UI atomicity (move as block) | ❌ | ✅ (but functionally optional) |
