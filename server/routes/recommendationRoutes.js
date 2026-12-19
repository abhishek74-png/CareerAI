const express = require('express');
const router = express.Router();
const recommendationController = require('../controllers/recommendationController');
const { authMiddleware, requireRole } = require('../middleware/authMiddleware');

router.use(authMiddleware, requireRole('candidate'));

router.get('/jobs', recommendationController.getRecommendedJobs);
router.get('/careers', recommendationController.getRecommendedCareers);

// Skill Gap endpoints
router.get('/', recommendationController.getSkillGap);
router.get('/skill-gap', recommendationController.getSkillGap);
router.post('/skill-gap', recommendationController.analyzeSkillGap);
router.post('/analyze', recommendationController.analyzeSkillGap);
router.post('/', recommendationController.analyzeSkillGap);

module.exports = router;

