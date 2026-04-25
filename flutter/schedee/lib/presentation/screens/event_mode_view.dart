import 'package:flutter/material.dart';
import '../../core/database/app_database.dart';
import '../../core/models/event.dart';
import '../../core/theme/app_colors.dart';
import '../../core/utils/slot_manager.dart';
import 'add_event_screen.dart';
import 'edit_event_screen.dart';

class EventModeView extends StatefulWidget {
  final int refreshToken;
  const EventModeView({super.key, this.refreshToken = 0});
  @override
  State<EventModeView> createState() => _EventModeViewState();
}

class _EventModeViewState extends State<EventModeView> {
  static const _monthNames = [
    '',
    'január',
    'február',
    'március',
    'április',
    'május',
    'június',
    'július',
    'augusztus',
    'szeptember',
    'október',
    'november',
    'december',
  ];

  static const _weekdayAbbr = ['H', 'K', 'Sze', 'Cs', 'P', 'Szo', 'V'];

  late ScrollController _scrollController;

  @override
  void initState() {
    super.initState();
    _scrollController = ScrollController();
  }

  @override
  void dispose() {
    _scrollController.dispose();
    super.dispose();
  }

  // ── Seasonal gradient for month headers ──────────────────────────────────

  List<Color> _seasonGradient(int month) {
    switch (month) {
      case 12:
      case 1:
      case 2:
        return const [Color(0xFF4a6fa5), Color(0xFF2d4a7a)]; // Tél
      case 3:
      case 4:
      case 5:
        return const [Color(0xFF66bb6a), Color(0xFF388e3c)]; // Tavasz
      case 6:
      case 7:
      case 8:
        return const [Color(0xFFffa726), Color(0xFFe65100)]; // Nyár
      case 9:
      case 10:
      case 11:
        return const [Color(0xFFff7043), Color(0xFFbf360c)]; // Ősz
      default:
        return const [Color(0xFF4a6fa5), Color(0xFF2d4a7a)];
    }
  }

  // ── Week ranges for a given month ────────────────────────────────────────

  /// Returns list of (startDay, endDay) tuples for Monday-based weeks.
  List<_WeekRange> _weeksOfMonth(int year, int month) {
    final firstDay = DateTime(year, month, 1);
    final lastDay = DateTime(year, month + 1, 0);
    final totalDays = lastDay.day;

    final weeks = <_WeekRange>[];
    int currentDay = 1;

    // Week 1: day 1 → first Sunday
    final firstWeekday = firstDay.weekday; // 1=Mon … 7=Sun
    final daysUntilSunday = (7 - firstWeekday) % 7 + 1;
    // clamp in case month is very short
    final firstWeekEnd =
        daysUntilSunday > totalDays ? totalDays : daysUntilSunday;
    weeks.add(_WeekRange(currentDay, firstWeekEnd));
    currentDay = firstWeekEnd + 1;

    // Subsequent full weeks
    while (currentDay <= totalDays) {
      final weekEnd =
          (currentDay + 6) > totalDays ? totalDays : (currentDay + 6);
      weeks.add(_WeekRange(currentDay, weekEnd));
      currentDay = weekEnd + 1;
    }

    return weeks;
  }

  // ── Short month name for week labels ─────────────────────────────────────

  String _shortMonth(int month) {
    const short = [
      '',
      'jan.',
      'feb.',
      'már.',
      'ápr.',
      'máj.',
      'jún.',
      'júl.',
      'aug.',
      'szep.',
      'okt.',
      'nov.',
      'dec.',
    ];
    return short[month];
  }

  // ── Format time ──────────────────────────────────────────────────────────

  String _formatTime(DateTime dt) {
    return '${dt.hour}:${dt.minute.toString().padLeft(2, '0')}';
  }

  // ── Build ────────────────────────────────────────────────────────────────

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: AppDatabase.instance,
      builder: (context, _) => _buildContent(context),
    );
  }

  Widget _buildContent(BuildContext context) {
    final now = DateTime.now();
    // Show current month ± 2 months = 5 months total
    final months = <_YearMonth>[];
    for (int offset = -2; offset <= 2; offset++) {
      int y = now.year;
      int m = now.month + offset;
      while (m < 1) {
        m += 12;
        y--;
      }
      while (m > 12) {
        m -= 12;
        y++;
      }
      months.add(_YearMonth(y, m));
    }

    // Collect all items for the ListView
    final items = <Widget>[];
    for (final ym in months) {
      // Month header
      items.add(_buildMonthHeader(ym.year, ym.month));

      // Events for the month
      final events = AppDatabase.instance.getEventsForMonth(ym.year, ym.month);
      final eventsByDate = <String, List<Event>>{};
      for (final e in events) {
        // An event can span multiple days; add to each date within this month
        final monthStart = DateTime(ym.year, ym.month, 1);
        final monthEnd = DateTime(ym.year, ym.month + 1, 0);
        DateTime cursor = e.startDateTime.isBefore(monthStart)
            ? monthStart
            : DateTime(
                e.startDateTime.year, e.startDateTime.month, e.startDateTime.day);
        final eventEnd =
            DateTime(e.endDateTime.year, e.endDateTime.month, e.endDateTime.day);
        final clampEnd = eventEnd.isAfter(monthEnd) ? monthEnd : eventEnd;

        while (!cursor.isAfter(clampEnd)) {
          final key =
              '${cursor.year}-${cursor.month.toString().padLeft(2, '0')}-${cursor.day.toString().padLeft(2, '0')}';
          eventsByDate.putIfAbsent(key, () => []);
          eventsByDate[key]!.add(e);
          cursor = cursor.add(const Duration(days: 1));
        }
      }

      // Sort events within each date by startDateTime
      for (final list in eventsByDate.values) {
        list.sort((a, b) => a.startDateTime.compareTo(b.startDateTime));
      }

      // Build weekly rows
      final weeks = _weeksOfMonth(ym.year, ym.month);
      for (final week in weeks) {
        // Collect events in this week
        final weekHasEvents = <int, List<Event>>{};
        for (int d = week.start; d <= week.end; d++) {
          final key =
              '${ym.year}-${ym.month.toString().padLeft(2, '0')}-${d.toString().padLeft(2, '0')}';
          if (eventsByDate.containsKey(key) && eventsByDate[key]!.isNotEmpty) {
            weekHasEvents[d] = eventsByDate[key]!;
          }
        }

        if (weekHasEvents.isEmpty) {
          // Empty week label
          items.add(_buildEmptyWeekRow(ym.year, ym.month, week));
        } else {
          // Week with events — show each day that has events
          for (final dayEntry in weekHasEvents.entries) {
            final day = dayEntry.key;
            final dayEvents = dayEntry.value;
            bool isFirstEventOfDay = true;
            for (final event in dayEvents) {
              items.add(
                _buildEventRow(
                  context,
                  ym.year,
                  ym.month,
                  day,
                  event,
                  showDate: isFirstEventOfDay,
                ),
              );
              isFirstEventOfDay = false;
            }
          }
        }
      }
    }

    return Scaffold(
      backgroundColor: AppColors.background,
      body: ListView(
        controller: _scrollController,
        padding: const EdgeInsets.only(bottom: 88),
        children: items,
      ),
      floatingActionButton: FloatingActionButton(
        backgroundColor: AppColors.primary,
        onPressed: () {
          Navigator.of(context).push(
            MaterialPageRoute(
              builder: (_) => const AddEventScreen(),
            ),
          );
        },
        child: const Icon(Icons.add, color: Colors.white),
      ),
    );
  }

  // ── Month header ─────────────────────────────────────────────────────────

  Widget _buildMonthHeader(int year, int month) {
    final gradient = _seasonGradient(month);
    return Container(
      width: double.infinity,
      height: 150,
      decoration: BoxDecoration(
        gradient: LinearGradient(
          colors: gradient,
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        ),
      ),
      alignment: Alignment.centerLeft,
      padding: const EdgeInsets.symmetric(horizontal: 24),
      child: Text(
        '$year. ${_monthNames[month]}',
        style: const TextStyle(
          color: Colors.white,
          fontSize: 28,
          fontWeight: FontWeight.bold,
        ),
      ),
    );
  }

  // ── Empty week row ───────────────────────────────────────────────────────

  Widget _buildEmptyWeekRow(int year, int month, _WeekRange week) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
      child: Text(
        '$year. ${_shortMonth(month)} ${week.start}–${week.end}.',
        style: const TextStyle(
          color: AppColors.textSecondary,
          fontSize: 13,
        ),
      ),
    );
  }

  // ── Event row (date column + event card) ─────────────────────────────────

  Widget _buildEventRow(
    BuildContext context,
    int year,
    int month,
    int day,
    Event event, {
    required bool showDate,
  }) {
    final date = DateTime(year, month, day);
    final weekdayIndex = date.weekday - 1; // 0=Mon … 6=Sun

    final eventColor = getEventColor(event.colorSlot);
    final timeStr =
        '${_formatTime(event.startDateTime)}–${_formatTime(event.endDateTime)}';

    return Padding(
      padding: const EdgeInsets.only(left: 8, right: 16, top: 2, bottom: 2),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Date column — fixed 56px width
          SizedBox(
            width: 56,
            child: showDate
                ? Padding(
                    padding: const EdgeInsets.only(top: 8),
                    child: Column(
                      children: [
                        Text(
                          '$day',
                          style: const TextStyle(
                            fontSize: 24,
                            fontWeight: FontWeight.bold,
                            color: AppColors.text,
                          ),
                        ),
                        Text(
                          _weekdayAbbr[weekdayIndex],
                          style: const TextStyle(
                            fontSize: 12,
                            color: AppColors.textSecondary,
                          ),
                        ),
                      ],
                    ),
                  )
                : const SizedBox.shrink(),
          ),
          // Event card — takes remaining width
          Expanded(
            child: GestureDetector(
              onTap: () => _onEventTap(context, event),
              child: Container(
                constraints: const BoxConstraints(minHeight: 56),
                margin: const EdgeInsets.symmetric(vertical: 3),
                padding: const EdgeInsets.symmetric(
                    horizontal: 14, vertical: 10),
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(10),
                  color: eventColor,
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Text(
                      event.name,
                      style: const TextStyle(
                        color: Colors.white,
                        fontWeight: FontWeight.bold,
                        fontSize: 14,
                      ),
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                    ),
                    const SizedBox(height: 2),
                    Text(
                      timeStr,
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 11,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }

  // ── Event tap handler ────────────────────────────────────────────────────

  void _onEventTap(BuildContext context, Event event) {
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => EditEventScreen(
          eventId: event.id,
          onEventUpdated: () => setState(() {}),
        ),
      ),
    );
  }
}

// ── Helper classes ─────────────────────────────────────────────────────────

class _WeekRange {
  final int start;
  final int end;
  const _WeekRange(this.start, this.end);
}

class _YearMonth {
  final int year;
  final int month;
  const _YearMonth(this.year, this.month);
}
