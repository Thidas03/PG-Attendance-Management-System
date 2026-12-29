const fs = require('fs');
const path = require('path');
const Employee = require('../models/Employee');
const Attendance = require('../models/Attendance');
const WorkSettings = require('../models/WorkSettings');
const User = require('../models/User');
const AuditLog = require('../models/AuditLog');
const DateAllocation = require('../models/DateAllocation');
const Schedule = require('../models/Schedule');
const { getTodayColombo, getCurrentTimeColombo } = require('../utils/dateUtils');

const BACKUP_ROOT = process.env.VERCEL
  ? '/tmp/backups'
  : path.resolve(__dirname, '..', process.env.BACKUP_DIR || '../backups');

function ensureBackupDir() {
  if (!fs.existsSync(BACKUP_ROOT)) {
    fs.mkdirSync(BACKUP_ROOT, { recursive: true });
  }
  return BACKUP_ROOT;
}

function getBackupTimestampName() {
  const now = new Date();
  const datePart = getTodayColombo(now);
  const timePart = new Intl.DateTimeFormat('en-GB', {
    timeZone: process.env.TIMEZONE || 'Asia/Colombo',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
    .format(now)
    .replace(/:/g, '');
  return `pathumi_backup_${datePart}_${timePart}`;
}

async function createBackup(triggerType = 'MANUAL') {
  ensureBackupDir();
  const folderName = getBackupTimestampName();
  const targetDir = path.join(BACKUP_ROOT, folderName);
  fs.mkdirSync(targetDir, { recursive: true });

  const [employees, attendance, settings, users, auditLogs, dateAllocations, schedules] = await Promise.all([
    Employee.find().lean(),
    Attendance.find().lean(),
    WorkSettings.find().lean(),
    User.find().select('+passwordHash').lean(),
    AuditLog.find().lean(),
    DateAllocation.find().lean(),
    Schedule.find().lean(),
  ]);

  const files = {
    'employees.json': employees,
    'attendance.json': attendance,
    'worksettings.json': settings,
    'users.json': users,
    'auditlogs.json': auditLogs,
    'dateallocations.json': dateAllocations,
    'schedules.json': schedules,
  };

  for (const [filename, data] of Object.entries(files)) {
    fs.writeFileSync(
      path.join(targetDir, filename),
      JSON.stringify(data, null, 2),
      'utf8'
    );
  }

  const manifest = {
    name: folderName,
    createdAt: new Date().toISOString(),
    triggerType,
    database: 'pathumi_attendance',
    counts: {
      employees: employees.length,
      attendance: attendance.length,
      worksettings: settings.length,
      users: users.length,
      auditlogs: auditLogs.length,
    },
  };

  fs.writeFileSync(
    path.join(targetDir, 'manifest.json'),
    JSON.stringify(manifest, null, 2),
    'utf8'
  );

  // Enforce retention policy
  const settingsDoc = await WorkSettings.getSingleton();
  const retention = settingsDoc.backupRetentionCount || 30;
  cleanupOldBackups(retention);

  return manifest;
}

function cleanupOldBackups(retentionCount) {
  ensureBackupDir();
  const entries = listBackups();
  if (entries.length > retentionCount) {
    const toRemove = entries.slice(retentionCount);
    for (const item of toRemove) {
      const fullPath = path.join(BACKUP_ROOT, item.name);
      if (fs.existsSync(fullPath)) {
        fs.rmSync(fullPath, { recursive: true, force: true });
      }
    }
  }
}

function listBackups() {
  ensureBackupDir();
  const dirs = fs
    .readdirSync(BACKUP_ROOT, { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name.startsWith('pathumi_backup_'));

  const backups = [];
  for (const d of dirs) {
    const manifestPath = path.join(BACKUP_ROOT, d.name, 'manifest.json');
    if (fs.existsSync(manifestPath)) {
      try {
        const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
        backups.push(manifest);
      } catch {
        // Ignore corrupted manifest
      }
    }
  }

  return backups.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

async function restoreBackup(backupName) {
  if (!backupName || !/^pathumi_backup_[\w-]+$/.test(backupName)) {
    throw new Error('Invalid backup name.');
  }

  const targetDir = path.join(BACKUP_ROOT, backupName);
  if (!fs.existsSync(targetDir)) {
    throw new Error('Backup directory not found.');
  }

  const requiredFiles = [
    'manifest.json',
    'employees.json',
    'attendance.json',
    'worksettings.json',
    'users.json',
    'auditlogs.json',
  ];

  for (const f of requiredFiles) {
    if (!fs.existsSync(path.join(targetDir, f))) {
      throw new Error(`Backup is incomplete: missing ${f}`);
    }
  }

  const employees = JSON.parse(fs.readFileSync(path.join(targetDir, 'employees.json'), 'utf8'));
  const attendance = JSON.parse(fs.readFileSync(path.join(targetDir, 'attendance.json'), 'utf8'));
  const settings = JSON.parse(fs.readFileSync(path.join(targetDir, 'worksettings.json'), 'utf8'));
  const users = JSON.parse(fs.readFileSync(path.join(targetDir, 'users.json'), 'utf8'));
  const auditLogs = JSON.parse(fs.readFileSync(path.join(targetDir, 'auditlogs.json'), 'utf8'));
  const dateAllocationsPath = path.join(targetDir, 'dateallocations.json');
  const dateAllocations = fs.existsSync(dateAllocationsPath)
    ? JSON.parse(fs.readFileSync(dateAllocationsPath, 'utf8'))
    : [];
  const schedulesPath = path.join(targetDir, 'schedules.json');
  const schedules = fs.existsSync(schedulesPath)
    ? JSON.parse(fs.readFileSync(schedulesPath, 'utf8'))
    : [];

  // Create a safety pre-restore backup first
  await createBackup('PRE_RESTORE_SAFETY');

  await Promise.all([
    Employee.deleteMany({}),
    Attendance.deleteMany({}),
    WorkSettings.deleteMany({}),
    User.deleteMany({}),
    AuditLog.deleteMany({}),
    DateAllocation.deleteMany({}),
    Schedule.deleteMany({}),
  ]);

  if (users.length > 0) await User.insertMany(users);
  if (settings.length > 0) await WorkSettings.insertMany(settings);
  if (schedules.length > 0) await Schedule.insertMany(schedules);
  if (employees.length > 0) await Employee.insertMany(employees);
  if (attendance.length > 0) await Attendance.insertMany(attendance);
  if (auditLogs.length > 0) await AuditLog.insertMany(auditLogs);
  if (dateAllocations.length > 0) await DateAllocation.insertMany(dateAllocations);

  return {
    restoredFrom: backupName,
    counts: {
      employees: employees.length,
      attendance: attendance.length,
      worksettings: settings.length,
      users: users.length,
      auditlogs: auditLogs.length,
    },
  };
}

let lastAutoBackupDate = null;

function startDailyBackupScheduler() {
  // Check every 60 seconds if automatic daily backup should run
  setInterval(async () => {
    try {
      const settings = await WorkSettings.getSingleton();
      if (!settings.autoBackupEnabled) return;

      const today = getTodayColombo();
      if (lastAutoBackupDate === today) return;

      const currentTime = getCurrentTimeColombo();
      if (currentTime >= (settings.autoBackupTime || '18:00')) {
        lastAutoBackupDate = today;
        const manifest = await createBackup('AUTO_DAILY');
        console.log(`Automatic daily backup created: ${manifest.name}`);
      }
    } catch (err) {
      console.error('Auto backup scheduler error:', err.message);
    }
  }, 60 * 1000);
}

module.exports = {
  BACKUP_ROOT,
  createBackup,
  listBackups,
  restoreBackup,
  startDailyBackupScheduler,
};
