const AuditLog = require('../models/AuditLog');

// GET /api/audit-logs
exports.getAuditLogs = async (req, res, next) => {
  try {
    const { employeeId, date, page = 1, limit = 50 } = req.query;
    const filter = {};
    if (employeeId && employeeId.trim()) {
      filter.employeeId = employeeId.trim().toUpperCase();
    }
    if (date) {
      filter.attendanceDate = date;
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(200, Math.max(1, parseInt(limit, 10) || 50));

    const total = await AuditLog.countDocuments(filter);
    const logs = await AuditLog.find(filter)
      .sort({ changedAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .lean();

    res.json({ logs, total, page: pageNum, limit: limitNum });
  } catch (err) {
    next(err);
  }
};
