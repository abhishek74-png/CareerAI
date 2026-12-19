const express = require('express');
const router = express.Router();
const jobController = require('../controllers/jobController');
const { authMiddleware, requireRole } = require('../middleware/authMiddleware');

router.get('/', authMiddleware, jobController.getJobs);
router.get('/recommended', authMiddleware, requireRole('candidate'), jobController.getRecommendedJobs);
router.get('/saved', authMiddleware, requireRole('candidate'), jobController.getSavedJobs);
router.get('/saved/list', authMiddleware, requireRole('candidate'), jobController.getSavedJobs);

router.get('/:jobId', authMiddleware, jobController.getJobById);
router.post('/:jobId/match', authMiddleware, requireRole('candidate'), jobController.calculateJobMatch);
router.get('/:jobId/match', authMiddleware, requireRole('candidate'), jobController.getJobMatch);
router.post('/:jobId/save', authMiddleware, requireRole('candidate'), jobController.saveJob);
router.delete('/:jobId/save', authMiddleware, requireRole('candidate'), jobController.unsaveJob);

module.exports = router;
