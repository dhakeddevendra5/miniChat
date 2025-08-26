const express = require('express');
const { body, param, validationResult } = require('express-validator');
const router = express.Router();
const ChatService = require('../services/chatService');
const logger = require('../utils/logger');

// Validation middleware
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array()
    });
  }
  next();
};

// Agent Login
router.post('/agent/login', 
  [
    body('agent_id').notEmpty().withMessage('Agent ID is required'),
    body('password').notEmpty().withMessage('Password is required')
  ],
  handleValidationErrors,
  async (req, res, next) => {
    try {
      const { agent_id, password } = req.body;
      logger.info(`Agent login attempt: ${agent_id}`);
      
      const result = await ChatService.authenticateAgent(agent_id, password);
      
      if (!result.success) {
        return res.status(401).json({
          success: false,
          message: 'Invalid credentials'
        });
      }
      
      res.json(result.data);
    } catch (error) {
      next(error);
    }
  }
);

// Start Chat Session
router.post('/start-session',
  [
    body('user_id').notEmpty().withMessage('User ID is required')
  ],
  handleValidationErrors,
  async (req, res, next) => {
    try {
      const { user_id } = req.body;
      logger.info(`Starting chat session for user: ${user_id}`);
      
      const session = await ChatService.createChatSession(user_id);
      
      if (!session.success) {
        return res.status(503).json({
          success: false,
          message: session.message || 'All agents are currently busy'
        });
      }
      
      res.json(session.data);
    } catch (error) {
      next(error);
    }
  }
);

// Get Messages
router.get('/messages/:sessionId',
  [
    param('sessionId').notEmpty().withMessage('Session ID is required')
  ],
  handleValidationErrors,
  async (req, res, next) => {
    try {
      const { sessionId } = req.params;
      logger.info(`Loading messages for session: ${sessionId}`);
      
      const messages = await ChatService.getMessages(sessionId);
      res.json(messages);
    } catch (error) {
      next(error);
    }
  }
);

// Send Message
router.post('/send-message',
  [
    body('session_id').notEmpty().withMessage('Session ID is required'),
    body('sender_id').notEmpty().withMessage('Sender ID is required'),
    body('sender_type').isIn(['user', 'agent']).withMessage('Sender type must be user or agent'),
    body('content').notEmpty().withMessage('Message content is required')
  ],
  handleValidationErrors,
  async (req, res, next) => {
    try {
      const messageData = req.body;
      logger.info(`Sending message in session: ${messageData.session_id}`);
      
      const message = await ChatService.sendMessage(messageData);
      
      // Broadcast message via WebSocket if socket handler is available
      if (global.socketHandler) {
        global.socketHandler.broadcastMessage('new_message', message);
      }
      
      res.json(message);
    } catch (error) {
      next(error);
    }
  }
);

// Get Agent Sessions
router.get('/agent/:agentId/sessions',
  [
    param('agentId').notEmpty().withMessage('Agent ID is required')
  ],
  handleValidationErrors,
  async (req, res, next) => {
    try {
      const { agentId } = req.params;
      logger.info(`Loading sessions for agent: ${agentId}`);
      
      const sessions = await ChatService.getAgentSessions(agentId);
      res.json(sessions);
    } catch (error) {
      next(error);
    }
  }
);

// End Session
router.post('/end-session/:sessionId',
  [
    param('sessionId').notEmpty().withMessage('Session ID is required')
  ],
  handleValidationErrors,
  async (req, res, next) => {
    try {
      const { sessionId } = req.params;
      logger.info(`Ending session: ${sessionId}`);
      
      const result = await ChatService.endSession(sessionId);
      
      // Broadcast session end via WebSocket
      if (global.socketHandler) {
        global.socketHandler.broadcastMessage('session_ended', { session_id: sessionId });
      }
      
      res.json(result);
    } catch (error) {
      next(error);
    }
  }
);

// Get Agent Stats
router.get('/agent/stats', async (req, res, next) => {
  try {
    logger.info('Loading agent statistics');
    const stats = await ChatService.getAgentStats();
    res.json(stats);
  } catch (error) {
    next(error);
  }
});

module.exports = router;