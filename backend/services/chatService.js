const { v4: uuidv4 } = require('uuid');
const logger = require('../utils/logger');

// In-memory storage (replace with database models in production)
let agents = new Map([
  ['agent_1', { agent_id: 'agent_1', agent_name: 'Alice Support', password: 'agent123', status: 'available', current_sessions: 0, max_sessions: 3 }],
  ['agent_2', { agent_id: 'agent_2', agent_name: 'Bob Support', password: 'agent123', status: 'available', current_sessions: 0, max_sessions: 3 }],
  ['agent_3', { agent_id: 'agent_3', agent_name: 'Charlie Support', password: 'agent123', status: 'available', current_sessions: 0, max_sessions: 2 }]
]);

let sessions = new Map();
let messages = new Map();

class ChatService {
  
  // Authenticate Agent
  static async authenticateAgent(agent_id, password) {
    try {
      const agent = agents.get(agent_id);
      
      if (!agent || agent.password !== password) {
        logger.warn(`Invalid login attempt for agent: ${agent_id}`);
        return { success: false, message: 'Invalid credentials' };
      }
      
      logger.info(`Agent authenticated: ${agent_id}`);
      return { 
        success: true, 
        data: {
          agent_id: agent.agent_id,
          agent_name: agent.agent_name,
          status: agent.status,
          current_sessions: agent.current_sessions,
          max_sessions: agent.max_sessions
        }
      };
    } catch (error) {
      logger.error('Error authenticating agent:', error);
      throw error;
    }
  }

  // Create Chat Session
  static async createChatSession(user_id) {
    try {
      // Find available agent
      const availableAgent = this.findAvailableAgent();
      
      if (!availableAgent) {
        logger.warn(`No available agents for user: ${user_id}`);
        return { 
          success: false, 
          message: 'All agents are currently busy. Please try again later.' 
        };
      }

      const session_id = uuidv4();
      const session = {
        id: session_id,
        session_id,
        user_id,
        agent_id: availableAgent.agent_id,
        agent_name: availableAgent.agent_name,
        status: 'active',
        created_at: new Date(),
        updated_at: new Date()
      };

      // Store session
      sessions.set(session_id, session);
      
      // Initialize messages array for this session
      messages.set(session_id, []);

      // Update agent session count
      availableAgent.current_sessions += 1;
      agents.set(availableAgent.agent_id, availableAgent);

      logger.info(`Chat session created: ${session_id} for user: ${user_id} with agent: ${availableAgent.agent_id}`);
      
      return { 
        success: true, 
        data: {
          session_id,
          agent_id: availableAgent.agent_id,
          agent_name: availableAgent.agent_name,
          message: `Connected to ${availableAgent.agent_name}. How can I help you today?`,
          status: 'connected'
        }
      };
    } catch (error) {
      logger.error('Error creating chat session:', error);
      throw error;
    }
  }

  // Find Available Agent
  static findAvailableAgent() {
    for (const [agent_id, agent] of agents) {
      if (agent.status === 'available' && agent.current_sessions < agent.max_sessions) {
        return agent;
      }
    }
    return null;
  }

  // Send Message
  static async sendMessage(messageData) {
    try {
      const { session_id, sender_id, sender_type, content } = messageData;
      
      // Verify session exists
      const session = sessions.get(session_id);
      if (!session) {
        throw new Error('Session not found');
      }

      const message = {
        id: uuidv4(),
        session_id,
        sender_id,
        sender_type,
        content,
        timestamp: new Date(),
        created_at: new Date()
      };

      // Add message to session
      const sessionMessages = messages.get(session_id) || [];
      sessionMessages.push(message);
      messages.set(session_id, sessionMessages);

      // Update session
      session.updated_at = new Date();
      session.latest_message = message;
      sessions.set(session_id, session);

      logger.info(`Message sent in session ${session_id} by ${sender_type}: ${sender_id}`);
      
      return message;
    } catch (error) {
      logger.error('Error sending message:', error);
      throw error;
    }
  }

  // Get Messages for Session
  static async getMessages(session_id) {
    try {
      const sessionMessages = messages.get(session_id) || [];
      logger.info(`Retrieved ${sessionMessages.length} messages for session: ${session_id}`);
      return sessionMessages;
    } catch (error) {
      logger.error('Error getting messages:', error);
      throw error;
    }
  }

  // Get Agent Sessions
  static async getAgentSessions(agent_id) {
    try {
      const agentSessions = [];
      
      for (const [session_id, session] of sessions) {
        if (session.agent_id === agent_id && session.status === 'active') {
          agentSessions.push({
            ...session,
            message_count: (messages.get(session_id) || []).length,
            latest_message: (messages.get(session_id) || []).slice(-1)[0]
          });
        }
      }

      // Sort by updated_at descending
      agentSessions.sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at));
      
      logger.info(`Retrieved ${agentSessions.length} sessions for agent: ${agent_id}`);
      return agentSessions;
    } catch (error) {
      logger.error('Error getting agent sessions:', error);
      throw error;
    }
  }

  // End Session
  static async endSession(session_id) {
    try {
      const session = sessions.get(session_id);
      
      if (!session) {
        throw new Error('Session not found');
      }

      // Update session status
      session.status = 'ended';
      session.ended_at = new Date();
      sessions.set(session_id, session);

      // Update agent session count
      const agent = agents.get(session.agent_id);
      if (agent) {
        agent.current_sessions = Math.max(0, agent.current_sessions - 1);
        agents.set(agent.agent_id, agent);
      }

      logger.info(`Session ended: ${session_id}`);
      
      return {
        success: true,
        message: 'Session ended successfully',
        data: session
      };
    } catch (error) {
      logger.error('Error ending session:', error);
      throw error;
    }
  }

  // Get Agent Statistics
  static async getAgentStats() {
    try {
      const stats = {
        total_agents: agents.size,
        available_agents: 0,
        busy_agents: 0,
        total_sessions: sessions.size,
        active_sessions: 0,
        ended_sessions: 0,
        total_messages: 0
      };

      // Calculate agent stats
      for (const [agent_id, agent] of agents) {
        if (agent.current_sessions < agent.max_sessions) {
          stats.available_agents++;
        } else {
          stats.busy_agents++;
        }
      }

      // Calculate session stats
      for (const [session_id, session] of sessions) {
        if (session.status === 'active') {
          stats.active_sessions++;
        } else {
          stats.ended_sessions++;
        }
        
        stats.total_messages += (messages.get(session_id) || []).length;
      }

      logger.info('Agent statistics retrieved');
      return stats;
    } catch (error) {
      logger.error('Error getting agent stats:', error);
      throw error;
    }
  }

  // Get All Sessions (for admin)
  static async getAllSessions() {
    try {
      const allSessions = [];
      
      for (const [session_id, session] of sessions) {
        allSessions.push({
          ...session,
          message_count: (messages.get(session_id) || []).length
        });
      }

      return allSessions;
    } catch (error) {
      logger.error('Error getting all sessions:', error);
      throw error;
    }
  }

  // Clean up old sessions (utility method)
  static async cleanupOldSessions() {
    try {
      const cutoffTime = new Date(Date.now() - 24 * 60 * 60 * 1000); // 24 hours ago
      let cleaned = 0;

      for (const [session_id, session] of sessions) {
        if (session.status === 'ended' && new Date(session.ended_at) < cutoffTime) {
          sessions.delete(session_id);
          messages.delete(session_id);
          cleaned++;
        }
      }

      if (cleaned > 0) {
        logger.info(`Cleaned up ${cleaned} old sessions`);
      }

      return { cleaned };
    } catch (error) {
      logger.error('Error cleaning up sessions:', error);
      throw error;
    }
  }
}

module.exports = ChatService;