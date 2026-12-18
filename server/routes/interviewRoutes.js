const express = require('express');
const router = express.Router();
const interviewController = require('../controllers/interviewController');
const { authMiddleware } = require('../middleware/authMiddleware');

router.get('/', authMiddleware, interviewController.getSessions);
router.get('/history', authMiddleware, interviewController.getSessions);
router.post('/generate', authMiddleware, interviewController.generateSession);
router.post('/start', authMiddleware, interviewController.generateSession);
router.get('/:sessionId', authMiddleware, interviewController.getSessionById);
router.post('/:sessionId/answer', authMiddleware, interviewController.evaluateAnswer);
router.post('/evaluate', authMiddleware, interviewController.evaluateAnswer);
router.post('/:sessionId/finish', authMiddleware, interviewController.finishSession);
router.post('/finish', authMiddleware, interviewController.finishSession);
router.delete('/:sessionId', authMiddleware, interviewController.deleteSession);

module.exports = router;

