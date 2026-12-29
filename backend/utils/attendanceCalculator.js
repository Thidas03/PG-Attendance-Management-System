/**
 * Reusable Attendance Calculation Engine
 * All durations are computed and stored as integer minutes.
 */

const NON_TIME_STATUSES = ['ABSENT', 'LEAVE', 'HOLIDAY', 'WEEKLY_OFF'];

function parseTimeToMinutes(timeStr) {
  if (!timeStr || typeof timeStr !== 'string') return null;
  const match = timeStr.trim().match(/^([01]\d|2[0-3]):([0-5]\d)$/);
  if (!match) return null;
  return parseInt(match[1], 10) * 60 + parseInt(match[2], 10);
}

function applyOtRounding(otMinutes, rule) {
  if (!otMinutes || otMinutes <= 0) return 0;
  switch (rule) {
    case 'NEAREST_15':
      return Math.round(otMinutes / 15) * 15;
    case 'FLOOR_15':
      return Math.floor(otMinutes / 15) * 15;
    case 'FLOOR_30':
      return Math.floor(otMinutes / 30) * 30;
    case 'NONE':
    default:
      return otMinutes;
  }
}

function formatMinutesToHoursMinutes(totalMinutes) {
  const mins = Math.max(0, Math.round(Number(totalMinutes) || 0));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

/**
 * Calculates workingMinutes, overtimeMinutes, and resolved status.
 *
 * @param {Object} input
 * @param {string|null} input.getIn - "HH:mm" or null
 * @param {string|null} input.getOut - "HH:mm" or null
 * @param {number} [input.breakMinutes] - integer break minutes
 * @param {string} [input.status] - requested status
 * @param {number} [input.manualOtAdjustmentMinutes] - integer adjustment
 * @param {Object} settings - WorkSettings document or plain object
 * @param {Object|null} employee - Employee document or plain object
 */
function calculateAttendance(input, settings = {}, employee = null, schedule = null) {
  const defaultBreak =
    schedule && Number.isInteger(schedule.breakMinutes)
      ? schedule.breakMinutes
      : Number.isInteger(settings.defaultBreakMinutes)
      ? settings.defaultBreakMinutes
      : 60;
  const breakMinutes =
    input.breakMinutes !== undefined && input.breakMinutes !== null && input.breakMinutes !== ''
      ? Math.max(0, Math.round(Number(input.breakMinutes)))
      : defaultBreak;

  const normalWorkingMinutes =
    schedule && Number.isInteger(schedule.expectedWorkingMinutes)
      ? schedule.expectedWorkingMinutes
      : employee && employee.dailyWorkingHours
      ? Math.round(Number(employee.dailyWorkingHours) * 60)
      : Number.isInteger(settings.normalWorkingMinutes)
      ? settings.normalWorkingMinutes
      : 480;

  const requestedStatus = input.status || 'PRESENT';

  // Non-time statuses do not require Get-In or Get-Out
  if (NON_TIME_STATUSES.includes(requestedStatus)) {
    return {
      getIn: null,
      getOut: null,
      breakMinutes: 0,
      workingMinutes: 0,
      overtimeMinutes: 0,
      status: requestedStatus,
    };
  }

  const cleanGetIn = input.getIn && String(input.getIn).trim() ? String(input.getIn).trim() : null;
  const cleanGetOut = input.getOut && String(input.getOut).trim() ? String(input.getOut).trim() : null;

  const inMins = parseTimeToMinutes(cleanGetIn);
  const outMins = parseTimeToMinutes(cleanGetOut);

  // Missing Get-In or Get-Out -> MISSING_TIME_ENTRY, 0 working & OT minutes
  if (inMins === null || outMins === null) {
    return {
      getIn: cleanGetIn,
      getOut: cleanGetOut,
      breakMinutes,
      workingMinutes: 0,
      overtimeMinutes: 0,
      status: 'MISSING_TIME_ENTRY',
    };
  }

  // Handle overnight shifts (e.g., 22:00 to 06:00 next day)
  let rawDuration = outMins - inMins;
  if (rawDuration < 0) {
    rawDuration += 1440;
  }

  // Prevent negative working durations
  const workingMinutes = Math.max(0, rawDuration - breakMinutes);

  // Half-day detection:
  // 1. Explicitly requested HALF_DAY
  // 2. Left around 12:00 PM - 1:30 PM (morning half day, e.g. 08:00 - 12:00/13:00)
  // 3. Arrived around 11:30 AM - 1:30 PM+ (afternoon half day, e.g. 12:00/13:00 - 17:00)
  // 4. Total working minutes <= 300 (5 hours or less)
  const isMorningHalf = inMins < outMins && outMins <= 13 * 60 + 30 && rawDuration <= 360;
  const isAfternoonHalf = inMins < outMins && inMins >= 11 * 60 + 30 && rawDuration <= 360;
  const isShortShift = workingMinutes > 0 && workingMinutes <= 300;
  const isHalfDay =
    requestedStatus === 'HALF_DAY' || isMorningHalf || isAfternoonHalf || isShortShift;

  const resolvedStatus = isHalfDay ? 'HALF_DAY' : 'PRESENT';

  // Calculate raw OT (Half day has 0 automatic OT)
  let rawOtMinutes = 0;
  const effectiveOtMethod =
    schedule && schedule.otRule === 'NO_OT'
      ? 'NO_OT'
      : schedule && schedule.otRule === 'AFTER_END_TIME'
      ? 'AFTER_END_TIME'
      : schedule && schedule.otRule === 'AFTER_EXPECTED_HOURS'
      ? 'AFTER_NORMAL_HOURS'
      : settings.otCalculationMethod;
  const effectiveEndTime = schedule?.endTime || settings.normalEndTime;

  if (!isHalfDay && effectiveOtMethod !== 'NO_OT') {
    if (effectiveOtMethod === 'AFTER_END_TIME' && effectiveEndTime) {
      const endMins = parseTimeToMinutes(effectiveEndTime);
      if (endMins !== null) {
        let effectiveOut = outMins;
        if (outMins < inMins) effectiveOut += 1440;
        const afterEnd = Math.max(0, effectiveOut - endMins);
        const afterNormal = Math.max(0, workingMinutes - normalWorkingMinutes);
        rawOtMinutes = Math.min(afterEnd, afterNormal);
      } else {
        rawOtMinutes = Math.max(0, workingMinutes - normalWorkingMinutes);
      }
    } else {
      // Default: AFTER_NORMAL_HOURS
      rawOtMinutes = Math.max(0, workingMinutes - normalWorkingMinutes);
    }
  }

  let overtimeMinutes = applyOtRounding(rawOtMinutes, settings.otRoundingRule || 'NONE');

  // Apply authorized manual OT adjustment if provided
  const adjustment = Math.round(Number(input.manualOtAdjustmentMinutes) || 0);
  overtimeMinutes = Math.max(0, overtimeMinutes + adjustment);

  return {
    getIn: cleanGetIn,
    getOut: cleanGetOut,
    breakMinutes,
    workingMinutes,
    overtimeMinutes,
    status: resolvedStatus,
  };
}

module.exports = {
  NON_TIME_STATUSES,
  parseTimeToMinutes,
  applyOtRounding,
  formatMinutesToHoursMinutes,
  calculateAttendance,
};
