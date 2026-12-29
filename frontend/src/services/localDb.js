import {
  previewAttendanceCalculation,
  parseTimeToMinutes,
  getTodayColomboString,
} from '../utils/attendanceUtils';

const KEYS = {
  USERS: 'pg_ls_users',
  EMPLOYEES: 'pg_ls_employees',
  ATTENDANCE: 'pg_ls_attendance',
  SCHEDULES: 'pg_ls_schedules',
  ALLOCATIONS: 'pg_ls_allocations',
  SETTINGS: 'pg_ls_settings',
  AUDIT: 'pg_ls_audit_logs',
  BACKUPS: 'pg_ls_backups',
};

const DEFAULT_SETTINGS = {
  companyName: 'Pathumi Garment',
  country: 'Sri Lanka',
  timezone: 'Asia/Colombo',
  normalWorkingMinutes: 480,
  defaultBreakMinutes: 60,
  workingDays: [1, 2, 3, 4, 5, 6],
  normalStartTime: '08:00',
  normalEndTime: '17:00',
  otCalculationMethod: 'AFTER_NORMAL_HOURS',
  otRoundingRule: 'NONE',
  autoBackupEnabled: true,
  autoBackupTime: '18:00',
  backupRetentionCount: 30,
};

const DEFAULT_SCHEDULES = [
  {
    _id: 'sched_shift_a',
    name: 'Shift A',
    normalizedName: 'shift a',
    startTime: '08:00',
    endTime: '17:00',
    breakMinutes: 60,
    expectedWorkingMinutes: 480,
    otRule: 'AFTER_EXPECTED_HOURS',
    isOvernight: false,
    description: 'Standard full day (08:00 AM - 05:00 PM)',
    isActive: true,
    isDefaultTemplate: true,
  },
  {
    _id: 'sched_shift_b',
    name: 'Shift B',
    normalizedName: 'shift b',
    startTime: '08:00',
    endTime: '13:00',
    breakMinutes: 0,
    expectedWorkingMinutes: 300,
    otRule: 'AFTER_EXPECTED_HOURS',
    isOvernight: false,
    description: 'Morning half shift (08:00 AM - 01:00 PM)',
    isActive: true,
    isDefaultTemplate: true,
  },
  {
    _id: 'sched_shift_c',
    name: 'Shift C',
    normalizedName: 'shift c',
    startTime: '13:00',
    endTime: '17:00',
    breakMinutes: 0,
    expectedWorkingMinutes: 240,
    otRule: 'AFTER_EXPECTED_HOURS',
    isOvernight: false,
    description: 'Afternoon half shift (01:00 PM - 05:00 PM)',
    isActive: true,
    isDefaultTemplate: true,
  },
  {
    _id: 'sched_shift_d',
    name: 'Shift D',
    normalizedName: 'shift d',
    startTime: '13:00',
    endTime: '18:00',
    breakMinutes: 0,
    expectedWorkingMinutes: 300,
    otRule: 'AFTER_EXPECTED_HOURS',
    isOvernight: false,
    description: 'Afternoon extended shift (01:00 PM - 06:00 PM)',
    isActive: true,
    isDefaultTemplate: true,
  },
  {
    _id: 'sched_shift_e',
    name: 'Shift E',
    normalizedName: 'shift e',
    startTime: '08:00',
    endTime: '18:00',
    breakMinutes: 60,
    expectedWorkingMinutes: 540,
    otRule: 'AFTER_EXPECTED_HOURS',
    isOvernight: false,
    description: 'Extended day shift (08:00 AM - 06:00 PM)',
    isActive: true,
    isDefaultTemplate: true,
  },
  {
    _id: 'sched_shift_f',
    name: 'Shift F',
    normalizedName: 'shift f',
    startTime: '08:00',
    endTime: '18:30',
    breakMinutes: 60,
    expectedWorkingMinutes: 570,
    otRule: 'AFTER_EXPECTED_HOURS',
    isOvernight: false,
    description: 'Long day shift (08:00 AM - 06:30 PM)',
    isActive: true,
    isDefaultTemplate: true,
  },
];

function uid(prefix = 'id') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function readList(key, fallback = []) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeList(key, val) {
  localStorage.setItem(key, JSON.stringify(val));
}

function getSettingsDoc() {
  const s = readList(KEYS.SETTINGS, null);
  if (!s) {
    writeList(KEYS.SETTINGS, DEFAULT_SETTINGS);
    return { ...DEFAULT_SETTINGS };
  }
  return { ...DEFAULT_SETTINGS, ...s };
}

function getSchedulesList() {
  let list = readList(KEYS.SCHEDULES, null);
  if (!list || list.length === 0) {
    list = DEFAULT_SCHEDULES.map((s) => ({ ...s }));
    writeList(KEYS.SCHEDULES, list);
  }
  return list;
}

function getDatesInMonth(year, month) {
  const daysInMonth = new Date(year, month, 0).getDate();
  const mm = String(month).padStart(2, '0');
  const dates = [];
  for (let d = 1; d <= daysInMonth; d++) {
    dates.push(`${year}-${mm}-${String(d).padStart(2, '0')}`);
  }
  return dates;
}

function httpError(status, message) {
  const err = new Error(message);
  err.response = { status, data: { message } };
  return err;
}

function getCurrentUser() {
  const token = localStorage.getItem('pg_token');
  if (!token) return null;
  const users = readList(KEYS.USERS, []);
  return users.find((u) => u._id === token && u.isActive) || null;
}

function requireAuth() {
  const u = getCurrentUser();
  if (!u) throw httpError(401, 'Not authorized. Please log in.');
  return u;
}

function requireAdmin() {
  return requireAuth();
}

function sanitizeUser(u) {
  return {
    id: u._id,
    _id: u._id,
    name: u.name,
    username: u.username,
    role: 'ADMIN',
    isActive: u.isActive,
    createdAt: u.createdAt,
  };
}

function populateEmployee(emp, schedules) {
  const sched = emp.defaultSchedule
    ? schedules.find((s) => s._id === emp.defaultSchedule) || null
    : null;
  return {
    ...emp,
    defaultSchedule: sched
      ? {
        _id: sched._id,
        name: sched.name,
        startTime: sched.startTime,
        endTime: sched.endTime,
        breakMinutes: sched.breakMinutes,
        expectedWorkingMinutes: sched.expectedWorkingMinutes,
        otRule: sched.otRule,
      }
      : null,
  };
}

function generateNextEmpId(employees) {
  let maxNum = 0;
  for (const e of employees) {
    const m = String(e.employeeId || '').match(/^PG-?(\d+)$/i);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `PG-${String(maxNum + 1).padStart(3, '0')}`;
}

export async function handleLocalRequest(method, url, data = {}, params = {}) {
  const cleanUrl = url.replace(/^\/api/, '').split('?')[0];
  const m = method.toUpperCase();

  // --- AUTH ---
  if (m === 'GET' && cleanUrl === '/auth/setup-status') {
    const users = readList(KEYS.USERS, []);
    return { data: { needsSetup: users.length === 0 } };
  }

  if (m === 'POST' && cleanUrl === '/auth/setup') {
    const users = readList(KEYS.USERS, []);
    if (users.length > 0) throw httpError(403, 'Initial setup already completed.');
    const admin = {
      _id: uid('usr'),
      name: (data.name || '').trim(),
      username: (data.username || '').trim().toLowerCase(),
      password: data.password,
      role: 'ADMIN',
      isActive: true,
      createdAt: new Date().toISOString(),
    };
    users.push(admin);
    writeList(KEYS.USERS, users);
    return { data: { token: admin._id, user: sanitizeUser(admin) } };
  }

  if (m === 'POST' && cleanUrl === '/auth/register') {
    const users = readList(KEYS.USERS, []);
    const uname = (data.username || '').trim().toLowerCase();
    if (!data.name || data.name.trim().length < 2) {
      throw httpError(400, 'Full name must be at least 2 characters.');
    }
    if (!uname || uname.length < 3) {
      throw httpError(400, 'Username must be at least 3 characters.');
    }
    if (!data.password || data.password.length < 6) {
      throw httpError(400, 'Password must be at least 6 characters.');
    }
    if (users.some((u) => u.username === uname)) {
      throw httpError(409, 'Username already exists.');
    }
    const role = ['ADMIN', 'ATTENDANCE_STAFF'].includes(data.role) ? data.role : 'ADMIN';
    const created = {
      _id: uid('usr'),
      name: data.name.trim(),
      username: uname,
      password: data.password,
      role,
      isActive: true,
      createdAt: new Date().toISOString(),
    };
    users.push(created);
    writeList(KEYS.USERS, users);
    return { data: { token: created._id, user: sanitizeUser(created) } };
  }

  if (m === 'POST' && cleanUrl === '/auth/login') {
    const users = readList(KEYS.USERS, []);
    const uname = (data.username || '').trim().toLowerCase();
    const user = users.find((u) => u.username === uname && u.password === data.password);
    if (!user) throw httpError(401, 'Invalid username or password.');
    if (!user.isActive) throw httpError(403, 'This account has been deactivated.');
    return { data: { token: user._id, user: sanitizeUser(user) } };
  }

  if (m === 'GET' && cleanUrl === '/auth/me') {
    const user = requireAuth();
    return { data: { user: sanitizeUser(user) } };
  }

  // --- USERS ---
  if (m === 'GET' && cleanUrl === '/users') {
    requireAdmin();
    const users = readList(KEYS.USERS, []).map(sanitizeUser);
    return { data: { users } };
  }

  if (m === 'POST' && cleanUrl === '/users') {
    requireAdmin();
    const users = readList(KEYS.USERS, []);
    const uname = (data.username || '').trim().toLowerCase();
    if (users.some((u) => u.username === uname)) {
      throw httpError(409, 'Username already exists.');
    }
    const created = {
      _id: uid('usr'),
      name: (data.name || '').trim(),
      username: uname,
      password: data.password,
      role: data.role || 'ATTENDANCE_STAFF',
      isActive: true,
      createdAt: new Date().toISOString(),
    };
    users.push(created);
    writeList(KEYS.USERS, users);
    return { data: { user: sanitizeUser(created) } };
  }

  if (m === 'PUT' && cleanUrl.startsWith('/users/')) {
    const admin = requireAdmin();
    const id = cleanUrl.split('/')[2];
    const users = readList(KEYS.USERS, []);
    const idx = users.findIndex((u) => u._id === id);
    if (idx === -1) throw httpError(404, 'User not found.');
    if (id === admin._id && data.isActive === false) {
      throw httpError(400, 'You cannot deactivate your own account.');
    }
    if (data.name !== undefined) users[idx].name = data.name;
    if (data.role !== undefined) users[idx].role = data.role;
    if (data.isActive !== undefined) users[idx].isActive = data.isActive;
    if (data.password) users[idx].password = data.password;
    writeList(KEYS.USERS, users);
    return { data: { user: sanitizeUser(users[idx]) } };
  }

  // --- SETTINGS ---
  if (m === 'GET' && cleanUrl === '/settings') {
    requireAuth();
    return { data: { settings: getSettingsDoc() } };
  }

  if (m === 'PUT' && cleanUrl === '/settings') {
    requireAdmin();
    const next = { ...getSettingsDoc(), ...data };
    writeList(KEYS.SETTINGS, next);
    return { data: { settings: next, message: 'Settings updated successfully.' } };
  }

  // --- SCHEDULES ---
  if (m === 'GET' && cleanUrl === '/schedules') {
    requireAuth();
    let list = getSchedulesList();
    if (params.activeOnly === true || params.activeOnly === 'true') {
      list = list.filter((s) => s.isActive);
    }
    return { data: { schedules: list } };
  }

  if (m === 'POST' && cleanUrl === '/schedules') {
    const admin = requireAdmin();
    const list = getSchedulesList();
    const norm = (data.name || '').trim().toLowerCase();
    if (!norm) throw httpError(400, 'Schedule name is required.');
    if (list.some((s) => s.normalizedName === norm)) {
      throw httpError(409, `A schedule named "${data.name}" already exists.`);
    }
    const sMins = parseTimeToMinutes(data.startTime);
    const eMins = parseTimeToMinutes(data.endTime);
    if (sMins === null || eMins === null) throw httpError(400, 'Valid start and end times required.');
    if (!data.isOvernight && eMins <= sMins) {
      throw httpError(400, 'End time must be after start time unless Overnight Shift is enabled.');
    }
    let diff = eMins - sMins;
    if (diff <= 0) diff += 1440;
    const expected =
      data.expectedWorkingMinutes !== undefined
        ? Number(data.expectedWorkingMinutes)
        : Math.max(0, diff - Number(data.breakMinutes || 0));

    const created = {
      _id: uid('sched'),
      name: data.name.trim(),
      normalizedName: norm,
      startTime: data.startTime,
      endTime: data.endTime,
      breakMinutes: Number(data.breakMinutes || 0),
      expectedWorkingMinutes: expected,
      otRule: data.otRule || 'AFTER_EXPECTED_HOURS',
      isOvernight: Boolean(data.isOvernight),
      description: data.description || '',
      isActive: data.isActive !== undefined ? Boolean(data.isActive) : true,
      isDefaultTemplate: false,
    };
    list.push(created);
    writeList(KEYS.SCHEDULES, list);

    const audits = readList(KEYS.AUDIT, []);
    audits.unshift({
      _id: uid('aud'),
      actionType: 'SCHEDULE_CREATE',
      employeeId: 'SYSTEM',
      employeeName: created.name,
      attendanceDate: getTodayColomboString(),
      previousValues: {},
      newValues: { getIn: created.startTime, getOut: created.endTime, workingMinutes: created.expectedWorkingMinutes },
      changedByName: admin.name,
      reason: `Created schedule "${created.name}"`,
      changedAt: new Date().toISOString(),
    });
    writeList(KEYS.AUDIT, audits);

    return { data: { schedule: created } };
  }

  if (m === 'PUT' && cleanUrl.startsWith('/schedules/')) {
    const admin = requireAdmin();
    const id = cleanUrl.split('/')[2];
    const list = getSchedulesList();
    const idx = list.findIndex((s) => s._id === id);
    if (idx === -1) throw httpError(404, 'Schedule not found.');
    const norm = data.name ? data.name.trim().toLowerCase() : list[idx].normalizedName;
    if (list.some((s) => s.normalizedName === norm && s._id !== id)) {
      throw httpError(409, `Another schedule named "${data.name}" already exists.`);
    }
    const prev = { ...list[idx] };
    list[idx] = { ...list[idx], ...data, normalizedName: norm };
    writeList(KEYS.SCHEDULES, list);

    const audits = readList(KEYS.AUDIT, []);
    audits.unshift({
      _id: uid('aud'),
      actionType: 'SCHEDULE_EDIT',
      employeeId: 'SYSTEM',
      employeeName: list[idx].name,
      attendanceDate: getTodayColomboString(),
      previousValues: { getIn: prev.startTime, getOut: prev.endTime, workingMinutes: prev.expectedWorkingMinutes },
      newValues: { getIn: list[idx].startTime, getOut: list[idx].endTime, workingMinutes: list[idx].expectedWorkingMinutes },
      changedByName: admin.name,
      reason: `Updated schedule "${list[idx].name}"`,
      changedAt: new Date().toISOString(),
    });
    writeList(KEYS.AUDIT, audits);
    return { data: { schedule: list[idx] } };
  }

  if (m === 'PATCH' && cleanUrl.match(/^\/schedules\/[^/]+\/status$/)) {
    const admin = requireAdmin();
    const id = cleanUrl.split('/')[2];
    const list = getSchedulesList();
    const idx = list.findIndex((s) => s._id === id);
    if (idx === -1) throw httpError(404, 'Schedule not found.');
    const prevStatus = list[idx].isActive ? 'ACTIVE' : 'INACTIVE';
    list[idx].isActive = typeof data.isActive === 'boolean' ? data.isActive : !list[idx].isActive;
    const newStatus = list[idx].isActive ? 'ACTIVE' : 'INACTIVE';
    writeList(KEYS.SCHEDULES, list);

    const audits = readList(KEYS.AUDIT, []);
    audits.unshift({
      _id: uid('aud'),
      actionType: 'SCHEDULE_STATUS',
      employeeId: 'SYSTEM',
      employeeName: list[idx].name,
      attendanceDate: getTodayColomboString(),
      previousValues: { status: prevStatus },
      newValues: { status: newStatus },
      changedByName: admin.name,
      reason: `Changed schedule "${list[idx].name}" status to ${newStatus}`,
      changedAt: new Date().toISOString(),
    });
    writeList(KEYS.AUDIT, audits);
    return { data: { schedule: list[idx], message: `Schedule "${list[idx].name}" is now ${newStatus}.` } };
  }

  if (m === 'DELETE' && cleanUrl.startsWith('/schedules/')) {
    requireAdmin();
    const id = cleanUrl.split('/')[2];
    const list = getSchedulesList();
    const att = readList(KEYS.ATTENDANCE, []);
    const emps = readList(KEYS.EMPLOYEES, []);
    if (att.some((a) => a.scheduleId === id) || emps.some((e) => e.defaultSchedule === id)) {
      throw httpError(400, 'This schedule is used in employee defaults or historical records. Deactivate it instead.');
    }
    writeList(KEYS.SCHEDULES, list.filter((s) => s._id !== id));
    return { data: { message: 'Schedule deleted.' } };
  }

  // --- EMPLOYEES ---
  if (m === 'GET' && cleanUrl === '/employees/departments') {
    requireAuth();
    const emps = readList(KEYS.EMPLOYEES, []);
    const depts = Array.from(new Set(emps.map((e) => e.department).filter(Boolean))).sort();
    return { data: { departments: depts } };
  }

  if (m === 'GET' && cleanUrl === '/employees') {
    requireAuth();
    const schedules = getSchedulesList();
    let emps = readList(KEYS.EMPLOYEES, []);
    if (params.status && ['ACTIVE', 'INACTIVE'].includes(String(params.status).toUpperCase())) {
      emps = emps.filter((e) => e.status === String(params.status).toUpperCase());
    }
    if (params.department && params.department !== 'ALL') {
      emps = emps.filter((e) => e.department === params.department);
    }
    if (params.search && String(params.search).trim()) {
      const q = String(params.search).trim().toLowerCase();
      emps = emps.filter(
        (e) =>
          e.fullName.toLowerCase().includes(q) ||
          e.employeeId.toLowerCase().includes(q) ||
          (e.designation || '').toLowerCase().includes(q)
      );
    }
    emps.sort((a, b) => a.employeeId.localeCompare(b.employeeId));
    return { data: { employees: emps.map((e) => populateEmployee(e, schedules)), total: emps.length } };
  }

  if (m === 'GET' && cleanUrl.startsWith('/employees/')) {
    requireAuth();
    const id = decodeURIComponent(cleanUrl.split('/')[2]);
    const schedules = getSchedulesList();
    const emps = readList(KEYS.EMPLOYEES, []);
    const emp = emps.find((e) => e._id === id || e.employeeId === id.toUpperCase());
    if (!emp) throw httpError(404, 'Employee not found.');

    const today = getTodayColomboString();
    const [defY, defM] = today.split('-').map(Number);
    const year = parseInt(params.year, 10) || defY;
    const month = parseInt(params.month, 10) || defM;
    const monthPrefix = `${year}-${String(month).padStart(2, '0')}`;

    let records = readList(KEYS.ATTENDANCE, []).filter((r) => r.employeeId === emp.employeeId);
    if (params.startDate && params.endDate) {
      records = records.filter((r) => r.date >= params.startDate && r.date <= params.endDate);
    } else if (params.filterType === 'actual') {
      records = records.filter((r) => r.date.startsWith(monthPrefix));
    } else {
      records = records.filter((r) => (r.attendanceMonth || r.date.slice(0, 7)) === monthPrefix);
    }
    records.sort((a, b) => b.date.localeCompare(a.date));

    const summary = {
      year,
      month,
      presentDays: 0,
      absentDays: 0,
      halfDays: 0,
      leaveDays: 0,
      holidayDays: 0,
      weeklyOffDays: 0,
      missingDays: 0,
      totalWorkingMinutes: 0,
      totalOvertimeMinutes: 0,
    };
    for (const r of records) {
      if (r.status === 'PRESENT') summary.presentDays += 1;
      else if (r.status === 'ABSENT') summary.absentDays += 1;
      else if (r.status === 'HALF_DAY') {
        summary.presentDays += 1;
        summary.halfDays += 1;
      }
      else if (r.status === 'LEAVE') summary.leaveDays += 1;
      else if (r.status === 'HOLIDAY') summary.holidayDays += 1;
      else if (r.status === 'WEEKLY_OFF') summary.weeklyOffDays += 1;
      else if (r.status === 'MISSING_TIME_ENTRY') summary.missingDays += 1;
      summary.totalWorkingMinutes += r.workingMinutes || 0;
      summary.totalOvertimeMinutes += r.overtimeMinutes || 0;
    }
    summary.totalWorkingDays = summary.presentDays - summary.halfDays * 0.5;

    return {
      data: {
        employee: populateEmployee(emp, schedules),
        summary,
        attendanceRecords: records,
      },
    };
  }

  if (m === 'POST' && cleanUrl === '/employees') {
    requireAdmin();
    const emps = readList(KEYS.EMPLOYEES, []);
    let empId = data.employeeId ? String(data.employeeId).trim().toUpperCase() : '';
    if (empId) {
      if (emps.some((e) => e.employeeId === empId)) {
        throw httpError(409, `Employee ID "${empId}" already exists.`);
      }
    } else {
      empId = generateNextEmpId(emps);
    }
    const created = {
      _id: uid('emp'),
      employeeId: empId,
      fullName: (data.fullName || '').trim(),
      designation: (data.designation || '').trim(),
      department: (data.department || 'Sewing').trim(),
      contactNumber: data.contactNumber || '',
      joinedDate: data.joinedDate || getTodayColomboString(),
      dailyWorkingHours: data.dailyWorkingHours ? Number(data.dailyWorkingHours) : null,
      defaultSchedule: data.defaultSchedule || null,
      status: 'ACTIVE',
      notes: data.notes || '',
      createdAt: new Date().toISOString(),
    };
    emps.push(created);
    writeList(KEYS.EMPLOYEES, emps);
    return { data: { employee: created } };
  }

  if (m === 'PUT' && cleanUrl.startsWith('/employees/')) {
    requireAdmin();
    const id = cleanUrl.split('/')[2];
    const emps = readList(KEYS.EMPLOYEES, []);
    const idx = emps.findIndex((e) => e._id === id);
    if (idx === -1) throw httpError(404, 'Employee not found.');

    const oldId = emps[idx].employeeId;
    const nextId = data.employeeId ? String(data.employeeId).trim().toUpperCase() : '';
    if (nextId && nextId !== oldId && emps.some((e) => e.employeeId === nextId && e._id !== id)) {
      throw httpError(409, `Employee ID "${nextId}" already exists.`);
    }
    emps[idx] = { ...emps[idx], ...data, employeeId: nextId || oldId };
    writeList(KEYS.EMPLOYEES, emps);

    if (nextId && nextId !== oldId) {
      const att = readList(KEYS.ATTENDANCE, []).map((a) =>
        a.employee === id ? { ...a, employeeId: nextId } : a
      );
      writeList(KEYS.ATTENDANCE, att);
    }
    return { data: { employee: emps[idx] } };
  }

  if (m === 'PATCH' && cleanUrl.match(/^\/employees\/[^/]+\/status$/)) {
    requireAdmin();
    const id = cleanUrl.split('/')[2];
    const emps = readList(KEYS.EMPLOYEES, []);
    const idx = emps.findIndex((e) => e._id === id);
    if (idx === -1) throw httpError(404, 'Employee not found.');
    emps[idx].status = data.status;
    writeList(KEYS.EMPLOYEES, emps);
    return { data: { employee: emps[idx], message: `Employee ${emps[idx].employeeId} marked as ${data.status}.` } };
  }

  if (m === 'DELETE' && cleanUrl.startsWith('/employees/')) {
    requireAdmin();
    const id = cleanUrl.split('/')[2];
    const emps = readList(KEYS.EMPLOYEES, []);
    const emp = emps.find((e) => e._id === id);
    if (!emp) throw httpError(404, 'Employee not found.');
    const att = readList(KEYS.ATTENDANCE, []);
    if (att.some((a) => a.employeeId === emp.employeeId || a.employee === id)) {
      throw httpError(400, `Cannot delete ${emp.employeeId} because attendance records exist. Deactivate instead.`);
    }
    writeList(KEYS.EMPLOYEES, emps.filter((e) => e._id !== id));
    return { data: { message: `Employee ${emp.employeeId} permanently deleted.` } };
  }

  // --- ATTENDANCE ---
  if (m === 'GET' && cleanUrl === '/attendance/daily') {
    requireAuth();
    const date = params.date || getTodayColomboString();
    const schedules = getSchedulesList();
    const activeSchedules = schedules.filter((s) => s.isActive);
    const emps = readList(KEYS.EMPLOYEES, [])
      .filter((e) => e.status === 'ACTIVE')
      .sort((a, b) => a.employeeId.localeCompare(b.employeeId))
      .map((e) => populateEmployee(e, schedules));
    const records = readList(KEYS.ATTENDANCE, []).filter((r) => r.date === date);
    const alloc = readList(KEYS.ALLOCATIONS, []).find((a) => a.actualDate === date) || null;
    const allocSched = alloc?.scheduleId ? schedules.find((s) => s._id === alloc.scheduleId) || null : null;

    return {
      data: {
        date,
        allocation: alloc
          ? {
            allocatedMonth: alloc.allocatedMonth || date.slice(0, 7),
            scheduleId: alloc.scheduleId || null,
            scheduleName: allocSched?.name || alloc.scheduleName || '',
            schedule: allocSched,
            reason: alloc.reason || '',
          }
          : null,
        schedules: activeSchedules,
        settings: getSettingsDoc(),
        employees: emps,
        records,
      },
    };
  }

  if (m === 'GET' && cleanUrl === '/attendance/monthly') {
    requireAuth();
    const year = parseInt(params.year, 10);
    const month = parseInt(params.month, 10);
    const monthPrefix = `${year}-${String(month).padStart(2, '0')}`;
    const totalActiveEmployees = readList(KEYS.EMPLOYEES, []).filter((e) => e.status === 'ACTIVE').length;
    const records = readList(KEYS.ATTENDANCE, []).filter((r) => r.date.startsWith(monthPrefix));
    const allocations = readList(KEYS.ALLOCATIONS, []).filter((a) => a.actualDate.startsWith(monthPrefix));
    const allocMap = new Map(allocations.map((a) => [a.actualDate, a]));

    const dayMap = {};
    for (const d of getDatesInMonth(year, month)) {
      const a = allocMap.get(d);
      dayMap[d] = {
        date: d,
        allocatedMonth: a?.allocatedMonth || monthPrefix,
        allocationReason: a?.reason || '',
        isAllocatedToOtherMonth: Boolean(a?.allocatedMonth && a.allocatedMonth !== monthPrefix),
        scheduleId: a?.scheduleId || null,
        scheduleName: a?.scheduleName || '',
        totalRecorded: 0,
        present: 0,
        absent: 0,
        halfDay: 0,
        leave: 0,
        holiday: 0,
        weeklyOff: 0,
        missing: 0,
        totalWorkingMinutes: 0,
        totalOvertimeMinutes: 0,
      };
    }

    for (const r of records) {
      const b = dayMap[r.date];
      if (!b) continue;
      b.totalRecorded += 1;
      if (r.status === 'PRESENT') b.present += 1;
      else if (r.status === 'ABSENT') b.absent += 1;
      else if (r.status === 'HALF_DAY') {
        b.present += 1;
        b.halfDay += 1;
      }
      else if (r.status === 'LEAVE') b.leave += 1;
      else if (r.status === 'HOLIDAY') b.holiday += 1;
      else if (r.status === 'WEEKLY_OFF') b.weeklyOff += 1;
      else if (r.status === 'MISSING_TIME_ENTRY') b.missing += 1;
      b.totalWorkingMinutes += r.workingMinutes || 0;
      b.totalOvertimeMinutes += r.overtimeMinutes || 0;
    }

    // Build separate list of dates from OTHER months allocated INTO this month
    const allAllocations = readList(KEYS.ALLOCATIONS, []);
    const allAttendance = readList(KEYS.ATTENDANCE, []);
    const incomingDateSet = new Set();
    const incomingAllocMap = new Map();

    for (const a of allAllocations) {
      if (a.allocatedMonth === monthPrefix && !a.actualDate.startsWith(monthPrefix)) {
        incomingDateSet.add(a.actualDate);
        incomingAllocMap.set(a.actualDate, a);
      }
    }
    for (const r of allAttendance) {
      if ((r.attendanceMonth || r.date.slice(0, 7)) === monthPrefix && !r.date.startsWith(monthPrefix)) {
        incomingDateSet.add(r.date);
      }
    }

    const allocatedInMap = {};
    for (const d of Array.from(incomingDateSet).sort()) {
      const a = incomingAllocMap.get(d);
      allocatedInMap[d] = {
        date: d,
        allocatedMonth: monthPrefix,
        allocationReason: a?.reason || '',
        scheduleName: a?.scheduleName || '',
        totalRecorded: 0,
        present: 0,
        absent: 0,
        halfDay: 0,
        holiday: 0,
        totalWorkingMinutes: 0,
        totalOvertimeMinutes: 0,
      };
    }

    for (const r of allAttendance) {
      const b = allocatedInMap[r.date];
      if (!b) continue;
      if ((r.attendanceMonth || r.date.slice(0, 7)) !== monthPrefix) continue;
      b.totalRecorded += 1;
      if (r.status === 'PRESENT') b.present += 1;
      else if (r.status === 'ABSENT') b.absent += 1;
      else if (r.status === 'HALF_DAY') {
        b.present += 1;
        b.halfDay += 1;
      } else if (r.status === 'HOLIDAY') b.holiday += 1;
      b.totalWorkingMinutes += r.workingMinutes || 0;
      b.totalOvertimeMinutes += r.overtimeMinutes || 0;
      if (!b.scheduleName && r.scheduleName) b.scheduleName = r.scheduleName;
    }

    return {
      data: {
        year,
        month,
        totalActiveEmployees,
        days: Object.values(dayMap),
        allocatedInDays: Object.values(allocatedInMap),
      },
    };
  }

  if (m === 'POST' && cleanUrl === '/attendance/bulk') {
    const user = requireAuth();
    const { date, entries } = data;
    const settings = getSettingsDoc();
    const schedules = getSchedulesList();
    const emps = readList(KEYS.EMPLOYEES, []);
    const empMap = new Map(emps.map((e) => [e.employeeId, e]));
    const att = readList(KEYS.ATTENDANCE, []);
    const existingSet = new Set(att.filter((r) => r.date === date).map((r) => r.employeeId));
    const alloc = readList(KEYS.ALLOCATIONS, []).find((a) => a.actualDate === date);
    const resolvedMonth = alloc?.allocatedMonth || date.slice(0, 7);

    const saved = [];
    const skippedDuplicates = [];
    for (const entry of entries || []) {
      const empId = entry.employeeId.toUpperCase();
      const emp = empMap.get(empId);
      if (!emp || existingSet.has(empId)) {
        skippedDuplicates.push({ employeeId: empId });
        continue;
      }
      const effSchedId = entry.scheduleId || alloc?.scheduleId || emp.defaultSchedule;
      const sched = effSchedId ? schedules.find((s) => s._id === effSchedId) || null : null;
      const calc = previewAttendanceCalculation(entry, settings, emp, sched);
      const doc = {
        _id: uid('att'),
        employee: emp._id,
        employeeId: emp.employeeId,
        date,
        attendanceDate: date,
        attendanceMonth: resolvedMonth,
        allocationReason: alloc?.reason || '',
        scheduleId: sched ? sched._id : null,
        scheduleName: sched ? sched.name : '',
        scheduleStartTime: sched ? sched.startTime : null,
        scheduleEndTime: sched ? sched.endTime : null,
        scheduleExpectedMinutes: sched ? sched.expectedWorkingMinutes : null,
        getIn: ['ABSENT', 'LEAVE', 'HOLIDAY', 'WEEKLY_OFF'].includes(calc.resolvedStatus) ? null : entry.getIn || null,
        getOut: ['ABSENT', 'LEAVE', 'HOLIDAY', 'WEEKLY_OFF'].includes(calc.resolvedStatus) ? null : entry.getOut || null,
        breakMinutes: ['ABSENT', 'LEAVE', 'HOLIDAY', 'WEEKLY_OFF'].includes(calc.resolvedStatus) ? 0 : Number(entry.breakMinutes ?? sched?.breakMinutes ?? settings.defaultBreakMinutes ?? 60),
        workingMinutes: calc.workingMinutes,
        overtimeMinutes: calc.overtimeMinutes,
        status: calc.resolvedStatus,
        remarks: entry.remarks || '',
        createdBy: user._id,
        createdAt: new Date().toISOString(),
      };
      att.push(doc);
      saved.push(doc);
      existingSet.add(empId);
    }
    writeList(KEYS.ATTENDANCE, att);
    return {
      data: {
        date,
        savedCount: saved.length,
        skippedCount: skippedDuplicates.length,
        errorCount: 0,
        saved,
        skippedDuplicates,
        errors: [],
      },
    };
  }

  if (m === 'PUT' && cleanUrl.startsWith('/attendance/')) {
    const user = requireAuth();
    const id = cleanUrl.split('/')[2];
    const att = readList(KEYS.ATTENDANCE, []);
    const idx = att.findIndex((r) => r._id === id);
    if (idx === -1) throw httpError(404, 'Attendance record not found.');
    if (!data.reason || !String(data.reason).trim()) {
      throw httpError(400, 'A modification reason is required for the audit log.');
    }

    const record = att[idx];
    const emp = readList(KEYS.EMPLOYEES, []).find((e) => e.employeeId === record.employeeId) || null;
    const settings = getSettingsDoc();
    const sched = record.scheduleId
      ? {
        _id: record.scheduleId,
        name: record.scheduleName,
        startTime: record.scheduleStartTime,
        endTime: record.scheduleEndTime,
        expectedWorkingMinutes: record.scheduleExpectedMinutes,
        breakMinutes: record.breakMinutes,
      }
      : null;

    const prev = {
      getIn: record.getIn,
      getOut: record.getOut,
      breakMinutes: record.breakMinutes,
      workingMinutes: record.workingMinutes,
      overtimeMinutes: record.overtimeMinutes,
      status: record.status,
      remarks: record.remarks,
    };

    const nextInput = {
      getIn: data.getIn !== undefined ? data.getIn : record.getIn,
      getOut: data.getOut !== undefined ? data.getOut : record.getOut,
      breakMinutes: data.breakMinutes !== undefined ? data.breakMinutes : record.breakMinutes,
      status: data.status || record.status,
      manualOtAdjustmentMinutes:
        data.manualOtAdjustmentMinutes !== undefined
          ? Number(data.manualOtAdjustmentMinutes)
          : record.manualOtAdjustmentMinutes || 0,
    };
    const calc = previewAttendanceCalculation(nextInput, settings, emp, sched);
    const isNonTime = ['ABSENT', 'LEAVE', 'HOLIDAY', 'WEEKLY_OFF'].includes(calc.resolvedStatus);

    att[idx] = {
      ...record,
      getIn: isNonTime ? null : nextInput.getIn || null,
      getOut: isNonTime ? null : nextInput.getOut || null,
      breakMinutes: isNonTime ? 0 : Number(nextInput.breakMinutes || 0),
      workingMinutes: calc.workingMinutes,
      overtimeMinutes: calc.overtimeMinutes,
      manualOtAdjustmentMinutes: nextInput.manualOtAdjustmentMinutes,
      manualOtReason: data.manualOtReason ?? record.manualOtReason ?? '',
      status: calc.resolvedStatus,
      remarks: data.remarks !== undefined ? data.remarks : record.remarks,
    };
    writeList(KEYS.ATTENDANCE, att);

    const audits = readList(KEYS.AUDIT, []);
    audits.unshift({
      _id: uid('aud'),
      actionType: 'ATTENDANCE_EDIT',
      attendanceId: record._id,
      employeeId: record.employeeId,
      employeeName: emp?.fullName || '',
      attendanceDate: record.date,
      previousValues: prev,
      newValues: {
        getIn: att[idx].getIn,
        getOut: att[idx].getOut,
        breakMinutes: att[idx].breakMinutes,
        workingMinutes: att[idx].workingMinutes,
        overtimeMinutes: att[idx].overtimeMinutes,
        status: att[idx].status,
        remarks: att[idx].remarks,
      },
      changedByName: user.name,
      reason: data.reason.trim(),
      changedAt: new Date().toISOString(),
    });
    writeList(KEYS.AUDIT, audits);
    return { data: { record: att[idx], message: 'Attendance updated and logged in audit history.' } };
  }

  if (m === 'POST' && cleanUrl === '/attendance/allocate-month') {
    const admin = requireAdmin();
    const { dates = [], allocatedMonth, reason = '' } = data;
    const allocs = readList(KEYS.ALLOCATIONS, []);
    const att = readList(KEYS.ATTENDANCE, []);
    const audits = readList(KEYS.AUDIT, []);
    let updatedRecordsCount = 0;

    for (const d of Array.from(new Set(dates)).sort()) {
      const defMonth = d.slice(0, 7);
      const targetMonth = allocatedMonth || defMonth;
      const isReset = targetMonth === defMonth;
      const existingIdx = allocs.findIndex((a) => a.actualDate === d);
      const prevMonth = existingIdx >= 0 ? allocs[existingIdx].allocatedMonth || defMonth : defMonth;

      if (isReset) {
        if (existingIdx >= 0) {
          if (allocs[existingIdx].scheduleId) {
            allocs[existingIdx].allocatedMonth = defMonth;
            allocs[existingIdx].reason = '';
          } else {
            allocs.splice(existingIdx, 1);
          }
        }
      } else if (existingIdx >= 0) {
        allocs[existingIdx] = { ...allocs[existingIdx], allocatedMonth: targetMonth, reason };
      } else {
        allocs.push({ actualDate: d, allocatedMonth: targetMonth, reason, scheduleId: null, scheduleName: '' });
      }

      for (let i = 0; i < att.length; i++) {
        if (att[i].date === d) {
          att[i].attendanceMonth = targetMonth;
          att[i].allocationReason = isReset ? '' : reason;
          updatedRecordsCount += 1;
        }
      }

      if (prevMonth !== targetMonth) {
        audits.unshift({
          _id: uid('aud'),
          actionType: 'MONTH_ALLOCATION',
          employeeId: 'ALL',
          employeeName: 'Date Allocation Rule',
          attendanceDate: d,
          previousValues: { attendanceMonth: prevMonth },
          newValues: { attendanceMonth: targetMonth },
          changedByName: admin.name,
          reason: reason || (isReset ? `Reset ${d} to ${defMonth}` : `Allocated ${d} to ${targetMonth}`),
          changedAt: new Date().toISOString(),
        });
      }
    }

    writeList(KEYS.ALLOCATIONS, allocs);
    writeList(KEYS.ATTENDANCE, att);
    writeList(KEYS.AUDIT, audits);
    return {
      data: {
        message: allocatedMonth
          ? `Allocated ${dates.length} date(s) to ${allocatedMonth}.`
          : `Reset ${dates.length} date(s) to their actual calendar month.`,
        updatedRecordsCount,
      },
    };
  }

  if (m === 'POST' && cleanUrl === '/attendance/assign-schedule') {
    requireAdmin();
    const { dates = [], scheduleId } = data;
    const schedules = getSchedulesList();
    const sched = scheduleId ? schedules.find((s) => s._id === scheduleId) : null;
    const allocs = readList(KEYS.ALLOCATIONS, []);
    for (const d of Array.from(new Set(dates)).sort()) {
      const idx = allocs.findIndex((a) => a.actualDate === d);
      if (idx >= 0) {
        allocs[idx].scheduleId = sched ? sched._id : null;
        allocs[idx].scheduleName = sched ? sched.name : '';
      } else {
        allocs.push({
          actualDate: d,
          allocatedMonth: d.slice(0, 7),
          reason: '',
          scheduleId: sched ? sched._id : null,
          scheduleName: sched ? sched.name : '',
        });
      }
    }
    writeList(KEYS.ALLOCATIONS, allocs);
    return {
      data: {
        message: sched
          ? `Assigned "${sched.name}" to ${dates.length} date(s).`
          : `Cleared schedule override for ${dates.length} date(s).`,
      },
    };
  }

  // --- REPORTS ---
  if (m === 'GET' && cleanUrl === '/reports/monthly') {
    requireAuth();
    const today = getTodayColomboString();
    const [defY, defM] = today.split('-').map(Number);
    const year = parseInt(params.year, 10) || defY;
    const month = parseInt(params.month, 10) || defM;
    const monthPrefix = `${year}-${String(month).padStart(2, '0')}`;
    const includeInactive = params.includeInactive === true || params.includeInactive === 'true';

    let emps = readList(KEYS.EMPLOYEES, []);
    if (!includeInactive) emps = emps.filter((e) => e.status === 'ACTIVE');
    if (params.department && params.department !== 'ALL') {
      emps = emps.filter((e) => e.department === params.department);
    }
    emps.sort((a, b) => a.employeeId.localeCompare(b.employeeId));

    const empSet = new Set(emps.map((e) => e.employeeId));
    const records = readList(KEYS.ATTENDANCE, []).filter(
      (r) => empSet.has(r.employeeId) && (r.attendanceMonth || r.date.slice(0, 7)) === monthPrefix
    );

    const rowsMap = new Map(
      emps.map((e) => [
        e.employeeId,
        {
          employeeId: e.employeeId,
          _id: e._id,
          fullName: e.fullName,
          designation: e.designation,
          department: e.department,
          status: e.status,
          presentDays: 0,
          absentDays: 0,
          halfDays: 0,
          leaveDays: 0,
          holidayDays: 0,
          weeklyOffDays: 0,
          missingDays: 0,
          allocatedFromOtherMonthDays: 0,
          totalWorkingMinutes: 0,
          totalOvertimeMinutes: 0,
        },
      ])
    );

    const allocatedOtherMonthDates = new Set();
    for (const r of records) {
      const row = rowsMap.get(r.employeeId);
      if (!row) continue;
      if (r.status === 'PRESENT') row.presentDays += 1;
      else if (r.status === 'ABSENT') row.absentDays += 1;
      else if (r.status === 'HALF_DAY') {
        row.presentDays += 1;
        row.halfDays += 1;
      }
      else if (r.status === 'LEAVE') row.leaveDays += 1;
      else if (r.status === 'HOLIDAY') row.holidayDays += 1;
      else if (r.status === 'WEEKLY_OFF') row.weeklyOffDays += 1;
      else if (r.status === 'MISSING_TIME_ENTRY') row.missingDays += 1;
      row.totalWorkingMinutes += r.workingMinutes || 0;
      row.totalOvertimeMinutes += r.overtimeMinutes || 0;
      if (r.date.slice(0, 7) !== monthPrefix) {
        row.allocatedFromOtherMonthDays += 1;
        allocatedOtherMonthDates.add(r.date);
      }
    }

    const rows = Array.from(rowsMap.values()).map((r) => ({
      ...r,
      totalWorkingDays: r.presentDays - r.halfDays * 0.5,
    }));

    const totals = rows.reduce(
      (acc, r) => {
        acc.totalEmployees += 1;
        acc.totalPresentDays += r.presentDays;
        acc.totalAbsentDays += r.absentDays;
        acc.totalHalfDays += r.halfDays;
        acc.totalWorkingDays += r.totalWorkingDays;
        acc.totalLeaveDays += r.leaveDays;
        acc.totalMissingRecords += r.missingDays;
        acc.totalWorkingMinutes += r.totalWorkingMinutes;
        acc.totalOvertimeMinutes += r.totalOvertimeMinutes;
        return acc;
      },
      {
        totalEmployees: 0,
        totalPresentDays: 0,
        totalAbsentDays: 0,
        totalHalfDays: 0,
        totalWorkingDays: 0,
        totalLeaveDays: 0,
        totalMissingRecords: 0,
        totalWorkingMinutes: 0,
        totalOvertimeMinutes: 0,
      }
    );

    return {
      data: {
        year,
        month,
        monthPrefix,
        department: params.department || 'ALL',
        allocatedOtherMonthDates: Array.from(allocatedOtherMonthDates).sort(),
        totals,
        rows,
      },
    };
  }

  if (m === 'GET' && cleanUrl.startsWith('/reports/employee/')) {
    requireAuth();
    const empId = decodeURIComponent(cleanUrl.split('/')[3]).toUpperCase();
    const emp = readList(KEYS.EMPLOYEES, []).find((e) => e.employeeId === empId);
    if (!emp) throw httpError(404, `Employee ${empId} not found.`);

    const year = parseInt(params.year, 10);
    const month = parseInt(params.month, 10);
    const monthPrefix = `${year}-${String(month).padStart(2, '0')}`;

    const records = readList(KEYS.ATTENDANCE, [])
      .filter((r) => r.employeeId === empId && (r.attendanceMonth || r.date.slice(0, 7)) === monthPrefix)
      .sort((a, b) => a.date.localeCompare(b.date));
    const recMap = new Map(records.map((r) => [r.date, r]));
    const movedOut = new Map(
      readList(KEYS.ALLOCATIONS, [])
        .filter((a) => a.actualDate.startsWith(monthPrefix) && a.allocatedMonth && a.allocatedMonth !== monthPrefix)
        .map((a) => [a.actualDate, a])
    );

    const extraAllocated = records
      .filter((r) => r.date.slice(0, 7) !== monthPrefix)
      .map((r) => ({ ...r, isAllocatedFromOtherMonth: true }));

    const currentRows = getDatesInMonth(year, month).map((d) => {
      const mv = movedOut.get(d);
      if (mv) {
        return {
          date: d,
          employeeId: empId,
          getIn: null,
          getOut: null,
          breakMinutes: 0,
          workingMinutes: 0,
          overtimeMinutes: 0,
          status: 'ALLOCATED_ELSEWHERE',
          remarks: `Counted in ${mv.allocatedMonth}`,
        };
      }
      return (
        recMap.get(d) || {
          date: d,
          employeeId: empId,
          getIn: null,
          getOut: null,
          breakMinutes: 0,
          workingMinutes: 0,
          overtimeMinutes: 0,
          status: 'NOT_RECORDED',
          remarks: '',
        }
      );
    });

    const summary = {
      presentDays: 0,
      absentDays: 0,
      halfDays: 0,
      leaveDays: 0,
      holidayDays: 0,
      weeklyOffDays: 0,
      missingDays: 0,
      totalWorkingMinutes: 0,
      totalOvertimeMinutes: 0,
    };
    for (const r of records) {
      if (r.status === 'PRESENT') summary.presentDays += 1;
      else if (r.status === 'ABSENT') summary.absentDays += 1;
      else if (r.status === 'HALF_DAY') {
        summary.presentDays += 1;
        summary.halfDays += 1;
      }
      else if (r.status === 'LEAVE') summary.leaveDays += 1;
      else if (r.status === 'HOLIDAY') summary.holidayDays += 1;
      else if (r.status === 'WEEKLY_OFF') summary.weeklyOffDays += 1;
      else if (r.status === 'MISSING_TIME_ENTRY') summary.missingDays += 1;
      summary.totalWorkingMinutes += r.workingMinutes || 0;
      summary.totalOvertimeMinutes += r.overtimeMinutes || 0;
    }
    summary.totalWorkingDays = summary.presentDays - summary.halfDays * 0.5;

    return {
      data: {
        employee: emp,
        year,
        month,
        summary,
        dailyBreakdown: [...extraAllocated, ...currentRows],
      },
    };
  }

  // --- DASHBOARD ---
  if (m === 'GET' && cleanUrl === '/dashboard/summary') {
    requireAuth();
    const today = getTodayColomboString();
    const [year, month] = today.split('-').map(Number);
    const monthPrefix = `${year}-${String(month).padStart(2, '0')}`;

    const emps = readList(KEYS.EMPLOYEES, []);
    const empMap = new Map(emps.map((e) => [e.employeeId, e]));
    const totalActiveEmployees = emps.filter((e) => e.status === 'ACTIVE').length;
    const allAtt = readList(KEYS.ATTENDANCE, []);
    const todayRecords = allAtt.filter((r) => r.date === today);
    const monthRecords = allAtt.filter((r) => (r.attendanceMonth || r.date.slice(0, 7)) === monthPrefix);

    const todayOverview = { date: today, present: 0, absent: 0, halfDay: 0, leave: 0, missing: 0, totalRecorded: todayRecords.length };
    for (const r of todayRecords) {
      if (r.status === 'PRESENT') todayOverview.present += 1;
      else if (r.status === 'ABSENT') todayOverview.absent += 1;
      else if (r.status === 'HALF_DAY') todayOverview.halfDay += 1;
      else if (r.status === 'LEAVE') todayOverview.leave += 1;
      else if (r.status === 'MISSING_TIME_ENTRY') todayOverview.missing += 1;
    }

    const monthOverview = { year, month, presentDays: 0, absentDays: 0, halfDays: 0, leaveDays: 0, missingDays: 0, totalWorkingMinutes: 0, totalOvertimeMinutes: 0 };
    const dailyMap = new Map();
    for (const d of getDatesInMonth(year, month)) {
      if (d <= today) dailyMap.set(d, { date: d.slice(5), fullDate: d, present: 0, absent: 0, leave: 0, otHours: 0, otMinutes: 0 });
    }
    for (const r of monthRecords) {
      if (r.status === 'PRESENT') monthOverview.presentDays += 1;
      else if (r.status === 'ABSENT') monthOverview.absentDays += 1;
      else if (r.status === 'HALF_DAY') {
        monthOverview.presentDays += 1;
        monthOverview.halfDays += 1;
      }
      else if (r.status === 'LEAVE') monthOverview.leaveDays += 1;
      else if (r.status === 'MISSING_TIME_ENTRY') monthOverview.missingDays += 1;
      monthOverview.totalWorkingMinutes += r.workingMinutes || 0;
      monthOverview.totalOvertimeMinutes += r.overtimeMinutes || 0;
      const b = dailyMap.get(r.date);
      if (b) {
        if (r.status === 'PRESENT' || r.status === 'HALF_DAY') b.present += 1;
        else if (r.status === 'ABSENT') b.absent += 1;
        else if (r.status === 'LEAVE') b.leave += 1;
        b.otMinutes += r.overtimeMinutes || 0;
        b.otHours = Number((b.otMinutes / 60).toFixed(2));
      }
    }

    const recentEntries = [...allAtt]
      .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
      .slice(0, 8)
      .map((r) => ({ ...r, employee: empMap.get(r.employeeId) || null }));

    return {
      data: {
        stats: {
          totalActiveEmployees,
          presentToday: todayOverview.present + todayOverview.halfDay,
          absentToday: todayOverview.absent,
          totalOvertimeMinutesThisMonth: monthOverview.totalOvertimeMinutes,
        },
        todayOverview,
        monthOverview,
        chartData: Array.from(dailyMap.values()),
        recentEntries,
      },
    };
  }

  // --- AUDIT LOGS ---
  if (m === 'GET' && cleanUrl === '/audit-logs') {
    requireAdmin();
    let logs = readList(KEYS.AUDIT, []);
    if (params.employeeId) logs = logs.filter((l) => l.employeeId === String(params.employeeId).toUpperCase());
    if (params.date) logs = logs.filter((l) => l.attendanceDate === params.date);
    return { data: { logs, total: logs.length } };
  }

  // --- BACKUPS ---
  if (m === 'GET' && cleanUrl === '/backups') {
    requireAdmin();
    const backups = readList(KEYS.BACKUPS, []);
    return { data: { backupDirectory: 'Browser LocalStorage (Download JSON for USB backup)', backups } };
  }

  if (m === 'POST' && cleanUrl === '/backups') {
    requireAdmin();
    const now = new Date();
    const name = `pathumi_backup_${getTodayColomboString()}_${now.toTimeString().slice(0, 8).replace(/:/g, '')}`;
    const snapshot = {
      employees: readList(KEYS.EMPLOYEES, []),
      attendance: readList(KEYS.ATTENDANCE, []),
      worksettings: getSettingsDoc(),
      users: readList(KEYS.USERS, []),
      auditlogs: readList(KEYS.AUDIT, []),
      dateallocations: readList(KEYS.ALLOCATIONS, []),
      schedules: getSchedulesList(),
    };
    const manifest = {
      name,
      createdAt: now.toISOString(),
      triggerType: 'MANUAL',
      counts: {
        employees: snapshot.employees.length,
        attendance: snapshot.attendance.length,
        users: snapshot.users.length,
        auditlogs: snapshot.auditlogs.length,
      },
      snapshot,
    };
    const backups = readList(KEYS.BACKUPS, []);
    backups.unshift(manifest);
    writeList(KEYS.BACKUPS, backups.slice(0, 15));
    return { data: { message: `Backup created in LocalStorage: ${name}`, backup: manifest } };
  }

  if (m === 'POST' && cleanUrl === '/backups/restore') {
    requireAdmin();
    const backups = readList(KEYS.BACKUPS, []);
    const target = backups.find((b) => b.name === data.backupName);
    if (!target || !target.snapshot) throw httpError(404, 'Backup not found.');
    const s = target.snapshot;
    writeList(KEYS.EMPLOYEES, s.employees || []);
    writeList(KEYS.ATTENDANCE, s.attendance || []);
    if (s.worksettings) writeList(KEYS.SETTINGS, s.worksettings);
    if (Array.isArray(s.users) && s.users.length > 0) {
      writeList(KEYS.USERS, s.users);
      // Keep the current session valid after restoring users from another device
      const currentToken = localStorage.getItem('pg_token');
      const stillExists = s.users.some((u) => u._id === currentToken && u.isActive);
      if (!stillExists) {
        const nextUser = s.users.find((u) => u.role === 'ADMIN' && u.isActive) || s.users.find((u) => u.isActive) || s.users[0];
        if (nextUser?._id) {
          localStorage.setItem('pg_token', nextUser._id);
        }
      }
    }
    writeList(KEYS.AUDIT, s.auditlogs || []);
    writeList(KEYS.ALLOCATIONS, s.dateallocations || []);
    if (s.schedules) writeList(KEYS.SCHEDULES, s.schedules);
    return { data: { message: `Restored successfully from ${target.name}.` } };
  }

  throw httpError(404, `Route not found: ${m} ${cleanUrl}`);
}
