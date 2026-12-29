export const NON_TIME_STATUSES = ['ABSENT', 'LEAVE', 'HOLIDAY', 'WEEKLY_OFF'];

export const ATTENDANCE_STATUS_OPTIONS = [
  { value: 'PRESENT', label: 'Present' },
  { value: 'ABSENT', label: 'Absent' },
  { value: 'HALF_DAY', label: 'Half Day' },
  { value: 'LEAVE', label: 'Leave' },
  { value: 'HOLIDAY', label: 'Holiday' },
  { value: 'WEEKLY_OFF', label: 'Weekly Off' },
  { value: 'MISSING_TIME_ENTRY', label: 'Missing Time Entry' },
];

export function formatMinutes(totalMinutes) {
  const mins = Math.max(0, Math.round(Number(totalMinutes) || 0));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

export function formatMinutesDecimal(totalMinutes) {
  const mins = Math.max(0, Math.round(Number(totalMinutes) || 0));
  return (mins / 60).toFixed(2);
}

export function getTodayColomboString() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Colombo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function parseTimeToMinutes(timeStr) {
  if (!timeStr || typeof timeStr !== 'string') return null;
  const match = timeStr.trim().match(/^([01]\d|2[0-3]):([0-5]\d)$/);
  if (!match) return null;
  return parseInt(match[1], 10) * 60 + parseInt(match[2], 10);
}

export function previewAttendanceCalculation(input, settings = {}, employee = null, schedule = null) {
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

  if (NON_TIME_STATUSES.includes(requestedStatus)) {
    return {
      workingMinutes: 0,
      overtimeMinutes: 0,
      resolvedStatus: requestedStatus,
    };
  }

  const inMins = parseTimeToMinutes(input.getIn);
  const outMins = parseTimeToMinutes(input.getOut);

  if (inMins === null || outMins === null) {
    return {
      workingMinutes: 0,
      overtimeMinutes: 0,
      resolvedStatus: 'MISSING_TIME_ENTRY',
    };
  }

  let rawDuration = outMins - inMins;
  if (rawDuration < 0) rawDuration += 1440;

  const workingMinutes = Math.max(0, rawDuration - breakMinutes);

  const isMorningHalf = inMins < outMins && outMins <= 13 * 60 + 30 && rawDuration <= 360;
  const isAfternoonHalf = inMins < outMins && inMins >= 11 * 60 + 30 && rawDuration <= 360;
  const isShortShift = workingMinutes > 0 && workingMinutes <= 300;
  const isHalfDay =
    requestedStatus === 'HALF_DAY' || isMorningHalf || isAfternoonHalf || isShortShift;

  const effectiveOtMethod =
    schedule && schedule.otRule === 'NO_OT'
      ? 'NO_OT'
      : schedule && schedule.otRule === 'AFTER_END_TIME'
      ? 'AFTER_END_TIME'
      : schedule && schedule.otRule === 'AFTER_EXPECTED_HOURS'
      ? 'AFTER_NORMAL_HOURS'
      : settings.otCalculationMethod;
  const effectiveEndTime = schedule?.endTime || settings.normalEndTime;

  let rawOt = isHalfDay || effectiveOtMethod === 'NO_OT' ? 0 : Math.max(0, workingMinutes - normalWorkingMinutes);

  if (!isHalfDay && effectiveOtMethod === 'AFTER_END_TIME' && effectiveEndTime) {
    const endMins = parseTimeToMinutes(effectiveEndTime);
    if (endMins !== null) {
      let effectiveOut = outMins;
      if (outMins < inMins) effectiveOut += 1440;
      const afterEnd = Math.max(0, effectiveOut - endMins);
      rawOt = Math.min(afterEnd, rawOt);
    }
  }

  let ot = rawOt;
  if (settings.otRoundingRule === 'NEAREST_15') ot = Math.round(rawOt / 15) * 15;
  else if (settings.otRoundingRule === 'FLOOR_15') ot = Math.floor(rawOt / 15) * 15;
  else if (settings.otRoundingRule === 'FLOOR_30') ot = Math.floor(rawOt / 30) * 30;

  const adj = Math.round(Number(input.manualOtAdjustmentMinutes) || 0);
  ot = Math.max(0, ot + adj);

  return {
    workingMinutes,
    overtimeMinutes: ot,
    resolvedStatus: isHalfDay ? 'HALF_DAY' : 'PRESENT',
  };
}
