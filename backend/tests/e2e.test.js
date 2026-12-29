const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const mongoose = require('mongoose');

process.env.JWT_SECRET = 'test_jwt_secret_for_e2e_12345';
process.env.MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/pathumi_attendance_test';

const app = require('../server');
const User = require('../models/User');
const Employee = require('../models/Employee');
const Attendance = require('../models/Attendance');
const WorkSettings = require('../models/WorkSettings');
const AuditLog = require('../models/AuditLog');
const { BACKUP_ROOT } = require('../services/backupService');

let server;
let baseUrl;
let adminToken;
let staffToken;
let createdBackupName;

async function request(method, urlPath, body = null, token = null) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, data: json };
}

test.before(async () => {
  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 5000 });
  await Promise.all([
    User.deleteMany({}),
    Employee.deleteMany({}),
    Attendance.deleteMany({}),
    WorkSettings.deleteMany({}),
    AuditLog.deleteMany({}),
  ]);

  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

test.after(async () => {
  if (createdBackupName) {
    const dir = path.join(BACKUP_ROOT, createdBackupName);
    if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
  }
  // Also clean any PRE_RESTORE_SAFETY backup created during test
  if (fs.existsSync(BACKUP_ROOT)) {
    for (const d of fs.readdirSync(BACKUP_ROOT)) {
      if (d.startsWith('pathumi_backup_')) {
        const mPath = path.join(BACKUP_ROOT, d, 'manifest.json');
        if (fs.existsSync(mPath)) {
          const m = JSON.parse(fs.readFileSync(mPath, 'utf8'));
          if (m.triggerType === 'PRE_RESTORE_SAFETY') {
            fs.rmSync(path.join(BACKUP_ROOT, d), { recursive: true, force: true });
          }
        }
      }
    }
  }
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  if (server) await new Promise((resolve) => server.close(resolve));
});

test('1. Frontend production bundle is served at / and /api/health works', async () => {
  const health = await request('GET', '/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.status, 'ok');

  const home = await request('GET', '/');
  assert.equal(home.status, 200);
  assert.match(home.data, /Pathumi Garment/);
});

test('2. Initial admin setup, login, and staff role creation + RBAC', async () => {
  const status1 = await request('GET', '/api/auth/setup-status');
  assert.equal(status1.data.needsSetup, true);

  const setup = await request('POST', '/api/auth/setup', {
    name: 'Factory Admin',
    username: 'admin',
    password: 'Password123',
  });
  assert.equal(setup.status, 201);
  assert.ok(setup.data.token);
  adminToken = setup.data.token;

  const status2 = await request('GET', '/api/auth/setup-status');
  assert.equal(status2.data.needsSetup, false);

  // Create Staff user
  const createStaff = await request(
    'POST',
    '/api/users',
    {
      name: 'Attendance Clerk',
      username: 'clerk1',
      password: 'StaffPassword123',
      role: 'ATTENDANCE_STAFF',
    },
    adminToken
  );
  assert.equal(createStaff.status, 201);

  const staffLogin = await request('POST', '/api/auth/login', {
    username: 'clerk1',
    password: 'StaffPassword123',
  });
  assert.equal(staffLogin.status, 200);
  staffToken = staffLogin.data.token;

  // Staff cannot access admin-only settings PUT or backups
  const forbiddenSettings = await request(
    'PUT',
    '/api/settings',
    { normalWorkingMinutes: 480 },
    staffToken
  );
  assert.equal(forbiddenSettings.status, 403);

  const forbiddenBackup = await request('POST', '/api/backups', {}, staffToken);
  assert.equal(forbiddenBackup.status, 403);
});

test('3. Employee management (auto IDs PG001..PG003, edit, deactivate)', async () => {
  const e1 = await request(
    'POST',
    '/api/employees',
    {
      fullName: 'Nimali Silva',
      designation: 'Sewing Machine Operator',
      department: 'Sewing',
      joinedDate: '2026-01-10',
    },
    adminToken
  );
  assert.equal(e1.status, 201);
  assert.equal(e1.data.employee.employeeId, 'PG-001');

  const e2 = await request(
    'POST',
    '/api/employees',
    {
      fullName: 'Kasun Perera',
      designation: 'Printing Worker',
      department: 'Printing',
      joinedDate: '2026-02-01',
    },
    adminToken
  );
  assert.equal(e2.status, 201);
  assert.equal(e2.data.employee.employeeId, 'PG-002');

  const e3 = await request(
    'POST',
    '/api/employees',
    {
      fullName: 'Ruwan Kumara',
      designation: 'Sewing Machine Helper',
      department: 'Sewing',
      joinedDate: '2026-03-01',
    },
    adminToken
  );
  assert.equal(e3.status, 201);
  assert.equal(e3.data.employee.employeeId, 'PG-003');

  // Edit PG002
  const upd = await request(
    'PUT',
    `/api/employees/${e2.data.employee._id}`,
    { contactNumber: '0771234567' },
    adminToken
  );
  assert.equal(upd.status, 200);
  assert.equal(upd.data.employee.contactNumber, '0771234567');

  // Deactivate PG003
  const deact = await request(
    'PATCH',
    `/api/employees/${e3.data.employee._id}/status`,
    { status: 'INACTIVE' },
    adminToken
  );
  assert.equal(deact.status, 200);
  assert.equal(deact.data.employee.status, 'INACTIVE');
});

test('4. Bulk attendance, calculations, missing times, duplicate protection, edit & audit log', async () => {
  const bulk = await request(
    'POST',
    '/api/attendance/bulk',
    {
      date: '2026-12-15',
      entries: [
        {
          employeeId: 'PG-001',
          getIn: '08:00',
          getOut: '18:00',
          breakMinutes: 60,
          status: 'PRESENT',
          remarks: 'Overtime shift',
        },
        {
          employeeId: 'PG-002',
          status: 'ABSENT',
          remarks: 'Informed sick',
        },
      ],
    },
    staffToken
  );
  assert.equal(bulk.status, 201);
  assert.equal(bulk.data.savedCount, 2);

  const pg001Rec = bulk.data.saved.find((r) => r.employeeId === 'PG-001');
  assert.equal(pg001Rec.workingMinutes, 540);
  assert.equal(pg001Rec.overtimeMinutes, 60);

  // Duplicate prevention
  const dup = await request(
    'POST',
    '/api/attendance',
    {
      employeeId: 'PG-001',
      date: '2026-12-15',
      getIn: '08:00',
      getOut: '17:00',
      status: 'PRESENT',
    },
    staffToken
  );
  assert.equal(dup.status, 409);

  // Missing Get-Out time -> MISSING_TIME_ENTRY
  const missingOut = await request(
    'POST',
    '/api/attendance',
    {
      employeeId: 'PG-001',
      date: '2026-12-16',
      getIn: '08:00',
      getOut: null,
      status: 'PRESENT',
    },
    staffToken
  );
  assert.equal(missingOut.status, 201);
  assert.equal(missingOut.data.record.status, 'MISSING_TIME_ENTRY');
  assert.equal(missingOut.data.record.workingMinutes, 0);

  // Edit saved attendance & verify AuditLog
  const editRes = await request(
    'PUT',
    `/api/attendance/${missingOut.data.record._id}`,
    {
      getIn: '08:00',
      getOut: '17:30',
      breakMinutes: 60,
      status: 'PRESENT',
      reason: 'Found Get-Out time in physical book',
    },
    adminToken
  );
  assert.equal(editRes.status, 200);
  assert.equal(editRes.data.record.status, 'PRESENT');
  assert.equal(editRes.data.record.workingMinutes, 510);
  assert.equal(editRes.data.record.overtimeMinutes, 30);

  const audits = await request('GET', '/api/audit-logs?employeeId=PG-001', null, adminToken);
  assert.equal(audits.status, 200);
  assert.equal(audits.data.logs.length, 1);
  assert.equal(audits.data.logs[0].reason, 'Found Get-Out time in physical book');
});

test('5. Reports, Dashboard, and Local Backup & Restore', async () => {
  const companyReport = await request(
    'GET',
    '/api/reports/monthly?year=2026&month=12',
    null,
    staffToken
  );
  assert.equal(companyReport.status, 200);
  const pg1Row = companyReport.data.rows.find((r) => r.employeeId === 'PG-001');
  assert.equal(pg1Row.presentDays, 2);
  assert.equal(pg1Row.totalOvertimeMinutes, 90);

  const empReport = await request(
    'GET',
    '/api/reports/employee/PG-001?year=2026&month=12',
    null,
    staffToken
  );
  assert.equal(empReport.status, 200);
  assert.equal(empReport.data.summary.presentDays, 2);

  const dash = await request('GET', '/api/dashboard/summary', null, staffToken);
  assert.equal(dash.status, 200);
  assert.equal(dash.data.stats.totalActiveEmployees, 2); // PG001 and PG002 (PG003 is INACTIVE)

  // Backup
  const backupRes = await request('POST', '/api/backups', {}, adminToken);
  assert.equal(backupRes.status, 201);
  createdBackupName = backupRes.data.backup.name;
  assert.equal(backupRes.data.backup.counts.employees, 3);
  assert.equal(backupRes.data.backup.counts.attendance, 3);

  // Simulate data loss by deleting attendance directly, then restore!
  await Attendance.deleteMany({});
  assert.equal(await Attendance.countDocuments(), 0);

  const restoreRes = await request(
    'POST',
    '/api/backups/restore',
    { backupName: createdBackupName },
    adminToken
  );
  assert.equal(restoreRes.status, 200);
  assert.equal(await Attendance.countDocuments(), 3);
});

test('6. Attendance Month Allocation (Nov 12-15, 2026 -> Dec 2026) & Audit Log', async () => {
  const novDates = ['2026-11-12', '2026-11-13', '2026-11-14', '2026-11-15'];

  // Staff cannot allocate month
  const forbidden = await request(
    'POST',
    '/api/attendance/allocate-month',
    { dates: novDates, allocatedMonth: '2026-12' },
    staffToken
  );
  assert.equal(forbidden.status, 403);

  // Admin allocates Nov 12-15 to Dec 2026
  const alloc = await request(
    'POST',
    '/api/attendance/allocate-month',
    {
      dates: novDates,
      allocatedMonth: '2026-12',
      reason: 'Count Nov 12-15 in December payroll',
    },
    adminToken
  );
  assert.equal(alloc.status, 200);

  // Verify November calendar shows allocation indicator
  const novCal = await request('GET', '/api/attendance/monthly?year=2026&month=11', null, staffToken);
  assert.equal(novCal.status, 200);
  const nov12 = novCal.data.days.find((d) => d.date === '2026-11-12');
  assert.equal(nov12.allocatedMonth, '2026-12');
  assert.equal(nov12.isAllocatedToOtherMonth, true);

  // Enter attendance for PG-001 on Nov 12, 13, 14, 15 (8:00 - 18:00 = 1 day + 1h OT each)
  for (const d of novDates) {
    const res = await request(
      'POST',
      '/api/attendance',
      {
        employeeId: 'PG-001',
        date: d,
        getIn: '08:00',
        getOut: '18:00',
        breakMinutes: 60,
        status: 'PRESENT',
      },
      staffToken
    );
    assert.equal(res.status, 201);
    assert.equal(res.data.record.date, d);
    assert.equal(res.data.record.attendanceMonth, '2026-12');
  }

  // November 2026 report must EXCLUDE these 4 records
  const novReport = await request('GET', '/api/reports/monthly?year=2026&month=11', null, staffToken);
  assert.equal(novReport.status, 200);
  const pg1Nov = novReport.data.rows.find((r) => r.employeeId === 'PG-001');
  assert.equal(pg1Nov.presentDays, 0);
  assert.equal(pg1Nov.totalOvertimeMinutes, 0);

  // December 2026 report must INCLUDE these 4 records (plus the 2 earlier Dec records = 6 present days, 330m OT)
  const decReport = await request('GET', '/api/reports/monthly?year=2026&month=12', null, staffToken);
  assert.equal(decReport.status, 200);
  const pg1Dec = decReport.data.rows.find((r) => r.employeeId === 'PG-001');
  assert.equal(pg1Dec.presentDays, 6);
  assert.equal(pg1Dec.totalOvertimeMinutes, 90 + 4 * 60);
  assert.deepEqual(decReport.data.allocatedOtherMonthDates, novDates);

  // Individual employee report for December preserves actual Nov 12-15 dates
  const empDec = await request(
    'GET',
    '/api/reports/employee/PG-001?year=2026&month=12',
    null,
    staffToken
  );
  assert.equal(empDec.status, 200);
  const allocatedRows = empDec.data.dailyBreakdown.filter((r) => r.isAllocatedFromOtherMonth);
  assert.equal(allocatedRows.length, 4);
  assert.equal(allocatedRows[0].date, '2026-11-12');

  // Change Nov 15 back to November 2026 and verify AuditLog records old & new allocation
  const resetNov15 = await request(
    'POST',
    '/api/attendance/allocate-month',
    {
      dates: ['2026-11-15'],
      allocatedMonth: null,
      reason: 'Correction: Nov 15 belongs to November',
    },
    adminToken
  );
  assert.equal(resetNov15.status, 200);
  assert.equal(resetNov15.data.updatedRecordsCount, 1);

  const novReportAfter = await request('GET', '/api/reports/monthly?year=2026&month=11', null, staffToken);
  assert.equal(novReportAfter.data.rows.find((r) => r.employeeId === 'PG-001').presentDays, 1);

  const decReportAfter = await request('GET', '/api/reports/monthly?year=2026&month=12', null, staffToken);
  assert.equal(decReportAfter.data.rows.find((r) => r.employeeId === 'PG-001').presentDays, 5);

  const allocAudits = await request('GET', '/api/audit-logs?date=2026-11-15', null, adminToken);
  assert.equal(allocAudits.status, 200);
  assert.ok(allocAudits.data.logs.some((l) => l.actionType === 'MONTH_ALLOCATION' && l.previousValues.attendanceMonth === '2026-12' && l.newValues.attendanceMonth === '2026-11'));
});

test('7. Custom & Default Time Schedules, Employee Default, Date Override, & Historical Retention', async () => {
  // 1. Default 6 templates auto-created (Shift A..F)
  const listRes = await request('GET', '/api/schedules', null, adminToken);
  assert.equal(listRes.status, 200);
  assert.equal(listRes.data.schedules.length, 6);
  const shiftA = listRes.data.schedules.find((s) => s.name === 'Shift A');
  assert.ok(shiftA);
  assert.equal(shiftA.expectedWorkingMinutes, 480);

  // 2. Create Custom Shift 1 (07:30 - 16:30, 60m break -> 480m expected)
  const createCustom = await request(
    'POST',
    '/api/schedules',
    {
      name: 'Custom Shift 1',
      startTime: '07:30',
      endTime: '16:30',
      breakMinutes: 60,
      otRule: 'AFTER_EXPECTED_HOURS',
      description: 'Early morning shift',
    },
    adminToken
  );
  assert.equal(createCustom.status, 201);
  assert.equal(createCustom.data.schedule.expectedWorkingMinutes, 480);
  const customId = createCustom.data.schedule._id;

  // Duplicate name blocked
  const dupSched = await request(
    'POST',
    '/api/schedules',
    { name: 'custom shift 1', startTime: '08:00', endTime: '17:00', breakMinutes: 60 },
    adminToken
  );
  assert.equal(dupSched.status, 409);

  // 3. Assign Custom Shift 1 as PG-002's defaultSchedule
  const empRes = await request('GET', '/api/employees/PG-002', null, adminToken);
  const pg2Id = empRes.data.employee._id;
  const assignEmp = await request(
    'PUT',
    `/api/employees/${pg2Id}`,
    { defaultSchedule: customId },
    adminToken
  );
  assert.equal(assignEmp.status, 200);

  // 4. Record attendance for PG-002 on 2026-12-18 using default schedule (07:30 - 17:30, 60m break = 9h working, 1h OT)
  const attDefault = await request(
    'POST',
    '/api/attendance',
    {
      employeeId: 'PG-002',
      date: '2026-12-18',
      getIn: '07:30',
      getOut: '17:30',
      breakMinutes: 60,
      status: 'PRESENT',
    },
    staffToken
  );
  assert.equal(attDefault.status, 201);
  assert.equal(attDefault.data.record.scheduleName, 'Custom Shift 1');
  assert.equal(attDefault.data.record.overtimeMinutes, 60);

  // 5. Date-specific override: record 2026-12-19 with Shift E (540m expected) without changing PG-002's default
  const shiftE = listRes.data.schedules.find((s) => s.name === 'Shift E');
  const attOverride = await request(
    'POST',
    '/api/attendance',
    {
      employeeId: 'PG-002',
      date: '2026-12-19',
      scheduleId: shiftE._id,
      getIn: '08:00',
      getOut: '18:00',
      breakMinutes: 60,
      status: 'PRESENT',
    },
    staffToken
  );
  assert.equal(attOverride.status, 201);
  assert.equal(attOverride.data.record.scheduleName, 'Shift E');
  assert.equal(attOverride.data.record.overtimeMinutes, 0);

  // Verify PG-002's permanent defaultSchedule is still Custom Shift 1
  const empCheck = await request('GET', '/api/employees/PG-002', null, adminToken);
  assert.equal(empCheck.data.employee.defaultSchedule.name, 'Custom Shift 1');

  // 6. Calendar date schedule assignment
  const calAssign = await request(
    'POST',
    '/api/attendance/assign-schedule',
    { dates: ['2026-12-20'], scheduleId: shiftA._id },
    adminToken
  );
  assert.equal(calAssign.status, 200);

  // 7. Used schedule cannot be deleted, only deactivated
  const delBlocked = await request('DELETE', `/api/schedules/${customId}`, null, adminToken);
  assert.equal(delBlocked.status, 400);

  const deactSched = await request(
    'PATCH',
    `/api/schedules/${customId}/status`,
    { isActive: false },
    adminToken
  );
  assert.equal(deactSched.status, 200);
  assert.equal(deactSched.data.schedule.isActive, false);
});
