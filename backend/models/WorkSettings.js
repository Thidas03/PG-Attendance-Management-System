const mongoose = require('mongoose');

const workSettingsSchema = new mongoose.Schema(
  {
    companyName: {
      type: String,
      default: 'Pathumi Garment',
      trim: true,
    },
    country: {
      type: String,
      default: 'Sri Lanka',
      trim: true,
    },
    timezone: {
      type: String,
      default: 'Asia/Colombo',
      trim: true,
    },
    normalWorkingMinutes: {
      type: Number,
      min: 60,
      max: 1440,
      default: 480, // 8 hours
    },
    defaultBreakMinutes: {
      type: Number,
      min: 0,
      max: 240,
      default: 60, // 60 minutes
    },
    workingDays: {
      type: [Number], // 0=Sun, 1=Mon ... 6=Sat
      default: [1, 2, 3, 4, 5, 6], // Monday to Saturday
    },
    normalStartTime: {
      type: String,
      default: '08:00',
      match: /^([01]\d|2[0-3]):([0-5]\d)$/,
    },
    normalEndTime: {
      type: String,
      default: '17:00',
      match: /^([01]\d|2[0-3]):([0-5]\d)$/,
    },
    otCalculationMethod: {
      type: String,
      enum: ['AFTER_NORMAL_HOURS', 'AFTER_END_TIME'],
      default: 'AFTER_NORMAL_HOURS',
    },
    otRoundingRule: {
      type: String,
      enum: ['NONE', 'NEAREST_15', 'FLOOR_15', 'FLOOR_30'],
      default: 'NONE',
    },
    autoBackupEnabled: {
      type: Boolean,
      default: true,
    },
    autoBackupTime: {
      type: String,
      default: '18:00',
      match: /^([01]\d|2[0-3]):([0-5]\d)$/,
    },
    backupRetentionCount: {
      type: Number,
      min: 1,
      max: 365,
      default: 30,
    },
  },
  {
    timestamps: true,
  }
);

workSettingsSchema.statics.getSingleton = async function () {
  let settings = await this.findOne();
  if (!settings) {
    settings = await this.create({});
  }
  return settings;
};

module.exports = mongoose.model('WorkSettings', workSettingsSchema);
