const express = require('express');
const router = express.Router();
const interviewController = require('../controllers/interviewController');
const { authMiddleware, requireRole } = require('../middleware/authMiddleware');

router.use(authMiddleware, requireRole('candidate'));

router.get('/', interviewController.getSessions);
router.get('/history', interviewController.getSessions);
router.post('/generate', interviewController.generateSession);
router.post('/start', interviewController.generateSession);
router.get('/:sessionId', interviewController.getSessionById);
router.post('/:sessionId/answer', interviewController.evaluateAnswer);
router.post('/evaluate', interviewController.evaluateAnswer);
router.post('/:sessionId/finish', interviewController.finishSession);
router.post('/finish', interviewController.finishSession);
router.delete('/:sessionId', interviewController.deleteSession);

module.exports = router;

