const mongoose = require('mongoose');

const dateAllocationSchema = new mongoose.Schema(
  {
    actualDate: {
      type: String, // YYYY-MM-DD
      required: true,
      unique: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
      index: true,
    },
    allocatedMonth: {
      type: String, // YYYY-MM
      required: false,
      match: /^\d{4}-\d{2}$/,
      index: true,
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
    reason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    updatedByName: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('DateAllocation', dateAllocationSchema);
