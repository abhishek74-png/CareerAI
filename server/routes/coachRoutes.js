const express = require('express');
const router = express.Router();
const coachController = require('../controllers/coachController');
const { authMiddleware } = require('../middleware/authMiddleware');

router.get('/sessions', authMiddleware, coachController.getSessions);
router.post('/sessions', authMiddleware, coachController.createSession);
router.get('/sessions/:sessionId/messages', authMiddleware, coachController.getSessionMessages);
router.post('/sessions/:sessionId/messages', authMiddleware, coachController.createSessionMessage);
router.delete('/sessions/:sessionId', authMiddleware, coachController.deleteSession);

// Legacy fallback
router.post('/chat', authMiddleware, coachController.chatWithCoach);

module.exports = router;

