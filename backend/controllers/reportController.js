const Attendance = require('../models/Attendance');
const Employee = require('../models/Employee');
const DateAllocation = require('../models/DateAllocation');
const { getCurrentYearMonthColombo, getDatesInMonth } = require('../utils/dateUtils');

function buildAllocatedMonthCondition(monthPrefix) {
  return {
    $or: [
      { attendanceMonth: monthPrefix },
      { attendanceMonth: { $exists: false }, date: { $regex: `^${monthPrefix}` } },
      { attendanceMonth: null, date: { $regex: `^${monthPrefix}` } },
    ],
  };
}

// GET /api/reports/monthly?year=2026&month=12&department=ALL&includeInactive=false
exports.getMonthlyCompanyReport = async (req, res, next) => {
  try {
    const nowYM = getCurrentYearMonthColombo();
    const year = parseInt(req.query.year, 10) || nowYM.year;
    const month = parseInt(req.query.month, 10) || nowYM.month;
    const department = req.query.department;
    const includeInactive = req.query.includeInactive === 'true';

    if (month < 1 || month > 12) {
      return res.status(400).json({ message: 'Month must be between 1 and 12.' });
    }

    const monthPrefix = `${year}-${String(month).padStart(2, '0')}`;

    const empFilter = {};
    if (!includeInactive) {
      empFilter.status = 'ACTIVE';
    }
    if (department && department !== 'ALL') {
      empFilter.department = department;
    }

    const employees = await Employee.find(empFilter).sort({ employeeId: 1 }).lean();
    const empMap = new Map(employees.map((e) => [e.employeeId, e]));

    const attendanceFilter = {
      ...buildAllocatedMonthCondition(monthPrefix),
    };
    if (empFilter.status || empFilter.department) {
      attendanceFilter.employeeId = { $in: employees.map((e) => e.employeeId) };
    }

    const records = await Attendance.find(attendanceFilter).lean();
    const allocatedOtherMonthDates = new Set();

    const rowsMap = new Map();
    for (const emp of employees) {
      rowsMap.set(emp.employeeId, {
        employeeId: emp.employeeId,
        _id: emp._id,
        fullName: emp.fullName,
        designation: emp.designation,
        department: emp.department,
        status: emp.status,
        presentDays: 0,
        absentDays: 0,
        halfDays: 0,
        leaveDays: 0,
        holidayDays: 0,
        weeklyOffDays: 0,
        missingDays: 0,
        totalWorkingMinutes: 0,
        totalOvertimeMinutes: 0,
      });
    }

    for (const r of records) {
      let row = rowsMap.get(r.employeeId);
      if (!row && empMap.has(r.employeeId)) {
        const emp = empMap.get(r.employeeId);
        row = {
          employeeId: emp.employeeId,
          _id: emp._id,
          fullName: emp.fullName,
          designation: emp.designation,
          department: emp.department,
          status: emp.status,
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
        rowsMap.set(r.employeeId, row);
      }
      if (!row) continue;

      // Reporting rules:
      // - Exclude holidays and weekly offs from ordinary absence calculations
      // - Do not treat missing attendance records as confirmed absences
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
      if (r.date && r.date.slice(0, 7) !== monthPrefix) {
        row.allocatedFromOtherMonthDays = (row.allocatedFromOtherMonthDays || 0) + 1;
        allocatedOtherMonthDates.add(r.date);
      }
    }

    const rows = Array.from(rowsMap.values()).map((r) => ({
      ...r,
      allocatedFromOtherMonthDays: r.allocatedFromOtherMonthDays || 0,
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
        acc.totalHolidayDays += r.holidayDays;
        acc.totalWeeklyOffDays += r.weeklyOffDays;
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
        totalHolidayDays: 0,
        totalWeeklyOffDays: 0,
        totalMissingRecords: 0,
        totalWorkingMinutes: 0,
        totalOvertimeMinutes: 0,
      }
    );

    res.json({
      year,
      month,
      monthPrefix,
      department: department || 'ALL',
      allocatedOtherMonthDates: Array.from(allocatedOtherMonthDates).sort(),
      totals,
      rows,
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/reports/employee/:employeeId?year=2026&month=12
// Also supports ?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD for future salary system integration
exports.getEmployeeMonthlyReport = async (req, res, next) => {
  try {
    const empId = req.params.employeeId.toUpperCase();
    const employee = await Employee.findOne({ employeeId: empId }).lean();
    if (!employee) {
      return res.status(404).json({ message: `Employee ${empId} not found.` });
    }

    const { startDate, endDate } = req.query;
    const nowYM = getCurrentYearMonthColombo();
    const year = parseInt(req.query.year, 10) || nowYM.year;
    const month = parseInt(req.query.month, 10) || nowYM.month;

    let filter = { employeeId: empId };
    const monthPrefix = `${year}-${String(month).padStart(2, '0')}`;
    if (startDate && endDate) {
      filter.date = { $gte: startDate, $lte: endDate };
    } else {
      Object.assign(filter, buildAllocatedMonthCondition(monthPrefix));
    }

    const records = await Attendance.find(filter).sort({ date: 1 }).lean();
    const recordMap = new Map(records.map((r) => [r.date, r]));

    // If monthly mode, include allocated records from other months first (sorted by date)
    // followed by dates in the selected calendar month
    let dailyBreakdown = records;
    if (!startDate && !endDate) {
      const otherMonthAllocations = await DateAllocation.find({
        actualDate: { $regex: `^${monthPrefix}` },
        allocatedMonth: { $ne: monthPrefix },
      }).lean();
      const movedOutMap = new Map(otherMonthAllocations.map((a) => [a.actualDate, a]));

      const extraAllocatedRecords = records
        .filter((r) => r.date.slice(0, 7) !== monthPrefix)
        .map((r) => ({
          ...r,
          isAllocatedFromOtherMonth: true,
        }));

      const allDates = getDatesInMonth(year, month);
      const currentMonthRows = allDates.map((d) => {
        const moved = movedOutMap.get(d);
        if (moved) {
          return {
            date: d,
            employeeId: empId,
            getIn: null,
            getOut: null,
            breakMinutes: 0,
            workingMinutes: 0,
            overtimeMinutes: 0,
            status: 'ALLOCATED_ELSEWHERE',
            attendanceMonth: moved.allocatedMonth,
            remarks: `Counted in ${moved.allocatedMonth}`,
          };
        }
        const rec = recordMap.get(d);
        if (rec) return rec;
        return {
          date: d,
          employeeId: empId,
          getIn: null,
          getOut: null,
          breakMinutes: 0,
          workingMinutes: 0,
          overtimeMinutes: 0,
          status: 'NOT_RECORDED',
          remarks: '',
        };
      });

      dailyBreakdown = [...extraAllocatedRecords, ...currentMonthRows];
    }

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

    res.json({
      employee,
      year,
      month,
      startDate: startDate || null,
      endDate: endDate || null,
      summary,
      dailyBreakdown,
    });
  } catch (err) {
    next(err);
  }
};
