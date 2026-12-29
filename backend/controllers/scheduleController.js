const { z } = require('zod');
const Schedule = require('../models/Schedule');
const Employee = require('../models/Employee');
const Attendance = require('../models/Attendance');
const DateAllocation = require('../models/DateAllocation');
const AuditLog = require('../models/AuditLog');
const { parseTimeToMinutes } = require('../utils/attendanceCalculator');

const timeRegex = /^([01]\d|2[0-3]):([0-5]\d)$/;

const scheduleSchema = z.object({
  name: z.string().trim().min(2, 'Schedule name must be at least 2 characters').max(100),
  startTime: z.string().regex(timeRegex, 'Start time must be HH:mm'),
  endTime: z.string().regex(timeRegex, 'End time must be HH:mm'),
  breakMinutes: z.number().int().min(0).max(480).default(60),
  expectedWorkingMinutes: z.number().int().min(0).max(1440).optional(),
  otRule: z.enum(['AFTER_EXPECTED_HOURS', 'AFTER_END_TIME', 'NO_OT']).default('AFTER_EXPECTED_HOURS'),
  isOvernight: z.boolean().default(false),
  description: z.string().trim().max(300).optional().default(''),
  isActive: z.boolean().optional().default(true),
});

function computeExpectedMinutes(startTime, endTime, breakMinutes, isOvernight) {
  const s = parseTimeToMinutes(startTime);
  const e = parseTimeToMinutes(endTime);
  if (s === null || e === null) return 0;
  let diff = e - s;
  if (diff < 0 || (isOvernight && diff <= 0)) {
    diff += 1440;
  }
  return Math.max(0, diff - (breakMinutes || 0));
}

// GET /api/schedules
exports.getSchedules = async (req, res, next) => {
  try {
    await Schedule.ensureDefaultTemplates();
    const filter = {};
    if (req.query.activeOnly === 'true') {
      filter.isActive = true;
    }
    const schedules = await Schedule.find(filter).sort({ isDefaultTemplate: -1, name: 1 }).lean();
    res.json({ schedules });
  } catch (err) {
    next(err);
  }
};

// POST /api/schedules (ADMIN)
exports.createSchedule = async (req, res, next) => {
  try {
    await Schedule.ensureDefaultTemplates();
    const parsed = scheduleSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        message: parsed.error.errors.map((e) => e.message).join(', '),
      });
    }

    const data = parsed.data;
    const sMins = parseTimeToMinutes(data.startTime);
    const eMins = parseTimeToMinutes(data.endTime);

    if (!data.isOvernight && eMins <= sMins) {
      return res.status(400).json({
        message: 'End time must be after start time unless Overnight Shift is enabled.',
      });
    }

    const existing = await Schedule.findOne({ normalizedName: data.name.trim().toLowerCase() });
    if (existing) {
      return res.status(409).json({
        message: `A schedule named "${data.name}" already exists.`,
      });
    }

    const expectedWorkingMinutes =
      data.expectedWorkingMinutes !== undefined
        ? data.expectedWorkingMinutes
        : computeExpectedMinutes(data.startTime, data.endTime, data.breakMinutes, data.isOvernight);

    const schedule = await Schedule.create({
      ...data,
      expectedWorkingMinutes,
      isDefaultTemplate: false,
      createdBy: req.user._id,
      updatedBy: req.user._id,
    });

    await AuditLog.create({
      actionType: 'SCHEDULE_CREATE',
      employeeId: 'SYSTEM',
      employeeName: schedule.name,
      attendanceDate: new Date().toISOString().slice(0, 10),
      previousValues: {},
      newValues: {
        getIn: schedule.startTime,
        getOut: schedule.endTime,
        breakMinutes: schedule.breakMinutes,
        workingMinutes: schedule.expectedWorkingMinutes,
        remarks: schedule.otRule,
      },
      changedBy: req.user._id,
      changedByName: req.user.name,
      reason: `Created schedule "${schedule.name}"`,
    });

    res.status(201).json({ schedule });
  } catch (err) {
    next(err);
  }
};

// PUT /api/schedules/:id (ADMIN)
exports.updateSchedule = async (req, res, next) => {
  try {
    const parsed = scheduleSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        message: parsed.error.errors.map((e) => e.message).join(', '),
      });
    }

    const schedule = await Schedule.findById(req.params.id);
    if (!schedule) {
      return res.status(404).json({ message: 'Schedule not found.' });
    }

    const data = parsed.data;
    if (data.name) {
      const dup = await Schedule.findOne({
        normalizedName: data.name.trim().toLowerCase(),
        _id: { $ne: schedule._id },
      });
      if (dup) {
        return res.status(409).json({
          message: `Another schedule named "${data.name}" already exists.`,
        });
      }
    }

    const nextStart = data.startTime ?? schedule.startTime;
    const nextEnd = data.endTime ?? schedule.endTime;
    const nextOvernight = data.isOvernight ?? schedule.isOvernight;
    const sMins = parseTimeToMinutes(nextStart);
    const eMins = parseTimeToMinutes(nextEnd);
    if (!nextOvernight && eMins <= sMins) {
      return res.status(400).json({
        message: 'End time must be after start time unless Overnight Shift is enabled.',
      });
    }

    const previousValues = {
      getIn: schedule.startTime,
      getOut: schedule.endTime,
      breakMinutes: schedule.breakMinutes,
      workingMinutes: schedule.expectedWorkingMinutes,
      remarks: `${schedule.name} (${schedule.otRule})`,
    };

    Object.assign(schedule, data);
    schedule.updatedBy = req.user._id;
    await schedule.save();

    await AuditLog.create({
      actionType: 'SCHEDULE_EDIT',
      employeeId: 'SYSTEM',
      employeeName: schedule.name,
      attendanceDate: new Date().toISOString().slice(0, 10),
      previousValues,
      newValues: {
        getIn: schedule.startTime,
        getOut: schedule.endTime,
        breakMinutes: schedule.breakMinutes,
        workingMinutes: schedule.expectedWorkingMinutes,
        remarks: `${schedule.name} (${schedule.otRule})`,
      },
      changedBy: req.user._id,
      changedByName: req.user.name,
      reason: req.body.reason || `Updated schedule "${schedule.name}"`,
    });

    res.json({ schedule });
  } catch (err) {
    next(err);
  }
};

// PATCH /api/schedules/:id/status (ADMIN)
exports.toggleScheduleStatus = async (req, res, next) => {
  try {
    const schedule = await Schedule.findById(req.params.id);
    if (!schedule) {
      return res.status(404).json({ message: 'Schedule not found.' });
    }

    const prevStatus = schedule.isActive ? 'ACTIVE' : 'INACTIVE';
    schedule.isActive =
      typeof req.body.isActive === 'boolean' ? req.body.isActive : !schedule.isActive;
    schedule.updatedBy = req.user._id;
    await schedule.save();

    const newStatus = schedule.isActive ? 'ACTIVE' : 'INACTIVE';

    await AuditLog.create({
      actionType: 'SCHEDULE_STATUS',
      employeeId: 'SYSTEM',
      employeeName: schedule.name,
      attendanceDate: new Date().toISOString().slice(0, 10),
      previousValues: { status: prevStatus },
      newValues: { status: newStatus },
      changedBy: req.user._id,
      changedByName: req.user.name,
      reason: `Changed schedule "${schedule.name}" status to ${newStatus}`,
    });

    res.json({
      schedule,
      message: `Schedule "${schedule.name}" is now ${newStatus}.`,
    });
  } catch (err) {
    next(err);
  }
};

// DELETE /api/schedules/:id (ADMIN - blocked if used in historical records)
exports.deleteSchedule = async (req, res, next) => {
  try {
    const schedule = await Schedule.findById(req.params.id);
    if (!schedule) {
      return res.status(404).json({ message: 'Schedule not found.' });
    }

    const [usedInAtt, usedInEmp, usedInDate] = await Promise.all([
      Attendance.exists({ scheduleId: schedule._id }),
      Employee.exists({ defaultSchedule: schedule._id }),
      DateAllocation.exists({ scheduleId: schedule._id }),
    ]);

    if (usedInAtt || usedInEmp || usedInDate) {
      return res.status(400).json({
        message:
          'This schedule is used in employee defaults or historical attendance records and cannot be deleted. Please deactivate it instead.',
      });
    }

    await Schedule.deleteOne({ _id: schedule._id });
    res.json({ message: `Schedule "${schedule.name}" deleted.` });
  } catch (err) {
    next(err);
  }
};
