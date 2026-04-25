import '../database/app_database.dart';
import '../models/day_schedule.dart';
import 'column_color_resolver.dart';
import 'slot_manager.dart';

enum CalendarMode { dotsEvents, heatmap, unitPills, miniBars }

extension CalendarModeExt on CalendarMode {
  CalendarMode get next => CalendarMode.values[(index + 1) % CalendarMode.values.length];

  String get displayName {
    switch (this) {
      case CalendarMode.dotsEvents: return 'Dots';
      case CalendarMode.heatmap: return 'Heatmap';
      case CalendarMode.unitPills: return 'Pills';
      case CalendarMode.miniBars: return 'Bars';
    }
  }
}

class HeatmapData {
  final int totalCols;
  final int filledCols;
  double get ratio => totalCols == 0 ? 0 : filledCols / totalCols;
  const HeatmapData(this.totalCols, this.filledCols);
}

class UnitPillData {
  final String name;
  final int colorSlot;
  final int totalCols;
  final int filledCols;
  double get ratio => totalCols == 0 ? 0 : filledCols / totalCols;
  const UnitPillData(this.name, this.colorSlot, this.totalCols, this.filledCols);
}

class MiniBarData {
  final int colorSlot;
  final int? customColorSlot;
  final bool filled;
  const MiniBarData(this.colorSlot, this.customColorSlot, this.filled);
}

/// Pre-computed month cache — calculated ONCE, used for all 42 cells.
class MonthModeCache {
  final Map<String, HeatmapData> heatmaps = {};
  final Map<String, List<UnitPillData>> unitPills = {};
  final Map<String, List<MiniBarData>> miniBars = {};

  MonthModeCache(int year, int month) {
    final db = AppDatabase.instance;
    // Pre-fetch all day schedules for the visible range (prev month end + this month + next month start)
    final firstDay = DateTime(year, month, 1);
    final startOffset = (firstDay.weekday - 1) % 7;
    final startDate = firstDay.subtract(Duration(days: startOffset));

    for (int i = 0; i < 42; i++) {
      final d = startDate.add(Duration(days: i));
      final dateKey = '${d.year}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';
      final cols = db.getDayColumns(dateKey);

      // Heatmap
      final filled = cols.where((c) => c.assignedWorkerId != null).length;
      heatmaps[dateKey] = HeatmapData(cols.length, filled);

      // Unit pills — one pill per drop (sourceDropIndex), not per shift type
      if (cols.isNotEmpty) {
        final groups = <int, List<ScheduleColumn>>{};
        for (final c in cols) {
          groups.putIfAbsent(c.sourceDropIndex, () => []).add(c);
        }
        final sortedKeys = groups.keys.toList()..sort();
        unitPills[dateKey] = sortedKeys.map((dropIdx) {
          final unitCols = groups[dropIdx]!;
          final unitFilled = unitCols.where((c) => c.assignedWorkerId != null).length;
          String name = '';
          int colorSlot = 0;
          final first = unitCols.first;
          if (first.parentShiftId != null && db.shifts.any((s) => s.id == first.parentShiftId)) {
            final shift = db.shifts.firstWhere((s) => s.id == first.parentShiftId);
            name = shift.name;
            colorSlot = shift.colorSlot;
          } else if (first.blocks.isNotEmpty) {
            name = first.blocks.first.name;
            colorSlot = first.blocks.first.colorSlot;
          }
          return UnitPillData(name, colorSlot, unitCols.length, unitFilled);
        }).toList();
      }

      // Mini bars
      if (cols.isNotEmpty) {
        miniBars[dateKey] = cols.map((c) => MiniBarData(
          c.blocks.isNotEmpty ? c.blocks.first.colorSlot : 0,
          c.customColorSlot,
          c.assignedWorkerId != null,
        )).toList();
      }
    }
  }
}

/// Legacy per-cell accessors (still used by painter, but now just cache lookups)
class CalendarModeCalculator {
  static HeatmapData getHeatmap(String dateKey) {
    final cols = AppDatabase.instance.getDayColumns(dateKey);
    final filled = cols.where((c) => c.assignedWorkerId != null).length;
    return HeatmapData(cols.length, filled);
  }

  static List<UnitPillData> getUnitPills(String dateKey) {
    final cols = AppDatabase.instance.getDayColumns(dateKey);
    final groups = <int, List<ScheduleColumn>>{};
    for (final c in cols) {
      groups.putIfAbsent(c.sourceDropIndex, () => []).add(c);
    }
    final db = AppDatabase.instance;
    final sortedKeys = groups.keys.toList()..sort();
    return sortedKeys.map((dropIdx) {
      final unitCols = groups[dropIdx]!;
      final filled = unitCols.where((c) => c.assignedWorkerId != null).length;
      String name = '';
      int colorSlot = 0;
      final first = unitCols.first;
      if (first.parentShiftId != null && db.shifts.any((s) => s.id == first.parentShiftId)) {
        final shift = db.shifts.firstWhere((s) => s.id == first.parentShiftId);
        name = shift.name;
        colorSlot = shift.colorSlot;
      } else if (first.blocks.isNotEmpty) {
        name = first.blocks.first.name;
        colorSlot = first.blocks.first.colorSlot;
      }
      return UnitPillData(name, colorSlot, unitCols.length, filled);
    }).toList();
  }

  static List<MiniBarData> getMiniBars(String dateKey) {
    final cols = AppDatabase.instance.getDayColumns(dateKey);
    return cols.map((c) => MiniBarData(
      c.blocks.isNotEmpty ? c.blocks.first.colorSlot : 0,
      c.customColorSlot,
      c.assignedWorkerId != null,
    )).toList();
  }
}
