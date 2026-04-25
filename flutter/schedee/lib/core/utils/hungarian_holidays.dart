/// Hungarian public holidays (fixed + movable: Easter Monday, Pentecost Monday).
/// Ported from the Roster app's hungarianHolidays.js.

/// Gauss algorithm for Easter Sunday.
DateTime _easter(int year) {
  final a = year % 19;
  final b = year ~/ 100;
  final c = year % 100;
  final d = b ~/ 4;
  final e = b % 4;
  final f = (b + 8) ~/ 25;
  final g = (b - f + 1) ~/ 3;
  final h = (19 * a + b - d - g + 15) % 30;
  final i = c ~/ 4;
  final k = c % 4;
  final l = (32 + 2 * e + 2 * i - h - k) % 7;
  final m = (a + 11 * h + 22 * l) ~/ 451;
  final month = (h + l - 7 * m + 114) ~/ 31;
  final day = ((h + l - 7 * m + 114) % 31) + 1;
  return DateTime(year, month, day);
}

/// Cache: year → Set of "MM-dd" strings for O(1) lookup.
final _cache = <int, Set<String>>{};

Set<String> _holidays(int year) {
  return _cache.putIfAbsent(year, () {
    final easter = _easter(year);
    final easterMon = easter.add(const Duration(days: 1));
    final pentecostMon = easter.add(const Duration(days: 50));

    String fmt(DateTime d) =>
        '${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

    return {
      '01-01', // Újév
      '03-15', // Nemzeti ünnep
      '05-01', // A munka ünnepe
      '08-20', // Szent István
      '10-23', // Nemzeti ünnep
      '11-01', // Mindenszentek
      '12-25', // Karácsony
      '12-26', // Karácsony másnapja
      fmt(easterMon),
      fmt(pentecostMon),
    };
  });
}

/// Returns true if [year]/[month]/[day] is a Hungarian public holiday.
bool isHungarianHoliday(int year, int month, int day) {
  final key = '${month.toString().padLeft(2, '0')}-${day.toString().padLeft(2, '0')}';
  return _holidays(year).contains(key);
}
