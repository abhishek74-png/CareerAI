const express = require('express');
const router = express.Router();
const resumeController = require('../controllers/resumeController');
const { authMiddleware } = require('../middleware/authMiddleware');
const upload = require('../middleware/uploadMiddleware');

router.post('/upload', authMiddleware, upload.single('resume'), resumeController.uploadResume);
router.post('/analyze', authMiddleware, resumeController.analyzeResume);
router.post('/:resumeId/analyze', authMiddleware, resumeController.analyzeResume);
router.get('/analysis', authMiddleware, resumeController.getAnalysis);
router.get('/:resumeId/analysis', authMiddleware, resumeController.getAnalysis);

module.exports = router;
