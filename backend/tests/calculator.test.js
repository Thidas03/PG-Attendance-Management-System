const test = require('node:test');
const assert = require('node:assert/strict');
const {
  calculateAttendance,
  applyOtRounding,
  formatMinutesToHoursMinutes,
} = require('../utils/attendanceCalculator');

test('Standard 08:00 to 18:00 with 60 min break -> 9h working, 1h OT', () => {
  const result = calculateAttendance(
    { getIn: '08:00', getOut: '18:00', breakMinutes: 60, status: 'PRESENT' },
    { normalWorkingMinutes: 480, defaultBreakMinutes: 60, otRoundingRule: 'NONE' }
  );
  assert.equal(result.workingMinutes, 540);
  assert.equal(result.overtimeMinutes, 60);
  assert.equal(result.status, 'PRESENT');
});

test('Overnight shift 22:00 to 06:00 with 30 min break -> 7h 30m working, 0 OT', () => {
  const result = calculateAttendance(
    { getIn: '22:00', getOut: '06:00', breakMinutes: 30, status: 'PRESENT' },
    { normalWorkingMinutes: 480, defaultBreakMinutes: 60, otRoundingRule: 'NONE' }
  );
  assert.equal(result.workingMinutes, 450);
  assert.equal(result.overtimeMinutes, 0);
});

test('Missing Get-Out -> MISSING_TIME_ENTRY and 0 working/OT', () => {
  const result = calculateAttendance(
    { getIn: '08:00', getOut: '', status: 'PRESENT' },
    { normalWorkingMinutes: 480, defaultBreakMinutes: 60 }
  );
  assert.equal(result.status, 'MISSING_TIME_ENTRY');
  assert.equal(result.workingMinutes, 0);
  assert.equal(result.overtimeMinutes, 0);
});

test('Absent or Leave does not require Get-In/Get-Out', () => {
  const absent = calculateAttendance({ status: 'ABSENT' }, {});
  assert.equal(absent.status, 'ABSENT');
  assert.equal(absent.getIn, null);
  assert.equal(absent.workingMinutes, 0);

  const leave = calculateAttendance({ status: 'LEAVE' }, {});
  assert.equal(leave.status, 'LEAVE');
});

test('Negative working duration prevented when break exceeds duration', () => {
  const result = calculateAttendance(
    { getIn: '08:00', getOut: '08:30', breakMinutes: 60, status: 'PRESENT' },
    { normalWorkingMinutes: 480 }
  );
  assert.equal(result.workingMinutes, 0);
  assert.equal(result.overtimeMinutes, 0);
});

test('Employee custom dailyWorkingHours override', () => {
  const result = calculateAttendance(
    { getIn: '08:00', getOut: '17:00', breakMinutes: 60, status: 'PRESENT' },
    { normalWorkingMinutes: 480 },
    { dailyWorkingHours: 7 }
  );
  // 9h - 1h = 8h = 480 mins; employee normal = 420 mins -> OT = 60 mins
  assert.equal(result.workingMinutes, 480);
  assert.equal(result.overtimeMinutes, 60);
});

test('OT rounding rules and formatting', () => {
  assert.equal(applyOtRounding(52, 'NONE'), 52);
  assert.equal(applyOtRounding(52, 'FLOOR_15'), 45);
  assert.equal(applyOtRounding(53, 'NEAREST_15'), 60);
  assert.equal(applyOtRounding(55, 'FLOOR_30'), 30);
  assert.equal(formatMinutesToHoursMinutes(545), '9h 05m');
});

test('8-5 (08:00 to 17:00) counts as full day (PRESENT, 8h working, 0 OT)', () => {
  const result = calculateAttendance(
    { getIn: '08:00', getOut: '17:00', breakMinutes: 60, status: 'PRESENT' },
    { normalWorkingMinutes: 480, defaultBreakMinutes: 60 }
  );
  assert.equal(result.status, 'PRESENT');
  assert.equal(result.workingMinutes, 480);
  assert.equal(result.overtimeMinutes, 0);
});

test('Leaving at 12:00 PM or 1:00 PM counts as HALF_DAY with 0 OT', () => {
  const left12 = calculateAttendance(
    { getIn: '08:00', getOut: '12:00', breakMinutes: 0, status: 'PRESENT' },
    { normalWorkingMinutes: 480 }
  );
  assert.equal(left12.status, 'HALF_DAY');
  assert.equal(left12.overtimeMinutes, 0);

  const left13 = calculateAttendance(
    { getIn: '08:00', getOut: '13:00', breakMinutes: 60, status: 'PRESENT' },
    { normalWorkingMinutes: 480 }
  );
  assert.equal(left13.status, 'HALF_DAY');
  assert.equal(left13.overtimeMinutes, 0);
});

test('Arriving at 12:00 PM or 1:00 PM counts as HALF_DAY with 0 OT', () => {
  const came12 = calculateAttendance(
    { getIn: '12:00', getOut: '17:00', breakMinutes: 60, status: 'PRESENT' },
    { normalWorkingMinutes: 480 }
  );
  assert.equal(came12.status, 'HALF_DAY');
  assert.equal(came12.overtimeMinutes, 0);

  const came13 = calculateAttendance(
    { getIn: '13:00', getOut: '17:00', breakMinutes: 0, status: 'PRESENT' },
    { normalWorkingMinutes: 480 }
  );
  assert.equal(came13.status, 'HALF_DAY');
  assert.equal(came13.overtimeMinutes, 0);
});
