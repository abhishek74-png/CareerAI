const express = require('express');
const router = express.Router();
const recruitmentController = require('../controllers/recruitmentController');
const { authMiddleware, requireRole } = require('../middleware/authMiddleware');

// Candidate-only recruitment interviews & notifications
router.use(authMiddleware, requireRole('candidate'));

router.get('/interviews', recruitmentController.getCandidateInterviews);
router.post('/interviews/:interviewId/reschedule', recruitmentController.requestInterviewReschedule);
router.get('/notifications', recruitmentController.getCandidateNotifications);
router.patch('/notifications/:id/read', recruitmentController.markNotificationRead);

module.exports = router;
