const express = require('express');
const router = express.Router();
const jobController = require('../controllers/jobController');
const { authMiddleware } = require('../middleware/authMiddleware');

router.get('/', authMiddleware, jobController.getJobs);
router.get('/recommended', authMiddleware, jobController.getRecommendedJobs);
router.get('/saved', authMiddleware, jobController.getSavedJobs);
router.get('/saved/list', authMiddleware, jobController.getSavedJobs);

router.get('/:jobId', authMiddleware, jobController.getJobById);
router.post('/:jobId/match', authMiddleware, jobController.calculateJobMatch);
router.get('/:jobId/match', authMiddleware, jobController.getJobMatch);
router.post('/:jobId/save', authMiddleware, jobController.saveJob);
router.delete('/:jobId/save', authMiddleware, jobController.unsaveJob);

module.exports = router;
