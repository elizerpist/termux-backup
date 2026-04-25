// 7 green shades (engedélyező) + 7 red shades (tiltó)
// Sorted darkest → lightest by luminance.

const List<Map<String, dynamic>> kDayCardGreenSlots = [
  {'slot': 0, 'color': 0xFF15803D, 'name': 'Sötét zöld'},     // green-700
  {'slot': 1, 'color': 0xFF059669, 'name': 'Smaragd'},         // emerald-600
  {'slot': 2, 'color': 0xFF0D9488, 'name': 'Teal'},            // teal-600
  {'slot': 3, 'color': 0xFF16A34A, 'name': 'Közép zöld'},      // green-600
  {'slot': 4, 'color': 0xFF65A30D, 'name': 'Lime'},            // lime-600
  {'slot': 5, 'color': 0xFF22C55E, 'name': 'Zöld'},            // green-500
  {'slot': 6, 'color': 0xFF4ADE80, 'name': 'Világos zöld'},    // green-400
];

const List<Map<String, dynamic>> kDayCardRedSlots = [
  {'slot': 0, 'color': 0xFFB91C1C, 'name': 'Sötét piros'},     // red-700
  {'slot': 1, 'color': 0xFFDC2626, 'name': 'Közép piros'},      // red-600
  {'slot': 2, 'color': 0xFFE11D48, 'name': 'Rózsa'},            // rose-600
  {'slot': 3, 'color': 0xFFDB2777, 'name': 'Pink'},             // pink-600
  {'slot': 4, 'color': 0xFFEF4444, 'name': 'Piros'},            // red-500
  {'slot': 5, 'color': 0xFFEA580C, 'name': 'Narancs-piros'},    // orange-600
  {'slot': 6, 'color': 0xFFF87171, 'name': 'Világos piros'},    // red-400
];
