const express = require('express');
const router = express.Router();
const employeeController = require('../controllers/employeeController');
const { protect, authorize } = require('../middleware/authMiddleware');

router.use(protect);

router.get('/', employeeController.getEmployees);
router.get('/departments', employeeController.getDepartments);
router.get('/:id', employeeController.getEmployeeById);

router.post('/', authorize('ADMIN'), employeeController.createEmployee);
router.put('/:id', authorize('ADMIN'), employeeController.updateEmployee);
router.patch('/:id/status', authorize('ADMIN'), employeeController.updateEmployeeStatus);
router.delete('/:id', authorize('ADMIN'), employeeController.deleteEmployee);

module.exports = router;
