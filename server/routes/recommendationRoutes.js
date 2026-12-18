const express = require('express');
const router = express.Router();
const recommendationController = require('../controllers/recommendationController');
const { authMiddleware } = require('../middleware/authMiddleware');

router.get('/jobs', authMiddleware, recommendationController.getRecommendedJobs);
router.get('/careers', authMiddleware, recommendationController.getRecommendedCareers);

// Skill Gap endpoints
router.get('/', authMiddleware, recommendationController.getSkillGap);
router.get('/skill-gap', authMiddleware, recommendationController.getSkillGap);
router.post('/skill-gap', authMiddleware, recommendationController.analyzeSkillGap);
router.post('/analyze', authMiddleware, recommendationController.analyzeSkillGap);
router.post('/', authMiddleware, recommendationController.analyzeSkillGap);

module.exports = router;

