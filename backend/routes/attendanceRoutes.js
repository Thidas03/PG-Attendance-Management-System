const express = require('express');
const router = express.Router();
const attendanceController = require('../controllers/attendanceController');
const { protect, authorize } = require('../middleware/authMiddleware');

router.use(protect);

router.get('/', attendanceController.getAttendanceList);
router.get('/daily', attendanceController.getDailyAttendance);
router.get('/monthly', attendanceController.getMonthlyCalendar);
router.post('/allocate-month', authorize('ADMIN'), attendanceController.allocateMonth);
router.post('/assign-schedule', authorize('ADMIN'), attendanceController.assignScheduleToDates);
router.post('/bulk', attendanceController.bulkCreateAttendance);
router.post('/', attendanceController.createAttendance);
router.get('/:id', attendanceController.getAttendanceById);
router.put('/:id', attendanceController.updateAttendance);

module.exports = router;
