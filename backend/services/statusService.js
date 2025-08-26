const StatusCheck = require('../models/StatusCheck');
const logger = require('../utils/logger');

class StatusService {
  // Create a new status check
  static async createStatusCheck(statusData) {
    try {
      logger.info(`Creating status check for client: ${statusData.client_name}`);
      
      const statusCheck = new StatusCheck({
        client_name: statusData.client_name
      });

      const savedStatusCheck = await statusCheck.save();
      logger.info(`Status check created with id: ${savedStatusCheck.id}`);
      
      return savedStatusCheck.toResponse();
    } catch (error) {
      logger.error('Error creating status check:', error);
      throw error;
    }
  }

  // Get all status checks with pagination
  static async getAllStatusChecks(options = {}) {
    try {
      const {
        page = 1,
        limit = 1000,
        sortBy = 'timestamp',
        sortOrder = 'desc'
      } = options;

      logger.info(`Fetching status checks - page: ${page}, limit: ${limit}`);

      const skip = (page - 1) * limit;
      const sort = { [sortBy]: sortOrder === 'desc' ? -1 : 1 };

      const statusChecks = await StatusCheck
        .find({})
        .sort(sort)
        .skip(skip)
        .limit(parseInt(limit))
        .lean();

      const total = await StatusCheck.countDocuments({});

      logger.info(`Found ${statusChecks.length} status checks out of ${total} total`);

      return {
        data: statusChecks.map(sc => ({
          id: sc.id,
          client_name: sc.client_name,
          timestamp: sc.timestamp
        })),
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          pages: Math.ceil(total / limit)
        }
      };
    } catch (error) {
      logger.error('Error fetching status checks:', error);
      throw error;
    }
  }

  // Get status check by id
  static async getStatusCheckById(id) {
    try {
      logger.info(`Fetching status check by id: ${id}`);
      
      const statusCheck = await StatusCheck.findByCustomId(id);
      
      if (!statusCheck) {
        logger.warn(`Status check not found for id: ${id}`);
        return null;
      }

      return statusCheck.toResponse();
    } catch (error) {
      logger.error('Error fetching status check by id:', error);
      throw error;
    }
  }

  // Update status check
  static async updateStatusCheck(id, updateData) {
    try {
      logger.info(`Updating status check with id: ${id}`);
      
      const statusCheck = await StatusCheck.findOneAndUpdate(
        { id },
        updateData,
        { new: true, runValidators: true }
      );

      if (!statusCheck) {
        logger.warn(`Status check not found for update: ${id}`);
        return null;
      }

      logger.info(`Status check updated: ${id}`);
      return statusCheck.toResponse();
    } catch (error) {
      logger.error('Error updating status check:', error);
      throw error;
    }
  }

  // Delete status check
  static async deleteStatusCheck(id) {
    try {
      logger.info(`Deleting status check with id: ${id}`);
      
      const statusCheck = await StatusCheck.findOneAndDelete({ id });
      
      if (!statusCheck) {
        logger.warn(`Status check not found for deletion: ${id}`);
        return null;
      }

      logger.info(`Status check deleted: ${id}`);
      return statusCheck.toResponse();
    } catch (error) {
      logger.error('Error deleting status check:', error);
      throw error;
    }
  }

  // Get status checks by client name
  static async getStatusChecksByClientName(clientName) {
    try {
      logger.info(`Fetching status checks for client: ${clientName}`);
      
      const statusChecks = await StatusCheck
        .find({ client_name: new RegExp(clientName, 'i') })
        .sort({ timestamp: -1 })
        .lean();

      return statusChecks.map(sc => ({
        id: sc.id,
        client_name: sc.client_name,
        timestamp: sc.timestamp
      }));
    } catch (error) {
      logger.error('Error fetching status checks by client name:', error);
      throw error;
    }
  }
}

module.exports = StatusService;