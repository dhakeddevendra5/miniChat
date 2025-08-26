const express = require('express');
const { body, param, query, validationResult } = require('express-validator');
const router = express.Router();

const StatusService = require('../services/statusService');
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

// Validation rules
const createStatusValidation = [
  body('client_name')
    .notEmpty()
    .withMessage('Client name is required')
    .isLength({ min: 1, max: 100 })
    .withMessage('Client name must be between 1 and 100 characters')
    .trim()
];

const idValidation = [
  param('id')
    .notEmpty()
    .withMessage('ID is required')
    .isLength({ min: 1 })
    .withMessage('ID cannot be empty')
];

const paginationValidation = [
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Page must be a positive integer'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 1000 })
    .withMessage('Limit must be between 1 and 1000'),
  query('sortBy')
    .optional()
    .isIn(['timestamp', 'client_name', 'id'])
    .withMessage('SortBy must be one of: timestamp, client_name, id'),
  query('sortOrder')
    .optional()
    .isIn(['asc', 'desc'])
    .withMessage('SortOrder must be asc or desc')
];

// Routes

/**
 * @route   GET /api/status
 * @desc    Get all status checks with pagination
 * @access  Public
 */
router.get('/status', paginationValidation, handleValidationErrors, async (req, res, next) => {
  try {
    logger.info('GET /api/status - Fetching all status checks');
    
    const options = {
      page: parseInt(req.query.page) || 1,
      limit: parseInt(req.query.limit) || 1000,
      sortBy: req.query.sortBy || 'timestamp',
      sortOrder: req.query.sortOrder || 'desc'
    };

    const result = await StatusService.getAllStatusChecks(options);
    
    res.json(result.data); // Return just the data array to match Python API
  } catch (error) {
    next(error);
  }
});

/**
 * @route   POST /api/status
 * @desc    Create a new status check
 * @access  Public
 */
router.post('/status', createStatusValidation, handleValidationErrors, async (req, res, next) => {
  try {
    logger.info('POST /api/status - Creating new status check');
    
    const statusCheck = await StatusService.createStatusCheck(req.body);
    
    res.status(201).json(statusCheck);
  } catch (error) {
    next(error);
  }
});

/**
 * @route   GET /api/status/:id
 * @desc    Get status check by ID
 * @access  Public
 */
router.get('/status/:id', idValidation, handleValidationErrors, async (req, res, next) => {
  try {
    logger.info(`GET /api/status/${req.params.id} - Fetching status check by ID`);
    
    const statusCheck = await StatusService.getStatusCheckById(req.params.id);
    
    if (!statusCheck) {
      return res.status(404).json({
        success: false,
        message: 'Status check not found'
      });
    }
    
    res.json(statusCheck);
  } catch (error) {
    next(error);
  }
});

/**
 * @route   PUT /api/status/:id
 * @desc    Update status check by ID
 * @access  Public
 */
router.put('/status/:id', 
  [...idValidation, ...createStatusValidation], 
  handleValidationErrors, 
  async (req, res, next) => {
    try {
      logger.info(`PUT /api/status/${req.params.id} - Updating status check`);
      
      const statusCheck = await StatusService.updateStatusCheck(req.params.id, req.body);
      
      if (!statusCheck) {
        return res.status(404).json({
          success: false,
          message: 'Status check not found'
        });
      }
      
      res.json(statusCheck);
    } catch (error) {
      next(error);
    }
  }
);

/**
 * @route   DELETE /api/status/:id
 * @desc    Delete status check by ID
 * @access  Public
 */
router.delete('/status/:id', idValidation, handleValidationErrors, async (req, res, next) => {
  try {
    logger.info(`DELETE /api/status/${req.params.id} - Deleting status check`);
    
    const statusCheck = await StatusService.deleteStatusCheck(req.params.id);
    
    if (!statusCheck) {
      return res.status(404).json({
        success: false,
        message: 'Status check not found'
      });
    }
    
    res.json({
      success: true,
      message: 'Status check deleted successfully',
      data: statusCheck
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   GET /api/status/search/:clientName
 * @desc    Get status checks by client name
 * @access  Public
 */
router.get('/status/search/:clientName', async (req, res, next) => {
  try {
    logger.info(`GET /api/status/search/${req.params.clientName} - Searching status checks by client name`);
    
    const statusChecks = await StatusService.getStatusChecksByClientName(req.params.clientName);
    
    res.json(statusChecks);
  } catch (error) {
    next(error);
  }
});

module.exports = router;