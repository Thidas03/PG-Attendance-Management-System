const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware');

router.get('/setup-status', authController.getSetupStatus);
router.post('/setup', authController.setupInitialAdmin);
router.post('/login', authController.login);
router.get('/me', protect, authController.getMe);

module.exports = router;
