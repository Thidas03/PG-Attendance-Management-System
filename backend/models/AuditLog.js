const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema(
  {
    actionType: {
      type: String,
      enum: [
        'ATTENDANCE_EDIT',
        'MONTH_ALLOCATION',
        'SCHEDULE_CREATE',
        'SCHEDULE_EDIT',
        'SCHEDULE_STATUS',
      ],
      default: 'ATTENDANCE_EDIT',
    },
    attendanceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Attendance',
      required: false,
      default: null,
      index: true,
    },
    employeeId: {
      type: String,
      required: false,
      default: 'ALL',
      uppercase: true,
      index: true,
    },
    employeeName: {
      type: String,
      default: '',
    },
    attendanceDate: {
      type: String,
      required: true,
      index: true,
    },
    previousValues: {
      getIn: { type: String, default: null },
      getOut: { type: String, default: null },
      breakMinutes: { type: Number, default: 0 },
      workingMinutes: { type: Number, default: 0 },
      overtimeMinutes: { type: Number, default: 0 },
      status: { type: String, default: '' },
      remarks: { type: String, default: '' },
      attendanceMonth: { type: String, default: '' },
    },
    newValues: {
      getIn: { type: String, default: null },
      getOut: { type: String, default: null },
      breakMinutes: { type: Number, default: 0 },
      workingMinutes: { type: Number, default: 0 },
      overtimeMinutes: { type: Number, default: 0 },
      status: { type: String, default: '' },
      remarks: { type: String, default: '' },
      attendanceMonth: { type: String, default: '' },
    },
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    changedByName: {
      type: String,
      required: true,
    },
    reason: {
      type: String,
      required: [true, 'Modification reason is required'],
      trim: true,
      maxlength: 500,
    },
    changedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    timestamps: false,
  }
);

module.exports = mongoose.model('AuditLog', auditLogSchema);
