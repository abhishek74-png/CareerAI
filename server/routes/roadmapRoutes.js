const express = require('express');
const router = express.Router();
const roadmapController = require('../controllers/roadmapController');
const { authMiddleware, requireRole } = require('../middleware/authMiddleware');

router.use(authMiddleware, requireRole('candidate'));

router.get('/', roadmapController.getRoadmap);
router.get('/:id', roadmapController.getRoadmap);
router.post('/generate', roadmapController.generateRoadmap);
router.post('/', roadmapController.generateRoadmap);
router.put('/toggle-item', roadmapController.toggleItemCompleted);
router.put('/:id/items/:itemId', roadmapController.toggleItemCompleted);
router.put('/items/:itemId', roadmapController.toggleItemCompleted);
router.delete('/:id', roadmapController.deleteRoadmap);

module.exports = router;

