/**
 * Triple buffer carousel logic for managing calendar months
 * Pattern: [prev, current, next] slots that are reused as user swipes
 */

/**
 * Get month offset for a given slot index relative to current month
 * @param {number} slotIndex - 0 (prev), 1 (current), 2 (next)
 * @returns {number} Month offset (-1, 0, or 1)
 */
export function getMonthOffsetForSlot(slotIndex) {
  return slotIndex - 1; // slot 0 = -1, slot 1 = 0, slot 2 = +1
}

/**
 * Calculate new month/year after applying offset
 * @param {number} currentMonth - Current month (0-11)
 * @param {number} currentYear - Current year
 * @param {number} offset - Month offset
 * @returns {Object} { month, year }
 */
export function calculateMonthYear(currentMonth, currentYear, offset) {
  const date = new Date(currentYear, currentMonth + offset, 1);
  return {
    month: date.getMonth(),
    year: date.getFullYear()
  };
}

/**
 * Shift buffer slots after swipe left (go to next month)
 * @param {Array} bufferSlots - Current buffer [prev, current, next]
 * @returns {Object} { newSlots, newCurrentIndex }
 */
export function shiftBufferLeft(bufferSlots) {
  // prev becomes current, current becomes next, next slot is reused for new prev
  return {
    newSlots: [bufferSlots[2], bufferSlots[0], bufferSlots[1]],
    newCurrentIndex: 1
  };
}

/**
 * Shift buffer slots after swipe right (go to prev month)
 * @param {Array} bufferSlots - Current buffer [prev, current, next]
 * @returns {Object} { newSlots, newCurrentIndex }
 */
export function shiftBufferRight(bufferSlots) {
  // current becomes prev, prev becomes next, next slot is reused for new current
  return {
    newSlots: [bufferSlots[1], bufferSlots[2], bufferSlots[0]],
    newCurrentIndex: 1
  };
}

/**
 * Initialize buffer with three months (prev, current, next)
 * @param {number} currentMonth - Starting month (0-11)
 * @param {number} currentYear - Starting year
 * @returns {Array} Array of 3 month configurations
 */
export function initializeBuffer(currentMonth, currentYear) {
  return [
    calculateMonthYear(currentMonth, currentYear, -1), // prev
    calculateMonthYear(currentMonth, currentYear, 0),  // current
    calculateMonthYear(currentMonth, currentYear, 1)   // next
  ];
}

/**
 * Initialize 5-slot buffer: [M-2, M-1, M, M+1, M+2]
 * Center slot (index 2) is the current month.
 * translateY = -2*SCREEN_HEIGHT shows the center slot.
 * @param {number} currentMonth - Starting month (0-11)
 * @param {number} currentYear - Starting year
 * @returns {Array} Array of 5 month configurations
 */
export function initializeBuffer5(currentMonth, currentYear) {
  return [
    calculateMonthYear(currentMonth, currentYear, -2), // slot 0: M-2
    calculateMonthYear(currentMonth, currentYear, -1), // slot 1: M-1
    calculateMonthYear(currentMonth, currentYear,  0), // slot 2: M   (current)
    calculateMonthYear(currentMonth, currentYear,  1), // slot 3: M+1
    calculateMonthYear(currentMonth, currentYear,  2), // slot 4: M+2
  ];
}

/**
 * Get calendar grid data for a month
 * @param {number} month - Month (0-11)
 * @param {number} year - Year
 * @returns {Array} Array of week arrays, each containing day objects
 */
export function getCalendarGrid(month, year) {
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const daysInMonth = lastDay.getDate();

  // Convert Sunday-based (0-6) to Monday-based (0-6) week
  // getDay() returns: 0=Sunday, 1=Monday, ... 6=Saturday
  // We want: 0=Monday, 1=Tuesday, ... 6=Sunday
  let startingDayOfWeek = firstDay.getDay() - 1;
  if (startingDayOfWeek === -1) startingDayOfWeek = 6; // Sunday becomes last day (index 6)

  const weeks = [];
  let currentWeek = [];

  // Fill empty slots before first day
  for (let i = 0; i < startingDayOfWeek; i++) {
    currentWeek.push({ day: null, date: null });
  }

  // Fill in the days
  for (let day = 1; day <= daysInMonth; day++) {
    currentWeek.push({
      day,
      date: new Date(year, month, day),
      isToday: isToday(year, month, day)
    });

    if (currentWeek.length === 7) {
      weeks.push(currentWeek);
      currentWeek = [];
    }
  }

  // Fill remaining empty slots in last week
  while (currentWeek.length > 0 && currentWeek.length < 7) {
    currentWeek.push({ day: null, date: null });
  }

  if (currentWeek.length > 0) {
    weeks.push(currentWeek);
  }

  return weeks;
}

/**
 * Check if a date is today
 * @param {number} year
 * @param {number} month
 * @param {number} day
 * @returns {boolean}
 */
function isToday(year, month, day) {
  const today = new Date();
  return (
    today.getFullYear() === year &&
    today.getMonth() === month &&
    today.getDate() === day
  );
}
