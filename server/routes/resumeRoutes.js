const express = require('express');
const router = express.Router();
const resumeController = require('../controllers/resumeController');
const { authMiddleware, requireRole } = require('../middleware/authMiddleware');
const upload = require('../middleware/uploadMiddleware');

router.use(authMiddleware, requireRole('candidate'));

router.post('/upload', upload.single('resume'), resumeController.uploadResume);
router.post('/analyze', resumeController.analyzeResume);
router.post('/:resumeId/analyze', resumeController.analyzeResume);
router.get('/analysis', resumeController.getAnalysis);
router.get('/:resumeId/analysis', resumeController.getAnalysis);

module.exports = router;
