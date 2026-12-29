const express = require('express');
const router = express.Router();
const scheduleController = require('../controllers/scheduleController');
const { protect, authorize } = require('../middleware/authMiddleware');

router.use(protect);

router.get('/', scheduleController.getSchedules);
router.post('/', authorize('ADMIN'), scheduleController.createSchedule);
router.put('/:id', authorize('ADMIN'), scheduleController.updateSchedule);
router.patch('/:id/status', authorize('ADMIN'), scheduleController.toggleScheduleStatus);
router.delete('/:id', authorize('ADMIN'), scheduleController.deleteSchedule);

module.exports = router;
