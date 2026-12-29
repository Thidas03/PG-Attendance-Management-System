const express = require('express');
const router = express.Router();
const settingsController = require('../controllers/settingsController');
const { protect, authorize } = require('../middleware/authMiddleware');

router.get('/', protect, settingsController.getSettings);
router.put('/', protect, authorize('ADMIN'), settingsController.updateSettings);

module.exports = router;
