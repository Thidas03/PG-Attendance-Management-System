const express = require('express');
const router = express.Router();
const reportController = require('../controllers/reportController');
const { protect } = require('../middleware/authMiddleware');

router.use(protect);

router.get('/monthly', reportController.getMonthlyCompanyReport);
router.get('/employee/:employeeId', reportController.getEmployeeMonthlyReport);

module.exports = router;
