const { z } = require('zod');
const Attendance = require('../models/Attendance');
const Employee = require('../models/Employee');
const WorkSettings = require('../models/WorkSettings');
const AuditLog = require('../models/AuditLog');
const DateAllocation = require('../models/DateAllocation');
const Schedule = require('../models/Schedule');
const { calculateAttendance } = require('../utils/attendanceCalculator');
const { isValidDateString, getTodayColombo, getDatesInMonth } = require('../utils/dateUtils');

const timeRegex = /^([01]\d|2[0-3]):([0-5]\d)$/;

const singleAttendanceSchema = z.object({
  employeeId: z.string().trim().min(1),
  date: z.string().refine(isValidDateString, 'Invalid date (expected YYYY-MM-DD)'),
  getIn: z.string().regex(timeRegex, 'Invalid Get-In time').nullable().optional().or(z.literal('')),
  getOut: z.string().regex(timeRegex, 'Invalid Get-Out time').nullable().optional().or(z.literal('')),
  breakMinutes: z.number().int().min(0).max(480).optional(),
  status: z.enum([
    'PRESENT',
    'ABSENT',
    'HALF_DAY',
    'LEAVE',
    'HOLIDAY',
    'WEEKLY_OFF',
    'MISSING_TIME_ENTRY',
  ]),
  remarks: z.string().trim().max(500).optional().default(''),
  manualOtAdjustmentMinutes: z.number().int().optional().default(0),
  manualOtReason: z.string().trim().max(300).optional().default(''),
  scheduleId: z.string().trim().nullable().optional(),
});

const bulkAttendanceSchema = z.object({
  date: z.string().refine(isValidDateString, 'Invalid date (expected YYYY-MM-DD)'),
  entries: z.array(
    z.object({
      employeeId: z.string().trim().min(1),
      getIn: z.string().regex(timeRegex).nullable().optional().or(z.literal('')),
      getOut: z.string().regex(timeRegex).nullable().optional().or(z.literal('')),
      breakMinutes: z.number().int().min(0).max(480).optional(),
      scheduleId: z.string().trim().nullable().optional(),
      status: z.enum([
        'PRESENT',
        'ABSENT',
        'HALF_DAY',
        'LEAVE',
        'HOLIDAY',
        'WEEKLY_OFF',
        'MISSING_TIME_ENTRY',
      ]),
      remarks: z.string().trim().max(500).optional().default(''),
    })
  ).min(1, 'At least one attendance entry is required'),
});

// GET /api/attendance
exports.getAttendanceList = async (req, res, next) => {
  try {
    const {
      date,
      startDate,
      endDate,
      allocatedMonth,
      actualMonth,
      employeeId,
      status,
      page = 1,
      limit = 100,
    } = req.query;
    const filter = {};

    if (date) filter.date = date;
    else if (actualMonth) filter.date = { $regex: `^${actualMonth}` };
    else if (startDate || endDate) {
      filter.date = {};
      if (startDate) filter.date.$gte = startDate;
      if (endDate) filter.date.$lte = endDate;
    }

    if (allocatedMonth) {
      filter.$or = [
        { attendanceMonth: allocatedMonth },
        { attendanceMonth: { $exists: false }, date: { $regex: `^${allocatedMonth}` } },
      ];
    }

    if (employeeId) filter.employeeId = employeeId.toUpperCase();
    if (status && status !== 'ALL') filter.status = status;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(500, Math.max(1, parseInt(limit, 10) || 100));

    const total = await Attendance.countDocuments(filter);
    const records = await Attendance.find(filter)
      .populate('employee', 'employeeId fullName designation department status dailyWorkingHours')
      .sort({ date: -1, employeeId: 1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .lean();

    res.json({ records, total, page: pageNum, limit: limitNum });
  } catch (err) {
    next(err);
  }
};

// GET /api/attendance/daily?date=YYYY-MM-DD
exports.getDailyAttendance = async (req, res, next) => {
  try {
    const date = req.query.date || getTodayColombo();
    if (!isValidDateString(date)) {
      return res.status(400).json({ message: 'Invalid date format. Expected YYYY-MM-DD.' });
    }

    await Schedule.ensureDefaultTemplates();
    const activeEmployees = await Employee.find({ status: 'ACTIVE' })
      .populate('defaultSchedule', 'name startTime endTime breakMinutes expectedWorkingMinutes otRule')
      .sort({ employeeId: 1 })
      .lean();

    const existingRecords = await Attendance.find({ date })
      .populate('employee', 'employeeId fullName designation department status dailyWorkingHours defaultSchedule')
      .lean();

    const recordByEmpId = new Map();
    for (const r of existingRecords) {
      recordByEmpId.set(r.employeeId, r);
    }

    const [settings, allocation, activeSchedules] = await Promise.all([
      WorkSettings.getSingleton(),
      DateAllocation.findOne({ actualDate: date }).populate('scheduleId').lean(),
      Schedule.find({ isActive: true }).sort({ isDefaultTemplate: -1, name: 1 }).lean(),
    ]);

    res.json({
      date,
      allocation: allocation
        ? {
            allocatedMonth: allocation.allocatedMonth || date.slice(0, 7),
            scheduleId: allocation.scheduleId?._id || null,
            scheduleName: allocation.scheduleId?.name || allocation.scheduleName || '',
            schedule: allocation.scheduleId || null,
            reason: allocation.reason || '',
          }
        : null,
      schedules: activeSchedules,
      settings: {
        normalWorkingMinutes: settings.normalWorkingMinutes,
        defaultBreakMinutes: settings.defaultBreakMinutes,
        normalStartTime: settings.normalStartTime,
        normalEndTime: settings.normalEndTime,
        otCalculationMethod: settings.otCalculationMethod,
        otRoundingRule: settings.otRoundingRule,
      },
      employees: activeEmployees,
      records: existingRecords,
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/attendance/monthly?year=2026&month=12
exports.getMonthlyCalendar = async (req, res, next) => {
  try {
    const year = parseInt(req.query.year, 10);
    const month = parseInt(req.query.month, 10);
    if (!year || !month || month < 1 || month > 12) {
      return res.status(400).json({ message: 'Valid year and month (1-12) are required.' });
    }

    const monthPrefix = `${year}-${String(month).padStart(2, '0')}`;
    const totalActiveEmployees = await Employee.countDocuments({ status: 'ACTIVE' });

    const [records, allocations] = await Promise.all([
      Attendance.find({
        date: { $regex: `^${monthPrefix}` },
      }).lean(),
      DateAllocation.find({
        actualDate: { $regex: `^${monthPrefix}` },
      }).lean(),
    ]);

    const allocationMap = new Map(allocations.map((a) => [a.actualDate, a]));

    const dates = getDatesInMonth(year, month);
    const dayMap = {};
    for (const d of dates) {
      const alloc = allocationMap.get(d);
      dayMap[d] = {
        date: d,
        allocatedMonth: alloc?.allocatedMonth || monthPrefix,
        allocationReason: alloc ? alloc.reason : '',
        isAllocatedToOtherMonth: Boolean(alloc?.allocatedMonth && alloc.allocatedMonth !== monthPrefix),
        scheduleId: alloc?.scheduleId || null,
        scheduleName: alloc?.scheduleName || '',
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
      const bucket = dayMap[r.date];
      if (!bucket) continue;
      bucket.totalRecorded += 1;
      if (r.status === 'PRESENT') bucket.present += 1;
      else if (r.status === 'ABSENT') bucket.absent += 1;
      else if (r.status === 'HALF_DAY') {
        bucket.present += 1;
        bucket.halfDay += 1;
      }
      else if (r.status === 'LEAVE') bucket.leave += 1;
      else if (r.status === 'HOLIDAY') bucket.holiday += 1;
      else if (r.status === 'WEEKLY_OFF') bucket.weeklyOff += 1;
      else if (r.status === 'MISSING_TIME_ENTRY') bucket.missing += 1;

      bucket.totalWorkingMinutes += r.workingMinutes || 0;
      bucket.totalOvertimeMinutes += r.overtimeMinutes || 0;
    }

    // Build separate list of dates from OTHER months allocated INTO this month
    const [incomingAllocations, incomingAttendance] = await Promise.all([
      DateAllocation.find({
        allocatedMonth: monthPrefix,
        actualDate: { $not: { $regex: `^${monthPrefix}` } },
      }).lean(),
      Attendance.find({
        attendanceMonth: monthPrefix,
        date: { $not: { $regex: `^${monthPrefix}` } },
      }).lean(),
    ]);

    const incomingDateSet = new Set();
    const incomingAllocMap = new Map();
    for (const a of incomingAllocations) {
      incomingDateSet.add(a.actualDate);
      incomingAllocMap.set(a.actualDate, a);
    }
    for (const r of incomingAttendance) {
      incomingDateSet.add(r.date);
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

    for (const r of incomingAttendance) {
      const b = allocatedInMap[r.date];
      if (!b) continue;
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

    res.json({
      year,
      month,
      totalActiveEmployees,
      days: Object.values(dayMap),
      allocatedInDays: Object.values(allocatedInMap),
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/attendance
exports.createAttendance = async (req, res, next) => {
  try {
    const parsed = singleAttendanceSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        message: parsed.error.errors.map((e) => e.message).join(', '),
      });
    }

    const data = parsed.data;
    const empId = data.employeeId.toUpperCase();
    const employee = await Employee.findOne({ employeeId: empId });
    if (!employee) {
      return res.status(404).json({ message: `Employee ${empId} not found.` });
    }

    const existing = await Attendance.findOne({ employeeId: empId, date: data.date });
    if (existing) {
      return res.status(409).json({
        message: `Attendance already exists for ${empId} on ${data.date}. Edit the existing record instead.`,
      });
    }

    if (data.manualOtAdjustmentMinutes && !data.manualOtReason) {
      return res.status(400).json({
        message: 'A reason is required when applying a manual OT adjustment.',
      });
    }

    const settings = await WorkSettings.getSingleton();
    const allocation = await DateAllocation.findOne({ actualDate: data.date }).lean();

    let resolvedSchedule = null;
    const effectiveScheduleId = data.scheduleId || allocation?.scheduleId || employee.defaultSchedule;
    if (effectiveScheduleId) {
      resolvedSchedule = await Schedule.findById(effectiveScheduleId).lean();
    }

    const calc = calculateAttendance(data, settings, employee, resolvedSchedule);

    const record = await Attendance.create({
      employee: employee._id,
      employeeId: employee.employeeId,
      date: data.date,
      attendanceDate: data.date,
      attendanceMonth: allocation?.allocatedMonth || data.date.slice(0, 7),
      allocationReason: allocation ? allocation.reason || '' : '',
      allocationUpdatedBy: allocation ? allocation.updatedBy : null,
      allocationUpdatedAt: allocation ? allocation.updatedAt : null,
      scheduleId: resolvedSchedule ? resolvedSchedule._id : null,
      scheduleName: resolvedSchedule ? resolvedSchedule.name : '',
      scheduleStartTime: resolvedSchedule ? resolvedSchedule.startTime : null,
      scheduleEndTime: resolvedSchedule ? resolvedSchedule.endTime : null,
      scheduleExpectedMinutes: resolvedSchedule ? resolvedSchedule.expectedWorkingMinutes : null,
      getIn: calc.getIn,
      getOut: calc.getOut,
      breakMinutes: calc.breakMinutes,
      workingMinutes: calc.workingMinutes,
      overtimeMinutes: calc.overtimeMinutes,
      manualOtAdjustmentMinutes: data.manualOtAdjustmentMinutes || 0,
      manualOtReason: data.manualOtReason || '',
      status: calc.status,
      remarks: data.remarks || '',
      createdBy: req.user._id,
      updatedBy: req.user._id,
    });

    res.status(201).json({ record });
  } catch (err) {
    next(err);
  }
};

// POST /api/attendance/bulk
exports.bulkCreateAttendance = async (req, res, next) => {
  try {
    const parsed = bulkAttendanceSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        message: parsed.error.errors.map((e) => e.message).join(', '),
      });
    }

    const { date, entries } = parsed.data;
    const settings = await WorkSettings.getSingleton();
    const allocation = await DateAllocation.findOne({ actualDate: date }).lean();
    const resolvedMonth = allocation?.allocatedMonth || date.slice(0, 7);

    const allSchedules = await Schedule.find().lean();
    const scheduleMap = new Map(allSchedules.map((s) => [String(s._id), s]));

    const empIds = entries.map((e) => e.employeeId.toUpperCase());
    const employees = await Employee.find({ employeeId: { $in: empIds } }).lean();
    const empMap = new Map(employees.map((e) => [e.employeeId, e]));

    const existingRecords = await Attendance.find({
      date,
      employeeId: { $in: empIds },
    }).lean();
    const existingSet = new Set(existingRecords.map((r) => r.employeeId));

    const saved = [];
    const skippedDuplicates = [];
    const errors = [];

    for (const entry of entries) {
      const empId = entry.employeeId.toUpperCase();
      const employee = empMap.get(empId);
      if (!employee) {
        errors.push({ employeeId: empId, message: 'Employee not found' });
        continue;
      }

      if (existingSet.has(empId)) {
        skippedDuplicates.push({
          employeeId: empId,
          message: `Duplicate record skipped for ${empId} on ${date}`,
        });
        continue;
      }

      const effectiveScheduleId =
        entry.scheduleId || allocation?.scheduleId || employee.defaultSchedule;
      const resolvedSchedule = effectiveScheduleId
        ? scheduleMap.get(String(effectiveScheduleId)) || null
        : null;

      const calc = calculateAttendance(entry, settings, employee, resolvedSchedule);

      try {
        const doc = await Attendance.create({
          employee: employee._id,
          employeeId: employee.employeeId,
          date,
          attendanceDate: date,
          attendanceMonth: resolvedMonth,
          allocationReason: allocation ? allocation.reason || '' : '',
          allocationUpdatedBy: allocation ? allocation.updatedBy : null,
          allocationUpdatedAt: allocation ? allocation.updatedAt : null,
          scheduleId: resolvedSchedule ? resolvedSchedule._id : null,
          scheduleName: resolvedSchedule ? resolvedSchedule.name : '',
          scheduleStartTime: resolvedSchedule ? resolvedSchedule.startTime : null,
          scheduleEndTime: resolvedSchedule ? resolvedSchedule.endTime : null,
          scheduleExpectedMinutes: resolvedSchedule ? resolvedSchedule.expectedWorkingMinutes : null,
          getIn: calc.getIn,
          getOut: calc.getOut,
          breakMinutes: calc.breakMinutes,
          workingMinutes: calc.workingMinutes,
          overtimeMinutes: calc.overtimeMinutes,
          status: calc.status,
          remarks: entry.remarks || '',
          createdBy: req.user._id,
          updatedBy: req.user._id,
        });
        saved.push(doc);
        existingSet.add(empId);
      } catch (err) {
        if (err.code === 11000) {
          skippedDuplicates.push({
            employeeId: empId,
            message: `Duplicate record skipped for ${empId} on ${date}`,
          });
        } else {
          errors.push({ employeeId: empId, message: err.message });
        }
      }
    }

    res.status(saved.length > 0 ? 201 : 200).json({
      date,
      savedCount: saved.length,
      skippedCount: skippedDuplicates.length,
      errorCount: errors.length,
      saved,
      skippedDuplicates,
      errors,
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/attendance/:id
exports.getAttendanceById = async (req, res, next) => {
  try {
    const record = await Attendance.findById(req.params.id)
      .populate('employee', 'employeeId fullName designation department dailyWorkingHours')
      .lean();
    if (!record) {
      return res.status(404).json({ message: 'Attendance record not found.' });
    }
    res.json({ record });
  } catch (err) {
    next(err);
  }
};

// PUT /api/attendance/:id
exports.updateAttendance = async (req, res, next) => {
  try {
    const {
      getIn,
      getOut,
      breakMinutes,
      status,
      remarks,
      manualOtAdjustmentMinutes,
      manualOtReason,
      scheduleId,
      reason,
    } = req.body;

    if (!reason || typeof reason !== 'string' || !reason.trim()) {
      return res.status(400).json({
        message: 'A modification reason is required for the audit log.',
      });
    }

    const record = await Attendance.findById(req.params.id);
    if (!record) {
      return res.status(404).json({ message: 'Attendance record not found.' });
    }

    const employee = await Employee.findById(record.employee).lean();
    const settings = await WorkSettings.getSingleton();

    const previousValues = {
      getIn: record.getIn,
      getOut: record.getOut,
      breakMinutes: record.breakMinutes,
      workingMinutes: record.workingMinutes,
      overtimeMinutes: record.overtimeMinutes,
      status: record.status,
      remarks: record.remarks,
    };

    const nextInput = {
      getIn: getIn !== undefined ? getIn : record.getIn,
      getOut: getOut !== undefined ? getOut : record.getOut,
      breakMinutes: breakMinutes !== undefined ? breakMinutes : record.breakMinutes,
      status: status || record.status,
      manualOtAdjustmentMinutes:
        manualOtAdjustmentMinutes !== undefined
          ? Number(manualOtAdjustmentMinutes)
          : record.manualOtAdjustmentMinutes,
    };

    if (nextInput.manualOtAdjustmentMinutes && !(manualOtReason || record.manualOtReason)) {
      return res.status(400).json({
        message: 'A reason is required for manual OT adjustment.',
      });
    }

    // Retain existing schedule snapshot unless explicitly changed
    let resolvedSchedule = null;
    if (scheduleId !== undefined) {
      resolvedSchedule = scheduleId ? await Schedule.findById(scheduleId).lean() : null;
    } else if (record.scheduleId) {
      resolvedSchedule = {
        _id: record.scheduleId,
        name: record.scheduleName,
        startTime: record.scheduleStartTime,
        endTime: record.scheduleEndTime,
        expectedWorkingMinutes: record.scheduleExpectedMinutes,
        breakMinutes: record.breakMinutes,
      };
    }

    const calc = calculateAttendance(nextInput, settings, employee, resolvedSchedule);

    if (scheduleId !== undefined) {
      record.scheduleId = resolvedSchedule ? resolvedSchedule._id : null;
      record.scheduleName = resolvedSchedule ? resolvedSchedule.name : '';
      record.scheduleStartTime = resolvedSchedule ? resolvedSchedule.startTime : null;
      record.scheduleEndTime = resolvedSchedule ? resolvedSchedule.endTime : null;
      record.scheduleExpectedMinutes = resolvedSchedule ? resolvedSchedule.expectedWorkingMinutes : null;
    }
    record.getIn = calc.getIn;
    record.getOut = calc.getOut;
    record.breakMinutes = calc.breakMinutes;
    record.workingMinutes = calc.workingMinutes;
    record.overtimeMinutes = calc.overtimeMinutes;
    record.manualOtAdjustmentMinutes = nextInput.manualOtAdjustmentMinutes || 0;
    if (manualOtReason !== undefined) record.manualOtReason = manualOtReason;
    record.status = calc.status;
    if (remarks !== undefined) record.remarks = remarks;
    record.updatedBy = req.user._id;

    await record.save();

    await AuditLog.create({
      attendanceId: record._id,
      employeeId: record.employeeId,
      employeeName: employee ? employee.fullName : '',
      attendanceDate: record.date,
      previousValues,
      newValues: {
        getIn: record.getIn,
        getOut: record.getOut,
        breakMinutes: record.breakMinutes,
        workingMinutes: record.workingMinutes,
        overtimeMinutes: record.overtimeMinutes,
        status: record.status,
        remarks: record.remarks,
      },
      changedBy: req.user._id,
      changedByName: req.user.name,
      reason: reason.trim(),
      changedAt: new Date(),
    });

    res.json({ record, message: 'Attendance updated and logged in audit history.' });
  } catch (err) {
    next(err);
  }
};

const allocateMonthSchema = z.object({
  dates: z
    .array(z.string().refine(isValidDateString, 'Invalid date (expected YYYY-MM-DD)'))
    .min(1, 'Select at least one date'),
  allocatedMonth: z
    .string()
    .regex(/^\d{4}-\d{2}$/, 'Invalid allocatedMonth (expected YYYY-MM)')
    .nullable()
    .optional(),
  reason: z.string().trim().max(500).optional().default(''),
});

// POST /api/attendance/allocate-month (ADMIN only)
exports.allocateMonth = async (req, res, next) => {
  try {
    const parsed = allocateMonthSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        message: parsed.error.errors.map((e) => e.message).join(', '),
      });
    }

    const { dates, allocatedMonth, reason } = parsed.data;
    if (allocatedMonth) {
      const [, m] = allocatedMonth.split('-').map(Number);
      if (m < 1 || m > 12) {
        return res.status(400).json({ message: 'Month must be between 01 and 12.' });
      }
    }

    const uniqueDates = Array.from(new Set(dates)).sort();
    const now = new Date();
    let updatedRecordsCount = 0;

    for (const d of uniqueDates) {
      const defaultMonth = d.slice(0, 7);
      const targetMonth = allocatedMonth || defaultMonth;
      const isReset = targetMonth === defaultMonth;

      const existingAlloc = await DateAllocation.findOne({ actualDate: d }).lean();
      const prevMonth = existingAlloc ? existingAlloc.allocatedMonth : defaultMonth;

      if (isReset) {
        await DateAllocation.deleteOne({ actualDate: d });
      } else {
        await DateAllocation.findOneAndUpdate(
          { actualDate: d },
          {
            actualDate: d,
            allocatedMonth: targetMonth,
            reason: reason || '',
            updatedBy: req.user._id,
            updatedByName: req.user.name,
          },
          { upsert: true, new: true }
        );
      }

      const updateRes = await Attendance.updateMany(
        { date: d },
        {
          $set: {
            attendanceDate: d,
            attendanceMonth: targetMonth,
            allocationReason: isReset ? '' : reason || '',
            allocationUpdatedBy: req.user._id,
            allocationUpdatedAt: now,
          },
        }
      );
      updatedRecordsCount += updateRes.modifiedCount || 0;

      if (prevMonth !== targetMonth || (existingAlloc && existingAlloc.reason !== (reason || ''))) {
        await AuditLog.create({
          actionType: 'MONTH_ALLOCATION',
          attendanceId: null,
          employeeId: 'ALL',
          employeeName: 'Date Allocation Rule',
          attendanceDate: d,
          previousValues: {
            attendanceMonth: prevMonth,
            remarks: existingAlloc ? existingAlloc.reason : '',
          },
          newValues: {
            attendanceMonth: targetMonth,
            remarks: isReset ? '' : reason || '',
          },
          changedBy: req.user._id,
          changedByName: req.user.name,
          reason:
            reason && reason.trim()
              ? reason.trim()
              : isReset
              ? `Reset attendance month allocation for ${d} to ${defaultMonth}`
              : `Allocated ${d} to ${targetMonth}`,
          changedAt: now,
        });
      }
    }

    res.json({
      message: allocatedMonth
        ? `Allocated ${uniqueDates.length} date(s) to ${allocatedMonth}.`
        : `Reset ${uniqueDates.length} date(s) to their actual calendar month.`,
      dates: uniqueDates,
      allocatedMonth: allocatedMonth || null,
      updatedRecordsCount,
    });
  } catch (err) {
    next(err);
  }
};

const assignScheduleSchema = z.object({
  dates: z
    .array(z.string().refine(isValidDateString, 'Invalid date (expected YYYY-MM-DD)'))
    .min(1, 'Select at least one date'),
  scheduleId: z.string().trim().nullable().optional(),
});

// POST /api/attendance/assign-schedule (ADMIN only)
exports.assignScheduleToDates = async (req, res, next) => {
  try {
    const parsed = assignScheduleSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        message: parsed.error.errors.map((e) => e.message).join(', '),
      });
    }

    const { dates, scheduleId } = parsed.data;
    let schedule = null;
    if (scheduleId) {
      schedule = await Schedule.findById(scheduleId).lean();
      if (!schedule) {
        return res.status(404).json({ message: 'Schedule not found.' });
      }
    }

    const uniqueDates = Array.from(new Set(dates)).sort();
    for (const d of uniqueDates) {
      await DateAllocation.findOneAndUpdate(
        { actualDate: d },
        {
          actualDate: d,
          scheduleId: schedule ? schedule._id : null,
          scheduleName: schedule ? schedule.name : '',
          updatedBy: req.user._id,
          updatedByName: req.user.name,
        },
        { upsert: true, new: true }
      );
    }

    res.json({
      message: schedule
        ? `Assigned "${schedule.name}" to ${uniqueDates.length} date(s).`
        : `Cleared date-level schedule override for ${uniqueDates.length} date(s).`,
      dates: uniqueDates,
      scheduleName: schedule ? schedule.name : '',
    });
  } catch (err) {
    next(err);
  }
};
