const express = require('express');
const router = express.Router();
const coachController = require('../controllers/coachController');
const { authMiddleware, requireRole } = require('../middleware/authMiddleware');

router.use(authMiddleware, requireRole('candidate'));

router.get('/sessions', coachController.getSessions);
router.post('/sessions', coachController.createSession);
router.get('/sessions/:sessionId/messages', coachController.getSessionMessages);
router.post('/sessions/:sessionId/messages', coachController.createSessionMessage);
router.delete('/sessions/:sessionId', coachController.deleteSession);

// Legacy fallback
router.post('/chat', coachController.chatWithCoach);

module.exports = router;

