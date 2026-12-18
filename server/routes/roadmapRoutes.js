const express = require('express');
const router = express.Router();
const roadmapController = require('../controllers/roadmapController');
const { authMiddleware } = require('../middleware/authMiddleware');

router.get('/', authMiddleware, roadmapController.getRoadmap);
router.get('/:id', authMiddleware, roadmapController.getRoadmap);
router.post('/generate', authMiddleware, roadmapController.generateRoadmap);
router.post('/', authMiddleware, roadmapController.generateRoadmap);
router.put('/toggle-item', authMiddleware, roadmapController.toggleItemCompleted);
router.put('/:id/items/:itemId', authMiddleware, roadmapController.toggleItemCompleted);
router.put('/items/:itemId', authMiddleware, roadmapController.toggleItemCompleted);
router.delete('/:id', authMiddleware, roadmapController.deleteRoadmap);

module.exports = router;

