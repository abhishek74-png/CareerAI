const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { authMiddleware, requireRole } = require('../middleware/authMiddleware');

router.post('/register', authController.register);
router.post('/login', authController.login);
router.post('/admin/verify-invite', authController.verifyAdminInvite);
router.post('/admin/redeem-invite', authMiddleware, authController.redeemAdminInvite);
router.get('/profile', authMiddleware, authController.getProfile);
router.put('/profile', authMiddleware, authController.updateProfile);
router.post('/onboarding', authMiddleware, requireRole('candidate'), authController.completeOnboarding);

module.exports = router;
