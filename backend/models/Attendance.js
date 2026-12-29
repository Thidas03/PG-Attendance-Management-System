const mongoose = require('mongoose');

const ATTENDANCE_STATUSES = [
  'PRESENT',
  'ABSENT',
  'HALF_DAY',
  'LEAVE',
  'HOLIDAY',
  'WEEKLY_OFF',
  'MISSING_TIME_ENTRY',
];

const attendanceSchema = new mongoose.Schema(
  {
    employee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      required: true,
    },
    employeeId: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      index: true,
    },
    date: {
      type: String, // YYYY-MM-DD in Asia/Colombo (actual date worked)
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
      index: true,
    },
    attendanceDate: {
      type: String, // Synced copy of actual date worked (YYYY-MM-DD)
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    attendanceMonth: {
      type: String, // Allocated reporting month (YYYY-MM), defaults to date.slice(0, 7)
      match: /^\d{4}-\d{2}$/,
      index: true,
    },
    allocationReason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    allocationUpdatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    allocationUpdatedAt: {
      type: Date,
      default: null,
    },
    scheduleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Schedule',
      default: null,
    },
    scheduleName: {
      type: String,
      trim: true,
      default: '',
    },
    scheduleStartTime: {
      type: String,
      default: null,
    },
    scheduleEndTime: {
      type: String,
      default: null,
    },
    scheduleExpectedMinutes: {
      type: Number,
      default: null,
    },
    getIn: {
      type: String, // HH:mm (24-hour) or null
      default: null,
      validate: {
        validator: (v) => v === null || v === '' || /^([01]\d|2[0-3]):([0-5]\d)$/.test(v),
        message: 'getIn must be in HH:mm format',
      },
    },
    getOut: {
      type: String, // HH:mm (24-hour) or null
      default: null,
      validate: {
        validator: (v) => v === null || v === '' || /^([01]\d|2[0-3]):([0-5]\d)$/.test(v),
        message: 'getOut must be in HH:mm format',
      },
    },
    breakMinutes: {
      type: Number,
      integer: true,
      min: 0,
      max: 480,
      default: 60,
    },
    workingMinutes: {
      type: Number,
      integer: true,
      min: 0,
      default: 0,
    },
    overtimeMinutes: {
      type: Number,
      integer: true,
      min: 0,
      default: 0,
    },
    manualOtAdjustmentMinutes: {
      type: Number,
      integer: true,
      default: 0,
    },
    manualOtReason: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
    },
    status: {
      type: String,
      enum: ATTENDANCE_STATUSES,
      required: true,
      default: 'PRESENT',
    },
    remarks: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Unique compound index preventing duplicate attendance for the same employee and date
attendanceSchema.index({ employeeId: 1, date: 1 }, { unique: true });
attendanceSchema.index({ employee: 1, date: 1 }, { unique: true });

// Ensure attendanceDate and attendanceMonth always have valid defaults
attendanceSchema.pre('save', function (next) {
  if (this.date) {
    if (!this.attendanceDate) this.attendanceDate = this.date;
    if (!this.attendanceMonth) this.attendanceMonth = this.date.slice(0, 7);
  }
  next();
});

module.exports = mongoose.model('Attendance', attendanceSchema);
module.exports.ATTENDANCE_STATUSES = ATTENDANCE_STATUSES;
