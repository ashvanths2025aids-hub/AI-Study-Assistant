const express = require('express');
const analyticsController = require('../controllers/analytics.controller');
const { authenticate } = require('../middleware/auth.middleware');

const router = express.Router();

router.use(authenticate);

router.get('/dashboard', analyticsController.getDashboardAnalytics);
router.get('/performance', analyticsController.getPerformanceAnalytics);

module.exports = router;

