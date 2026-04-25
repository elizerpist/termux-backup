# CLAUDE.md

## Flutter Project Architecture & AI Development Rules

This repository contains a Flutter shift scheduling application.

When generating, modifying, or refactoring code, follow these rules strictly.

The goal is to maintain a clean, scalable, and conventional Flutter architecture that remains easy to understand even as the application grows.

---

## Core Principles

The codebase must remain:
- Structured
- Predictable
- Convention-based
- Maintainable
- DRY (Don't Repeat Yourself)

Avoid both extremes:

❌ Monolithic files with thousands of lines
❌ Hundreds of micro-files with 5–10 lines each

The goal is clear modular structure without fragmentation.

---

## Architecture Style

Use feature-first architecture with shared core utilities.

```
lib/
  core/
    theme/
    constants/
    utils/
  services/
  data/
    models/
    repositories/
    datasources/
  features/
    workers/
    shifts/
    skills/
    roles/
  presentation/
    screens/
    widgets/
```

---

## Layer Responsibilities

### Presentation Layer

Location: `presentation/`

Contains: screens, widgets, UI layout logic.

Screens represent major views:
- calendar_screen
- list_screen
- kanban_screen
- worker_management_screen

Widgets are reusable UI components:
- WorkerCard
- ShiftCard
- SkillCard

**Widgets must never contain database logic.**

---

### Data Layer

Location: `data/`

Contains: models, repositories, datasources.

Models represent application entities: Worker, Shift, Skill, Role.

Repositories handle data access:
- WorkerRepository
- ShiftRepository
- SkillRepository

**Repositories are the only place allowed to interact with databases or APIs.**

---

### Services Layer

Location: `services/`

Contains reusable business logic shared across multiple features:
- ColorService
- ScheduleGenerationService
- ShiftCalculationService
- WorkerAssignmentService

**Services must remain UI-independent.**

---

## CENTRALIZATION RULE (CRITICAL)

Shared logic must always be centralized. Never duplicate logic across screens, widgets, or features.

Examples of logic that must be centralized:
- Color assignment
- Worker/shift retrieval
- Schedule generation
- Worker assignment logic
- Shift validation
- Skill matching

---

## Example: Color Management

Color logic must be centralized. Example: `ColorService.getColorForEntity(entity)`

If a user changes a color, ALL UI components must automatically reflect the change. Widgets must never calculate colors themselves.

---

## Example: Data Fetching

All views must reuse the same repository functions. Example: `WorkerRepository.getWorkers()` used by list view, kanban view, calendar view, and assignment dialogs.

Views must not implement their own database queries.

---

## Multi-View Rendering Rule

The app contains multiple ways to visualize the same data (Calendar, List, Kanban).

These views must reuse: models, repositories, services, card widgets.

Views should only change layout, not data logic.

---

## BEFORE WRITING CODE RULE

Before adding new code:
1. Search the project for similar functionality.
2. Check services.
3. Check repositories.
4. Check shared widgets.
5. Check utils.

If similar logic exists: reuse or extend it. Do not create duplicates.

---

## STRICT REFACTOR POLICY

If a new feature requires logic that already exists elsewhere, refactor the existing code instead of duplicating it.

❌ BAD: Creating a second worker-fetching function in another file.
❌ BAD: Implementing color logic separately in different widgets.
✅ GOOD: Refactoring logic into `services/`, `repositories/`, or `utils/` and reusing it everywhere.

---

## File Creation Policy

Avoid unnecessary file fragmentation.

Guidelines:
- Small helper functions → same file
- Shared logic → services
- Shared UI → widgets
- Feature-specific code → feature folder

---

## Naming Conventions

File names → snake_case: `worker_repository.dart`, `shift_card.dart`, `calendar_screen.dart`

Class names → PascalCase: `WorkerRepository`, `ShiftCard`, `ColorService`

---

## UI Reuse Rule

Reusable visual components (WorkerCard, ShiftCard, SkillCard) must be shared across calendar view, kanban view, list view, and detail screens.

Never recreate identical UI widgets in multiple places.

---

## State Management

Keep state logic outside widgets. Use controllers, services, or state managers. Widgets should remain primarily presentation-only.

---

## AI Decision Guidelines

When implementing a new feature:
1. Look for existing logic first
2. Prefer extending existing services
3. Refactor duplicated logic into shared modules
4. Keep UI separate from business logic
5. Maintain the folder structure

---

## Summary

Always prioritize: Centralization, Refactoring, Reusability, Clear architecture, Conventional Flutter structure.

Never introduce duplicate logic or competing implementations.

The scheduling app will grow significantly — architecture consistency is critical.

---

## Multi-Agent System

This project uses a specialized agent pipeline. Always route tasks to the correct agent automatically.

### Agent Roster

| Agent | Role | Trigger |
|-------|------|---------|
| `engineering-mobile-app-builder` | Flutter implementation, Dart code, widgets, state management, navigation, platform APIs | Writing or reviewing any `.dart` file |
| `design-ui-designer` | Widget design, design tokens, color system, typography, dark mode, component specs | UI layout, visual design decisions, design system changes |
| `engineering-backend-architect` | API design, Firestore schema, data models, repository patterns, offline sync | Backend integration, data layer changes, API endpoints |
| `agents-orchestrator` | Full-feature pipeline coordination | New feature from scratch, complex multi-layer changes |

### Auto-Routing Rules

**Use `engineering-mobile-app-builder` when:**
- Implementing a new screen or widget
- Fixing a Flutter/Dart bug
- State management changes (Provider, Riverpod, BLoC)
- Navigation changes
- Platform-specific code (camera, notifications, permissions)

**Use `design-ui-designer` when:**
- Designing a new UI component before implementation
- Reviewing visual consistency
- Updating the theme or color system
- Dark mode / accessibility work

**Use `engineering-backend-architect` when:**
- Designing or changing Firestore collections/documents
- Adding a new API integration
- Changing repository interfaces
- Planning data sync / offline strategy

**Use `agents-orchestrator` when:**
- Building a complete new feature end-to-end
- The task spans UI + logic + data layers simultaneously
- User asks for a full pipeline run

### Feature Pipeline (via agents-orchestrator)

For new features, always follow this order:

```
1. engineering-backend-architect  → data model + repository interface
2. design-ui-designer             → widget/screen design spec
3. engineering-mobile-app-builder → implementation
```

### Always-On Rules

- Before implementing ANY new feature: check which agent should lead
- For UI-only changes: `design-ui-designer` reviews before `engineering-mobile-app-builder` implements
- For data-only changes: `engineering-backend-architect` designs before implementation
- For full features: always use the 3-step pipeline above
