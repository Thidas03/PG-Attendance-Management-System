const mongoose = require('mongoose');

const employeeSchema = new mongoose.Schema(
  {
    employeeId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    fullName: {
      type: String,
      required: [true, 'Full name is required'],
      trim: true,
      maxlength: 120,
    },
    designation: {
      type: String,
      required: [true, 'Designation is required'],
      trim: true,
      maxlength: 100,
    },
    department: {
      type: String,
      required: [true, 'Department is required'],
      trim: true,
      maxlength: 100,
      default: 'Sewing',
    },
    contactNumber: {
      type: String,
      trim: true,
      maxlength: 30,
      default: '',
    },
    joinedDate: {
      type: String, // YYYY-MM-DD in Asia/Colombo
      required: [true, 'Joined date is required'],
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    dailyWorkingHours: {
      type: Number,
      min: 1,
      max: 24,
      default: null, // null means use global WorkSettings.normalWorkingMinutes
    },
    defaultSchedule: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Schedule',
      default: null,
    },
    status: {
      type: String,
      enum: ['ACTIVE', 'INACTIVE'],
      default: 'ACTIVE',
      index: true,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

employeeSchema.index({ fullName: 'text', employeeId: 'text' });

module.exports = mongoose.model('Employee', employeeSchema);
