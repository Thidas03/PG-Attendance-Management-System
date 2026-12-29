const mongoose = require('mongoose');

const scheduleSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Schedule name is required'],
      trim: true,
      maxlength: 100,
    },
    normalizedName: {
      type: String,
      unique: true,
      lowercase: true,
      trim: true,
    },
    startTime: {
      type: String,
      required: [true, 'Start time is required'],
      match: /^([01]\d|2[0-3]):([0-5]\d)$/,
    },
    endTime: {
      type: String,
      required: [true, 'End time is required'],
      match: /^([01]\d|2[0-3]):([0-5]\d)$/,
    },
    breakMinutes: {
      type: Number,
      min: 0,
      max: 480,
      default: 60,
    },
    expectedWorkingMinutes: {
      type: Number,
      min: 0,
      max: 1440,
      required: true,
    },
    otRule: {
      type: String,
      enum: ['AFTER_EXPECTED_HOURS', 'AFTER_END_TIME', 'NO_OT'],
      default: 'AFTER_EXPECTED_HOURS',
    },
    isOvernight: {
      type: Boolean,
      default: false,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    isDefaultTemplate: {
      type: Boolean,
      default: false,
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

scheduleSchema.pre('validate', function (next) {
  if (this.name) {
    this.normalizedName = this.name.trim().toLowerCase();
  }
  next();
});

const DEFAULT_TEMPLATES = [
  {
    name: 'Shift A',
    startTime: '08:00',
    endTime: '17:00',
    breakMinutes: 60,
    expectedWorkingMinutes: 480,
    otRule: 'AFTER_EXPECTED_HOURS',
    isOvernight: false,
    description: 'Standard full day (08:00 AM - 05:00 PM)',
    isDefaultTemplate: true,
  },
  {
    name: 'Shift B',
    startTime: '08:00',
    endTime: '13:00',
    breakMinutes: 0,
    expectedWorkingMinutes: 300,
    otRule: 'AFTER_EXPECTED_HOURS',
    isOvernight: false,
    description: 'Morning half shift (08:00 AM - 01:00 PM)',
    isDefaultTemplate: true,
  },
  {
    name: 'Shift C',
    startTime: '13:00',
    endTime: '17:00',
    breakMinutes: 0,
    expectedWorkingMinutes: 240,
    otRule: 'AFTER_EXPECTED_HOURS',
    isOvernight: false,
    description: 'Afternoon half shift (01:00 PM - 05:00 PM)',
    isDefaultTemplate: true,
  },
  {
    name: 'Shift D',
    startTime: '13:00',
    endTime: '18:00',
    breakMinutes: 0,
    expectedWorkingMinutes: 300,
    otRule: 'AFTER_EXPECTED_HOURS',
    isOvernight: false,
    description: 'Afternoon extended shift (01:00 PM - 06:00 PM)',
    isDefaultTemplate: true,
  },
  {
    name: 'Shift E',
    startTime: '08:00',
    endTime: '18:00',
    breakMinutes: 60,
    expectedWorkingMinutes: 540,
    otRule: 'AFTER_EXPECTED_HOURS',
    isOvernight: false,
    description: 'Extended day shift (08:00 AM - 06:00 PM)',
    isDefaultTemplate: true,
  },
  {
    name: 'Shift F',
    startTime: '08:00',
    endTime: '18:30',
    breakMinutes: 60,
    expectedWorkingMinutes: 570,
    otRule: 'AFTER_EXPECTED_HOURS',
    isOvernight: false,
    description: 'Long day shift (08:00 AM - 06:30 PM)',
    isDefaultTemplate: true,
  },
];

scheduleSchema.statics.ensureDefaultTemplates = async function () {
  const count = await this.countDocuments();
  if (count === 0) {
    for (const tpl of DEFAULT_TEMPLATES) {
      await this.create(tpl);
    }
  }
};

module.exports = mongoose.model('Schedule', scheduleSchema);
module.exports.DEFAULT_TEMPLATES = DEFAULT_TEMPLATES;
