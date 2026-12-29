require('dotenv').config();
const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const connectDB = require('./config/db');
const { errorHandler } = require('./middleware/errorMiddleware');
const { startDailyBackupScheduler } = require('./services/backupService');

const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const employeeRoutes = require('./routes/employeeRoutes');
const attendanceRoutes = require('./routes/attendanceRoutes');
const reportRoutes = require('./routes/reportRoutes');
const settingsRoutes = require('./routes/settingsRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const auditRoutes = require('./routes/auditRoutes');
const backupRoutes = require('./routes/backupRoutes');
const scheduleRoutes = require('./routes/scheduleRoutes');

const app = express();

app.use(
  helmet({
    contentSecurityPolicy: false,
  })
);
app.use(cors());
app.use(express.json({ limit: '5mb' }));
app.use(morgan('dev'));

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'Pathumi Garment Attendance API', timezone: 'Asia/Colombo' });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/employees', employeeRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/audit-logs', auditRoutes);
app.use('/api/backups', backupRoutes);
app.use('/api/schedules', scheduleRoutes);

// Serve built React frontend in production / standalone local mode
const frontendDist = path.resolve(__dirname, '../frontend/dist');
if (fs.existsSync(frontendDist)) {
  app.use(express.static(frontendDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(frontendDist, 'index.html'));
  });
}

app.use(errorHandler);

const PORT = process.env.PORT || 5000;

if (require.main === module) {
  connectDB().then(async () => {
    // Safe backward-compatible backfill for attendanceMonth & attendanceDate
    try {
      const Attendance = require('./models/Attendance');
      const legacy = await Attendance.find({
        $or: [
          { attendanceMonth: { $exists: false } },
          { attendanceMonth: null },
          { attendanceMonth: '' },
        ],
      });
      for (const doc of legacy) {
        doc.attendanceDate = doc.date;
        doc.attendanceMonth = doc.date.slice(0, 7);
        await doc.save();
      }
    } catch (err) {
      console.error('Attendance allocation backfill error:', err.message);
    }

    startDailyBackupScheduler();
    app.listen(PORT, '127.0.0.1', () => {
      console.log(`Pathumi Garment Attendance Server running at http://127.0.0.1:${PORT}`);
    });
  });
}

module.exports = app;
