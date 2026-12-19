const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const recruitmentController = require('../controllers/recruitmentController');
const { authMiddleware, adminMiddleware } = require('../middleware/authMiddleware');

// All admin endpoints strictly require valid Supabase JWT + verified admin role
router.use(authMiddleware, adminMiddleware);

router.get('/analytics', adminController.getAnalytics);
router.get('/users', adminController.getUsers);
router.patch('/candidates/:id/status', adminController.toggleCandidateStatus);

router.get('/jobs', adminController.getAdminJobs);
router.get('/jobs/:jobId/compare', recruitmentController.compareCandidatesForJob);
router.post('/jobs/sync', adminController.syncExternalJobs);
router.post('/jobs', adminController.createJob);
router.put('/jobs/:id', adminController.updateJob);
router.patch('/jobs/:id/status', adminController.toggleJobStatus);
router.delete('/jobs/:id', adminController.deleteJob);
router.patch('/jobs/taxonomy', adminController.renameJobTaxonomy);

router.get('/content', adminController.getPlatformContent);
router.post('/content/roles', adminController.createCareerRole);
router.put('/content/roles/:id', adminController.updateCareerRole);
router.delete('/content/roles/:id', adminController.deleteCareerRole);
router.post('/content/skills', adminController.createSkill);
router.delete('/content/skills/:id', adminController.deleteSkill);

router.get('/invitations', adminController.getAdminInvitations);
router.post('/invitations', adminController.createAdminInvitation);
router.delete('/invitations/:id', adminController.revokeAdminInvitation);

// Recruitment: Applications, AI Evaluation & Interview Scheduling
router.get('/applications', recruitmentController.getAdminApplications);
router.get('/applications/:id', recruitmentController.getAdminApplicationById);
router.patch('/applications/:id/status', recruitmentController.updateAdminApplicationStatus);
router.get('/applications/:id/resume-url', recruitmentController.getAdminApplicationResumeUrl);
router.post('/applications/:id/evaluate', recruitmentController.evaluateApplicationWithAI);

router.get('/interviews', recruitmentController.getAdminInterviews);
router.post('/interviews', recruitmentController.createInterview);
router.put('/interviews/:id', recruitmentController.updateInterview);
router.patch('/reschedule-requests/:requestId', recruitmentController.reviewRescheduleRequest);

module.exports = router;
