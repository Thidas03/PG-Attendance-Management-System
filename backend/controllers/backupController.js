const backupService = require('../services/backupService');

// GET /api/backups
exports.getBackups = async (req, res, next) => {
  try {
    const backups = backupService.listBackups();
    res.json({
      backupDirectory: backupService.BACKUP_ROOT,
      backups,
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/backups
exports.createManualBackup = async (req, res, next) => {
  try {
    const manifest = await backupService.createBackup('MANUAL');
    res.status(201).json({
      message: `Backup created successfully: ${manifest.name}`,
      backup: manifest,
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/backups/restore
exports.restoreFromBackup = async (req, res, next) => {
  try {
    const { backupName } = req.body;
    if (!backupName) {
      return res.status(400).json({ message: 'backupName is required.' });
    }
    const result = await backupService.restoreBackup(backupName);
    res.json({
      message: `Database restored successfully from ${backupName}.`,
      ...result,
    });
  } catch (err) {
    next(err);
  }
};
