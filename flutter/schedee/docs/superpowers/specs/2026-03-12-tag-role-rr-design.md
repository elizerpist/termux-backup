# Tag, Role & Round-Robin System Design

**Date:** 2026-03-12
**Status:** Approved

---

## Problem Statement

The existing system suppresses tags inside Roles (tag becomes inactive) and forbids time-overlapping skills on the same tag. These two restrictions prevent valid scheduling scenarios where:
- A tagged skill inside a Role should still participate in round-robin rotation
- Overlapping skills sharing a tag should be placed in the same column (one worker, parallel responsibilities)

## Design Decision

Two changes to the current system:

1. **Tag active inside Roles** — tags are no longer suppressed when a skill is inside a Role
2. **Tag overlap restriction lifted** — overlapping skills can share a tag (same column, same worker)

Role and Tag remain separate, orthogonal concepts.

## Core Definitions

### Tag = Rotational Identity
- Determines column placement AND round-robin participation
- 1 tag = 1 column group
- Skills sharing a tag are placed in the same column
- A skill can have one tag (or none)

### Role = Spatial Binding
- Forces skills into the same column (same worker)
- Independent of rotational identity
- One Role = one column = one worker
- Role is an atomic unit in the UI

### Round-Robin (RR) Constraint
- Defines which tags swap with each other (e.g., tag1 <-> tag2 <-> tag3)
- Multiple independent RR constraints can coexist (e.g., RR1: tag1 <-> tag2, RR2: tag3 <-> tag4)
- Modes: perSlot, perDay, perWeek

## Implicit Skill Behaviors

These are NOT separate features or settings. They are automatic consequences of a skill's tag and Role membership:

| Tag? | Role? | Behavior |
|------|-------|----------|
| Yes | No | **Swappable** — moves with its tag during RR |
| No | Yes | **Column-fixed** — stays in Role's column regardless of RR |
| Yes | Yes | **Skill-bound** — in Role's column initially, moves with tag during RR |
| No | No | **Auto-arranged** — solver places freely |

## When is a Role Needed?

A Role is only necessary when skills in the same column need different tag configurations:

| Goal | Tag alone sufficient? | Role needed? |
|------|-----------------------|--------------|
| Same column, same RR | Yes (same tag) | No |
| Same column, no RR | Yes (same tag, no RR constraint) | No |
| Column-fixed: some rotate, others stay | No | **Yes** |
| Different RR constraints in same column | No | **Yes** |

## Code Changes Required

### TagManager.isTagActive()
Current: returns `false` if skill is inside a Role
New: always returns `true` (tag active everywhere)

```dart
// BEFORE
static bool isTagActive(String skillId) {
    return AppDatabase.instance.getSkillRole(skillId) == null;
}

// AFTER
static bool isTagActive(String skillId) {
    return true;
}
```

### Tag overlap validation
Current: blocks overlapping skills from sharing a tag
New: allow overlapping skills to share a tag (same column, one worker)

### New data model: RoundRobinConstraint

```dart
class RoundRobinConstraint {
  String id;
  List<String> participatingTagIds;
  RRMode mode;
}

enum RRMode { perSlot, perDay, perWeek }
```

## Per-Slot RR: Time Alignment Constraint

Per-slot rotation only works at time boundaries where ALL skills in ALL participating tags have a boundary. Non-aligned slots block per-slot RR; rotation falls back to per-day.

## Key Examples

### Column-fixed (only possible with Role)

Role: {Vizsgalo(tag2), Admin(no tag)}, RR: tag1 <-> tag2

```
         Column 1 (Worker A)         Column 2 (Worker B)
 8-12:   Fekteto (tag1)              Vizsgalo (tag2) + Admin (fixed)
12-16:   Vizsgalo (tag2)             Fekteto (tag1) + Admin (fixed)
16-20:   Fekteto (tag1)              Vizsgalo (tag2)
```

Admin stays with Worker B always. Vizsgalo rotates freely.

### Multi-RR in same column (only possible with Role)

Role: {Vizsgalo(tag2), Admin(tag3)}, RR1: tag1 <-> tag2, RR2: tag3 <-> tag4

Both skills start in the same column (Role binding) but rotate independently with their respective RR partners.

## Full specification

See PROJECT.md for the complete specification including all constraints, solver architecture, and behavior matrix.
