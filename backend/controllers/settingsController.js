const { z } = require('zod');
const WorkSettings = require('../models/WorkSettings');

const settingsSchema = z.object({
  companyName: z.string().trim().min(1).optional(),
  country: z.string().trim().min(1).optional(),
  timezone: z.string().trim().min(1).optional(),
  normalWorkingMinutes: z.number().int().min(60).max(1440).optional(),
  defaultBreakMinutes: z.number().int().min(0).max(240).optional(),
  workingDays: z.array(z.number().int().min(0).max(6)).min(1).optional(),
  normalStartTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/).optional(),
  normalEndTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/).optional(),
  otCalculationMethod: z.enum(['AFTER_NORMAL_HOURS', 'AFTER_END_TIME']).optional(),
  otRoundingRule: z.enum(['NONE', 'NEAREST_15', 'FLOOR_15', 'FLOOR_30']).optional(),
  autoBackupEnabled: z.boolean().optional(),
  autoBackupTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/).optional(),
  backupRetentionCount: z.number().int().min(1).max(365).optional(),
});

// GET /api/settings
exports.getSettings = async (req, res, next) => {
  try {
    const settings = await WorkSettings.getSingleton();
    res.json({ settings });
  } catch (err) {
    next(err);
  }
};

// PUT /api/settings
exports.updateSettings = async (req, res, next) => {
  try {
    const parsed = settingsSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        message: parsed.error.errors.map((e) => e.message).join(', '),
      });
    }

    const settings = await WorkSettings.getSingleton();
    Object.assign(settings, parsed.data);
    await settings.save();

    res.json({ settings, message: 'Settings updated successfully.' });
  } catch (err) {
    next(err);
  }
};
