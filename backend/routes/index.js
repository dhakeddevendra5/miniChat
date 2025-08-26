const express = require('express');
const router = express.Router();

// Import route modules
const statusRoutes = require('./statusRoutes');
const chatRoutes = require('./chatRoutes');

// Health check route for the API
router.get('/', (req, res) => {
  res.json({
    message: 'Proper API is running',
    timestamp: new Date().toISOString(),
    version: '1.0.0'
  });
});

// Mount route modules
router.use('/', statusRoutes);
router.use('/', chatRoutes);

// API documentation endpoint
router.get('/docs', (req, res) => {
  res.json({
    name: 'Express Backend API',
    version: '1.0.0',
    endpoints: {
      'GET /api/': 'Get API information',
      'GET /api/status': 'Get all status checks',
      'POST /api/status': 'Create a new status check',
      'GET /api/status/:id': 'Get status check by ID',
      'PUT /api/status/:id': 'Update status check by ID',
      'DELETE /api/status/:id': 'Delete status check by ID',
      'POST /api/start-session': 'Start chat session',
      'POST /api/agent/login': 'Agent login',
      'GET /health': 'Health check endpoint'
    }
  });
});

module.exports = router;