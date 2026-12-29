const { z } = require('zod');
const Employee = require('../models/Employee');
const Attendance = require('../models/Attendance');
const { getCurrentYearMonthColombo } = require('../utils/dateUtils');

const employeeSchema = z.object({
  employeeId: z
    .string()
    .trim()
    .toUpperCase()
    .max(30, 'Employee ID is too long')
    .optional()
    .or(z.literal('')),
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters'),
  designation: z.string().trim().min(2, 'Designation is required'),
  department: z.string().trim().min(1, 'Department is required').default('Sewing'),
  contactNumber: z.string().trim().max(30).optional().default(''),
  joinedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Joined date must be YYYY-MM-DD'),
  dailyWorkingHours: z
    .union([z.number().min(1).max(24), z.null(), z.literal('')])
    .optional()
    .transform((v) => (v === '' || v === undefined ? null : v)),
  defaultSchedule: z
    .union([z.string().trim(), z.null()])
    .optional()
    .transform((v) => (!v ? null : v)),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional().default('ACTIVE'),
  notes: z.string().trim().max(500).optional().default(''),
});

/**
 * Generates the next sequential Employee ID in format PG-001, PG-002, ...
 */
async function generateNextEmployeeId() {
  const employees = await Employee.find({}, { employeeId: 1 }).lean();
  let maxNum = 0;
  for (const emp of employees) {
    const match = String(emp.employeeId || '').match(/^PG-?(\d+)$/i);
    if (match) {
      const num = parseInt(match[1], 10);
      if (num > maxNum) maxNum = num;
    }
  }
  const nextNum = maxNum + 1;
  return `PG-${String(nextNum).padStart(3, '0')}`;
}

// GET /api/employees
exports.getEmployees = async (req, res, next) => {
  try {
    const { search, department, status, page, limit } = req.query;
    const filter = {};

    if (status && ['ACTIVE', 'INACTIVE'].includes(status.toUpperCase())) {
      filter.status = status.toUpperCase();
    }

    if (department && department !== 'ALL') {
      filter.department = department;
    }

    if (search && search.trim()) {
      const q = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { fullName: { $regex: q, $options: 'i' } },
        { employeeId: { $regex: q, $options: 'i' } },
        { designation: { $regex: q, $options: 'i' } },
      ];
    }

    const total = await Employee.countDocuments(filter);

    if (page && limit) {
      const pageNum = Math.max(1, parseInt(page, 10) || 1);
      const limitNum = Math.min(200, Math.max(1, parseInt(limit, 10) || 50));
      const employees = await Employee.find(filter)
        .populate('defaultSchedule', 'name startTime endTime breakMinutes expectedWorkingMinutes otRule')
        .sort({ employeeId: 1 })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum)
        .lean();
      return res.json({ employees, total, page: pageNum, limit: limitNum });
    }

    const employees = await Employee.find(filter)
      .populate('defaultSchedule', 'name startTime endTime breakMinutes expectedWorkingMinutes otRule')
      .sort({ employeeId: 1 })
      .lean();
    res.json({ employees, total });
  } catch (err) {
    next(err);
  }
};

// GET /api/employees/departments
exports.getDepartments = async (req, res, next) => {
  try {
    const departments = await Employee.distinct('department');
    res.json({ departments: departments.filter(Boolean).sort() });
  } catch (err) {
    next(err);
  }
};

// POST /api/employees
exports.createEmployee = async (req, res, next) => {
  try {
    const parsed = employeeSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        message: parsed.error.errors.map((e) => e.message).join(', '),
      });
    }

    let employeeId = parsed.data.employeeId ? parsed.data.employeeId.trim().toUpperCase() : '';
    if (employeeId) {
      const existing = await Employee.findOne({ employeeId });
      if (existing) {
        return res.status(409).json({ message: `Employee ID "${employeeId}" already exists.` });
      }
    } else {
      employeeId = await generateNextEmployeeId();
    }

    const employee = await Employee.create({
      ...parsed.data,
      employeeId,
    });

    res.status(201).json({ employee });
  } catch (err) {
    next(err);
  }
};

// GET /api/employees/:id
exports.getEmployeeById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const query = id.match(/^[0-9a-fA-F]{24}$/)
      ? { $or: [{ _id: id }, { employeeId: id.toUpperCase() }] }
      : { employeeId: id.toUpperCase() };

    const employee = await Employee.findOne(query)
      .populate('defaultSchedule', 'name startTime endTime breakMinutes expectedWorkingMinutes otRule')
      .lean();
    if (!employee) {
      return res.status(404).json({ message: 'Employee not found.' });
    }

    const nowYM = getCurrentYearMonthColombo();
    const year = parseInt(req.query.year, 10) || nowYM.year;
    const month = parseInt(req.query.month, 10) || nowYM.month;
    const monthPrefix = `${year}-${String(month).padStart(2, '0')}`;
    const filterType = req.query.filterType === 'actual' ? 'actual' : 'allocated';
    const { startDate, endDate } = req.query;

    const attFilter = { employeeId: employee.employeeId };
    if (startDate && endDate) {
      attFilter.date = { $gte: startDate, $lte: endDate };
    } else if (filterType === 'actual') {
      attFilter.date = { $regex: `^${monthPrefix}` };
    } else {
      attFilter.$or = [
        { attendanceMonth: monthPrefix },
        { attendanceMonth: { $exists: false }, date: { $regex: `^${monthPrefix}` } },
        { attendanceMonth: null, date: { $regex: `^${monthPrefix}` } },
      ];
    }

    const records = await Attendance.find(attFilter)
      .sort({ date: -1 })
      .lean();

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

    res.json({ employee, summary, attendanceRecords: records });
  } catch (err) {
    next(err);
  }
};

// PUT /api/employees/:id
exports.updateEmployee = async (req, res, next) => {
  try {
    const parsed = employeeSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        message: parsed.error.errors.map((e) => e.message).join(', '),
      });
    }

    const employee = await Employee.findById(req.params.id);
    if (!employee) {
      return res.status(404).json({ message: 'Employee not found.' });
    }

    const oldEmpId = employee.employeeId;
    const nextEmpId = parsed.data.employeeId ? parsed.data.employeeId.trim().toUpperCase() : '';
    if (nextEmpId && nextEmpId !== oldEmpId) {
      const dup = await Employee.findOne({ employeeId: nextEmpId, _id: { $ne: employee._id } });
      if (dup) {
        return res.status(409).json({ message: `Employee ID "${nextEmpId}" already exists.` });
      }
    }

    Object.assign(employee, parsed.data);
    if (nextEmpId) employee.employeeId = nextEmpId;
    await employee.save();

    if (nextEmpId && nextEmpId !== oldEmpId) {
      await Attendance.updateMany({ employee: employee._id }, { $set: { employeeId: nextEmpId } });
    }

    res.json({ employee });
  } catch (err) {
    next(err);
  }
};

// PATCH /api/employees/:id/status
exports.updateEmployeeStatus = async (req, res, next) => {
  try {
    const status = req.body.status;
    if (!['ACTIVE', 'INACTIVE'].includes(status)) {
      return res.status(400).json({ message: 'Status must be ACTIVE or INACTIVE.' });
    }

    const employee = await Employee.findById(req.params.id);
    if (!employee) {
      return res.status(404).json({ message: 'Employee not found.' });
    }

    employee.status = status;
    await employee.save();

    res.json({
      employee,
      message: `Employee ${employee.employeeId} marked as ${status}.`,
    });
  } catch (err) {
    next(err);
  }
};

// DELETE /api/employees/:id (ADMIN - only if employee has no attendance records)
exports.deleteEmployee = async (req, res, next) => {
  try {
    const employee = await Employee.findById(req.params.id);
    if (!employee) {
      return res.status(404).json({ message: 'Employee not found.' });
    }

    const hasAttendance = await Attendance.exists({
      $or: [{ employee: employee._id }, { employeeId: employee.employeeId }],
    });
    if (hasAttendance) {
      return res.status(400).json({
        message: `Cannot permanently delete ${employee.employeeId} because attendance records exist. Please deactivate instead.`,
      });
    }

    await Employee.deleteOne({ _id: employee._id });
    res.json({ message: `Employee ${employee.employeeId} permanently deleted.` });
  } catch (err) {
    next(err);
  }
};
