const express = require('express');
const router = express.Router();
const backupController = require('../controllers/backupController');
const { protect, authorize } = require('../middleware/authMiddleware');

router.use(protect, authorize('ADMIN'));

router.get('/', backupController.getBackups);
router.post('/', backupController.createManualBackup);
router.post('/restore', backupController.restoreFromBackup);

module.exports = router;
