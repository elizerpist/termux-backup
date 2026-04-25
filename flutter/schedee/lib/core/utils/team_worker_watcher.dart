import 'package:flutter/material.dart';
import '../database/app_database.dart';
import 'slot_manager.dart';

/// Type of an entry in the team/worker hierarchy.
enum TeamWorkerItemType { team, worker }

/// A flat representation of a team or worker with all visual properties.
/// Workers inside a team have [depth] = 1 and [parentId] set to their team id.
/// Unassigned workers and teams are at [depth] = 0.
class TeamWorkerEntry {
  final String id;
  final String name;
  final TeamWorkerItemType type;
  final List<Color> colors;
  final IconData icon;
  final String? photoDataUrl;
  final String? parentId;
  final int depth;

  const TeamWorkerEntry({
    required this.id,
    required this.name,
    required this.type,
    required this.colors,
    required this.icon,
    this.photoDataUrl,
    this.parentId,
    this.depth = 0,
  });
}

/// Builds a flat, ordered list of [TeamWorkerEntry] objects from the current DB state.
///
/// Order:
///   1. Teams (depth 0)
///      └─ Workers in that team (depth 1)
///   2. Workers not in any team (depth 0)
List<TeamWorkerEntry> buildTeamWorkerItems(AppDatabase db) {
  final items = <TeamWorkerEntry>[];
  final assignedWorkerIds = <String>{};

  // ── 1. Teams and their workers ──────────────────────────────────────────────
  for (final team in db.teams) {
    items.add(TeamWorkerEntry(
      id: team.id,
      name: team.name,
      type: TeamWorkerItemType.team,
      colors: getTeamGradient(team.colorSlot),
      icon: Icons.people,
      depth: 0,
    ));

    for (final worker in db.getTeamWorkers(team.id)) {
      final displayName = [worker.firstName, worker.lastName]
          .where((s) => s != null && s.isNotEmpty)
          .join(' ');
      items.add(TeamWorkerEntry(
        id: worker.id,
        name: displayName.isEmpty ? '?' : displayName,
        type: TeamWorkerItemType.worker,
        colors: getWorkerGradient(worker.colorSlot),
        icon: getIconData(worker.iconSlot),
        photoDataUrl: worker.photoDataUrl,
        parentId: team.id,
        depth: 1,
      ));
      assignedWorkerIds.add(worker.id);
    }
  }

  // ── 2. Workers not in any team ──────────────────────────────────────────────
  for (final worker in db.workers) {
    if (assignedWorkerIds.contains(worker.id)) continue;
    final displayName = [worker.firstName, worker.lastName]
        .where((s) => s != null && s.isNotEmpty)
        .join(' ');
    items.add(TeamWorkerEntry(
      id: worker.id,
      name: displayName.isEmpty ? '?' : displayName,
      type: TeamWorkerItemType.worker,
      colors: getWorkerGradient(worker.colorSlot),
      icon: getIconData(worker.iconSlot),
      photoDataUrl: worker.photoDataUrl,
      depth: 0,
    ));
  }

  return items;
}
