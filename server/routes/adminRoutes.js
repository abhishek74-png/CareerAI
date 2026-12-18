const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const { authMiddleware, adminMiddleware } = require('../middleware/authMiddleware');

router.get('/analytics', authMiddleware, adminMiddleware, adminController.getAnalytics);
router.get('/users', authMiddleware, adminMiddleware, adminController.getUsers);
router.get('/jobs', authMiddleware, adminMiddleware, adminController.getAdminJobs);
router.post('/jobs/sync', authMiddleware, adminMiddleware, adminController.syncExternalJobs);
router.post('/jobs', authMiddleware, adminMiddleware, adminController.createJob);
router.put('/jobs/:id', authMiddleware, adminMiddleware, adminController.updateJob);
router.patch('/jobs/:id/status', authMiddleware, adminMiddleware, adminController.toggleJobStatus);
router.delete('/jobs/:id', authMiddleware, adminMiddleware, adminController.deleteJob);

module.exports = router;
