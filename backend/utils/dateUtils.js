const TIMEZONE = process.env.TIMEZONE || 'Asia/Colombo';

/**
 * Returns today's date string (YYYY-MM-DD) in Asia/Colombo timezone.
 */
function getTodayColombo(dateObj = new Date()) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(dateObj);
}

/**
 * Returns current HH:mm in Asia/Colombo timezone.
 */
function getCurrentTimeColombo(dateObj = new Date()) {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  return formatter.format(dateObj);
}

/**
 * Returns { year, month } in Asia/Colombo timezone (month is 1-12).
 */
function getCurrentYearMonthColombo(dateObj = new Date()) {
  const today = getTodayColombo(dateObj);
  const [y, m] = today.split('-').map(Number);
  return { year: y, month: m };
}

/**
 * Returns all YYYY-MM-DD dates in a given year and 1-indexed month.
 */
function getDatesInMonth(year, month) {
  const daysInMonth = new Date(year, month, 0).getDate();
  const dates = [];
  const mm = String(month).padStart(2, '0');
  for (let d = 1; d <= daysInMonth; d++) {
    dates.push(`${year}-${mm}-${String(d).padStart(2, '0')}`);
  }
  return dates;
}

/**
 * Returns day of week (0=Sunday .. 6=Saturday) for a YYYY-MM-DD string.
 */
function getDayOfWeek(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/**
 * Validates YYYY-MM-DD string.
 */
function isValidDateString(dateStr) {
  if (typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return false;
  }
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

module.exports = {
  TIMEZONE,
  getTodayColombo,
  getCurrentTimeColombo,
  getCurrentYearMonthColombo,
  getDatesInMonth,
  getDayOfWeek,
  isValidDateString,
};
