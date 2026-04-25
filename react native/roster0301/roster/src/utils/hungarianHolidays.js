/**
 * Hungarian public holidays checker
 * Detects fixed and movable holidays (Easter, Pentecost)
 */

/**
 * Calculate Easter Sunday for a given year (Gauss algorithm)
 * @param {number} year
 * @returns {Date} Easter Sunday date
 */
function calculateEaster(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31) - 1; // 0-based month
  const day = ((h + l - 7 * m + 114) % 31) + 1;

  return new Date(year, month, day);
}

/**
 * Calculate Easter Monday
 * @param {number} year
 * @returns {Date}
 */
function calculateEasterMonday(year) {
  const easter = calculateEaster(year);
  const easterMonday = new Date(easter);
  easterMonday.setDate(easter.getDate() + 1);
  return easterMonday;
}

/**
 * Calculate Pentecost Monday (50 days after Easter Sunday)
 * @param {number} year
 * @returns {Date}
 */
function calculatePentecostMonday(year) {
  const easter = calculateEaster(year);
  const pentecost = new Date(easter);
  pentecost.setDate(easter.getDate() + 50);
  return pentecost;
}

/**
 * Check if a date is a Hungarian public holiday
 * @param {Date} date
 * @returns {boolean}
 */
export function isHungarianHoliday(date) {
  if (!date) return false;

  const year = date.getFullYear();
  const month = date.getMonth(); // 0-based
  const day = date.getDate();

  // Fixed holidays
  const fixedHolidays = [
    { month: 0, day: 1 },   // Január 1. - Újév
    { month: 2, day: 15 },  // Március 15. - Nemzeti ünnep
    { month: 4, day: 1 },   // Május 1. - A munka ünnepe
    { month: 7, day: 20 },  // Augusztus 20. - Szent István ünnepe
    { month: 9, day: 23 },  // Október 23. - Nemzeti ünnep
    { month: 10, day: 1 },  // November 1. - Mindenszentek
    { month: 11, day: 25 }, // December 25. - Karácsony
    { month: 11, day: 26 }, // December 26. - Karácsony másnapja
  ];

  // Check fixed holidays
  const isFixed = fixedHolidays.some(
    holiday => holiday.month === month && holiday.day === day
  );
  if (isFixed) return true;

  // Check movable holidays
  const easterMonday = calculateEasterMonday(year);
  const pentecostMonday = calculatePentecostMonday(year);

  // Check if date matches Easter Monday or Pentecost Monday
  const dateStr = `${year}-${month}-${day}`;
  const easterMondayStr = `${easterMonday.getFullYear()}-${easterMonday.getMonth()}-${easterMonday.getDate()}`;
  const pentecostMondayStr = `${pentecostMonday.getFullYear()}-${pentecostMonday.getMonth()}-${pentecostMonday.getDate()}`;

  return dateStr === easterMondayStr || dateStr === pentecostMondayStr;
}
