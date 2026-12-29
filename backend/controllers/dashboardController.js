const Employee = require('../models/Employee');
const Attendance = require('../models/Attendance');
const { getTodayColombo, getCurrentYearMonthColombo, getDatesInMonth } = require('../utils/dateUtils');

// GET /api/dashboard/summary
exports.getDashboardSummary = async (req, res, next) => {
  try {
    const today = getTodayColombo();
    const { year, month } = getCurrentYearMonthColombo();
    const monthPrefix = `${year}-${String(month).padStart(2, '0')}`;

    const [totalActiveEmployees, todayRecords, monthRecords, recentEntries] = await Promise.all([
      Employee.countDocuments({ status: 'ACTIVE' }),
      Attendance.find({ date: today }).lean(),
      Attendance.find({
        $or: [
          { attendanceMonth: monthPrefix },
          { attendanceMonth: { $exists: false }, date: { $regex: `^${monthPrefix}` } },
          { attendanceMonth: null, date: { $regex: `^${monthPrefix}` } },
        ],
      }).lean(),
      Attendance.find()
        .populate('employee', 'employeeId fullName designation department')
        .sort({ createdAt: -1 })
        .limit(8)
        .lean(),
    ]);

    const todayOverview = {
      date: today,
      present: 0,
      absent: 0,
      halfDay: 0,
      leave: 0,
      holiday: 0,
      weeklyOff: 0,
      missing: 0,
      totalRecorded: todayRecords.length,
    };

    for (const r of todayRecords) {
      if (r.status === 'PRESENT') todayOverview.present += 1;
      else if (r.status === 'ABSENT') todayOverview.absent += 1;
      else if (r.status === 'HALF_DAY') todayOverview.halfDay += 1;
      else if (r.status === 'LEAVE') todayOverview.leave += 1;
      else if (r.status === 'HOLIDAY') todayOverview.holiday += 1;
      else if (r.status === 'WEEKLY_OFF') todayOverview.weeklyOff += 1;
      else if (r.status === 'MISSING_TIME_ENTRY') todayOverview.missing += 1;
    }

    const monthOverview = {
      year,
      month,
      presentDays: 0,
      absentDays: 0,
      halfDays: 0,
      leaveDays: 0,
      missingDays: 0,
      totalWorkingMinutes: 0,
      totalOvertimeMinutes: 0,
    };

    const dailyMap = new Map();
    const allMonthDates = getDatesInMonth(year, month);
    for (const d of allMonthDates) {
      if (d <= today) {
        dailyMap.set(d, {
          date: d.slice(5), // MM-DD
          fullDate: d,
          present: 0,
          absent: 0,
          leave: 0,
          otHours: 0,
          otMinutes: 0,
        });
      }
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

      const bucket = dailyMap.get(r.date);
      if (bucket) {
        if (r.status === 'PRESENT' || r.status === 'HALF_DAY') bucket.present += 1;
        else if (r.status === 'ABSENT') bucket.absent += 1;
        else if (r.status === 'LEAVE') bucket.leave += 1;
        bucket.otMinutes += r.overtimeMinutes || 0;
        bucket.otHours = Number((bucket.otMinutes / 60).toFixed(2));
      }
    }

    const chartData = Array.from(dailyMap.values());

    res.json({
      stats: {
        totalActiveEmployees,
        presentToday: todayOverview.present + todayOverview.halfDay,
        absentToday: todayOverview.absent,
        totalOvertimeMinutesThisMonth: monthOverview.totalOvertimeMinutes,
      },
      todayOverview,
      monthOverview,
      chartData,
      recentEntries,
    });
  } catch (err) {
    next(err);
  }
};
